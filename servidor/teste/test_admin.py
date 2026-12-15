"""Meu perfil e Administração: quem manda em quê, e o que nem quem administra alcança."""
import threading
import time
from dataclasses import replace

import pytest
from conftest import CAB

import zay.__main__ as mod
from zay.cofre import Chaveiro, abrir_banco
from zay.contas import Contas
from zay.web import criar

DONO, BIA = "ana@exemplo.com", "bia@exemplo.com"
PERFIL = {"nome": "Ana Maria", "nascimento": "1988-02-29", "sexo": "M", "alturaCm": 181}


@pytest.fixture
def fechado(outro_mundo):
    return outro_mundo(cadastro="convidados", convidados=frozenset({DONO, BIA}), dono=DONO)


def post(n, rota, **corpo):
    return n.post(rota, json=corpo, headers=CAB)


def pessoas(n):
    return {p["email"]: p for p in n.get("/api/admin").json()["pessoas"]}


def religar(mundo, **muda):
    """O mesmo disco, um processo novo."""
    mundo.app = criar(replace(mundo.config, **muda), mandar=lambda _, para, codigo: mundo.correio.__setitem__(para, codigo))
    mundo.contas, mundo.pessoas = mundo.app.state.contas, mundo.app.state.pessoas


# ------------------------------------------------------- quem administra ---

def test_so_quem_administra_abre(fechado):
    bia = fechado.por_email(BIA)                                       # chegou primeiro, e nem por isso manda
    ana = fechado.por_email(DONO)
    assert ana.get("/api/sessao").json()["pessoa"]["dono"] and not bia.get("/api/sessao").json()["pessoa"]["dono"]
    assert bia.get("/api/admin").status_code == fechado.navegador().get("/api/admin").status_code + 2 == 403
    for rota, corpo in (("convidar", {"email": "x@exemplo.com"}), ("suspender", {"email": DONO}), ("backup", {}),
                        ("apagar", {"email": DONO, "confirma": DONO})):
        assert post(bia, f"/api/admin/{rota}", **corpo).status_code == 403, rota
    assert not fechado.contas.pode_criar("x@exemplo.com") and len(fechado.contas.ids()) == 2


def test_administrar_nao_mostra_dado_de_saude_nem_id(fechado):
    ana, bia = fechado.por_email(DONO), fechado.por_email(BIA)
    post(bia, "/api/diario", acao="agua", dados={"dia": "2026-12-15", "hora": "10:00", "ml": 4321})
    r = ana.get("/api/admin")
    assert set(pessoas(ana)[BIA]) == {"nome", "email", "estado", "dono", "bloqueada", "criada_em"}
    assert "4321" not in r.text and not any(i in r.text for i in fechado.contas.ids())


def test_servidor_da_versao_anterior(fechado):
    """O banco da 0.1 não tem as colunas nem os convites, e o config.json dela não diz quem administra."""
    ana = fechado.por_email(DONO)
    con = abrir_banco(fechado.config.dados / "contas.db", Chaveiro.ler(fechado.config.chaves).chaves_das_contas()[0])
    con.executescript("ALTER TABLE pessoas DROP COLUMN dono; ALTER TABLE pessoas DROP COLUMN bloqueada; DROP TABLE convites;")
    con.close()
    religar(fechado, dono="")
    n = fechado.por_email(DONO)
    assert n.get("/api/sessao").json()["pessoa"]["dono"] and [c["email"] for c in n.get("/api/admin").json()["convites"]] == [BIA]
    assert ana.get("/api/conta").status_code != 500


def test_com_duas_contas_e_sem_dono_ninguem_vira_dono(outro_mundo):
    m = outro_mundo(cadastro="convidados", convidados=frozenset({DONO, BIA}))
    a, b = m.por_email(DONO), m.por_email(BIA)
    religar(m)
    assert not any(p["dono"] for p in m.contas.todas())
    religar(m, dono=BIA)
    assert [p["email"] for p in m.contas.todas() if p["dono"]] == [BIA]
    religar(m, dono=DONO)                                              # já há quem administre: o arquivo não toma o lugar
    assert [p["email"] for p in m.contas.todas() if p["dono"]] == [BIA]
    del a, b


# -------------------------------------------------------------- convites ---

