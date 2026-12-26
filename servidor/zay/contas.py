"""As CONTAS: quem é a pessoa, como ela entra, em que aparelhos está. Um banco só (contas.db), cifrado
pela chave-mestra. Nenhum dado de saúde mora aqui.

Segredo que volta para conferência (sessão, token do iPhone, código do app) é guardado só como SHA-256:
são 192 bits aleatórios ou mais, não senha. O código de 6 dígitos do e-mail é curto, então leva HMAC
com chave do servidor, prazo e teto de erros.
"""
import hashlib
import hmac
import json
import secrets
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

from .cofre import ErroCofre, abrir_banco

DIA = 86400
SESSAO_PARADA = 30 * DIA              # sem uso por este tempo, cai
SESSAO_TOTAL = 180 * DIA              # e nunca passa disto
RECENTE = 10 * 60                     # ação delicada exige login feito há menos que isto
VALE_FLUXO = 10 * 60
VALE_CODIGO_APP = 60
MAX_ERROS = 5

_SCHEMA = """
CREATE TABLE IF NOT EXISTS pessoas (
    id TEXT PRIMARY KEY, criada_em INTEGER NOT NULL, email TEXT NOT NULL UNIQUE, nome TEXT NOT NULL DEFAULT '',
    estado TEXT NOT NULL DEFAULT 'nova' CHECK (estado IN ('nova', 'ativa')),
    aceite_versao TEXT, aceite_em INTEGER,
    chave_id TEXT NOT NULL, dek BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS identidades (
    provedor TEXT NOT NULL, sub TEXT NOT NULL, pessoa_id TEXT NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
    email TEXT, criada_em INTEGER NOT NULL, PRIMARY KEY (provedor, sub));
CREATE TABLE IF NOT EXISTS sessoes (
    id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, pessoa_id TEXT NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
    onde TEXT NOT NULL, criada_em INTEGER NOT NULL, usada_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS fluxos (
    id TEXT PRIMARY KEY, navegador TEXT NOT NULL, tipo TEXT NOT NULL, dados TEXT NOT NULL,
    erros INTEGER NOT NULL DEFAULT 0, vence_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS aparelhos (
    id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, pessoa_id TEXT NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE,
    nome TEXT NOT NULL, criado_em INTEGER NOT NULL, usado_em INTEGER);
CREATE TABLE IF NOT EXISTS auditoria (
    n INTEGER PRIMARY KEY AUTOINCREMENT, quando INTEGER NOT NULL, pessoa_id TEXT, evento TEXT NOT NULL, detalhe TEXT);
CREATE TABLE IF NOT EXISTS convites (email TEXT PRIMARY KEY, vale INTEGER NOT NULL DEFAULT 1, criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS central (um INTEGER PRIMARY KEY CHECK (um = 1), token TEXT NOT NULL, criada_em INTEGER NOT NULL, usada_em INTEGER);
CREATE TABLE IF NOT EXISTS hub (
    pessoa_id TEXT PRIMARY KEY REFERENCES pessoas(id) ON DELETE CASCADE, token TEXT NOT NULL UNIQUE, criada_em INTEGER NOT NULL, usada_em INTEGER);
CREATE TABLE IF NOT EXISTS apagadas (id TEXT PRIMARY KEY, quando INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS guardados (nome TEXT PRIMARY KEY, valor BLOB NOT NULL, criado_em INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS auditoria_pessoa ON auditoria(pessoa_id, n);
"""


def agora():
    return int(time.time())


def resumo(segredo):
    return hashlib.sha256(segredo.encode()).hexdigest()


def normalizar_email(v):
    """Minúsculas e sem espaço. Não mexe em pontos nem em '+': isso é regra do Gmail, não do e-mail."""
    v = (v if isinstance(v, str) else "").strip().lower()
    usuario, arroba, dominio = v.rpartition("@")
    if not arroba or not usuario or len(v) > 254 or "." not in dominio or not v.isascii() or "@" in usuario \
            or any(ord(c) < 33 or ord(c) == 127 or c in "<>(),;:\\\"[]" for c in v):
        raise ValueError("e-mail inválido")
    return v


