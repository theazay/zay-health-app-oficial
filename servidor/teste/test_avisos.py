"""Os avisos no aparelho (Web Push) no Zay Health, pela porta de verdade: sessão, origem, uma conta não alcança a outra, o que
sai para o serviço de push e o que NÃO sai. No Health só existe um aviso (um agente terminou) e a frase é fixa: nenhum número,
medida, nome de agente nem o que ele disse. O motor em si (cifra, endereços, silêncio, um fato um aviso) é conferido em
test_avisos_motor.py. Tudo inventado; serviço de push e IA de mentira."""
import io
import json
import re
import zipfile

import conftest
import pytest
from conftest import CAB
from test_agentes import (
    AGUA,
    ANA,
    BIA,
    RESUMO,
    SO_CONDICAO,
    criar,
    entrar,
    hora,
    m,  # noqa: F401 — o servidor inteiro com a IA de mentira e o relógio em 13/11/2026
)
from test_avisos_motor import ServicoFalso
from zay import agentes_app, avisos, avisos_app, web

ROTAS = (("get", "/api/avisos"), ("post", "/api/avisos/aparelho"), ("post", "/api/avisos/aparelho/desligar"), ("post", "/api/avisos/preferencias"),
         ("post", "/api/avisos/teste"), ("post", "/api/avisos/visto"))
UM = ("Zay Health", "Um agente terminou.", "/#/conversa")
VARIOS = ("Zay Health", "Seus agentes terminaram.", "/#/conversa")
# o que os agentes dizem nestes testes: número, medida, título e nome que não podem aparecer na tela bloqueada
FALAS = ["AVISAR: sim\nTITULO: Água de hoje\nVocê bebeu 700 ml de uma meta de 2.500 ml. Faltam 1.800 ml.",
         "AVISAR: sim\nTITULO: A semana\nForam 1 treino na semana."]
PROIBIDO = ("Água", "água", "ml", "meta", "treino", "semana", "Resumo", "Vigia", "bebeu", "Faltam", "kg", "bpm", "SEGREDO", "feijoada", ANA, "Ana")


@pytest.fixture
def a(m):  # noqa: F811
    """O mesmo servidor, com o relógio dos avisos junto do dos agentes e um serviço de push de mentira no lugar da internet."""
    m.push, m.avisos = ServicoFalso(m), m.app.state.avisos
    m.avisos.relogio = lambda: m.agora
    m.avisos.amb.rede = m.push
    return m


def ligar(a, n, **mais):
    ap = a.push.aparelho()
    r = n.post("/api/avisos/aparelho", json={**ap, "fuso": "America/Sao_Paulo", **mais}, headers=CAB)
    assert r.status_code == 200, r.text
    return ap


def passar(a, texto):
    a.agora = hora(texto)
    a.motor.tique()
    a.avisos.tique()
    return a.push.recebidos


def dito(r):
    return (r["titulo"], r["texto"], r["caminho"])


def sozinhos(n):
    assert n.post("/api/agentes/ajustes", json={"sozinhos": True}, headers=CAB).status_code == 200


def diario(n, hora_do_dia, molde=RESUMO, **mais):
    """Um agente que roda todo dia nessa hora, já ligado. O do resumo fala de treino (FALAS[1]); o da água, de ml (FALAS[0])."""
    return criar(n, {**molde, "quando": {"tipo": "diario", "hora": hora_do_dia}, "ativo": True, **mais})


# ------------------------------------------------------------ a porta ---

def test_sem_sessao_nada_abre_e_gravar_pede_a_origem_do_site(a):
    n = a.navegador()
    for metodo, rota in ROTAS:
        r = getattr(n, metodo)(rota, headers=CAB, **({} if metodo == "get" else {"json": {}}))
        assert r.status_code == 401, (rota, r.status_code)
    n = entrar(a)
    ap = a.push.aparelho()
    for cab in ({}, {"Origin": "https://outro.exemplo.com", "X-Zay-Painel": "1"}, {"Origin": conftest.BASE}):
        for _, rota in ROTAS[1:]:
            assert n.post(rota, json=ap, headers=cab).status_code == 403, rota
    assert n.get("/api/avisos").json()["aparelhos"] == [] and a.push.pedidos == []
    for metodo in ("put", "delete"):                     # PUT e DELETE só existem para os agentes
        assert getattr(n, metodo)("/api/avisos/aparelho", headers=CAB).status_code == 405
    nova = a.por_email("nova@exemplo.com", cadastrar=False)      # quem não aceitou o termo não liga aviso
    assert nova.post("/api/avisos/aparelho", json=ap, headers=CAB).status_code == 403


