"""As ROTAS. Regras que valem para o arquivo inteiro:

- dado de saúde só sai por `_dona(request)`: o id vem da sessão, nunca da URL nem do corpo. Não existe rota
  que receba o id de outra pessoa. A única outra porta é `_do_hub`, com chave da pessoa, e por ela só passa água;
- quem administra (`_administra`) cuida de convites, contas e backup, e não vê dado de saúde de ninguém;
- tudo o que grava exige Origin do próprio site E o cabeçalho X-Zay-Painel (que formulário de outro site
  não consegue pôr); o /hae usa token próprio e não aceita cookie;
- erro para fora é curto; log nunca leva corpo, token, código nem dado de saúde.
"""
import gzip
import hashlib
import io
import json
import re
import shutil
import threading
import time
import traceback
import zipfile
from collections import defaultdict, deque
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, urlencode

import anyio
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from starlette.concurrency import run_in_threadpool

from . import VERSAO, agentes, agentes_app, avisos, avisos_app, correio, hub, ia, vinculo
from .cofre import Chaveiro, ErroCofre
from .config import ErroConfig
from .contas import Contas, normalizar_email
from .identidades import ErroLogin, desafio_de, provedores
from .motor import diario, marcas
from .pessoa import Pessoas, SemEspaco, abrir_gzip

COOKIE, COOKIE_FLUXO = "__Host-zh", "__Host-zh-fluxo"
TERMO = "2026-12-25.2"                                     # mudou o texto do aceite (web/src/interface/termo.jsx): muda aqui e lá
MB = 1024 * 1024
MAX_CORPO, MAX_ENVIO, MAX_EXPORT = 1 * MB, 32 * MB, 2048 * MB    # o maior envio real visto tem 1 MB
_RE_DESAFIO = re.compile(r"^[A-Za-z0-9_-]{43}$")
_RE_ESTADO = re.compile(r"^[A-Za-z0-9_-]{16,100}$")
_RE_ASSET = re.compile(r"^[A-Za-z0-9._-]+\.(js|css|woff2?|svg|png|ico|webmanifest)$")
_CABECALHOS_UTEIS = ("automation-name", "automation-id", "automation-aggregation", "automation-period", "session-id")
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';"
       " connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
# A versão instalada no iPhone (docs/iphone.md): o que mora na raiz do site, com nome fixo. Nada disto leva dado de pessoa.
# O sw.js só guarda a casca pública e nunca toca em /api/, /hae nem /entrar/ (web/teste/sw.test.js).
NA_RAIZ = {"sw.js": "text/javascript", "manifest.webmanifest": "application/manifest+json",
           "icone-192.png": "image/png", "icone-512.png": "image/png", "icone-512-mascara.png": "image/png"}


_RE_TAILSCALE = re.compile(r"https://([a-z0-9-]+\.)?tailscale\.com/[A-Za-z0-9_./?=&%-]{1,300}")


class Recusa(Exception):
    def __init__(self, codigo, erro, **mais):
        self.codigo, self.corpo = codigo, {"erro": erro, **mais}


def _etiqueta(pessoa_id):
    """Diz se é a mesma conta sem dizer o id."""
    return hashlib.sha256(("etiqueta|" + pessoa_id).encode()).hexdigest()[:16]


class _Cano(io.RawIOBase):
    """Onde o zip escreve: guarda só o que ainda não foi enviado."""

    def __init__(self):
        self.cheio = bytearray()

    def writable(self):
        return True

    def write(self, b):
        self.cheio += b
        return len(b)

    def esvaziar(self):
        b, self.cheio = bytes(self.cheio), bytearray()
        return b


def _zip_aos_poucos(textos, p):
    cano = _Cano()
    with zipfile.ZipFile(cano, "w", zipfile.ZIP_DEFLATED) as z:
        for nome, v in textos.items():
            z.writestr(nome, v if isinstance(v, bytes) else json.dumps(v, ensure_ascii=False, indent=1))
            yield cano.esvaziar()
        for rel in p.brutos():                           # cada envio como chegou: nenhuma medida fica de fora
            info = zipfile.ZipInfo("envios/" + rel.removeprefix("brutos/"))
            with p.cofre.leitor(p.pasta / rel, rel) as de, z.open(info, "w", force_zip64=True) as para:
                while b := de.read(MB):
                    para.write(b)
                    yield cano.esvaziar()
    yield cano.esvaziar()


class Ritmo:
    """Teto de tentativas por janela, em memória (um processo só). Estourou: 429."""

    def __init__(self):
        self._t, self._trava = defaultdict(deque), threading.Lock()

    def contar(self, chave, teto, janela):
        t = time.monotonic()
        with self._trava:
            if len(self._t) > 20000:
                self._t.clear()
            fila = self._t[chave]
            while fila and t - fila[0] > janela:
                fila.popleft()
            if len(fila) >= teto:
                raise Recusa(429, "muitas tentativas; espere alguns minutos")
            fila.append(t)


