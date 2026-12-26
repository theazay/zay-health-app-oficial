"""Entrar: o caminho certo e os jeitos conhecidos de roubar uma conta."""
import time
from urllib.parse import parse_qs, urlsplit

import jwt
from conftest import BASE, CAB
from cryptography.hazmat.primitives.asymmetric import rsa

from zay import contas as mod_contas
from zay.identidades import desafio_de
from zay.web import TERMO

VERIFICADOR = "v" * 50


def aviso(r):
    assert r.status_code == 303
    return r.headers["location"].partition("aviso=")[2]


def test_primeiro_uso_exige_cadastro(mundo):
    n = mundo.por_email("ana@exemplo.com", cadastrar=False)
    assert n.get("/api/sessao").json()["pessoa"]["estado"] == "nova"
    r = n.get("/api/retrato")
    assert (r.status_code, r.json()["motivo"]) == (403, "sem-cadastro")
    for ruim in ({"termoLido": "nao"}, {"termoLido": True}, {"termoLido": None, "aceite": TERMO}, {"nome": " "}, {"nascimento": "2020-01-01"}, {"sexo": "x"}):
        assert n.post("/api/cadastro", headers=CAB, json={"nome": "Ana", "nascimento": "1990-05-10", "sexo": "F", "alturaCm": 170,
                                                          "termoLido": TERMO, **ruim}).status_code == 400, ruim
    mundo.cadastrar(n)
    assert n.get("/api/retrato").status_code == 200
    assert n.get("/api/diario").json()["perfil"]["nascimento"] == "1990-05-10"


def test_sem_sessao_nada_abre(mundo):
    n = mundo.navegador()
    for rota in ("/api/retrato", "/api/marca", "/api/resumo", "/api/diario", "/api/marcas", "/api/preferencias", "/api/conta", "/api/conta/exportar"):
        assert n.get(rota).status_code == 401, rota
    for rota in ("/api/diario", "/api/marcas", "/api/preferencias", "/api/importar", "/api/aparelhos/criar", "/api/aparelhos/revogar",
                 "/api/sessoes/encerrar", "/api/conta/apagar", "/api/cadastro"):
        assert n.post(rota, json={}, headers=CAB).status_code == 401, rota


def test_cookie_e_cabecalhos(mundo):
    n = mundo.navegador()
    c = mundo.pedir_codigo(n, "ana@exemplo.com")
    r = n.post("/api/entrar/codigo", json={"codigo": c}, headers=CAB)
    cookie = next(v for v in r.headers.get_list("set-cookie") if v.startswith("__Host-zh="))
    for parte in ("HttpOnly", "Secure", "SameSite=lax", "Path=/"):
        assert parte in cookie
    assert "Domain" not in cookie
    h = n.get("/").headers
    assert "frame-ancestors 'none'" in h["content-security-policy"] and "script-src 'self'" in h["content-security-policy"]
    assert h["strict-transport-security"] and h["cache-control"] == "no-store"


# ------------------------------------------------------------------ e-mail ---

def test_codigo_queima_em_cinco_erros_e_vale_uma_vez(mundo):
    n = mundo.navegador()
    certo = mundo.pedir_codigo(n, "ana@exemplo.com")
    errado = f"{(int(certo) + 1) % 10**6:06d}"
    for _ in range(5):
        assert n.post("/api/entrar/codigo", json={"codigo": errado}, headers=CAB).status_code == 400
    assert n.post("/api/entrar/codigo", json={"codigo": certo}, headers=CAB).status_code == 400
    n = mundo.navegador()
    certo = mundo.pedir_codigo(n, "ana@exemplo.com")
    fluxo = n.cookies["__Host-zh-fluxo"]
    assert n.post("/api/entrar/codigo", json={"codigo": certo}, headers=CAB).status_code == 200
    n2 = mundo.navegador()
    n2.cookies.set("__Host-zh-fluxo", fluxo)
    assert n2.post("/api/entrar/codigo", json={"codigo": certo}, headers=CAB).status_code == 400


def test_codigo_so_vale_no_navegador_que_pediu(mundo):
    vitima, ladrao = mundo.navegador(), mundo.navegador()
    codigo = mundo.pedir_codigo(vitima, "ana@exemplo.com")
    mundo.pedir_codigo(ladrao, "outro@exemplo.com")
    assert ladrao.post("/api/entrar/codigo", json={"codigo": codigo}, headers=CAB).status_code == 400
    assert vitima.post("/api/entrar/codigo", json={"codigo": codigo}, headers=CAB).status_code == 200


def test_teto_de_codigos_por_email(mundo):
    codigos = [mundo.navegador().post("/api/entrar/email", json={"email": "ana@exemplo.com"}, headers=CAB).status_code for _ in range(5)]
    assert codigos == [200] * 4 + [429]


def test_sem_convite_a_tela_nao_conta_e_nada_e_criado(outro_mundo):
    m = outro_mundo(cadastro="convidados", convidados=frozenset({"ana@exemplo.com"}))
    n = m.navegador()
    assert m.pedir_codigo(n, "intruso@exemplo.com") is None          # mesma resposta 200, nenhum e-mail
    assert aviso(m.por_google(n, email="intruso@gmail.com")) == "sem-convite"
    assert m.contas.ids() == []
    m.por_email("ana@exemplo.com")
    assert len(m.contas.ids()) == 1