def test_o_que_a_tela_recebe_e_aqui_nao_existe_mostrar_detalhes(a):
    n = entrar(a)
    e = n.get("/api/avisos").json()
    assert [(t["id"], t["nome"], t["ligado"]) for t in e["tipos"]] == [("agente", "Resultado de agente", True)]
    assert e["silencio"] == {"ligado": True, "de": "22:00", "ate": "08:00"} and e["aparelhos"] == [] and e["naoLidos"] == 0
    assert e["detalhes"] is None                         # a tela não desenha a opção
    assert e["mortas"] == [] and e["desligadas"] == []   # o que a tela lê ao abrir para não religar o que morreu ou foi desligado
    ap = ligar(a, n)
    e = n.get("/api/avisos").json()
    assert e["aparelhos"] == [{"id": avisos._id(ap["endpoint"]), "nome": "site · aparelho desconhecido", "ligadoEm": "2026-11-13T21:00:00Z", "ultimoEnvio": None, "este": True}]
    assert ap["endpoint"] not in json.dumps(e) and ap["chaves"]["auth"] not in json.dumps(e)
    for valor in (True, False):                          # e o servidor recusa quem pedir por fora da tela
        r = n.post("/api/avisos/preferencias", json={"detalhes": valor}, headers=CAB)
        assert r.status_code == 400 and "nunca leva detalhes" in r.json()["erro"]
    assert n.get("/api/avisos").json()["detalhes"] is None
    assert avisos_app.DETALHES is False and a.avisos.detalhes is False


def test_endereco_que_nao_e_de_servico_de_push_e_recusado_na_porta(a):
    """Sem isto, quem tem uma conta faria o servidor bater em qualquer endereço da rede dele."""
    n = entrar(a)
    ap = a.push.aparelho()
    for ruim in ("https://exemplo.com/x", "http://web.push.apple.com/x", conftest.BASE + "/api/sair", conftest.BASE + "/hae", "https://127.0.0.1/x",
                 "https://web.push.apple.com.exemplo.com/x"):
        r = n.post("/api/avisos/aparelho", json={**ap, "endpoint": ruim}, headers=CAB)
        assert r.status_code == 400 and "serviço de notificação conhecido" in r.json()["erro"], ruim
    assert n.get("/api/avisos").json()["aparelhos"] == [] and a.push.pedidos == []


# -------------------------------------------------------- resultado de agente ---

def test_resultado_de_agente_vira_um_aviso_de_frase_fixa_sem_numero_medida_nem_nome(a, capsys):
    """A tela bloqueada é pública. Com a base de exemplo inteira (relógio, água, peso, refeição) e agentes que falam em números,
    o que chega ao aparelho é sempre a mesma frase."""
    n = entrar(a)
    sozinhos(n)
    diario(n, "19:00", AGUA, nome="Vigia da água")
    ligar(a, n)
    a.ia.fala = FALAS[0]
    r, = passar(a, "2026-11-13 19:01")                   # o agente terminou; os avisos olham em seguida
    assert dito(r) == UM and r["naoLidos"] == 1
    assert set(r) == {"endereco", "sub", "k", "cabecalhos", "v", "titulo", "texto", "caminho", "tag", "naoLidos", "quando"}
    assert r["sub"] == "https://github.com/theazay/zay-health-app-oficial"     # nem e-mail de pessoa nem o endereço do servidor
    assert len(passar(a, "2026-11-13 19:30")) == 1       # o mesmo resultado não avisa de novo
    # no dia seguinte terminam dois de uma vez: um aviso só, e sem a conta de quantos
    diario(n, "19:00", nome="Resumo da noite")
    diario(n, "19:00", nome="Vigia do treino")
    a.ia.fala = FALAS[1]
    r = passar(a, "2026-11-14 19:01")[1]
    assert dito(r) == VARIOS and len(a.push.recebidos) == 2
    for r in a.push.recebidos:
        claro = json.dumps({k: r[k] for k in ("titulo", "texto", "caminho")}, ensure_ascii=False)
        assert not re.search(r"\d", r["titulo"] + r["texto"]), claro           # nenhum número
        assert not any(p in claro for p in PROIBIDO), claro
        assert not avisos._RE_VALOR.search(claro)
    ditos = [e["texto"] for e in n.get("/api/agentes/resultados").json()["resultados"] if e["situacao"] == "ok"]
    assert len(ditos) >= 3 and all(re.search(r"\d", x) for x in ditos)      # os agentes falaram mesmo em números: ficou no app
    registro = capsys.readouterr().out
    assert "push.apple.com" not in registro and ANA not in registro and "trocado pelo genérico" not in registro and "fora do formato" not in registro


