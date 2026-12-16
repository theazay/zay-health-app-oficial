"""Leva os dados do Zay Health LOCAL deste computador para a sua conta no servidor.

  python ferramentas/levar.py https://zay-health.suarede.ts.net
  python ferramentas/levar.py https://zay-health.suarede.ts.net --so-chaves      (só as chaves de IA)

Só LÊ a pasta local; nada é apagado nem alterado nela. Pode parar e rodar de novo: o servidor reconhece o que
já tem. Vão, nesta ordem, o diário (água, refeições, alimentos e metas), as marcas, os envios do iPhone (do mais
antigo ao mais novo) e os exports do app Saúde. O diário vai primeiro por ser pequeno e digitado à mão: um erro
nos envios não pode deixá-lo para trás. Com --so-diario, só ele e as marcas. Entra-se com o código por e-mail, ou
com --google pelo navegador. Só biblioteca padrão.

Os envios usam uma chave de aparelho temporária, desvinculada no fim.
"""
import argparse
import ctypes
import gzip
import http.client
import json
import os
import sqlite3
import sys
import time
from functools import partial
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "app"))
from certificados import contexto  # noqa: E402
from entrar import Login  # noqa: E402


class Servidor:
    """Um navegador mínimo: guarda os cookies e se identifica como a própria tela do site."""

    def __init__(self, endereco):
        u = urlsplit(endereco)
        if not (u.scheme == "https" or (u.scheme == "http" and u.hostname == "localhost")):
            sys.exit("o endereço precisa ser https://")
        self.endereco, self._cookies = f"{u.scheme}://{u.netloc}", {}
        classe = partial(http.client.HTTPSConnection, context=contexto()) if u.scheme == "https" else http.client.HTTPConnection
        self._con = classe(u.hostname, u.port, timeout=600)     # uma conexão só: são mil envios

    def pedir(self, rota, corpo=None, cabecalhos=None, tamanho=None):
        cab = {"Origin": self.endereco, "X-Zay-Painel": "1", "User-Agent": "ZayHealthApp/levar", **(cabecalhos or {})}
        if self._cookies and "X-Zay-Token" not in cab:
            cab["Cookie"] = "; ".join(f"{k}={v}" for k, v in self._cookies.items())
        if isinstance(corpo, dict):
            corpo = json.dumps(corpo).encode()
        if tamanho is not None:
            cab["Content-Length"] = str(tamanho)
        try:
            self._con.request("GET" if corpo is None else "POST", rota, corpo, cab)
            r = self._con.getresponse()
            bruto = r.read()
        except (OSError, http.client.HTTPException) as e:
            self._con.close()                                   # a próxima chamada reconecta sozinha
            raise RuntimeError(f"a conexão caiu ({type(e).__name__}); rode de novo que ele continua") from None
        for k, v in r.getheaders():
            if k.lower() == "set-cookie":
                nome, _, valor = v.partition(";")[0].partition("=")
                if valor.strip('"'):
                    self._cookies[nome] = valor
                else:
                    self._cookies.pop(nome, None)
        dados = json.loads(bruto or b"{}")
        if r.status >= 400:
            raise RuntimeError(dados.get("erro") or f"HTTP {r.status}")
        return dados


def entrar(s, google, email=None, codigo=None):
    if google:
        print("Termine a entrada no navegador que se abriu.")
        r = Login().entrar(s.endereco, "google")
        if r.get("erro"):
            sys.exit(f"não deu para entrar ({r['erro']})")
        s.pedir("/api/entrar/app", r)
    else:
        s.pedir("/api/entrar/email", {"email": email or input("E-mail da conta: ").strip()})
        s.pedir("/api/entrar/codigo", {"codigo": codigo() if codigo else input("Código que chegou no e-mail: ").strip()})
    p = s.pedir("/api/sessao")["pessoa"]
    if not p or p["estado"] != "ativa":
        sys.exit("esta conta ainda não tem cadastro: abra o site, termine o cadastro e rode de novo")