def test_convidar_e_desconvidar(fechado):
    ana, nova = fechado.por_email(DONO), "caio@exemplo.com"
    assert fechado.pedir_codigo(fechado.navegador(), nova) is None
    assert post(ana, "/api/admin/convidar", email=" Caio@Exemplo.com ").status_code == 200
    assert {c["email"] for c in ana.get("/api/admin").json()["convites"]} == {BIA, nova}
    for e in (BIA, nova):
        assert post(ana, "/api/admin/convidar", email=e, vale=False).status_code == 200
    religar(fechado)                                                   # a lista do config.json ainda tem a Bia
    assert not fechado.contas.pode_criar(BIA) and not fechado.contas.pode_criar(nova)
    post(ana := fechado.por_email(DONO), "/api/admin/convidar", email=BIA)
    fechado.por_email(BIA)
    assert BIA in pessoas(ana) and ana.get("/api/admin").json()["convites"] == []
    assert post(ana, "/api/admin/convidar", email=BIA).status_code == 409
    assert post(ana, "/api/admin/convidar", email="torto").status_code == 400


# ----------------------------------------------------- suspender e apagar ---

def test_suspender_e_devolver(fechado):
    ana, bia = fechado.por_email(DONO), fechado.por_email(BIA)
    token = fechado.token(bia)
    pid = fechado.contas.id_do_email(BIA)
    assert post(ana, "/api/admin/suspender", email=BIA).status_code == 200
    assert bia.get("/api/conta").status_code == 401 and fechado.enviar(token).status_code == 401
    n = fechado.navegador()
    assert post(n, "/api/entrar/codigo", codigo=fechado.pedir_codigo(n, BIA)).status_code == 403
    assert fechado.contas.entrar_por_provedor("google", "g9", BIA, True) == (None, "sem-acesso")
    vivo = fechado.contas.abrir_sessao(pid, "x")                       # nem uma sessão aberta por outro caminho serve
    assert fechado.contas.sessao(vivo) is None
    assert post(ana, "/api/admin/suspender", email=BIA, sim=False).status_code == 200
    assert fechado.por_email(BIA).get("/api/conta").status_code == 200 and fechado.enviar(token).status_code == 200


def test_quem_administra_nao_se_tranca_para_fora(fechado):
    ana = fechado.por_email(DONO)
    assert post(ana, "/api/admin/suspender", email=DONO).status_code == 404
    assert post(ana, "/api/admin/apagar", email=DONO, confirma=DONO).status_code == 404
    assert ana.get("/api/admin").status_code == 200


def test_apagar_outra_conta(fechado, monkeypatch):
    ana = fechado.por_email(DONO)
    fechado.por_email(BIA)
    pid = fechado.contas.id_do_email(BIA)
    pasta = fechado.config.dados / "pessoas" / pid
    assert pasta.exists() and post(ana, "/api/admin/apagar", email=BIA, confirma="outra").status_code == 400
    import zay.contas as mod_contas
    agora = time.time()
    with monkeypatch.context() as m:
        m.setattr(mod_contas.time, "time", lambda: agora + 11 * 60)
        assert post(ana, "/api/admin/apagar", email=BIA, confirma=BIA).json()["motivo"] == "entre-de-novo"
    assert post(ana, "/api/admin/apagar", email=BIA, confirma=BIA).status_code == 200
    assert not pasta.exists() and BIA not in pessoas(ana)
    religar(fechado)
    assert not fechado.contas.pode_criar(BIA)                          # não volta sem convite novo


# ---------------------------------------------------------------- backup ---

def test_backup_pela_tela(fechado, monkeypatch):
    ana = fechado.por_email(DONO)
    solta, real, vezes = threading.Event(), mod._backup, []

    def devagar(*a):
        vezes.append(1)
        solta.wait(10)
        return real(*a)
    monkeypatch.setattr(mod, "_backup", devagar)

    def ate_acabar():
        for _ in range(400):
            d = ana.get("/api/admin").json()
            if not d["backup"]["andando"]:
                return d
            time.sleep(0.02)
        raise AssertionError("não acabou")
    for _ in range(3):                                                 # dedo nervoso: um backup só
        assert post(ana, "/api/admin/backup").status_code == 200
    assert ana.get("/api/admin").json()["backup"]["andando"]
    solta.set()
    d = ate_acabar()
    assert len(vezes) == 1 and d["backup"]["erro"] == "" and [b["inteiro"] for b in d["backups"]] == [True]

    def cai(*_):
        raise RuntimeError("segredo")
    monkeypatch.setattr(mod, "_backup", cai)
    post(ana, "/api/admin/backup")
    erro = ate_acabar()["backup"]["erro"]
    assert erro and "segredo" not in erro


# ------------------------------------------------------------ meu perfil ---