def test_o_recado_fica_na_conversa_e_o_que_ja_foi_lido_nao_avisa(a):
    n = entrar(a)
    sozinhos(n)
    ag = diario(n, "19:00")
    ligar(a, n)
    a.ia.fala = FALAS[1]
    passar(a, "2026-11-13 19:01")
    c = n.get("/api/agentes/conversa").json()             # o texto de verdade está aqui, dentro do app
    assert [(x["agente"], x["titulo"]) for x in c["mensagens"]] == [(ag["id"], "A semana")] and c["naoLidos"] == 1
    a.agora = hora("2026-11-14 19:01")                   # desta vez ela leu no app antes de os avisos olharem
    a.motor.tique()
    assert n.post("/api/agentes/resultados/todos/lido", json={}, headers=CAB).status_code == 200
    a.avisos.tique()
    assert len(a.push.recebidos) == 1


def test_agente_de_teste_o_que_falhou_e_o_que_nao_tem_o_que_dizer_nao_avisam(a):
    n = entrar(a)
    ag = criar(n, AGUA)                                  # nasce pausado
    ligar(a, n)
    assert n.post(f"/api/agentes/{ag['id']}/testar", json={}, headers=CAB).json()["situacao"] == "ok"
    assert passar(a, "2026-11-13 18:30") == []           # "Testar agora" já nasce lido
    sozinhos(n)
    diario(n, "19:00")
    a.ia.fala = "AVISAR: sim\nVocê dormiu 12 horas e 77 minutos."       # a IA inventa um número: o agente falha
    assert passar(a, "2026-11-13 19:01") == []
    falhou, = [e for e in n.get("/api/agentes/resultados").json()["resultados"] if e["origem"] == "agenda"]
    assert falhou["situacao"] == "falhou" and falhou["lida"] is False


def test_agente_sem_ia_que_avisa_pela_condicao_tambem_sai_com_a_frase_fixa(a):
    n = entrar(a, ia=False)
    sozinhos(n)
    criar(n, {**SO_CONDICAO, "ativo": True})             # 700 ml de 2.500: bebeu pouco, às 16h
    ligar(a, n)
    r, = passar(a, "2026-11-14 16:01")
    assert dito(r) == UM and a.ia.pedidos == []


def test_ligar_nao_despeja_o_que_ja_existia_e_o_tipo_desligado_nao_sai(a):
    n = entrar(a)
    sozinhos(n)
    diario(n, "19:00")
    a.ia.fala = FALAS[1]
    a.agora = hora("2026-11-13 19:01")
    a.motor.tique()                                      # já havia um resultado por ler antes de ela ligar o aparelho
    ligar(a, n)
    assert passar(a, "2026-11-13 19:10") == []
    assert n.post("/api/avisos/preferencias", json={"tipos": {"agente": False}}, headers=CAB).json()["tipos"][0]["ligado"] is False
    assert passar(a, "2026-11-14 19:01") == []           # desligou o único tipo: nada sai