def criar(config, http=None, mandar=correio.mandar_codigo, mandar_convite=correio.mandar_convite):
    app = FastAPI(title="Zay Health", docs_url=None, redoc_url=None, openapi_url=None)
    contas = Contas(config.dados / "contas.db", Chaveiro.ler(config.chaves))
    pessoas = Pessoas(config.dados / "pessoas", contas, int(config.limite_gb * 1024 * MB))
    logins = provedores(config, http)
    ritmo = Ritmo()
    http_ia = http or ia.httpx.Client(follow_redirects=False, trust_env=False)
    contas.preparar(config.cadastro == "aberto", config.convidados, config.dono)
    pessoas.iniciar()
    app.state.contas, app.state.pessoas = contas, pessoas
    host = config.endereco.split("://", 1)[1]

    # Os agentes (zay/agentes.py, igual em todos os apps Zay): moram no diario.db de cada pessoa, que é cifrado, e falam com a IA
    # só por zay/ia.py. O que eles leem é o que zay/agentes_app.py deixa: só números, e um a um só para quem aceitou o termo que
    # fala disso. A agenda liga em `servir`, nunca aqui.
    def _ia_do_agente(p, system, usuario):
        if not agentes_app.sistema_permitido(system, agentes.REGRAS.format(app=agentes_app.NOME)):
            raise ia.ErroIA("aqui, o que você escreve não vai para a IA")
        return ia.agente(http_ia, p, system, usuario)
    motor = app.state.agentes = agentes.Motor(agentes_app, agentes.Ambiente(
        banco=diario.abrir, ia=ia.estado, completar=_ia_do_agente, ativa=contas.ativa, pessoa=pessoas.de, ids=contas.ids,
        anotar=lambda p, evento: contas.anotar(evento, p.id), erros_ia=(ia.ErroIA,)))
    # Os avisos no aparelho (zay/avisos.py, igual em todos os apps Zay): aparelho, preferências e histórico moram no diario.db da
    # pessoa, que é cifrado; a chave que assina mora no banco de contas. Nada sai até a pessoa ligar um aparelho, e o que sai é só
    # a frase fixa de zay/avisos_app.py: nenhum número, medida ou nome. A agenda liga em `servir`, nunca aqui.
    avisar = app.state.avisos = avisos.Motor(avisos_app, avisos.Ambiente(
        banco=diario.abrir, segredo=contas.guardado, ativa=contas.ativa, pessoa=pessoas.de, ids=contas.ids,
        sessoes=contas.sessoes_vivas, servicos={"agentes": motor}))

    # ------------------------------------------------------------ a portaria ---

    @app.middleware("http")
    async def portaria(request: Request, seguir):
        caminho = request.url.path
        if (request.headers.get("host") or "").lower() != host:
            r = JSONResponse({"erro": "abra pelo endereço do Zay Health"}, 421)
        elif request.method not in ("GET", "HEAD", "POST", "PUT", "DELETE") or (request.method in ("PUT", "DELETE") and not caminho.startswith("/api/agentes/")):
            r = JSONResponse({"erro": "método não usado aqui"}, 405)
        elif request.method not in ("GET", "HEAD") and caminho != "/hae" and not caminho.startswith(("/api/central/", "/api/hub/")) and not _do_site(request):
            r = JSONResponse({"erro": "pedido vindo de outro site"}, 403)
        else:
            r = await seguir(request)
        r.headers["Content-Security-Policy"] = CSP
        r.headers["X-Content-Type-Options"] = "nosniff"
        r.headers["Referrer-Policy"] = "no-referrer"
        r.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        r.headers["Cross-Origin-Resource-Policy"] = "same-origin"
        r.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if not config.local:
            r.headers["Strict-Transport-Security"] = "max-age=31536000"
        if caminho[1:] in NA_RAIZ:
            r.headers["Cache-Control"] = "no-cache"       # o navegador confere a cada abertura se o sw.js mudou
        elif not caminho.startswith("/assets/"):
            r.headers["Cache-Control"] = "no-store"
        return r

    def _do_site(request):
        if request.url.path == "/entrar/apple/volta":
            return request.headers.get("origin") == "https://appleid.apple.com"
        return request.headers.get("origin") == config.endereco and request.headers.get("x-zay-painel") == "1"

    @app.exception_handler(Recusa)
    async def _recusa(request, e):
        if request.url.path.startswith("/entrar/"):      # aqui quem navega é a pessoa: aviso na tela, não JSON
            motivo = "tentativas" if e.codigo == 429 else e.corpo.get("motivo") or "falhou"
            return _volta_com(motivo, "conta" if motivo == "entre-de-novo" else "entrar")
        return JSONResponse(e.corpo, e.codigo)

    @app.exception_handler(ErroCofre)
    async def _cofre(_, e):
        print(f"cofre: {e}", flush=True)
        return JSONResponse({"erro": "não consegui abrir os seus dados"}, 500)

    @app.exception_handler(SemEspaco)
    async def _cheio(_, e):
        return JSONResponse({"erro": str(e)}, 507)

    @app.exception_handler(Exception)
    async def _geral(_, e):
        onde = traceback.extract_tb(e.__traceback__)[-1]     # o lugar ajuda a consertar; a mensagem pode ter dado pessoal
        print(f"erro: {type(e).__name__} em {Path(onde.filename).name}:{onde.lineno}", flush=True)
        return JSONResponse({"erro": "algo falhou no servidor"}, 500)

    def _ip(request):
        return request.client.host if request.client else "?"

    async def _corpo(request, teto):
        dados = bytearray()
        async for p in request.stream():
            dados += p
            if len(dados) > teto:
                raise Recusa(413, "envio grande demais")
        return bytes(dados)

    async def _json(request, teto=MAX_CORPO):
        try:
            d = json.loads(await _corpo(request, teto) or b"{}")
        except ValueError:
            raise Recusa(400, "JSON inválido") from None
        if not isinstance(d, dict):
            raise Recusa(400, "JSON inválido")
        return d

    def _sessao(request, estado="ativa"):
        s = contas.sessao(request.cookies.get(COOKIE))
        if not s:
            raise Recusa(401, "entre na sua conta", motivo="sem-sessao")
        # a aba diz de quem ela é: se outra pessoa entrou neste navegador, a velha não lê nem grava na conta nova
        de_quem = request.headers.get("x-zay-conta")
        if de_quem and de_quem != _etiqueta(s["pessoa_id"]):
            raise Recusa(409, "outra conta entrou neste navegador", motivo="outra-conta")
        if estado and s["estado"] != estado:
            raise Recusa(403, "termine o cadastro", motivo="sem-cadastro")
        return s

    def _recente(request, estado="ativa"):
        s = _sessao(request, estado)
        if not s["recente"]:
            raise Recusa(403, "por segurança, saia e entre de novo antes disto", motivo="entre-de-novo")
        return s

    def _administra(request, recente=False):
        s = (_recente if recente else _sessao)(request)
        if not s["dono"]:
            raise Recusa(403, "só quem administra o servidor abre isto")
        return s

    def _email(d):
        try:
            return normalizar_email(d.get("email"))
        except ValueError as e:
            raise Recusa(400, str(e)) from None

    def _cadastro(d):
        """(nome, perfil) conferidos: os mesmos no primeiro uso e em Sobre mim."""
        nome = re.sub(r"[\x00-\x1f\x7f]", "", str(d.get("nome") or "")).strip()
        if not 1 <= len(nome) <= 60:
            raise Recusa(400, "preencha o seu nome, em até 60 letras")
        try:                                             # o mesmo validador da Idade biológica (18 anos ou mais)
            return nome, diario.validar_perfil({k: d.get(k) for k in ("nascimento", "sexo", "alturaCm")})
        except ValueError as e:
            raise Recusa(400, str(e)) from None

    def _leu_o_termo(d):
        """A página manda a versão do texto que ela MOSTROU, e não a que o servidor informa em /api/sessao: uma página aberta antes de
        uma atualização aceitaria, só pelo nome, um termo que a pessoa não leu. (O campo já se chamou `aceite`: página antiga é recusada.)"""
        if d.get("termoLido") != TERMO:
            raise Recusa(400, "o termo mudou depois que esta página abriu: recarregue a página, ou feche e abra o app, e leia de novo")

    def _dona(request):
        return pessoas.de(_sessao(request)["pessoa_id"])

    # -------------------------------------------------------------- cookies ---

    def _por_cookie(r, nome, valor, segundos, samesite="lax"):
        r.set_cookie(nome, valor, max_age=segundos, path="/", secure=True, httponly=True, samesite=samesite)

    def _tirar_cookie(r, nome):
        r.delete_cookie(nome, path="/", secure=True, httponly=True)

    def _onde(request):
        ua = request.headers.get("user-agent") or ""
        aparelho = next((n for t, n in (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android"), ("Windows", "Windows"),
                                        ("Macintosh", "Mac"), ("Linux", "Linux")) if t in ua), "aparelho desconhecido")
        return f"{'aplicativo' if 'ZayHealthApp/' in ua else 'site'} · {aparelho}"

    def _entrar(request, r, pessoa_id):
        """Sessão nova a cada login (a antiga deste navegador cai): não há o que fixar."""
        antiga = contas.sessao(request.cookies.get(COOKIE))
        if antiga:
            contas.fechar_sessao(antiga["pessoa_id"], antiga["id"])
        _por_cookie(r, COOKIE, contas.abrir_sessao(pessoa_id, _onde(request)), 180 * 86400)
        return r

    # ---------------------------------------------------------------- entrar ---

    @app.get("/api/sessao")
    def sessao(request: Request):
        s = contas.sessao(request.cookies.get(COOKIE))
        return {"versao": VERSAO, "termo": TERMO,
                "logins": {"google": "google" in logins, "apple": "apple" in logins, "email": config.email()},
                "pessoa": s and {"etiqueta": _etiqueta(s["pessoa_id"]), "nome": s["nome"], "email": s["email"], "estado": s["estado"],
                                 "dono": bool(s["dono"]), "termo": s["aceite_versao"]}}

    @app.get("/entrar/{provedor}")
    def comecar(request: Request, provedor: str, porta: int = 0, desafio: str = "", estado: str = "", vincular: int = 0):
        p = logins.get(provedor)
        if not p:
            return _volta_com("indisponivel")
        ritmo.contar(("login", _ip(request)), 30, 600)
        dados = {"provedor": provedor}
        if porta:                                        # o aplicativo do PC abriu este navegador (RFC 8252)
            if not (1024 <= porta <= 65535 and _RE_DESAFIO.match(desafio) and _RE_ESTADO.match(estado)):
                return _volta_com("falhou")
            dados["app"] = {"porta": porta, "desafio": desafio, "estado": estado}
        elif vincular:
            if request.headers.get("sec-fetch-site", "same-origin") != "same-origin":
                return _volta_com("falhou")              # um link de outro site não começa a ligar conta
            dados["vincular"] = _recente(request)["pessoa_id"]
        dados["nonce"], dados["verificador"] = p.comecar()
        fid, navegador = contas.abrir_fluxo("oidc", dados)
        r = RedirectResponse(p.url(fid, dados["nonce"], dados["verificador"]), 303)
        # a volta da Apple é um POST vindo de outro site: cookie Lax não viria junto
        _por_cookie(r, COOKIE_FLUXO, navegador, 600, "none" if provedor == "apple" else "lax")
        return r

    def _volta_com(motivo, tela="entrar"):
        r = RedirectResponse(f"/#/{tela}?aviso={motivo}", 303)
        _tirar_cookie(r, COOKIE_FLUXO)
        return r

    def _para_o_app(do_app, **q):
        r = RedirectResponse(f"http://127.0.0.1:{do_app['porta']}/volta?{urlencode(dict(q, estado=do_app['estado']))}", 303)
        _tirar_cookie(r, COOKIE_FLUXO)
        return r

    def _terminar(request, provedor, codigo, state, erro):
        p = logins.get(provedor)
        dados = contas.usar_fluxo("oidc", state, request.cookies.get(COOKIE_FLUXO))
        if not p or not dados or dados["provedor"] != provedor:
            return _volta_com("expirou")
        do_app = dados.get("app")

        def falhar(motivo):
            return _para_o_app(do_app, erro=motivo) if do_app else _volta_com(motivo)
        if erro or not codigo:
            return falhar("cancelado")
        try:
            quem = p.concluir(codigo, dados["nonce"], dados["verificador"])
        except ErroLogin as e:
            print(f"login recusado: {e}", flush=True)
            return falhar("falhou")
        alvo = dados.get("vincular")
        if alvo:                                         # a sessão que pediu ainda é a deste navegador?
            s = contas.sessao(request.cookies.get(COOKIE))
            if not s or s["pessoa_id"] != alvo:
                return _volta_com("expirou")
        pid, motivo = contas.entrar_por_provedor(provedor, quem["sub"], quem["email"], quem["dono"], alvo)
        if not pid:
            return falhar(motivo)
        if do_app:
            return _para_o_app(do_app, codigo=contas.abrir_codigo_app(pid, do_app["desafio"]))
        r = RedirectResponse("/#/conta" if alvo else "/", 303)
        if not alvo:
            _entrar(request, r, pid)
        _tirar_cookie(r, COOKIE_FLUXO)
        return r

    @app.get("/entrar/google/volta")
    def volta_google(request: Request, code: str = "", state: str = "", error: str = ""):
        return _terminar(request, "google", code, state, error)

    @app.post("/entrar/apple/volta")
    async def volta_apple(request: Request):
        f = {k: v[0] for k, v in parse_qs((await _corpo(request, 64 * 1024)).decode("utf-8", "replace")).items()}
        return await run_in_threadpool(_terminar, request, "apple", f.get("code", ""), f.get("state", ""), f.get("error", ""))

    def _mandar(para, codigo):                           # fora do pedido: o tempo não conta se a conta existe
        try:
            mandar(config, para, codigo)
        except correio.ErroCorreio as e:
            print(f"e-mail não saiu: {e}", flush=True)

    @app.post("/api/entrar/email")
    async def pedir_codigo(request: Request):
        d = await _json(request)
        if not config.email():
            raise Recusa(404, "entrar por e-mail não está ligado")
        email = _email(d)
        ritmo.contar(("codigo-ip", _ip(request)), 15, 3600)
        # por par: senão bastaria pedir códigos com o e-mail de alguém para ela não conseguir entrar
        ritmo.contar(("codigo", email, _ip(request)), 4, 900)
        ritmo.contar(("codigo", email), 40, 3600)

        def abrir():
            codigo, navegador = contas.abrir_codigo_email(email)
            # quem não pode criar conta recebe a MESMA resposta na tela, e nenhum e-mail
            if contas.id_do_email(email) or contas.pode_criar(email):
                threading.Thread(target=_mandar, args=(email, codigo), daemon=True).start()
            return navegador

        r = JSONResponse({"ok": True})
        _por_cookie(r, COOKIE_FLUXO, await run_in_threadpool(abrir), 600)
        return r

    @app.post("/api/entrar/codigo")
    async def conferir_codigo(request: Request):
        d = await _json(request)
        ritmo.contar(("confere", _ip(request)), 40, 3600)

        def conferir():
            email = contas.conferir_codigo_email(request.cookies.get(COOKIE_FLUXO), d.get("codigo"))
            if not email:
                print("código de entrada recusado", flush=True)
                raise Recusa(400, "código errado ou vencido")
            pid, motivo = contas.entrar_por_email(email)
            if not pid:
                raise Recusa(403, "quem administra o servidor suspendeu o seu acesso" if motivo == "sem-acesso" else "este e-mail não tem convite")
            r = _entrar(request, JSONResponse({"ok": True}), pid)
            _tirar_cookie(r, COOKIE_FLUXO)
            return r
        return await run_in_threadpool(conferir)

    @app.post("/api/entrar/app")
    async def trocar_codigo_app(request: Request):
        d = await _json(request)
        ritmo.contar(("app", _ip(request)), 40, 3600)

        def trocar():
            v = d.get("verificador")
            pid = contas.usar_codigo_app(d.get("codigo"), desafio_de(v)) if isinstance(v, str) and 43 <= len(v) <= 128 else None
            if not pid:
                raise Recusa(400, "o login expirou; tente de novo")
            return _entrar(request, JSONResponse({"ok": True}), pid)
        return await run_in_threadpool(trocar)

    @app.post("/api/sair")
    def sair(request: Request):
        s = contas.sessao(request.cookies.get(COOKIE))
        if s:
            contas.fechar_sessao(s["pessoa_id"], s["id"])
        r = JSONResponse({"ok": True}, headers={"Clear-Site-Data": '"cache", "storage"'})
        _tirar_cookie(r, COOKIE)
        return r

    # ------------------------------------------------------------- cadastro ---

    @app.post("/api/cadastro")
    async def cadastro(request: Request):
        d = await _json(request)

        def gravar():
            s = _sessao(request, "nova")
            nome, perfil = _cadastro(d)
            _leu_o_termo(d)
            diario.agir(pessoas.de(s["pessoa_id"]), "perfil", perfil)
            contas.ativar(s["pessoa_id"], nome, TERMO)
            return {"ok": True}
        return await run_in_threadpool(gravar)

    @app.post("/api/conta/termo")
    async def aceitar_termo(request: Request):
        """O termo mudou depois do cadastro. Quem não aceita segue usando o app: só o que o termo novo libera fica de fora."""
        d = await _json(request)

        def gravar():
            s = _sessao(request)
            _leu_o_termo(d)
            contas.aceitar(s["pessoa_id"], TERMO)
            return {"ok": True, "termo": TERMO}
        return await run_in_threadpool(gravar)

    # ---------------------------------------------------------------- conta ---

    @app.get("/api/conta")
    def conta(request: Request):
        s = _sessao(request)
        pid = s["pessoa_id"]
        return {"pessoa": {k: v for k, v in contas.pessoa(pid).items() if k != "id"}, "recente": s["recente"],
                "logins": contas.identidades(pid), "aparelhos": contas.aparelhos(pid), "acessos": contas.acessos(pid), "hub": contas.hub(pid),
                "sessoes": [dict(x, esta=x["id"] == s["id"]) for x in contas.sessoes(pid)]}

    @app.post("/api/conta/perfil")
    async def perfil(request: Request):
        d = await _json(request)

        def gravar():
            pid = _sessao(request)["pessoa_id"]
            nome, dados = _cadastro(d)
            diario.agir(pessoas.de(pid), "perfil", dados)
            contas.renomear(pid, nome)
            return {"ok": True}
        return await run_in_threadpool(gravar)

    @app.post("/api/conta/email")
    async def pedir_troca_de_email(request: Request):
        """O e-mail é a chave da porta: trocar pede login recente E prova de que o novo é da pessoa."""
        d = await _json(request)

        def abrir():
            s = _recente(request)
            if not config.email():
                raise Recusa(404, "este servidor não manda código por e-mail")
            novo = _email(d)
            if novo == s["email"]:
                raise Recusa(400, "este já é o e-mail da sua conta")
            ritmo.contar(("troca", s["pessoa_id"]), 5, 3600)
            codigo, navegador = contas.abrir_codigo_email(novo, s["pessoa_id"])
            threading.Thread(target=_mandar, args=(novo, codigo), daemon=True).start()
            return navegador
        r = JSONResponse({"ok": True})
        _por_cookie(r, COOKIE_FLUXO, await run_in_threadpool(abrir), 600)
        return r

    @app.post("/api/conta/email/confirmar")
    async def trocar_email(request: Request):
        d = await _json(request)

        def trocar():
            pid = _sessao(request)["pessoa_id"]
            ritmo.contar(("confere", _ip(request)), 40, 3600)
            novo = contas.conferir_codigo_email(request.cookies.get(COOKIE_FLUXO), d.get("codigo"), pid)
            if not novo:
                raise Recusa(400, "código errado ou vencido")
            if not contas.trocar_email(pid, novo):       # só quem provou que o e-mail é seu fica sabendo
                raise Recusa(409, "já existe outra conta com esse e-mail")
            r = JSONResponse({"email": novo})
            _tirar_cookie(r, COOKIE_FLUXO)
            return r
        return await run_in_threadpool(trocar)

    @app.post("/api/sessoes/encerrar")
    async def encerrar_sessao(request: Request):
        d = await _json(request)

        def fechar():
            s = _sessao(request, None)
            if d.get("todas"):
                contas.fechar_as_outras(s["pessoa_id"], s["id"])
            else:
                contas.fechar_sessao(s["pessoa_id"], str(d.get("id") or ""))
            return {"ok": True}
        return await run_in_threadpool(fechar)

    @app.post("/api/aparelhos/criar")
    async def criar_aparelho(request: Request):
        d = await _json(request)

        def fazer():
            s = _sessao(request)
            if len(contas.aparelhos(s["pessoa_id"])) >= 10:
                raise Recusa(409, "dez aparelhos é o limite: desvincule um antes")
            nome = re.sub(r"[\x00-\x1f\x7f]", "", str(d.get("nome") or "")).strip()[:40] or "iPhone"
            token, url = contas.criar_aparelho(s["pessoa_id"], nome), f"{config.endereco}/hae"
            return {"url": url, "token": token, "automacoes": [
                {"titulo": t, "descricao": desc, "recomendada": rec, "link": vinculo.link_automacao(url, token, t, par)}
                for t, desc, rec, par in vinculo.AUTOMACOES]}
        return await run_in_threadpool(fazer)

    @app.post("/api/aparelhos/revogar")
    async def revogar(request: Request):
        d = await _json(request)
        await run_in_threadpool(lambda: contas.revogar_aparelho(_sessao(request)["pessoa_id"], str(d.get("id") or "")))
        return {"ok": True}

    @app.get("/api/conta/exportar")
    def exportar(request: Request):
        """Portabilidade: tudo o que temos da pessoa, legível, só para ela. Vai saindo enquanto é montado: os
        envios originais podem somar gigabytes."""
        s = _recente(request)
        p, pid = pessoas.de(s["pessoa_id"]), s["pessoa_id"]
        textos = {"saude.json": gzip.decompress(p.retrato()), "diario.json": diario.ler(p), "marcas.json": marcas.ler(p),
                  "preferencias.json": diario.ler_ajuste(p, "preferencias", {}), "agentes.json": motor.exportar(p),
                  "avisos.json": avisar.exportar(p),
                  "conta.json": {"conta": contas.pessoa(pid), "logins": contas.identidades(pid), "aparelhos": contas.aparelhos(pid),
                                 "sessoes": contas.sessoes(pid), "hub": contas.hub(pid), "acessos": contas.acessos(pid, 100000)}}
        contas.anotar("dados exportados", pid)
        return StreamingResponse(_zip_aos_poucos(textos, p), media_type="application/zip",
                        headers={"Content-Disposition": f'attachment; filename="zay-health-{date.today():%Y-%m-%d}.zip"'})

    @app.post("/api/conta/apagar")
    async def apagar(request: Request):
        d = await _json(request)

        def fazer():
            s = _recente(request, None)                  # quem não aceitou o termo também pode sair de vez
            if str(d.get("email") or "").strip().lower() != s["email"]:
                raise Recusa(400, "digite o seu e-mail para confirmar")
            contas.apagar(s["pessoa_id"])
            motor.esquecer(s["pessoa_id"])
            avisar.esquecer(s["pessoa_id"])
            pessoas.esquecer(s["pessoa_id"])
            r = JSONResponse({"ok": True})
            _tirar_cookie(r, COOKIE)
            return r
        return await run_in_threadpool(fazer)

    # -------------------------------------------------------- administração ---

    copia, trava_copia, no_ar_desde = {"andando": False, "erro": ""}, threading.Lock(), int(time.time())

    def _tamanho(a):
        try:
            return a.stat().st_size if a.is_file() else 0
        except OSError:                                  # sumiu entre listar e medir
            return 0

    def _backups():
        prontos = sorted((config.dados / "backups").glob("zay-health-*.tar"), key=lambda a: a.name, reverse=True)
        return [{"quando": int(a.stat().st_mtime), "mb": round(_tamanho(a) / MB), "inteiro": not a.stem.endswith("-incompleto")}
                for a in prontos if a.exists()]

    def _estado():
        disco = shutil.disk_usage(config.dados)
        return {"endereco": config.endereco, "aberto": contas.aberto, "pessoas": contas.todas(), "convites": contas.convites(),
                "servidor": {"versao": VERSAO, "desde": no_ar_desde, "naFila": pessoas.fila.qsize(),
                             "dadosMb": round(sum(_tamanho(a) for a in (config.dados / "pessoas").rglob("*")) / MB),
                             "livreGb": round(disco.free / 1024 ** 3, 1), "totalGb": round(disco.total / 1024 ** 3, 1)},
                "backups": _backups(), "backup": dict(copia)}

    @app.get("/api/admin")
    def administracao(request: Request):
        _administra(request)
        return {**_estado(), "central": contas.central()}

    @app.post("/api/admin/convidar")
    async def convidar(request: Request):
        d = await _json(request)

        def fazer():
            _administra(request)
            return _convidar(d)
        return await run_in_threadpool(fazer)

    def _convidar(d):
        email = _email(d)
        if contas.id_do_email(email):
            raise Recusa(409, "essa pessoa já tem conta")
        if d.get("vale") is False:
            contas.convidar(email, False)
            return {"ok": True}
        # o link dá acesso à máquina na rede: vai no e-mail e não fica guardado aqui
        link = str(d.get("tailscale") or "").strip()
        if link and not _RE_TAILSCALE.fullmatch(link):
            raise Recusa(400, "esse não parece um link de compartilhamento da Tailscale")
        ritmo.contar("convites", 30, 3600)               # quem roubar a chave da central não vira fonte de spam
        contas.convidar(email)
        if not config.email():
            return {"ok": True, "email": "desligado"}
        try:
            mandar_convite(config, email, contas.quem_administra(), link)
        except correio.ErroCorreio as e:                 # o convite vale mesmo assim: a tela oferece mandar de novo
            print(f"convite não saiu: {e}", flush=True)
            return {"ok": True, "email": "falhou"}
        return {"ok": True, "email": "enviado"}

    def _suspender(d):
        contas.suspender(_outra(d), d.get("sim") is not False)
        return {"ok": True}

    def _outra(d):
        pid = contas.outra_pessoa(_email(d))
        if not pid:
            raise Recusa(404, "não há outra conta com esse e-mail")
        return pid

    @app.post("/api/admin/suspender")
    async def suspender(request: Request):
        d = await _json(request)

        def fazer():
            _administra(request)
            return _suspender(d)
        return await run_in_threadpool(fazer)

    @app.post("/api/admin/apagar")
    async def apagar_outra(request: Request):
        d = await _json(request)

        def fazer():
            _administra(request, recente=True)
            if str(d.get("confirma") or "").strip().lower() != _email(d):
                raise Recusa(400, "digite o e-mail da pessoa para confirmar")
            pid = _outra(d)
            contas.apagar(pid, sem_volta=True)
            motor.esquecer(pid)
            avisar.esquecer(pid)
            pessoas.esquecer(pid)
            return {"ok": True}
        return await run_in_threadpool(fazer)

    def _copiar_agora():
        from .__main__ import backup
        erro = ""
        try:
            if not backup(config):
                erro = "Alguma conta não entrou inteira no backup. Rode zay-health conferir no servidor."
        except ErroConfig as e:                          # falta de espaço: a frase já diz o que fazer
            erro = str(e)
        except Exception as e:  # noqa: BLE001 — a tela precisa saber que não saiu, seja qual for a causa
            print(f"backup pela tela: {type(e).__name__}", flush=True)
            erro = "O backup não saiu. Veja zay-health registros no servidor."
        with trava_copia:
            copia.update(andando=False, erro=erro)

    @app.post("/api/admin/backup")
    def copiar(request: Request):
        _administra(request)
        return _copiar()

    def _copiar():
        with trava_copia:
            if not copia["andando"]:
                copia.update(andando=True, erro="")
                threading.Thread(target=_copiar_agora, name="backup", daemon=True).start()
        return {"ok": True}

    # -------------------------------------------------------- site central ---
    # O mesmo contrato em todos os apps Zay (docs/molde.md). Sem cookie, então sem risco de outro site se passar pela pessoa.
    # Apagar conta não passa por aqui: continua pedindo login recente dentro do app.

    @app.post("/api/admin/central")
    async def vincular_central(request: Request):
        d = await _json(request)

        def fazer():
            s = _administra(request, recente=True)
            if d.get("vale") is False:
                contas.tirar_central(s["pessoa_id"])
                return {"ok": True}
            return {"chave": contas.criar_central(s["pessoa_id"])}
        return await run_in_threadpool(fazer)

    def _central(request):
        if not contas.e_a_central(request.headers.get("x-zay-central")):
            ritmo.contar(("central", _ip(request)), 20, 600)
            raise Recusa(401, "chave do site central recusada")

    @app.get("/api/central")
    def ver_central(request: Request):
        _central(request)
        return {"contrato": 1, "app": "health", "nome": "Zay Health", **_estado()}

    @app.post("/api/central/{acao}")
    async def agir_central(acao: str, request: Request):
        d = await _json(request)

        def fazer():
            _central(request)
            if acao == "convidar":
                return _convidar(d)
            if acao == "suspender":
                return _suspender(d)
            if acao == "backup":
                return _copiar()
            raise Recusa(404, "ação desconhecida")
        return await run_in_threadpool(fazer)

    # ------------------------------------------------------------- Zay Hub ---
    # Outra chave, que não administra nada: é de UMA pessoa e alcança só a água dela (zay/hub.py). Sem cookie, como a central.

    @app.post("/api/conta/hub")
    async def ligar_hub(request: Request):
        d = await _json(request)

        def fazer():
            if d.get("vale") is False:                       # retirar não pede login recente: cortar acesso é sempre fácil
                contas.tirar_hub(_sessao(request)["pessoa_id"])
                return {"ok": True}
            return {"chave": contas.criar_hub(_recente(request)["pessoa_id"])}
        return await run_in_threadpool(fazer)

    def _do_hub(request):
        pid = contas.dono_do_hub(request.headers.get("x-zay-hub"))
        if not pid:
            ritmo.contar(("hub", _ip(request)), 20, 600)
            raise Recusa(401, "chave do Hub recusada")
        return pessoas.de(pid)

    @app.get("/api/hub")
    def ver_hub(request: Request):
        _do_hub(request)
        return {"contrato": 1, "app": "health", "nome": "Zay Health", "versao": VERSAO}

    @app.get("/api/hub/agua")
    def agua_do_hub(request: Request, dia: str = ""):
        p = _do_hub(request)
        try:
            return hub.agua(p, dia)
        except ValueError as e:
            raise Recusa(400, str(e)) from None

    def _pelo_hub(fazer):
        async def rota(request: Request):
            p = await run_in_threadpool(_do_hub, request)    # a chave antes do corpo
            d = await _json(request, 16 * 1024)
            try:
                return await run_in_threadpool(fazer, p, d)
            except hub.NaoAchei:
                raise Recusa(404, "não achei esse lançamento de água: ele já saiu, ou foi apagado no app") from None
            except ValueError as e:
                raise Recusa(400, str(e)) from None
        return rota
    app.post("/api/hub/agua")(_pelo_hub(hub.beber))
    app.post("/api/hub/agua/remover")(_pelo_hub(hub.remover))

    # ---------------------------------------------------------------- dados ---

    @app.get("/api/vivo")
    def vivo():
        return {"vivo": True}

    @app.get("/api/retrato")
    def retrato(request: Request):
        return Response(_dona(request).retrato(), media_type="application/json", headers={"Content-Encoding": "gzip"})

    @app.get("/api/marca")
    def marca(request: Request):
        return {**_dona(request).marca(), "versao": VERSAO}      # a página aberta antes de uma atualização se descobre velha

    @app.get("/api/resumo")
    def resumo(request: Request):
        return _dona(request).resumo()

    @app.get("/api/diario")
    def ler_diario(request: Request):
        return diario.ler(_dona(request))

    @app.get("/api/marcas")
    def ler_marcas(request: Request):
        return marcas.ler(_dona(request))

    @app.get("/api/preferencias")
    def ler_preferencias(request: Request):
        return diario.ler_ajuste(_dona(request), "preferencias", {})

    def _gravacao(fazer):
        async def rota(request: Request):
            d = await _json(request)
            try:
                return await run_in_threadpool(lambda: fazer(_dona(request), d))
            except ValueError as e:
                raise Recusa(400, str(e)) from None
        return rota

    def _preferencias(p, mudanca):
        with p.trava:                                    # junta: a outra tela pode ter trocado outra preferência
            return _juntar_preferencias(p, {**diario.ler_ajuste(p, "preferencias", {}), **mudanca})

    def _juntar_preferencias(p, d):
        if len(d) > 40 or any(len(k) > 40 or not isinstance(v, (str, int, float, bool, type(None))) or len(str(v)) > 200 for k, v in d.items()):
            raise ValueError("preferência inválida")
        diario.gravar_ajuste(p, "preferencias", d)
        return d
    app.post("/api/diario")(_gravacao(lambda p, d: diario.agir(p, d.get("acao"), d.get("dados"))))
    app.post("/api/marcas")(_gravacao(marcas.gravar))
    app.post("/api/preferencias")(_gravacao(_preferencias))

    # ------------------------------------------------------------------ IA ---

    @app.get("/api/ia")
    def ler_ia(request: Request):
        return ia.estado(_dona(request))

    @app.post("/api/ia/{acao}")
    async def usar_ia(acao: str, request: Request):
        d = await _json(request)

        def fazer():
            p = _dona(request)
            if acao in ("alerta", "diario", "testar"):
                ritmo.contar(("ia", p.id), 40, 3600)         # a chave é da pessoa, a conta também: um laço na tela sairia caro
                return ia.testar(http_ia, p) if acao == "testar" else ia.explicar(http_ia, p, acao, d.get("resumo"))
            antes, depois = ia.estado(p)["ligada"], ia.mudar(p, acao, d)
            if antes != depois["ligada"]:
                contas.anotar("IA ligada" if depois["ligada"] else "IA desligada", p.id, depois["provedorRotulo"] or "")
            return depois
        try:
            return await run_in_threadpool(fazer)
        except ia.ErroIA as e:
            raise Recusa(409, str(e)) from None
        except ValueError as e:
            raise Recusa(400, str(e)) from None

    # -------------------------------------------------------------- agentes ---
    # As rotas são as do contrato comum, montadas pelo motor, e todas partem de `_dona`. Do Health NÃO sai resultado de agente
    # para o Hub: `do_hub` não é passado, então /api/hub/agentes não existe. Todo corpo passa antes por `agentes_app.porta`.

    @app.get("/api/agentes/porta")
    def porta_dos_agentes(request: Request):
        _dona(request)
        return {"textoLivre": agentes_app.TEXTO_DA_PESSOA_NA_IA}

    async def _json_dos_agentes(request):
        d = await _json(request)
        try:
            return agentes_app.porta(request.method, request.url.path, d)
        except agentes_app.Fechado as e:
            raise Recusa(409, str(e), motivo="texto-fechado") from None

    def _limitar(p, nome, teto, segundos):
        ritmo.contar((nome, p.id), teto, segundos)
    agentes.montar_rotas(app, motor, dona=_dona, ler_json=_json_dos_agentes, recusa=Recusa, limitar=_limitar, conversa=True)

    # --------------------------------------------------------------- avisos ---
    # As rotas são as do motor comum (docs/iphone.md). A pessoa, a sessão que liga o aparelho e o nome dele saem da sessão
    # conferida, nunca do pedido: uma conta não alcança o aparelho da outra.

    def _quem(request):
        s = _sessao(request)
        return pessoas.de(s["pessoa_id"]), s["id"], _onde(request)
    avisos.montar_rotas(app, avisar, quem=_quem, ler_json=_json, recusa=Recusa, limitar=_limitar)

    @app.post("/api/importar")
    async def importar(request: Request):
        """O export.zip do app Saúde. Vai do corpo direto para o disco, já cifrado."""
        p = await run_in_threadpool(_dona, request)
        ritmo.contar(("importar", p.id), 10, 3600)
        fluxo, total = request.stream().__aiter__(), 0

        async def proximo():
            try:
                return await fluxo.__anext__()
            except StopAsyncIteration:
                return None

        def pedacos():
            nonlocal total
            while (b := anyio.from_thread.run(proximo)) is not None:
                total += len(b)
                if total > MAX_EXPORT:
                    raise Recusa(413, "export grande demais")
                yield b
        try:
            rid = await run_in_threadpool(lambda: p.guardar_export(pedacos()))
        except ValueError as e:
            raise Recusa(400, str(e)) from None
        if rid is None:
            return {"ok": True, "duplicado": True}
        pessoas.fila.put((p.id, rid))
        return {"ok": True, "recebimento": rid}

    # --------------------------------------------------------------- iPhone ---

    @app.get("/hae")
    def hae_teste():
        return {"ok": True, "msg": "receptor no ar; as automações mandam por POST com o token"}

    @app.post("/hae")
    async def hae(request: Request):
        ip = _ip(request)
        pid = await run_in_threadpool(contas.dono_do_token, request.headers.get("x-zay-token"))
        if not pid:
            ritmo.contar(("token", ip), 20, 600)
            raise Recusa(401, "token ausente, errado ou desvinculado")
        corpo = await _corpo(request, MAX_ENVIO)
        if (request.headers.get("content-encoding") or "").lower() == "gzip":
            try:
                corpo = await run_in_threadpool(abrir_gzip, corpo, MAX_ENVIO)
            except OverflowError:
                raise Recusa(413, "envio grande demais") from None
            except Exception:  # noqa: BLE001 — zlib.error, ValueError
                raise Recusa(400, "gzip inválido") from None
        cab = {k: request.headers[k][:200] for k in _CABECALHOS_UTEIS if k in request.headers}
        codigo, r, rid = await run_in_threadpool(lambda: pessoas.de(pid).receber(corpo, cab))
        if rid:
            pessoas.fila.put((pid, rid))
        return JSONResponse(r, codigo)

    # ----------------------------------------------------------------- site ---

    @app.get("/assets/{nome}")
    def asset(nome: str):
        arq = config.site / "assets" / nome
        if not _RE_ASSET.match(nome) or not arq.is_file():
            raise Recusa(404, "não encontrado")
        return FileResponse(arq, headers={"Cache-Control": "public, max-age=31536000, immutable"})

    def _da_raiz(nome, tipo):
        def entregar():
            arq = config.site / nome
            if not arq.is_file():
                raise Recusa(404, "não encontrado")
            return FileResponse(arq, media_type=tipo)
        return entregar

    for nome, tipo in NA_RAIZ.items():
        app.get("/" + nome)(_da_raiz(nome, tipo))

    @app.get("/")
    def pagina():
        arq = config.site / "index.html"
        return FileResponse(arq) if arq.is_file() else HTMLResponse("falta o site: npm run build em web/", 503)

    return app