# ------------------------------------------------------------------ Google ---

def test_google_entra_e_volta_para_a_mesma_conta(mundo):
    n = mundo.navegador()
    r = mundo.por_google(n)
    assert r.headers["location"] == "/"
    assert mundo.idp.trocas[-1]["code_verifier"] and mundo.idp.trocas[-1]["redirect_uri"] == BASE + "/entrar/google/volta"
    mundo.por_google(mundo.navegador(), email="mudou@gmail.com")     # o `sub` manda, não o e-mail
    assert len(mundo.contas.ids()) == 1


def test_state_de_outro_navegador_nao_entra(mundo):
    ladrao, vitima = mundo.navegador(), mundo.navegador()
    mundo.idp.quem = {"sub": "ladrao", "email": "l@gmail.com", "email_verified": True}
    mundo.comecar(vitima)                                             # a vítima também tem um login em curso
    q = mundo.comecar(ladrao)
    assert aviso(vitima.get("/entrar/google/volta", params={"code": "c", "state": q["state"]})) == "expirou"
    assert vitima.get("/api/sessao").json()["pessoa"] is None


def test_state_vale_uma_vez(mundo):
    n = mundo.navegador()
    mundo.idp.quem = {"sub": "g1", "email": "ana@gmail.com", "email_verified": True}
    q = mundo.comecar(n)
    fluxo = n.cookies["__Host-zh-fluxo"]
    assert n.get("/entrar/google/volta", params={"code": "c", "state": q["state"]}).headers["location"] == "/"
    n.cookies.set("__Host-zh-fluxo", fluxo)
    assert aviso(n.get("/entrar/google/volta", params={"code": "c", "state": q["state"]})) == "expirou"


def test_id_token_adulterado(mundo):
    agora = int(time.time())
    for muda in ({"aud": "outro-app"}, {"iss": "https://mal.exemplo.com"}, {"nonce": "x"}, {"exp": agora - 3600}):
        mundo.idp.muda = muda
        assert aviso(mundo.por_google(mundo.navegador())) == "falhou", muda
    mundo.idp.muda = {}
    mundo.idp.assina = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    assert aviso(mundo.por_google(mundo.navegador())) == "falhou"
    assert mundo.contas.ids() == []


def test_google_de_email_alheio_nao_toma_a_conta(mundo):
    """Conta Google criada com um e-mail que não é do Gmail: o Google não é dono daquele endereço."""
    mundo.por_email("ana@empresa.com")
    assert aviso(mundo.por_google(mundo.navegador(), sub="x", email="ana@empresa.com")) == "entre-pelo-email"
    assert aviso(mundo.por_google(mundo.navegador(), sub="x", email="ana@empresa.com", email_verified=False)) == "sem-email"
    mundo.por_email("bia@gmail.com")
    assert mundo.por_google(mundo.navegador(), sub="y", email="bia@gmail.com").headers["location"] == "/"
    assert len(mundo.contas.ids()) == 2


def test_vincular_por_dentro(mundo):
    n = mundo.por_email("ana@empresa.com")
    r = mundo.por_google(n, sub="x", email="outra@gmail.com", consulta="?vincular=1")
    assert r.headers["location"] == "/#/conta"
    assert [i["provedor"] for i in n.get("/api/conta").json()["logins"]] == ["google"]
    # a mesma conta Google não serve a duas pessoas
    b = mundo.por_email("bia@empresa.com")
    assert aviso(mundo.por_google(b, sub="x", email="outra@gmail.com", consulta="?vincular=1")) == "ja-ligada"


def test_vincular_com_a_sessao_trocada_no_meio(mundo):
    """Começa a vincular como Ana, a Bia entra no mesmo navegador: o Google não vai parar na conta da Ana."""
    n = mundo.por_email("ana@empresa.com")
    mundo.idp.quem = {"sub": "x", "email": "o@gmail.com", "email_verified": True}
    q = mundo.comecar(n, consulta="?vincular=1")
    n.cookies.set("__Host-zh", mundo.por_email("bia@empresa.com").cookies["__Host-zh"])
    assert aviso(n.get("/entrar/google/volta", params={"code": "c", "state": q["state"]})) == "expirou"
    assert all(not mundo.contas.identidades(i) for i in mundo.contas.ids())


# ------------------------------------------------------------------- Apple ---

def test_apple_por_post(mundo):
    n = mundo.navegador()
    mundo.idp.quem = {"sub": "a1", "email": "abc@privaterelay.appleid.com", "email_verified": "true"}
    q = mundo.comecar(n, "apple")
    assert q["response_mode"] == "form_post"
    de_fora = {"Origin": "https://mal.exemplo.com"}
    form = {"code": "c", "state": q["state"]}
    assert n.post("/entrar/apple/volta", data=form, headers=de_fora).status_code == 403
    assert n.post("/entrar/apple/volta", data=form, headers={"Origin": "https://appleid.apple.com"}).headers["location"] == "/"
    segredo = jwt.decode(mundo.idp.trocas[-1]["client_secret"], options={"verify_signature": False})
    assert (segredo["iss"], segredo["sub"]) == ("T", "a-id") and segredo["exp"] - segredo["iat"] <= 300