def test_no_silencio_nada_sai_e_sai_junto_quando_ele_acaba(a):
    n = entrar(a)
    sozinhos(n)
    diario(n, "23:00")
    ligar(a, n)
    a.ia.fala = FALAS[1]
    assert passar(a, "2026-11-13 23:01") == []           # 22h às 8h é o padrão
    r, = passar(a, "2026-11-14 08:00")
    assert dito(r) == UM


def test_os_textos_do_health_sao_fixos_e_nao_tem_numero():
    avisos.conferir_app(avisos_app)
    assert list(avisos_app.TIPOS) == ["agente"] and avisos_app.DETALHES is False
    for texto in (avisos_app.NOME, avisos_app.UM, avisos_app.VARIOS, *(t["nome"] for t in avisos_app.TIPOS.values())):
        assert not re.search(r"\d", texto) and not avisos._RE_VALOR.search(texto)
    assert avisos.conferir_caminho(avisos_app.CONVERSA) == "/#/conversa"
    # o que vier nos fatos não muda a frase: nome, valor ou detalhe são ignorados
    cheio = [{"tipo": "agente", "dados": {"nome": "Vigia", "valor": 71.5}, "detalhe": {"titulo": "Peso", "texto": "71,5 kg"}}] * 5
    for detalhes in (False, True):
        assert avisos_app.juntar(cheio, detalhes) == {"titulo": "Zay Health", "texto": "Seus agentes terminaram."}

    class Agentes:
        def resultados(self, p):
            return {"resultados": [{"id": "e1", "lida": False, "situacao": "ok", "nome": "Vigia", "titulo": "Peso de hoje", "texto": "71,5 kg"},
                                   {"id": "e2", "lida": True, "situacao": "ok"}, {"id": "e3", "lida": False, "situacao": "falhou"}]}
    assert avisos_app.fatos(None, None, {"agentes": Agentes()}) == [
        {"tipo": "agente", "chave": "agente:e1", "titulo": "Zay Health", "texto": "Um agente terminou.", "caminho": "/#/conversa"}]
    assert avisos_app.fatos(None, None, {}) == []


def test_o_recado_do_agente_continua_sem_ir_para_o_discord_e_o_termo_mudou(a):
    assert agentes_app.DISCORD is False                  # a regra de antes não mudou: o recado fica no app
    assert web.TERMO >= "2026-12-24.3"                   # o termo agora diz o que o aviso no aparelho manda, e a quem
    assert a.avisos._ligado is False                     # a agenda só liga em `servir`


# ---------------------------------------------------- sessão, conta e outra conta ---

def test_uma_conta_nao_alcanca_o_aparelho_nem_os_avisos_da_outra(a):
    ana, bia = entrar(a), entrar(a, BIA)
    for n in (ana, bia):
        sozinhos(n)
        diario(n, "19:00")
    ap = ligar(a, ana)
    aid = avisos._id(ap["endpoint"])
    assert bia.get("/api/avisos").json()["aparelhos"] == []
    for corpo in ({"id": aid}, {"endpoint": ap["endpoint"]}, {"id": aid, "pessoa": a.contas.id_do_email(ANA)}):
        assert bia.post("/api/avisos/aparelho/desligar", json=corpo, headers=CAB).json()["aparelhos"] == []
    r = bia.post("/api/avisos/teste", json={}, headers=CAB)
    assert r.status_code == 409 and r.json()["motivo"] == "sem-aparelho" and a.push.pedidos == []
    assert bia.post("/api/avisos/preferencias", json={"tipos": {"agente": False}}, headers=CAB).status_code == 200
    e = ana.get("/api/avisos").json()
    assert [x["id"] for x in e["aparelhos"]] == [aid] and all(t["ligado"] for t in e["tipos"])
    # a etiqueta de outra conta no cabeçalho não troca a pessoa: quem manda é o cookie
    assert bia.get("/api/avisos", headers={"X-Zay-Conta": web._etiqueta(a.contas.id_do_email(ANA))}).status_code == 409
    a.ia.fala = FALAS[1]
    passar(a, "2026-11-13 19:01")                        # o agente de Bia também terminou, mas ela não ligou aparelho
    assert [x["endereco"] for x in a.push.recebidos] == [ap["endpoint"]] and len(a.ia.pedidos) == 2