def test_perfil(mundo):
    n = mundo.por_email(DONO)
    assert post(n, "/api/conta/perfil", **PERFIL).status_code == 200
    assert n.get("/api/sessao").json()["pessoa"]["nome"] == "Ana Maria"
    assert n.get("/api/diario").json()["perfil"] == {k: v for k, v in PERFIL.items() if k != "nome"}
    for ruim in ({"nome": " "}, {"nascimento": "2020-01-01"}, {"nascimento": "31/12/1990"}, {"sexo": "X"}, {"alturaCm": 20}):
        assert post(n, "/api/conta/perfil", **{**PERFIL, "nome": "Outra", **ruim}).status_code == 400, ruim
    assert n.get("/api/sessao").json()["pessoa"]["nome"] == "Ana Maria"   # recusou: nada mudou pela metade


def trocar(m, n, novo):
    assert post(n, "/api/conta/email", email=novo).status_code == 200
    for _ in range(100):
        if novo in m.correio:
            return m.correio.pop(novo)
        time.sleep(0.01)
    raise AssertionError("o código não saiu")


def test_trocar_de_email(fechado):
    n, novo = fechado.por_email(DONO), "ana.nova@exemplo.com"
    assert post(n, "/api/conta/email", email=DONO).status_code == 400
    codigo = trocar(fechado, n, novo)
    assert n.get("/api/sessao").json()["pessoa"]["email"] == DONO      # pedir não troca
    assert post(n, "/api/conta/email/confirmar", codigo=codigo).json() == {"email": novo}
    assert fechado.por_email(novo).get("/api/admin").status_code == 200   # a mesma conta, que continua administrando
    religar(fechado)
    assert not fechado.contas.pode_criar(DONO) and len(fechado.contas.ids()) == 1


def test_nao_toma_o_email_de_outra_conta(fechado):
    ana = fechado.por_email(DONO)
    fechado.por_email(BIA)
    assert post(ana, "/api/conta/email/confirmar", codigo=trocar(fechado, ana, BIA)).status_code == 409
    assert set(pessoas(ana)) == {DONO, BIA}


def test_codigo_de_trocar_nao_entra_e_o_de_entrar_nao_troca(mundo):
    n, novo = mundo.por_email(DONO), "x@exemplo.com"
    codigo = trocar(mundo, n, novo)
    assert post(n, "/api/entrar/codigo", codigo=codigo).status_code == 400
    assert post(n, "/api/conta/email/confirmar", codigo=codigo).status_code == 200
    outro = mundo.pedir_codigo(n, "y@exemplo.com")
    assert post(n, "/api/conta/email/confirmar", codigo=outro).status_code == 400
    assert n.get("/api/sessao").json()["pessoa"]["email"] == novo


def test_trocar_de_email_pede_login_recente(mundo, monkeypatch):
    import zay.contas as mod_contas
    n, agora = mundo.por_email(DONO), time.time()
    monkeypatch.setattr(mod_contas.time, "time", lambda: agora + 11 * 60)
    assert post(n, "/api/conta/email", email="x@exemplo.com").json()["motivo"] == "entre-de-novo"


def test_contas_sem_preparar_nao_aceita_ninguem(tmp_path):
    Chaveiro.criar(tmp_path / "chaves.json")
    c = Contas(tmp_path / "contas.db", Chaveiro.ler(tmp_path / "chaves.json"))
    assert c.entrar_por_email(DONO) == (None, "sem-convite")




def test_duas_telas_marcando_dias_diferentes_nao_se_apagam(fechado):
    """O site e o app abertos juntos: cada um manda só o que mudou, e o que o outro gravou fica."""
    site = fechado.por_email("ana@exemplo.com")
    app = fechado.por_email("ana@exemplo.com")
    assert site.post("/api/marcas", json={"mudar": {"marcas": {"2026-07-21": "mal"}}}, headers=CAB).status_code == 200
    r = app.post("/api/marcas", json={"mudar": {"marcas": {"2026-07-22": "bem"}, "ignorados": {"2026-04-06": True}}}, headers=CAB)
    assert r.json() == {"marcas": {"2026-07-21": "mal", "2026-07-22": "bem"}, "ignorados": {"2026-04-06": True}}
    r = site.post("/api/marcas", json={"mudar": {"marcas": {"2026-07-22": None}}}, headers=CAB)
    assert r.json()["marcas"] == {"2026-07-21": "mal"}
    assert site.post("/api/marcas", json={"mudar": {"marcas": {"ontem": "mal"}}}, headers=CAB).status_code == 400
    assert site.post("/api/marcas", json={"mudar": {"marcas": []}}, headers=CAB).status_code == 400
    assert app.get("/api/marcas").json()["marcas"] == {"2026-07-21": "mal"}