def brutos(dados):
    """Os envios guardados, na ordem em que chegaram, com os cabeçalhos de então."""
    itens = []
    for arq in (dados / "recebidos").rglob("*.json.gz"):
        try:
            meta = json.loads(arq.with_name(arq.name[:-8] + ".meta.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            meta = {}
        itens.append((str(meta.get("recebido_em") or arq.name), arq, meta.get("cabecalhos") or {}))
    return sorted(itens, key=lambda x: (x[0], x[1].name))


def levar_envios(s, dados):
    itens = brutos(dados)
    if not itens:
        return
    token = s.pedir("/api/aparelhos/criar", {"nome": "migração"})["token"]
    novos = ruins = 0
    try:
        for n, (_, arq, cab) in enumerate(itens, 1):
            try:
                gzip.decompress(arq.read_bytes())
                r = s.pedir("/hae", arq.read_bytes(), {**{k: str(v) for k, v in cab.items() if k.startswith(("automation-", "session-"))},
                                                       "Content-Type": "application/json", "Content-Encoding": "gzip", "X-Zay-Token": token})
                novos += not r.get("duplicado")
            except (RuntimeError, OSError, EOFError) as e:
                ruins += 1
                print(f"\n  {arq.name}: {e}")
            print(f"\r  envios do iPhone: {n} de {len(itens)}", end="", flush=True)
    finally:
        for a in s.pedir("/api/conta")["aparelhos"]:
            if a["nome"] == "migração":
                s.pedir("/api/aparelhos/revogar", {"id": a["id"]})
    print(f"\n  {novos} novos, {len(itens) - novos - ruins} já estavam lá, {ruins} com problema")


def esperar_fila(s):
    """Os exports entram DEPOIS dos envios: o treino do app é mais completo que o do export e deve vencer."""
    while (n := s.pedir("/api/marca")["naFila"]):
        print(f"\r  o servidor está lendo: faltam {n}   ", end="", flush=True)
        time.sleep(2)
    print("\r  o servidor leu tudo.                   ")


def levar_exports(s, dados):
    for arq in sorted((dados / "importacoes").glob("*.zip")):
        print(f"  export {arq.name} ({arq.stat().st_size / 1048576:.0f} MB)...", end="", flush=True)
        with open(arq, "rb") as f:
            r = s.pedir("/api/importar", f, {"Content-Type": "application/zip"}, arq.stat().st_size)
        print(" já estava lá" if r.get("duplicado") else " enviado")


def achar_diario(casa):
    """O diário mora ao lado do saude.db, e o app local deixa mudar esse lugar (a chave "sqlite" do config).
    Ao mudar, uma cópia PARADA fica na pasta padrão: por isso o config manda."""
    arq = casa / "config" / "health-config.json"
    if not arq.exists():
        arq = casa / "health-config.json"
    sq = None
    if arq.exists():
        bruto = arq.read_bytes()
        try:
            sq = json.loads(bruto.decode("utf-16" if bruto[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig")).get("sqlite")
        except (ValueError, AttributeError):
            print(f"  aviso: não consegui ler {arq}; vou pela pasta padrão")
    pasta = Path(str(sq).strip()).expanduser().parent if sq else casa / "dados"
    return pasta / "diario.db"


def outros_diarios(casa, usado):
    """Diários em outros lugares conhecidos, só para avisar: backups da pasta e a cópia que o Windows desvia
    quando o app é aberto por dentro do Claude."""
    local = casa.parent
    achados = [casa / "dados" / "diario.db", *local.glob(casa.name + ".*/dados/diario.db"),
               *local.glob(f"Packages/Claude_*/LocalCache/Local/{casa.name}*/dados/diario.db")]
    return [a for a in achados if a.exists() and a.resolve() != usado.resolve()]


def contar_agua(arq):
    try:
        con = sqlite3.connect(f"file:{arq.as_posix()}?mode=ro", uri=True)
        try:
            n, de, ate = con.execute("SELECT COUNT(*), MIN(dia), MAX(dia) FROM agua").fetchone()
        finally:
            con.close()
    except sqlite3.Error as e:
        return f"não abriu ({e})"
    return f"{n} registros de água" + (f", de {de} a {ate}" if n else "")


def levar_diario(s, casa, arq=None):
    arq = Path(arq) if arq else achar_diario(casa)
    print(f"  diário local: {arq}")
    for outro in outros_diarios(casa, arq):
        print(f"  há outro diário em {outro} ({contar_agua(outro)}); para levar esse: --diario \"{outro}\"")
    if not arq.exists():
        print("  ATENÇÃO: esse arquivo não existe. Nada de água nem refeições foi levado.")
        return
    print(f"  ele tem {contar_agua(arq)}")
    con = sqlite3.connect(f"file:{arq.as_posix()}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    try:
        tabelas = {t: [dict(r) for r in con.execute(f"SELECT * FROM {t}")] for t in ("refeicoes", "agua", "alimentos")}  # noqa: S608
        ajustes = {r["chave"]: json.loads(r["valor"]) for r in con.execute("SELECT * FROM ajustes")}
    finally:
        con.close()
    la = s.pedir("/api/diario")
    feito, ruins = [], 0
    for tabela, acao, nome in (("alimentos", "alimento", "alimentos"), ("refeicoes", "refeicao", "refeições"), ("agua", "agua", "água")):
        n = 0
        tem = {x["id"] for x in la[tabela]}                 # o que já está no servidor não é sobrescrito
        for r in tabelas[tabela]:
            if r["id"] in tem:
                continue
            for campo in ("itens", "porcoes"):
                if campo in r:
                    r[campo] = json.loads(r[campo] or "[]")
            try:
                s.pedir("/api/diario", {"acao": acao, "dados": r})
                n += 1
            except RuntimeError as e:                   # um lançamento recusado não segura os outros
                ruins += 1
                print(f"  {nome} {r.get('dia', '')} {r.get('hora', '')}: {e}")
        feito.append(f"{nome} {n} de {len(tabelas[tabela])}")
    if ajustes.get("metas"):
        s.pedir("/api/diario", {"acao": "metas", "dados": ajustes["metas"]})
    for m in ajustes.get("metasAneis") or []:
        s.pedir("/api/diario", {"acao": "metas-aneis", "dados": m})
    # o perfil não vai: é o que você digitou no cadastro
    print(f"  diário, novos no servidor: {', '.join(feito)}" + (f"; {ruins} com problema" if ruins else ""))


def levar_marcas(s, dados):
    try:
        m = json.loads((dados / "marcas.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    la = s.pedir("/api/marcas")
    s.pedir("/api/marcas", {k: {**(m.get(k) or {}), **la[k]} for k in ("marcas", "ignorados")})
    print("  marcas do alerta: ok")


IA = {"anthropic": "ANTHROPIC_API_KEY", "openai": "OPENAI_API_KEY", "gemini": "GEMINI_API_KEY",
      "deepseek": "DEEPSEEK_API_KEY", "openrouter": "OPENROUTER_API_KEY"}


def chave_do_windows(nome):
    """Uma credencial genérica do Gerenciador de Credenciais, ou ''. Quem chama nunca a imprime."""
    if os.name != "nt":
        return ""
    from ctypes import wintypes

    class Credencial(ctypes.Structure):
        _fields_ = [("Flags", wintypes.DWORD), ("Type", wintypes.DWORD), ("TargetName", wintypes.LPWSTR), ("Comment", wintypes.LPWSTR),
                    ("LastWritten", wintypes.FILETIME), ("CredentialBlobSize", wintypes.DWORD),
                    ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)), ("Persist", wintypes.DWORD), ("AttributeCount", wintypes.DWORD),
                    ("Attributes", ctypes.c_void_p), ("TargetAlias", wintypes.LPWSTR), ("UserName", wintypes.LPWSTR)]
    api = ctypes.WinDLL("advapi32", use_last_error=True)
    api.CredReadW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.POINTER(ctypes.POINTER(Credencial))]
    api.CredFree.argtypes = [ctypes.c_void_p]
    api.CredFree.restype = None
    p = ctypes.POINTER(Credencial)()
    if not api.CredReadW(nome, 1, 0, ctypes.byref(p)):
        return ""
    try:
        c = p.contents
        b = ctypes.string_at(c.CredentialBlob, c.CredentialBlobSize) if c.CredentialBlobSize else b""
    finally:
        api.CredFree(p)
    try:
        t = b.decode("utf-16-le")
        if t.isascii():
            return t.strip("\0 \r\n")
    except UnicodeDecodeError:
        pass
    return b.decode("utf-8", "ignore").strip("\0 \r\n")


def levar_chaves(s, dados, ler=chave_do_windows):
    """As chaves de IA do app local vão direto do cofre do Windows para a conta. Na tela só aparece o nome da empresa."""
    la = {x["id"]: x for x in s.pedir("/api/ia")["perfis"]}
    foram = []
    for prov, var in IA.items():
        chave = ler("Zay Health/" + var)
        if not chave:
            continue
        if la[prov]["final"]:
            print(f"  {la[prov]['rotulo']}: já havia uma chave na conta; deixei a de lá")
            continue
        try:
            s.pedir("/api/ia/chave", {"provedor": prov, "chave": chave})
            foram.append(prov)
        except RuntimeError as e:
            print(f"  {la[prov]['rotulo']}: {e}")
    if not foram:
        print("  nenhuma chave de IA nova para levar deste computador")
        return
    try:
        pref = json.loads((dados / "ia.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pref = {}
    if pref.get("provedor") in foram:
        s.pedir("/api/ia/provedor", {"provedor": pref["provedor"]})
        if pref.get("modelo"):
            s.pedir("/api/ia/modelo", {"provedor": pref["provedor"], "modelo": pref["modelo"]})
    print(f"  chaves de IA levadas: {', '.join(la[x]['rotulo'] for x in foram)}. Para usar, ligue em Sistema > IA")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("endereco")
    p.add_argument("--casa", default=os.environ.get("ZAY_HEALTH_CASA") or str(Path(os.environ.get("LOCALAPPDATA", ".")) / "ZayHealth"),
                   help="a pasta do Zay Health local")
    p.add_argument("--diario", help="o diario.db a levar, se não for o que o app local usa")
    p.add_argument("--so-diario", action="store_true", help="só o diário e as marcas, sem os envios e os exports")
    p.add_argument("--so-chaves", action="store_true", help="só as chaves de IA guardadas no Windows")
    p.add_argument("--google", action="store_true", help="entrar com o Google, pelo navegador")
    a = p.parse_args()
    dados = Path(a.casa) / "dados"
    if not dados.is_dir():
        sys.exit("não achei os dados do Zay Health local neste computador (use --casa)")
    s = Servidor(a.endereco)
    entrar(s, a.google)
    try:
        if a.so_chaves:
            levar_chaves(s, dados)
            return
        levar_diario(s, Path(a.casa), a.diario)
        levar_marcas(s, dados)
        if not a.so_diario:
            levar_envios(s, dados)
            esperar_fila(s)
            levar_exports(s, dados)
            esperar_fila(s)
        t = s.pedir("/api/resumo")["totais"]
        print("No servidor agora:", ", ".join(f"{k} {v}" for k, v in t.items()))
    finally:
        s.pedir("/api/sair", {})            # parou no meio? não deixa a sessão aberta


if __name__ == "__main__":
    main()