def test_sair_encerrar_a_sessao_ou_suspender_desliga_os_avisos_daquele_aparelho(a):
    celular = entrar(a)
    pc, tablet = a.por_email(ANA), a.por_email(ANA)
    sozinhos(pc)
    diario(pc, "19:00")
    a.ia.fala = FALAS[1]
    do_celular = ligar(a, celular)
    a.agora = hora("2026-11-13 18:01")
    do_pc = ligar(a, pc)
    a.agora = hora("2026-11-13 18:02")
    do_tablet = ligar(a, tablet)
    assert [x["este"] for x in pc.get("/api/avisos").json()["aparelhos"]] == [False, True, False]
    assert celular.post("/api/sair", headers=CAB).status_code == 200            # saiu no celular
    assert sorted(x["endereco"] for x in passar(a, "2026-11-13 19:01")) == sorted([do_pc["endpoint"], do_tablet["endpoint"]])
    assert len(pc.get("/api/avisos").json()["aparelhos"]) == 2
    do_tablet_id = next(s["id"] for s in pc.get("/api/conta").json()["sessoes"] if not s["esta"])
    assert pc.post("/api/sessoes/encerrar", json={"id": do_tablet_id}, headers=CAB).status_code == 200      # encerrou o tablet pelo PC
    assert [x["endereco"] for x in passar(a, "2026-11-14 19:01")[2:]] == [do_pc["endpoint"]]
    a.contas.suspender(a.contas.id_do_email(ANA), True)
    assert len(passar(a, "2026-11-15 19:01")) == 3 and do_celular["endpoint"] not in a.push.pedidos
    a.contas.suspender(a.contas.id_do_email(ANA), False)                        # o acesso voltou, mas a sessão que ligou o aparelho não
    assert len(passar(a, "2026-11-16 19:01")) == 3


def test_sessao_vencida_nao_conta_como_viva(a, monkeypatch):
    n = entrar(a)
    pid = a.contas.id_do_email(ANA)
    assert len(a.contas.sessoes_vivas(pid)) == 1
    from zay import contas as modulo
    depois = modulo.agora() + modulo.SESSAO_PARADA + 60
    monkeypatch.setattr(modulo, "agora", lambda: depois)
    assert a.contas.sessoes_vivas(pid) == [] and len(a.contas.sessoes(pid)) == 1 and n.get("/api/avisos").status_code == 401


def test_sessao_de_conta_suspensa_nao_conta_como_viva(a):
    entrar(a)
    pid = a.contas.id_do_email(ANA)
    assert len(a.contas.sessoes_vivas(pid)) == 1
    with a.contas._con() as con:                         # a suspensão sem a limpeza das sessões: a regra não depende dela
        con.execute("UPDATE pessoas SET bloqueada = 1 WHERE id = ?", (pid,))
    assert a.contas.sessoes_vivas(pid) == [] and len(a.contas.sessoes(pid)) == 1


def test_mandar_um_teste_tem_teto_so_vai_para_quem_pediu_e_tambem_nao_leva_dado(a):
    ana, bia = entrar(a), entrar(a, BIA)
    ap, _ = ligar(a, ana), ligar(a, bia)
    for _ in range(6):
        r = ana.post("/api/avisos/teste", json={}, headers=CAB)
        assert r.status_code == 200 and r.json()["enviados"] == 1
    assert ana.post("/api/avisos/teste", json={}, headers=CAB).status_code == 429
    assert {x["endereco"] for x in a.push.recebidos} == {ap["endpoint"]}
    assert {(x["titulo"], x["texto"], x["caminho"]) for x in a.push.recebidos} == {("Zay Health", "Aviso de teste: está funcionando.", "/")}
    assert bia.post("/api/avisos/teste", json={}, headers=CAB).status_code == 200      # o teto é por pessoa


