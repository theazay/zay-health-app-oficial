"""Os dados de UMA pessoa: a pasta dela, os bancos dela, a chave dela. É a única porta para dado de saúde,
e ela só se abre com um pessoa_id que veio de uma sessão ou de um token conferido (zay/web.py).

  pessoas/<id>/saude.db     derivado dos envios (SQLCipher)
  pessoas/<id>/diario.db    o que ela digita: alimentação, água, metas, perfil, tema (SQLCipher)
  pessoas/<id>/brutos/...   cada envio do iPhone e cada export, como chegou (AES-256-GCM)
  pessoas/<id>/retrato.bin  o cache da tela (AES-256-GCM)
"""
import gzip
import hashlib
import json
import math
import queue
import re
import shutil
import threading
import zipfile
import zlib
from collections import OrderedDict
from datetime import datetime
from pathlib import Path

from .cofre import CofrePessoa, ErroCofre
from .motor import banco_saude, diario, importador, ingestao, retrato

_RE_ID = re.compile(r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
_SINONIMOS = {"second": "seconds", "minute": "minutes", "hour": "hours", "day": "days", "week": "weeks",
              "month": "months", "year": "years"}
VERSAO_RETRATO = 2                    # mudou o formato do retrato: sobe, e os caches velhos são ignorados (2: HRV por hora)
MAX_XML = 4 * 1024 ** 3               # o zip aberto: acima disto é bomba, não histórico (quatro anos reais: 0,3 GB)
RESERVA = 1024 ** 3                   # disco que ninguém usa: o banco e o backup precisam de folga para trabalhar
MAX_TENTATIVAS = 2                    # envio que derrubou o servidor duas vezes não ganha a terceira
_PESADO = threading.Lock()            # um JSON grande na memória por vez (ele ocupa umas 25 vezes o próprio tamanho)


class SemEspaco(Exception):
    """Acabou o limite da pessoa ou o disco do servidor. O texto vai para a tela."""

    def __init__(self, texto="o seu espaço acabou"):
        super().__init__(texto)


def _finito(t):
    f = float(t)
    return f if math.isfinite(f) else None


def _constante(t):
    raise ValueError(f"constante JSON inválida: {t}")


def ler_json(corpo):
    return json.loads(corpo.decode("utf-8-sig"), parse_float=_finito, parse_constant=_constante)


def _finitos(o):
    if isinstance(o, float):
        return o if math.isfinite(o) else None
    if isinstance(o, dict):
        return {k: _finitos(v) for k, v in o.items()}
    return [_finitos(v) for v in o] if isinstance(o, (list, tuple)) else o


class Pessoa:
    def __init__(self, raiz, pessoa_id, dek, limite_bytes, termo=lambda: None):
        """`termo()`: a versão do termo que ela aceitou, lida na hora (as contas é que sabem); sem as contas à mão, nenhuma."""
        if not _RE_ID.match(pessoa_id):
            raise ErroCofre("id inválido")
        self.id, self.cofre, self._limite, self.termo = pessoa_id, CofrePessoa(dek), limite_bytes, termo
        self.pasta = Path(raiz) / pessoa_id
        self.pasta.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.trava = threading.RLock()
        self._trava_retrato = threading.Lock()
        self._importando = threading.Lock()
        self._fechada = False

    def conferir_aberta(self):
        if self._fechada:
            raise ErroCofre("pessoa não existe")

    def fechar(self):
        """A conta foi apagada: espera quem está gravando e, daqui em diante, nada mais grava."""
        with self._trava_retrato, self.trava:
            self._fechada = True

    def abrir(self, nome):
        self.conferir_aberta()
        return self.cofre.banco(self.pasta / nome)

    def saude(self):
        with self.trava:                                 # o primeiro acesso cria o schema uma vez só
            return banco_saude.preparar(self.abrir("saude.db"))

    def ocupado(self):
        n = 0
        for p in self.pasta.rglob("*"):
            try:
                n += p.stat().st_size if p.is_file() else 0
            except FileNotFoundError:                    # um .parte que acabou de virar arquivo
                pass
        return n

    def livre(self):
        """Quanto esta pessoa ainda pode gravar agora."""
        disco = shutil.disk_usage(self.pasta).free - RESERVA
        if disco <= 0:
            raise SemEspaco("o servidor está sem espaço; avise quem cuida dele")
        return min(disco, self._limite - self.ocupado())

    # ------------------------------------------------------------ envios ---

    def receber(self, corpo, cabecalhos):
        """Guarda o envio do iPhone e devolve (código, resposta, id na fila ou None). O 200 sai com o
        bruto cifrado no disco; a tradução vem depois (o iOS desiste em ~30 s)."""
        sha = hashlib.sha256(corpo).hexdigest()
        try:
            with _PESADO:
                ler_json(corpo)
        except (UnicodeDecodeError, ValueError, RecursionError):
            return 400, {"ok": False, "erro": "o corpo não é JSON válido: no app, escolha o formato JSON"}, None
        with self.trava:
            con = self.saude()
            try:
                anterior = banco_saude.recebimento_com_sha(con, sha)
                if anterior:
                    return 200, {"ok": True, "duplicado": True, "recebimento": anterior}, None
                if len(corpo) > self.livre():
                    raise SemEspaco
                t = datetime.now()
                rel = f"brutos/{t:%Y-%m}/{t:%Y-%m-%d_%H%M%S_%f}_{sha[:10]}.json.gz"
                self.cofre.gravar(self.pasta / rel, rel, [gzip.compress(corpo, 3)])
                rid = banco_saude.abrir_recebimento(con, t.isoformat(timespec="seconds"), rel, len(corpo), sha, "iPhone", cabecalhos)
            finally:
                con.close()
        return 200, {"ok": True, "recebimento": rid, "status": "recebido; traduzindo"}, rid

    def guardar_export(self, pedacos):
        """O export.zip do app Saúde, cifrado enquanto chega. (id na fila, ou None se já tinha).
        Um por vez: dois juntos leriam o mesmo espaço livre e passariam os dois do limite."""
        if not self._importando.acquire(blocking=False):
            raise ValueError("já há um histórico chegando; espere ele terminar")
        try:
            return self._guardar_export(pedacos)
        finally:
            self._importando.release()

    def _guardar_export(self, pedacos):
        t, h, livre = datetime.now(), hashlib.sha256(), self.livre()
        rel = f"brutos/exports/{t:%Y-%m-%d_%H%M%S_%f}_export.zip"

        def contando():
            n = 0
            for p in pedacos:
                n += len(p)
                self.conferir_aberta()
                if n > livre:
                    raise SemEspaco
                h.update(p)
                yield p
        arq = self.pasta / rel
        total = self.cofre.gravar(arq, rel, contando())
        try:
            with self.cofre.leitor(arq, rel) as f, zipfile.ZipFile(f) as z:
                xml = [i for i in z.infolist() if i.filename.endswith("export.xml")]
                if not xml or sum(i.file_size for i in z.infolist()) > MAX_XML:
                    raise ValueError
        except (zipfile.BadZipFile, ValueError):
            arq.unlink()
            raise ValueError("não é o export.zip do app Saúde (Perfil → Exportar todos os dados de saúde)") from None
        with self.trava:
            con = self.saude()
            try:
                if banco_saude.recebimento_com_sha(con, h.hexdigest()):
                    arq.unlink()
                    return None
                return banco_saude.abrir_recebimento(con, t.isoformat(timespec="seconds"), rel, total, h.hexdigest(),
                                                     "export", {"tipo": "export do app Saúde"})
            finally:
                con.close()

    def traduzir(self, rid):
        """Um envio da fila: do bruto cifrado para as tabelas."""
        con = self.saude()
        try:
            r = con.execute("SELECT arquivo, cabecalhos, erro FROM recebimentos WHERE id = ? AND status = 'pendente'", (rid,)).fetchone()
            if not r:
                return
            # anota ANTES de abrir: se o envio matar o processo por memória, a volta sabe quem foi
            n = int((r["erro"] or "0").rpartition(" ")[2]) + 1
            if n > MAX_TENTATIVAS:
                banco_saude.fechar_recebimento(con, rid, "erro", "Interrompido")
                return
            con.execute("UPDATE recebimentos SET erro = ? WHERE id = ?", (f"tentativa {n}", rid))
            con.commit()
            rel, cab = r["arquivo"], json.loads(r["cabecalhos"] or "{}")
            try:
                cont = self._traduzir_export(con, rid, rel) if rel.endswith(".zip") else self._traduzir_envio(con, rid, rel, cab)
                banco_saude.fechar_recebimento(con, rid, "ok", None, cont)
            except Exception as e:  # noqa: BLE001 — o bruto está guardado; o erro não leva o dado junto
                con.rollback()
                banco_saude.fechar_recebimento(con, rid, "erro", type(e).__name__)
        finally:
            con.close()

    def _traduzir_envio(self, con, rid, rel, cab):
        agr = str(cab.get("automation-aggregation") or "").strip().lower()
        with _PESADO:
            payload = ler_json(gzip.decompress(self.cofre.ler(self.pasta / rel, rel)))
            lote = ingestao.normalizar(payload, _SINONIMOS.get(agr, agr))
            del payload
        self._caber()
        with self.trava:
            banco_saude.gravar_lote(con, lote, rid)
        return ingestao.contagens(lote)

    def _traduzir_export(self, con, rid, rel):
        cont = {"amostras": 0, "treinos": 0, "eventos": 0, "segmentos_sono": 0}
        with self.cofre.leitor(self.pasta / rel, rel) as f:
            for lote in importador.ler_export(f):
                self._caber()                            # um zip pequeno pode virar um banco enorme
                with self.trava:                         # solta entre os lotes: o iPhone continua entrando
                    banco_saude.gravar_lote(con, lote, rid)
                cont["amostras"] += len(lote["amostras"])
                cont["treinos"] += len(lote["treinos"])
                cont["eventos"] += len(lote["eventos"])
                cont["segmentos_sono"] += len(lote["sono_segmentos"])
        return cont

    def brutos(self):
        """Os envios e exports guardados, do jeito que os rótulos do cofre pedem (caminho relativo)."""
        return sorted(a.relative_to(self.pasta).as_posix() for a in (self.pasta / "brutos").rglob("*")
                      if a.is_file() and a.suffix != ".parte")

    def _caber(self):
        self.conferir_aberta()
        if self.livre() <= 0:
            raise SemEspaco

    def pendentes(self):
        if not (self.pasta / "saude.db").exists():
            return []
        con = self.saude()
        try:
            return [r["id"] for r in banco_saude.pendentes(con)]
        finally:
            con.close()

    # ------------------------------------------------------------ leitura ---

    def marca(self):
        """Muda quando chega envio, quando a fila traduz e (à parte) quando o diário muda: é o que o app
        e o site perguntam a cada meio minuto para mostrarem a mesma coisa."""
        con = self.saude()
        try:
            n, ultimo, pend, quando = con.execute(
                "SELECT COUNT(*), COALESCE(MAX(id), 0), COALESCE(SUM(status = 'pendente'), 0), MAX(recebido_em)"
                " FROM recebimentos").fetchone()
        finally:
            con.close()
        return {"marca": f"{VERSAO_RETRATO}.{n}.{ultimo}.{pend}", "ultimoEnvio": quando, "naFila": pend, "diario": diario.marca(self)}

    def retrato(self):
        """O retrato em JSON comprimido (gzip), refeito só quando chega envio novo."""
        with self._trava_retrato:
            self.conferir_aberta()
            marca = self.marca()["marca"]
            arq, rotulo = self.pasta / "retrato.bin", "retrato/" + marca
            if arq.exists():
                try:
                    return self.cofre.ler(arq, rotulo)   # feito para outra marca: o rótulo não bate e não abre
                except ErroCofre:
                    pass
            con = self.saude()
            try:
                obj = retrato.montar(con)
            finally:
                con.close()
            obj["marca"] = marca
            corpo = gzip.compress(json.dumps(_finitos(obj), ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode(), 5)
            self.cofre.gravar(arq, rotulo, [corpo])
            return corpo

    def resumo(self):
        con = self.saude()
        try:
            r = banco_saude.resumo(con)
        finally:
            con.close()
        for e in r["recebimentos"]:
            e.pop("cabecalhos", None)
        return dict(r, ocupadoMb=round(self.ocupado() / 1048576, 1), limiteMb=round(self._limite / 1048576))


def abrir_gzip(corpo, limite):
    """Corpo `Content-Encoding: gzip` descomprimido com teto: 1 MB não pode virar 10 GB na memória."""
    d = zlib.decompressobj(31)
    saida = d.decompress(corpo, limite + 1)
    if len(saida) > limite:
        raise OverflowError
    if not d.eof:
        raise ValueError("gzip incompleto")
    return saida


class Pessoas:
    """As pessoas abertas agora (poucas chaves na memória por vez) e a fila única de tradução."""

    ABERTAS = 64

    def __init__(self, raiz, contas, limite_bytes):
        self._raiz, self._contas, self._limite = Path(raiz), contas, limite_bytes
        self._abertas, self._trava = OrderedDict(), threading.Lock()
        self.fila = queue.Queue()

    def de(self, pessoa_id):
        with self._trava:
            p = self._abertas.get(pessoa_id)
            if p is None:
                p = Pessoa(self._raiz, pessoa_id, self._contas.dek(pessoa_id), self._limite, lambda: self._contas.termo_aceito(pessoa_id))
                self._abertas[pessoa_id] = p
                if len(self._abertas) > self.ABERTAS:
                    self._abertas.popitem(last=False)
            self._abertas.move_to_end(pessoa_id)
            return p

    def iniciar(self):
        for pid in self._contas.apagadas():              # caiu no meio de apagar? termina
            if _RE_ID.match(pid):
                shutil.rmtree(self._raiz / pid, ignore_errors=True)
        for pid in self._contas.ids():                   # o servidor caiu no meio de uma tradução?
            try:
                for rid in self.de(pid).pendentes():
                    self.fila.put((pid, rid))
            except Exception as e:  # noqa: BLE001 — o banco estragado de uma pessoa não derruba o das outras
                print(f"conta {pid}: não abriu ({type(e).__name__}); rode `zay-health conferir`", flush=True)
        threading.Thread(target=self._trabalhar, name="tradutor", daemon=True).start()

    def _trabalhar(self):
        while True:
            pid, rid = self.fila.get()
            try:
                self.de(pid).traduzir(rid)
            except Exception as e:  # noqa: BLE001 — conta apagada no meio, disco cheio: a fila segue
                print(f"tradução não concluída: {type(e).__name__}", flush=True)
            finally:
                self.fila.task_done()

    def esquecer(self, pessoa_id):
        """Depois de `contas.apagar`: tira da memória e do disco."""
        with self._trava:
            p = self._abertas.pop(pessoa_id, None)
        if p:
            p.fechar()
        if _RE_ID.match(pessoa_id):
            shutil.rmtree(self._raiz / pessoa_id, ignore_errors=True)