class Contas:
    def __init__(self, arq, chaveiro):
        self._arq, self._chaveiro = Path(arq), chaveiro
        self._hmac = chaveiro.segredo("codigo-email")
        self.aberto, self._email_do_dono = False, ""     # até `preparar` dizer, ninguém novo entra
        self._arq.parent.mkdir(parents=True, exist_ok=True)
        chaves = chaveiro.chaves_das_contas()
        for k, chave in enumerate(chaves):
            try:
                con = abrir_banco(self._arq, chave)
            except ErroCofre:
                continue
            if k:                                        # ainda na mestra antiga: passa para a atual
                con.execute("PRAGMA journal_mode = DELETE")
                con.execute(f"PRAGMA rekey = \"x'{chaves[0]}'\"")
            con.executescript(_SCHEMA)
            tem = {r["name"] for r in con.execute("PRAGMA table_info(pessoas)")}
            for coluna in ("dono", "bloqueada"):         # banco da 0.1 ainda não tem
                if coluna not in tem:
                    con.execute(f"ALTER TABLE pessoas ADD COLUMN {coluna} INTEGER NOT NULL DEFAULT 0")
            con.commit()
            con.close()
            break
        else:
            raise ErroCofre("nenhuma chave do chaves.json abre o banco de contas")
        self._chave = chaves[0]

    @contextmanager
    def _con(self):
        """Uma transação que já nasce de escrita: ler-e-depois-gravar (contador de erros, código de uso
        único) não pode ser furado por dois pedidos ao mesmo tempo."""
        con = abrir_banco(self._arq, self._chave)
        con.isolation_level = None
        try:
            con.execute("BEGIN IMMEDIATE")
            try:
                yield con
            except BaseException:
                con.execute("ROLLBACK")
                raise
            con.execute("COMMIT")
        finally:
            con.close()

    def anotar(self, evento, pessoa_id=None, detalhe="", con=None):
        """Auditoria de SEGURANÇA. Nunca leva dado de saúde, token nem código."""
        if con is None:
            with self._con() as c:
                return self.anotar(evento, pessoa_id, detalhe, c)
        con.execute("INSERT INTO auditoria (quando, pessoa_id, evento, detalhe) VALUES (?,?,?,?)",
                    (agora(), pessoa_id, evento, detalhe[:200]))
        return None

    # ------------------------------------------------ convites e quem administra ---

    def preparar(self, aberto, convidados, email_do_dono):
        """O que a instalação respondeu. Os convites passam a morar aqui e se cuidam pela tela: o que foi tirado por
        lá fica marcado (vale = 0), para a lista do config.json não o trazer de volta a cada partida."""
        self.aberto, self._email_do_dono = aberto, email_do_dono
        with self._con() as con:
            for email in convidados:
                con.execute("INSERT OR IGNORE INTO convites (email, criado_em) VALUES (?,?)", (email, agora()))
            if con.execute("SELECT 1 FROM pessoas WHERE dono = 1").fetchone():
                return
            gente = con.execute("SELECT id, email FROM pessoas").fetchall()
            if email_do_dono:
                gente = [r for r in gente if r["email"] == email_do_dono]
            elif len(gente) == 1:                        # instalação da 0.1, que não perguntava: só se não houver dúvida
                gente = [r for r in gente if self._convidado(con, r["email"])]
            if len(gente) == 1:
                con.execute("UPDATE pessoas SET dono = 1 WHERE id = ?", (gente[0]["id"],))
                self.anotar("passou a administrar", gente[0]["id"], con=con)

    @staticmethod
    def _convidado(con, email):
        return con.execute("SELECT 1 FROM convites WHERE email = ? AND vale = 1", (email,)).fetchone() is not None

    def _pode_criar(self, con, email):
        return self.aberto or self._convidado(con, email)

    def pode_criar(self, email):
        with self._con() as con:
            return self._pode_criar(con, email)

    def convites(self):
        """Só os que ainda esperam: quem já tem conta aparece em `todas`."""
        with self._con() as con:
            return [dict(r) for r in con.execute(
                "SELECT email, criado_em FROM convites WHERE vale = 1 AND email NOT IN (SELECT email FROM pessoas) ORDER BY criado_em, email")]

    @staticmethod
    def _por_convite(con, email, vale):
        con.execute("INSERT INTO convites (email, vale, criado_em) VALUES (?,?,?)"
                    " ON CONFLICT (email) DO UPDATE SET vale = excluded.vale, criado_em = excluded.criado_em", (email, vale, agora()))

    def convidar(self, email, vale=True):
        with self._con() as con:
            self._por_convite(con, email, int(vale))

    def todas(self):
        with self._con() as con:
            return [dict(r, dono=bool(r["dono"]), bloqueada=bool(r["bloqueada"])) for r in con.execute(
                "SELECT nome, email, estado, dono, bloqueada, criada_em FROM pessoas ORDER BY criada_em, rowid")]

    def quem_administra(self):
        with self._con() as con:
            r = con.execute("SELECT nome FROM pessoas WHERE dono = 1").fetchone()
            return r["nome"] if r else ""

    def outra_pessoa(self, email):
        """O id de quem NÃO administra. Suspender e apagar por fora nunca alcançam quem administra."""
        with self._con() as con:
            r = con.execute("SELECT id FROM pessoas WHERE email = ? AND dono = 0", (email,)).fetchone()
            return r["id"] if r else None

    def suspender(self, pessoa_id, sim):
        """Reversível: os dados ficam, mas a pessoa não entra e o iPhone dela não envia."""
        with self._con() as con:
            con.execute("UPDATE pessoas SET bloqueada = ? WHERE id = ? AND dono = 0", (int(sim), pessoa_id))
            if sim:
                con.execute("DELETE FROM sessoes WHERE pessoa_id = ?", (pessoa_id,))
            self.anotar("acesso suspenso" if sim else "acesso devolvido", pessoa_id, "por quem administra", con=con)

    # ------------------------------------------------------------ pessoas ---

    def pessoa(self, pessoa_id):
        with self._con() as con:
            r = con.execute("SELECT id, criada_em, email, nome, estado, aceite_versao, aceite_em FROM pessoas WHERE id = ?",
                            (pessoa_id,)).fetchone()
            return dict(r) if r else None

    def ativa(self, pessoa_id):
        """True (os agentes podem trabalhar por ela), False (suspensa ou sem cadastro) ou None (não existe mais)."""
        with self._con() as con:
            r = con.execute("SELECT estado, bloqueada FROM pessoas WHERE id = ?", (pessoa_id,)).fetchone()
        return None if r is None else r["estado"] == "ativa" and not r["bloqueada"]

    def ids(self):
        with self._con() as con:
            return [r["id"] for r in con.execute("SELECT id FROM pessoas ORDER BY criada_em")]

    def id_do_email(self, email):
        with self._con() as con:
            r = con.execute("SELECT id FROM pessoas WHERE email = ?", (email,)).fetchone()
            return r["id"] if r else None

    def dek(self, pessoa_id):
        with self._con() as con:
            r = con.execute("SELECT chave_id, dek FROM pessoas WHERE id = ?", (pessoa_id,)).fetchone()
        if not r:
            raise ErroCofre("pessoa não existe")
        return self._chaveiro.desembrulhar(r["chave_id"], bytes(r["dek"]), pessoa_id)

    def reembrulhar(self):
        """Depois de trocar a mestra: todas as DEKs passam para a atual, numa transação só."""
        with self._con() as con:
            for r in con.execute("SELECT id, chave_id, dek FROM pessoas").fetchall():
                dek = self._chaveiro.desembrulhar(r["chave_id"], bytes(r["dek"]), r["id"])
                con.execute("UPDATE pessoas SET chave_id = ?, dek = ? WHERE id = ?",
                            (*self._chaveiro.embrulhar(dek, r["id"]), r["id"]))

    def _criar(self, con, email):
        pid = str(uuid.uuid4())
        chave_id, pacote = self._chaveiro.embrulhar(secrets.token_bytes(32), pid)
        dono = email == self._email_do_dono and not con.execute("SELECT 1 FROM pessoas WHERE dono = 1").fetchone()
        con.execute("INSERT INTO pessoas (id, criada_em, email, chave_id, dek, dono) VALUES (?,?,?,?,?,?)",
                    (pid, agora(), email, chave_id, pacote, int(dono)))
        self.anotar("conta criada", pid, con=con)
        return pid

    @staticmethod
    def _entra(con, pessoa_id):
        suspensa = con.execute("SELECT bloqueada FROM pessoas WHERE id = ?", (pessoa_id,)).fetchone()["bloqueada"]
        return (None, "sem-acesso") if suspensa else (pessoa_id, None)

    def entrar_por_provedor(self, provedor, sub, email, dono_do_email, vincular_a=None):
        """A pessoa desta identidade (criando ou ligando, se couber). Devolve (pessoa_id, motivo).

        Ligar a uma conta que já existe só por causa do e-mail é como se roubam contas: só vale quando
        o provedor é a autoridade daquele e-mail (`dono_do_email`: Google para @gmail, Apple para
        @icloud). Nos outros casos a pessoa entra pelo código no e-mail e liga o provedor por dentro."""
        with self._con() as con:
            r = con.execute("SELECT pessoa_id FROM identidades WHERE provedor = ? AND sub = ?", (provedor, sub)).fetchone()
            if r:
                if vincular_a and r["pessoa_id"] != vincular_a:
                    return None, "ja-ligada"
                return self._entra(con, r["pessoa_id"])
            if vincular_a:
                pid = vincular_a
            else:
                if not email:
                    return None, "sem-email"
                existe = con.execute("SELECT id FROM pessoas WHERE email = ?", (email,)).fetchone()
                if existe and not dono_do_email:
                    return None, "entre-pelo-email"
                if not existe and not self._pode_criar(con, email):
                    return None, "sem-convite"
                pid = existe["id"] if existe else self._criar(con, email)
            con.execute("INSERT INTO identidades (provedor, sub, pessoa_id, email, criada_em) VALUES (?,?,?,?,?)",
                        (provedor, sub, pid, email, agora()))
            self.anotar("login ligado", pid, provedor, con=con)
            return self._entra(con, pid)

    def entrar_por_email(self, email):
        """Só depois de conferido o código: quem chegou aqui provou que recebe neste e-mail."""
        with self._con() as con:
            r = con.execute("SELECT id FROM pessoas WHERE email = ?", (email,)).fetchone()
            if r:
                return self._entra(con, r["id"])
            return (self._criar(con, email), None) if self._pode_criar(con, email) else (None, "sem-convite")

    def ativar(self, pessoa_id, nome, aceite_versao):
        with self._con() as con:
            con.execute("UPDATE pessoas SET nome = ?, estado = 'ativa', aceite_versao = ?, aceite_em = ? WHERE id = ?",
                        (nome, aceite_versao, agora(), pessoa_id))
            self.anotar("cadastro completo", pessoa_id, f"termo {aceite_versao}", con=con)

    def termo_aceito(self, pessoa_id):
        """A versão do termo que a pessoa aceitou por último, ou None."""
        p = self.pessoa(pessoa_id)
        return p and p["aceite_versao"]

    def aceitar(self, pessoa_id, versao):
        """O termo mudou e a pessoa, que já tinha conta, aceitou o novo."""
        with self._con() as con:
            con.execute("UPDATE pessoas SET aceite_versao = ?, aceite_em = ? WHERE id = ?", (versao, agora(), pessoa_id))
            self.anotar("termo aceito", pessoa_id, f"termo {versao}", con=con)

    def renomear(self, pessoa_id, nome):
        with self._con() as con:
            con.execute("UPDATE pessoas SET nome = ? WHERE id = ?", (nome, pessoa_id))

    def trocar_email(self, pessoa_id, novo):
        """Só depois de provado o e-mail novo. False: ele já é de outra conta. O convite acompanha a pessoa."""
        with self._con() as con:
            if con.execute("SELECT 1 FROM pessoas WHERE email = ? AND id <> ?", (novo, pessoa_id)).fetchone():
                return False
            con.execute("UPDATE convites SET vale = 0 WHERE email = (SELECT email FROM pessoas WHERE id = ?)", (pessoa_id,))
            con.execute("UPDATE pessoas SET email = ? WHERE id = ?", (novo, pessoa_id))
            self._por_convite(con, novo, 1)
            self.anotar("e-mail trocado", pessoa_id, con=con)
            return True

    def apagar(self, pessoa_id, sem_volta=False):
        """Leva junto logins, sessões, aparelhos e a DEK (ON DELETE CASCADE). `sem_volta` tira também o convite."""
        with self._con() as con:
            if sem_volta:
                con.execute("UPDATE convites SET vale = 0 WHERE email = (SELECT email FROM pessoas WHERE id = ?)", (pessoa_id,))
            con.execute("DELETE FROM auditoria WHERE pessoa_id = ?", (pessoa_id,))
            con.execute("DELETE FROM pessoas WHERE id = ?", (pessoa_id,))
            con.execute("INSERT OR IGNORE INTO apagadas (id, quando) VALUES (?,?)", (pessoa_id, agora()))
            self.anotar("conta apagada", None, con=con)

    def apagadas(self):
        """Só os ids (sorteados, sem nome nem e-mail): para terminar de limpar o disco depois de uma queda e para
        um backup restaurado não trazer de volta quem pediu para sair."""
        with self._con() as con:
            return [r["id"] for r in con.execute("SELECT id FROM apagadas")]

    def identidades(self, pessoa_id):
        with self._con() as con:
            return [dict(r) for r in con.execute(
                "SELECT provedor, email, criada_em FROM identidades WHERE pessoa_id = ? ORDER BY criada_em", (pessoa_id,))]

    def acessos(self, pessoa_id, quantos=20):
        with self._con() as con:
            return [dict(r) for r in con.execute(
                "SELECT quando, evento, detalhe FROM auditoria WHERE pessoa_id = ? ORDER BY n DESC LIMIT ?", (pessoa_id, quantos))]

    # ------------------------------------------------------------ sessões ---

    def abrir_sessao(self, pessoa_id, onde):
        token = secrets.token_urlsafe(32)
        with self._con() as con:
            t = agora()
            con.execute("DELETE FROM sessoes WHERE usada_em < ? OR criada_em < ?", (t - SESSAO_PARADA, t - SESSAO_TOTAL))
            con.execute("INSERT INTO sessoes (id, token, pessoa_id, onde, criada_em, usada_em) VALUES (?,?,?,?,?,?)",
                        (secrets.token_hex(8), resumo(token), pessoa_id, onde[:80], t, t))
            self.anotar("entrou", pessoa_id, onde, con=con)
        return token

    def sessao(self, token):
        """A sessão viva deste cookie, com a pessoa, ou None."""
        if not token or len(token) > 100:
            return None
        with self._con() as con:
            t = agora()
            r = con.execute(
                "SELECT s.id, s.pessoa_id, s.criada_em, s.usada_em, p.email, p.nome, p.estado, p.dono, p.aceite_versao FROM sessoes s"
                " JOIN pessoas p ON p.id = s.pessoa_id WHERE s.token = ? AND p.bloqueada = 0 AND s.usada_em >= ? AND s.criada_em >= ?",
                (resumo(token), t - SESSAO_PARADA, t - SESSAO_TOTAL)).fetchone()
            if not r:
                return None
            if t - r["usada_em"] > 3600:                 # uma escrita por hora, não por pedido
                con.execute("UPDATE sessoes SET usada_em = ? WHERE id = ?", (t, r["id"]))
            return dict(r, recente=t - r["criada_em"] <= RECENTE)

    def sessoes(self, pessoa_id):
        with self._con() as con:
            return [dict(r) for r in con.execute(
                "SELECT id, onde, criada_em, usada_em FROM sessoes WHERE pessoa_id = ? ORDER BY usada_em DESC", (pessoa_id,))]

    def fechar_sessao(self, pessoa_id, sessao_id):
        with self._con() as con:
            con.execute("DELETE FROM sessoes WHERE pessoa_id = ? AND id = ?", (pessoa_id, sessao_id))
            self.anotar("sessão encerrada", pessoa_id, con=con)

    def fechar_as_outras(self, pessoa_id, menos):
        with self._con() as con:
            con.execute("DELETE FROM sessoes WHERE pessoa_id = ? AND id <> ?", (pessoa_id, menos))
            self.anotar("sessões encerradas", pessoa_id, "todas as outras", con=con)

    def sessoes_vivas(self, pessoa_id):
        """Os ids das sessões que ainda entram: a vencida que ninguém limpou não conta, nem a de conta suspensa. É por aqui
        que o aviso no aparelho (zay/avisos.py) sabe que a pessoa saiu dele."""
        with self._con() as con:
            t = agora()
            return [r["id"] for r in con.execute(
                "SELECT s.id FROM sessoes s JOIN pessoas p ON p.id = s.pessoa_id"
                " WHERE s.pessoa_id = ? AND p.bloqueada = 0 AND s.usada_em >= ? AND s.criada_em >= ?",
                (pessoa_id, t - SESSAO_PARADA, t - SESSAO_TOTAL))]

    # ------------------------------------------------ segredos do servidor ---

    def guardado(self, nome, criar):
        """Um segredo do SERVIDOR que nasce uma vez e dura (a chave que assina os avisos no aparelho): mora neste banco, que
        é cifrado pela mestra, entra no backup e continua o mesmo quando a mestra é trocada. Não existe: `criar()` e guarda.
        Nunca vai para a tela, para o registro nem para o "Baixar tudo" de ninguém."""
        with self._con() as con:
            r = con.execute("SELECT valor FROM guardados WHERE nome = ?", (nome,)).fetchone()
            if r:
                return bytes(r["valor"])
            valor = bytes(criar())
            con.execute("INSERT INTO guardados (nome, valor, criado_em) VALUES (?, ?, ?)", (nome, valor, agora()))
            return valor

    # ------------------------------------------------ fluxos (login em curso) ---

    def abrir_fluxo(self, tipo, dados, vale=VALE_FLUXO):
        """(id, segredo do navegador). O segredo vai num cookie: só o navegador que começou termina."""
        fid, navegador = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        with self._con() as con:
            con.execute("DELETE FROM fluxos WHERE vence_em < ?", (agora(),))
            con.execute("INSERT INTO fluxos (id, navegador, tipo, dados, vence_em) VALUES (?,?,?,?,?)",
                        (resumo(fid), resumo(navegador), tipo, json.dumps(dados), agora() + vale))
        return fid, navegador

    def usar_fluxo(self, tipo, fid, navegador):
        """Uma vez só: lido, apagado."""
        if not fid or not navegador:
            return None
        with self._con() as con:
            onde = (resumo(fid), resumo(navegador), tipo, agora())
            r = con.execute("SELECT dados FROM fluxos WHERE id = ? AND navegador = ? AND tipo = ? AND vence_em >= ?", onde).fetchone()
            con.execute("DELETE FROM fluxos WHERE id = ? AND navegador = ?", onde[:2])
            return json.loads(r["dados"]) if r else None

    def _resumo_codigo(self, email, codigo, navegador):
        return hmac.new(self._hmac, f"{email}|{codigo}|{navegador}".encode(), hashlib.sha256).hexdigest()

    def abrir_codigo_email(self, email, pessoa=None):
        """(código de 6 dígitos, segredo do navegador que pediu). Com `pessoa`, serve só para ELA trocar de e-mail."""
        codigo, navegador = f"{secrets.randbelow(10 ** 6):06d}", secrets.token_urlsafe(32)
        with self._con() as con:
            con.execute("DELETE FROM fluxos WHERE vence_em < ?", (agora(),))
            con.execute("INSERT INTO fluxos (id, navegador, tipo, dados, vence_em) VALUES (?,?,?,?,?)",
                        (resumo(navegador), resumo(navegador), "email",
                         json.dumps({"email": email, "pessoa": pessoa, "codigo": self._resumo_codigo(email, codigo, navegador)}), agora() + VALE_FLUXO))
        return codigo, navegador

    def conferir_codigo_email(self, navegador, codigo, pessoa=None):
        """O e-mail provado, ou None. Cinco erros queimam o código. O de entrar não troca e-mail, nem o contrário."""
        if not navegador:
            return None
        digitos = "".join(c for c in str(codigo or "") if c in "0123456789")
        with self._con() as con:
            fid = resumo(navegador)
            r = con.execute("SELECT dados, erros FROM fluxos WHERE id = ? AND tipo = 'email' AND vence_em >= ?", (fid, agora())).fetchone()
            if not r:
                return None
            d = json.loads(r["dados"])
            if d.get("pessoa") != pessoa:
                return None
            certo = len(digitos) == 6 and hmac.compare_digest(self._resumo_codigo(d["email"], digitos, navegador), d["codigo"])
            if certo or r["erros"] + 1 >= MAX_ERROS:
                con.execute("DELETE FROM fluxos WHERE id = ?", (fid,))
            else:
                con.execute("UPDATE fluxos SET erros = erros + 1 WHERE id = ?", (fid,))
            return d["email"] if certo else None

    def abrir_codigo_app(self, pessoa_id, desafio):
        """Código de uso único que volta para o aplicativo do PC (PKCE: só serve com o verificador)."""
        return ".".join(self.abrir_fluxo("app", {"pessoa": pessoa_id, "desafio": desafio}, VALE_CODIGO_APP))

    def usar_codigo_app(self, codigo, desafio):
        fid, _, navegador = str(codigo or "").partition(".")
        d = self.usar_fluxo("app", fid, navegador)
        return d["pessoa"] if d and hmac.compare_digest(d["desafio"], desafio) else None

    # ---------------------------------------------------------- aparelhos ---

    # o site que administra todos os apps Zay entra com uma chave só dele, que não abre dado de ninguém

    def criar_central(self, pessoa_id):
        """Uma por vez: criar outra derruba a anterior. Volta aberta só aqui; no banco fica o resumo."""
        token = secrets.token_urlsafe(32)
        with self._con() as con:
            con.execute("INSERT OR REPLACE INTO central (um, token, criada_em) VALUES (1, ?, ?)", (resumo(token), agora()))
            self.anotar("site central vinculado", pessoa_id, con=con)
        return token

    def tirar_central(self, pessoa_id):
        with self._con() as con:
            if con.execute("DELETE FROM central").rowcount:
                self.anotar("site central desvinculado", pessoa_id, con=con)

    def central(self):
        with self._con() as con:
            r = con.execute("SELECT criada_em, usada_em FROM central").fetchone()
        return dict(r) if r else None

    def e_a_central(self, token):
        if not token:
            return False
        with self._con() as con:
            return con.execute("UPDATE central SET usada_em=? WHERE token=?", (agora(), resumo(token))).rowcount == 1

    # o Zay Hub (Discord) entra com uma chave por pessoa, que alcança só a água dela (zay/hub.py)

    def criar_hub(self, pessoa_id):
        token = secrets.token_urlsafe(32)
        with self._con() as con:
            con.execute("INSERT OR REPLACE INTO hub (pessoa_id, token, criada_em) VALUES (?, ?, ?)", (pessoa_id, resumo(token), agora()))
            self.anotar("Zay Hub ligado", pessoa_id, con=con)
        return token

    def tirar_hub(self, pessoa_id):
        with self._con() as con:
            if con.execute("DELETE FROM hub WHERE pessoa_id = ?", (pessoa_id,)).rowcount:
                self.anotar("Zay Hub desligado", pessoa_id, con=con)

    def hub(self, pessoa_id):
        with self._con() as con:
            r = con.execute("SELECT criada_em, usada_em FROM hub WHERE pessoa_id = ?", (pessoa_id,)).fetchone()
        return dict(r) if r else None

    def dono_do_hub(self, token):
        """De quem é a chave, ou None: errada, retirada ou de conta suspensa."""
        if not token or len(token) > 100:
            return None
        with self._con() as con:
            r = con.execute("SELECT h.pessoa_id FROM hub h JOIN pessoas p ON p.id = h.pessoa_id"
                            " WHERE h.token = ? AND p.estado = 'ativa' AND p.bloqueada = 0", (resumo(token),)).fetchone()
            if not r:
                return None
            con.execute("UPDATE hub SET usada_em = ? WHERE pessoa_id = ?", (agora(), r["pessoa_id"]))
            return r["pessoa_id"]

    def criar_aparelho(self, pessoa_id, nome):
        """O token que o iPhone usa para ENVIAR. Aparece uma vez; não lê nada nem entra na conta."""
        token = "zh_" + secrets.token_hex(24)
        with self._con() as con:
            con.execute("INSERT INTO aparelhos (id, token, pessoa_id, nome, criado_em) VALUES (?,?,?,?,?)",
                        (secrets.token_hex(8), resumo(token), pessoa_id, nome, agora()))
            self.anotar("iPhone vinculado", pessoa_id, nome, con=con)
        return token

    def aparelhos(self, pessoa_id):
        with self._con() as con:
            return [dict(r) for r in con.execute(
                "SELECT id, nome, criado_em, usado_em FROM aparelhos WHERE pessoa_id = ? ORDER BY criado_em DESC, rowid DESC", (pessoa_id,))]

    def revogar_aparelho(self, pessoa_id, aparelho_id):
        with self._con() as con:
            con.execute("DELETE FROM aparelhos WHERE pessoa_id = ? AND id = ?", (pessoa_id, aparelho_id))
            self.anotar("iPhone desvinculado", pessoa_id, con=con)

    def dono_do_token(self, token):
        token = (token or "").strip()
        if not token or len(token) > 100:
            return None
        with self._con() as con:
            r = con.execute("SELECT a.id, a.pessoa_id, a.usado_em FROM aparelhos a JOIN pessoas p ON p.id = a.pessoa_id"
                            " WHERE a.token = ? AND p.estado = 'ativa' AND p.bloqueada = 0", (resumo(token),)).fetchone()
            if not r:
                return None
            if agora() - (r["usado_em"] or 0) > 60:
                con.execute("UPDATE aparelhos SET usado_em = ? WHERE id = ?", (agora(), r["id"]))
            return r["pessoa_id"]