def test_assinatura_que_o_servico_deu_como_morta_nao_volta_pela_porta(a):
    """O aviso volta 410 e o servidor tira o aparelho. O app, ao abrir, mandava a mesma assinatura de volta, e a tela dizia
    "ligado" sem chegar nada. Do aparelho que morreu fica só uma marca de 16 dígitos, no banco da própria pessoa."""
    ana, bia = entrar(a), entrar(a, BIA)
    ap = ligar(a, ana)
    a.push.responde[ap["endpoint"]] = 410
    r = ana.post("/api/avisos/teste", json={}, headers=CAB).json()
    assert r["enviados"] == 0 and r["motivo"] == "sumiu" and a.push.pedidos == [ap["endpoint"]]
    e = ana.get("/api/avisos").json()
    assert e == r["estado"] and e["aparelhos"] == [] and len(e["mortas"]) == 1 and re.fullmatch(r"[0-9a-f]{16}", e["mortas"][0])
    for fora in (ap["endpoint"], ap["chaves"]["p256dh"], ap["chaves"]["auth"]):      # a marca não leva ao aparelho
        assert fora not in json.dumps(e)
    de_novo = ana.post("/api/avisos/aparelho", json=ap, headers=CAB)
    assert de_novo.status_code == 409 and de_novo.json()["motivo"] == "morta" and ana.get("/api/avisos").json()["aparelhos"] == []
    assert bia.get("/api/avisos").json()["mortas"] == []                              # a lembrança é de cada pessoa
    con = a.pessoas.de(a.contas.id_do_email(ANA)).abrir("diario.db")
    assert [tuple(x) for x in con.execute("SELECT marca FROM avisos_mortas")] == [(e["mortas"][0],)]
    con.close()
    ligar(a, ana)                                                                      # a assinatura nova que o app faz no lugar
    assert len(ana.get("/api/avisos").json()["aparelhos"]) == 1
    sozinhos(ana)
    diario(ana, "19:00")
    a.ia.fala = FALAS[1]
    assert [dito(x) for x in passar(a, "2026-11-13 19:01")] == [UM]                    # e o aviso do agente chega por ela


def test_desligar_outro_aparelho_pela_lista_avisa_a_tela_dele_para_nao_religar(a):
    """O PC desliga o celular pela lista. O navegador do celular continua com a assinatura e, ao abrir, a mandava de volta."""
    celular, bia = entrar(a), entrar(a, BIA)
    pc = a.por_email(ANA)
    do_celular, _ = ligar(a, celular), ligar(a, pc)
    aid = avisos._id(do_celular["endpoint"])
    assert bia.post("/api/avisos/aparelho/desligar", json={"id": aid}, headers=CAB).json()["desligadas"] == []       # não é de Bia
    e = pc.post("/api/avisos/aparelho/desligar", json={"id": aid}, headers=CAB).json()
    assert len(e["aparelhos"]) == 1 and e["desligadas"] == [aid]
    assert celular.get("/api/avisos").json()["desligadas"] == [aid]                   # é o que a tela do celular lê ao abrir
    r = celular.post("/api/avisos/aparelho", json=do_celular, headers=CAB)             # o toque em "Ligar avisos", no celular
    assert r.status_code == 200 and len(r.json()["aparelhos"]) == 2 and r.json()["desligadas"] == []
    # desligar no próprio aparelho (pelo endereço: o navegador já desfez a assinatura) e sair da conta não entram na lista:
    # a mesma conta entrando de novo no mesmo navegador religa sem perguntar
    assert celular.post("/api/avisos/aparelho/desligar", json={"endpoint": do_celular["endpoint"]}, headers=CAB).json()["desligadas"] == []
    assert pc.post("/api/sair", headers=CAB).status_code == 200
    e = celular.get("/api/avisos").json()
    assert e["aparelhos"] == [] and e["desligadas"] == []


def test_o_banco_de_quem_ligou_na_versao_anterior_ganha_as_tabelas_novas_e_segue_ligado(a):
    n = entrar(a)
    ap = ligar(a, n)
    con = a.pessoas.de(a.contas.id_do_email(ANA)).abrir("diario.db")
    for tabela in ("avisos_mortas", "avisos_desligadas"):                              # como a 0.9.1 deixou o banco
        con.execute(f"DROP TABLE {tabela}")
    con.commit()
    con.close()
    e = n.get("/api/avisos").json()
    assert [x["id"] for x in e["aparelhos"]] == [avisos._id(ap["endpoint"])] and e["mortas"] == [] and e["desligadas"] == []
    assert n.post("/api/avisos/teste", json={}, headers=CAB).json()["motivo"] == ""