def test_login_desligado_nao_existe(outro_mundo):
    m = outro_mundo(segredos={"google": "x"})
    assert m.navegador().get("/api/sessao").json()["logins"] == {"google": True, "apple": False, "email": True}
    assert aviso(m.navegador().get("/entrar/apple")) == "indisponivel"


# ------------------------------------------------------------ aplicativo PC ---

def test_aplicativo_do_pc(mundo):
    q = f"?porta=50123&desafio={desafio_de(VERIFICADOR)}&estado={'e' * 20}"
    navegador = mundo.navegador()
    r = mundo.por_google(navegador, consulta=q)
    alvo = urlsplit(r.headers["location"])
    volta = {k: v[0] for k, v in parse_qs(alvo.query).items()}
    assert (alvo.netloc, alvo.path, volta["estado"]) == ("127.0.0.1:50123", "/volta", "e" * 20)
    assert navegador.get("/api/sessao").json()["pessoa"] is None     # quem entra é o app, não o navegador
    app = mundo.navegador()
    # quem viu o código passar, mas não tem o verificador, não entra; e o código já era
    assert app.post("/api/entrar/app", json={"codigo": volta["codigo"], "verificador": "x" * 50}, headers=CAB).status_code == 400
    assert app.post("/api/entrar/app", json={"codigo": volta["codigo"], "verificador": VERIFICADOR}, headers=CAB).status_code == 400
    r = mundo.por_google(mundo.navegador(), consulta=q)
    volta = {k: v[0] for k, v in parse_qs(urlsplit(r.headers["location"]).query).items()}
    assert app.post("/api/entrar/app", json={"codigo": volta["codigo"], "verificador": VERIFICADOR}, headers=CAB).status_code == 200
    assert app.get("/api/sessao").json()["pessoa"]["email"] == "ana@gmail.com"


def test_aplicativo_nao_vira_redirecionador(mundo):
    for q in ("?porta=80&desafio=" + "a" * 43 + "&estado=" + "e" * 20, "?porta=50123&desafio=curto&estado=" + "e" * 20,
              "?porta=50123&desafio=" + "a" * 43 + "&estado=<x>"):
        assert aviso(mundo.navegador().get("/entrar/google" + q)) == "falhou"


# ---------------------------------------------------------------- sessões ---

def test_sair_e_encerrar_as_outras(mundo):
    a, b = mundo.por_email("ana@exemplo.com"), mundo.por_email("ana@exemplo.com")
    assert len(a.get("/api/conta").json()["sessoes"]) == 2
    assert a.post("/api/sessoes/encerrar", json={"todas": True}, headers=CAB).status_code == 200
    assert (a.get("/api/marca").status_code, b.get("/api/marca").status_code) == (200, 401)
    token = a.cookies["__Host-zh"]
    a.post("/api/sair", headers=CAB)
    c = mundo.navegador()
    c.cookies.set("__Host-zh", token)
    assert c.get("/api/marca").status_code == 401                    # o cookie copiado morreu junto


def test_sessao_vence_e_acao_delicada_pede_login_recente(mundo, monkeypatch):
    n = mundo.por_email("ana@exemplo.com")
    agora = time.time()
    monkeypatch.setattr(mod_contas.time, "time", lambda: agora + 11 * 60)
    assert n.get("/api/marca").status_code == 200
    r = n.get("/api/conta/exportar")
    assert (r.status_code, r.json()["motivo"]) == (403, "entre-de-novo")
    assert n.post("/api/conta/apagar", json={"email": "ana@exemplo.com"}, headers=CAB).status_code == 403
    monkeypatch.setattr(mod_contas.time, "time", lambda: agora + 31 * 86400)
    assert n.get("/api/marca").status_code == 401


def test_navegacao_recusada_volta_para_a_tela(mundo, monkeypatch):
    n = mundo.por_email("ana@exemplo.com")
    assert aviso(n.get("/entrar/google?vincular=1", headers={"Sec-Fetch-Site": "cross-site"})) == "falhou"
    agora = time.time()
    monkeypatch.setattr(mod_contas.time, "time", lambda: agora + 11 * 60)
    r = n.get("/entrar/google?vincular=1")
    assert r.headers["location"] == "/#/conta?aviso=entre-de-novo"
    for _ in range(40):
        r = mundo.navegador().get("/entrar/google")
    assert aviso(r) == "tentativas"


def test_falha_no_login_do_aplicativo_volta_para_ele(mundo):
    mundo.idp.muda = {"aud": "outro"}
    r = mundo.por_google(mundo.navegador(), consulta=f"?porta=50123&desafio={desafio_de(VERIFICADOR)}&estado={'e' * 20}")
    assert r.headers["location"] == "http://127.0.0.1:50123/volta?erro=falhou&estado=" + "e" * 20