def test_duas_telas_com_preferencias_diferentes_nao_se_apagam(fechado):
    site = fechado.por_email("ana@exemplo.com")
    app = fechado.por_email("ana@exemplo.com")
    site.post("/api/preferencias", json={"fusaoTema": "monarca"}, headers=CAB)
    assert app.post("/api/preferencias", json={"outra": 1}, headers=CAB).json() == {"fusaoTema": "monarca", "outra": 1}
    assert site.get("/api/preferencias").json() == {"fusaoTema": "monarca", "outra": 1}


def test_sair_de_uma_tela_nao_derruba_a_outra(fechado):
    site = fechado.por_email("ana@exemplo.com")
    app = fechado.por_email("ana@exemplo.com")
    site.post("/api/sair", headers=CAB)
    assert site.get("/api/marca").status_code == 401
    assert app.get("/api/marca").status_code == 200


def test_duas_telas_gravando_no_mesmo_instante(fechado):
    from concurrent.futures import ThreadPoolExecutor
    telas = [fechado.por_email("ana@exemplo.com") for _ in range(2)]

    def anotar(i):
        dia = f"2026-07-{i + 1:02d}"
        a = telas[i % 2].post("/api/diario", json={"acao": "agua", "dados": {"id": f"copo{i:04d}", "dia": dia, "hora": "10:00", "ml": 200}}, headers=CAB)
        b = telas[i % 2].post("/api/marcas", json={"mudar": {"marcas": {dia: "mal"}}}, headers=CAB)
        return a.status_code, b.status_code, a.text
    with ThreadPoolExecutor(8) as ex:
        r = list(ex.map(anotar, range(24)))
    assert all(x[:2] == (200, 200) for x in r), r
    assert len(telas[0].get("/api/diario").json()["agua"]) == 24
    assert len(telas[1].get("/api/marcas").json()["marcas"]) == 24


def test_a_marca_diz_a_versao_do_servidor(fechado):
    from zay import VERSAO as versao
    assert fechado.por_email("ana@exemplo.com").get("/api/marca").json()["versao"] == versao


# ---------------------------------------------------------- site central ---

def test_a_chave_da_central_administra_e_mais_nada(fechado):
    ana, bia, fora = fechado.por_email(DONO), fechado.por_email(BIA), fechado.navegador()
    assert post(bia, "/api/admin/central").status_code == 403
    cab = {"X-Zay-Central": post(ana, "/api/admin/central").json()["chave"]}
    r = fora.get("/api/central", headers=cab).json()
    assert (r["contrato"], r["app"]) == (1, "health") and {p["email"] for p in r["pessoas"]} == {DONO, BIA}
    assert cab["X-Zay-Central"] not in ana.get("/api/admin").text                                # só aparece ao criar
    assert fora.post("/api/central/convidar", json={"email": "caio@exemplo.com"}, headers=cab).status_code == 200
    assert fora.post("/api/central/suspender", json={"email": BIA}, headers=cab).status_code == 200
    assert bia.get("/api/resumo").status_code == 401
    assert fora.post("/api/central/suspender", json={"email": DONO}, headers=cab).status_code == 404
    assert fora.post("/api/central/apagar", json={"email": BIA, "confirma": BIA}, headers=cab).status_code == 404
    for rota in ("/api/admin", "/api/resumo", "/api/diario", "/api/conta", "/api/conta/exportar", "/api/ia"):
        assert fora.get(rota, headers=cab).status_code == 401


def test_chave_da_central_trocada_retirada_ou_ausente(fechado):
    ana, fora = fechado.por_email(DONO), fechado.navegador()
    velha = {"X-Zay-Central": post(ana, "/api/admin/central").json()["chave"]}
    nova = {"X-Zay-Central": post(ana, "/api/admin/central").json()["chave"]}
    assert fora.get("/api/central", headers=velha).status_code == 401
    assert fora.get("/api/central", headers=nova).status_code == 200
    assert post(ana, "/api/admin/central", vale=False).status_code == 200
    assert ana.get("/api/admin").json()["central"] is None
    assert ana.get("/api/central").status_code == 401                                             # nem a sessão de quem administra
    codigos = [fora.post("/api/central/backup", json={}, headers=nova).status_code for _ in range(25)]
    assert codigos[0] == 401 and codigos[-1] == 429