def test_apagar_a_conta_tira_da_agenda_e_nada_mais_sai(a):
    n = entrar(a)
    sozinhos(n)
    diario(n, "19:00")
    ligar(a, n)
    pid = a.contas.id_do_email(ANA)
    assert pid in a.avisos._conferir
    assert n.post("/api/conta/apagar", json={"email": ANA}, headers=CAB).status_code == 200
    assert pid not in a.avisos._conferir and passar(a, "2026-11-13 19:01") == [] and a.push.pedidos == []


def test_quem_administra_apaga_a_conta_e_os_avisos_dela_param(outro_mundo):
    mundo = outro_mundo(cadastro="convidados", convidados=frozenset({ANA, BIA}), dono=ANA)
    motor, push = mundo.app.state.avisos, ServicoFalso(mundo)
    motor.amb.rede = push
    dona, bia = mundo.por_email(ANA), mundo.por_email(BIA)
    assert bia.post("/api/avisos/aparelho", json=push.aparelho(), headers=CAB).status_code == 200
    pid = mundo.contas.id_do_email(BIA)
    assert pid in motor._conferir
    r = dona.post("/api/admin/apagar", json={"email": BIA, "confirma": BIA}, headers=CAB)
    assert r.status_code == 200, r.text
    assert pid not in motor._conferir and push.pedidos == []


# ------------------------------------------------------- o que fica guardado ---

def test_baixar_tudo_leva_os_avisos_sem_endereco_nem_chave(a, capsys):
    n = entrar(a)
    sozinhos(n)
    diario(n, "19:00")
    ap = ligar(a, n)
    a.ia.fala = FALAS[1]
    passar(a, "2026-11-13 19:01")
    r = n.get("/api/conta/exportar")
    assert r.status_code == 200
    z = zipfile.ZipFile(io.BytesIO(r.content))
    guardado = json.loads(z.read("avisos.json"))
    assert guardado["aparelhos"] == [{"nome": "site · aparelho desconhecido", "ligadoEm": "2026-11-13T21:00:00Z", "ultimoEnvio": "2026-11-13T22:01:00Z"}]
    assert [h["texto"] for h in guardado["historico"]] == ["Um agente terminou."] and guardado["preferencias"]["detalhes"] is None
    tudo = "".join(z.read(nome).decode("utf-8", "replace") for nome in z.namelist() if nome.endswith(".json")) + capsys.readouterr().out
    pid = a.contas.id_do_email(ANA)
    segredo = a.contas.guardado("avisos-vapid", lambda: b"")
    for fora in (ap["endpoint"], ap["chaves"]["p256dh"], ap["chaves"]["auth"], "push.apple.com", avisos.b64u(segredo), segredo.hex(),
                 n.get("/api/avisos").json()["chave"]):
        assert fora and fora not in tudo
    # no banco, o aparelho mora no arquivo cifrado da pessoa, e só no dela
    con = a.pessoas.de(pid).abrir("diario.db")
    assert [tuple(x) for x in con.execute("SELECT endereco FROM avisos_aparelhos")] == [(ap["endpoint"],)]
    con.close()
    assert ap["endpoint"].encode() not in (a.config.dados / "pessoas" / pid / "diario.db").read_bytes()


def test_a_chave_do_servidor_nasce_uma_vez_mora_no_banco_de_contas_e_nao_muda_ao_reiniciar(a, tmp_path):
    n = entrar(a)
    chave = n.get("/api/avisos").json()["chave"]
    assert len(avisos.de_b64u(chave)) == 65
    segredo = a.contas.guardado("avisos-vapid", lambda: b"outro")
    assert len(segredo) == 32 and avisos.Vapid(segredo, avisos_app.REPOSITORIO).publica == chave
    assert segredo not in (a.config.dados / "contas.db").read_bytes()               # o banco de contas é cifrado
    de_novo = web.criar(a.config)                                                    # o servidor reiniciou
    assert de_novo.state.avisos.vapid.publica == chave
    assert not list(tmp_path.rglob("*vapid*")) and "vapid" not in (tmp_path / "chaves.json").read_text()
