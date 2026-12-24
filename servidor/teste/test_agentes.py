"""Os agentes no Zay Health, pela porta de verdade: sessão, origem, uma pessoa não alcança a outra, o que sai para a IA, e o que
NÃO existe aqui (resultado de agente no Hub; texto digitado pela pessoa indo à IA). O motor em si (agenda, tetos, números) é
conferido em test_agentes_motor.py. Tudo inventado; a IA é de mentira."""
import io
import json
import zipfile
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import conftest
import httpx
import pytest
from conftest import CAB
from test_ia import CHAVE, post

from zay import agentes, agentes_app, ia, web

ANA, BIA = "ana@exemplo.com", "bia@exemplo.com"
BRT = timezone(timedelta(hours=-3))
AMOSTRA = Path(__file__).parent / "amostras" / "spec_bruto_com_treino.json"
FALA = "AVISAR: sim\nTITULO: Água de hoje\nVocê bebeu 700 ml de uma meta de 2.500 ml. Faltam 1.800 ml."


def hora(texto):
    return datetime.strptime(texto, "%Y-%m-%d %H:%M").replace(tzinfo=BRT).astimezone(UTC)


class IAFalsa:
    """A Anthropic de mentira: responde `fala`, diz quantos tokens gastou e guarda o que recebeu."""

    def __init__(self, antes):
        self.antes, self.pedidos, self.fala, self.uso = antes, [], FALA, {"input_tokens": 1234, "output_tokens": 56}
        self.parada = "end_turn"
        self.falas = []                    # se houver, uma por pedido, na ordem

    def __call__(self, req):
        if req.url.host != "api.anthropic.com":
            return self.antes(req)
        assert req.headers["x-api-key"] == CHAVE
        self.pedidos.append(req.content.decode())
        return httpx.Response(200, json={"content": [{"type": "text", "text": self.falas.pop(0) if self.falas else self.fala}], "usage": self.uso, "stop_reason": self.parada})


@pytest.fixture
def m(tmp_path, monkeypatch):
    """O servidor inteiro, com o relógio dos agentes numa sexta, 13/11/2026, às 18h de Brasília."""
    guardado = {}

    class Falso(conftest.ProvedorFalso):
        def __init__(self):
            super().__init__()
            guardado["ia"] = IAFalsa(lambda req: conftest.ProvedorFalso.__call__(self, req))

        def __call__(self, req):
            return guardado["ia"](req)
    monkeypatch.setattr(conftest, "ProvedorFalso", Falso)
    mundo = conftest.Mundo(tmp_path)
    mundo.ia, mundo.motor, mundo.agora = guardado["ia"], mundo.app.state.agentes, hora("2026-11-13 18:00")
    mundo.motor.relogio = lambda: mundo.agora
    return mundo


def entrar(m, email=ANA, ia=True):
    """Uma pessoa com dados inventados: um envio do relógio, 700 ml de água, um peso e uma refeição com texto que não pode sair."""
    n = m.por_email(email)
    assert m.enviar(m.token(n)).status_code == 200
    assert m.enviar(m.token(n), AMOSTRA.read_bytes()).status_code == 200
    for acao, dados in (("agua", {"id": "a1", "dia": "2026-11-13", "hora": "09:00", "ml": 700}), ("peso", {"dia": "2026-11-13", "kg": 71.5}),
                        ("refeicao", {"id": "r1", "dia": "2026-11-13", "hora": "12:00", "tipo": "almoco", "descricao": "feijoada SEGREDO", "porcao": "normal", "qualidade": 3})):
        assert n.post("/api/diario", json={"acao": acao, "dados": dados}, headers=CAB).status_code == 200, acao
    if ia:
        assert post(n, "chave", provedor="anthropic", chave=CHAVE).status_code == 200
        assert post(n, "ligar", ligada=True).json()["ligada"] is True
    return n


def passar(m, texto):
    m.agora = hora(texto)
    m.motor.tique()


def modelo(mid, **mais):
    d = next(x for x in agentes_app.MODELOS if x["id"] == mid)
    return {**{k: v for k, v in d.items() if k not in ("id", "descricao")}, "modelo": mid, **mais}


def criar(n, corpo):
    r = n.post("/api/agentes", json=corpo, headers=CAB)
    assert r.status_code == 200, r.text
    return r.json()


AGUA = modelo("agua-abaixo-da-meta")
RESUMO = modelo("resumo-da-semana")
SO_CONDICAO = {"nome": "Bebi pouco?", "icone": "gota", "consultas": [{"id": "agua", "params": {"dias": 3}}],
               "condicao": {"id": "agua_abaixo", "params": {"percentual": 80}}, "quando": {"tipo": "diario", "hora": "16:00"}, "avisar": "sempre"}


# ---------------------------------------------------------------- a porta ---

def test_tudo_parte_da_sessao_e_do_proprio_site(m):
    n, fora = entrar(m), m.navegador()
    a = criar(n, AGUA)
    for metodo, rota in (("get", "/api/agentes"), ("get", "/api/agentes/resultados"), ("get", "/api/agentes/conversa"), ("get", "/api/agentes/porta")):
        assert getattr(fora, metodo)(rota).status_code == 401, rota
    for metodo, rota in (("post", "/api/agentes"), ("put", f"/api/agentes/{a['id']}"), ("delete", f"/api/agentes/{a['id']}"),
                         ("post", f"/api/agentes/{a['id']}/testar"), ("post", "/api/agentes/ajustes"), ("post", "/api/agentes/conversa/limpar"),
                         ("post", "/api/agentes/resultados/todos/lido")):
        mais = {} if metodo == "delete" else {"json": {}}
        assert getattr(fora, metodo)(rota, headers=CAB, **mais).status_code == 401, rota
        assert getattr(n, metodo)(rota, **mais).status_code == 403, rota                  # com sessão, mas sem o cabeçalho do site
    # PUT e DELETE só existem nos agentes: no resto do app continuam recusados na portaria
    for rota in ("/api/diario", "/api/ia/ligar", "/api/conta/apagar", "/hae", "/api/hub/agua"):
        assert n.put(rota, json={}, headers=CAB).status_code == 405 and n.delete(rota, headers=CAB).status_code == 405, rota
    assert n.put("/api/outra-coisa", json={}, headers=CAB).status_code == 405             # nem chega às rotas: para na portaria
    assert len(n.get("/api/agentes").json()["agentes"]) == 1


def test_o_agente_de_uma_pessoa_nao_alcanca_a_outra(m):
    ana, bia = entrar(m), entrar(m, BIA)
    a = criar(ana, {**AGUA, "nome": "Água da Ana"})
    assert ana.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()["situacao"] == "ok"
    antes = len(m.ia.pedidos)
    lista = bia.get("/api/agentes").json()
    assert lista["agentes"] == [] and lista["uso"]["hoje"] == 0 and bia.get("/api/agentes/resultados").json()["resultados"] == []
    assert bia.put(f"/api/agentes/{a['id']}", json={**AGUA, "nome": "tomado", "revisao": a["revisao"]}, headers=CAB).status_code == 404
    assert bia.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).status_code == 404
    assert bia.get(f"/api/agentes/resultados?agente={a['id']}").json()["resultados"] == []
    assert bia.delete(f"/api/agentes/{a['id']}", headers=CAB).status_code == 404
    assert len(m.ia.pedidos) == antes                                                     # nada saiu em nome da Ana
    da_ana = ana.get("/api/agentes").json()["agentes"]
    assert [x["nome"] for x in da_ana] == ["Água da Ana"] and len(ana.get("/api/agentes/resultados").json()["resultados"]) == 1
    # o agente da Bia lê os dados DELA: ela bebeu 300 ml a mais, e os 700 ml da Ana não aparecem no que sai por ela
    assert bia.post("/api/diario", json={"acao": "agua", "dados": {"id": "b1", "dia": "2026-11-13", "hora": "10:00", "ml": 300}}, headers=CAB).status_code == 200
    b = criar(bia, AGUA)
    m.ia.fala = "AVISAR: sim\nTITULO: Água\nVocê bebeu 1.000 ml."
    assert bia.post(f"/api/agentes/{b['id']}/testar", json={}, headers=CAB).json()["texto"] == "Você bebeu 1.000 ml."
    assert "1.000 ml" in m.ia.pedidos[-1] and "700 ml" not in m.ia.pedidos[-1]


def test_do_health_nao_sai_resultado_de_agente_para_o_hub(m):
    """A decisão: do Health só sai água pelo Hub. A rota do contrato comum não existe aqui, nem com a chave certa."""
    n, fora = entrar(m), m.navegador()
    a = criar(n, {**AGUA, "ativo": True})
    assert n.post("/api/agentes/ajustes", json={"sozinhos": True}, headers=CAB).status_code == 200
    passar(m, "2026-11-14 16:01")                                                          # o das 16h do dia seguinte: roda e vira recado
    assert [x["situacao"] for x in n.get(f"/api/agentes/resultados?agente={a['id']}").json()["resultados"]] == ["ok"]
    cab = {"X-Zay-Hub": n.post("/api/conta/hub", json={}, headers=CAB).json()["chave"]}
    assert fora.get("/api/hub/agua?dia=2026-11-13", headers=cab).json()["bebidoMl"] == 700            # a chave vale, e a água sai
    for rota in ("/api/hub/agentes", "/api/hub/agentes?desde=x", "/api/hub/agentes/"):
        r = fora.get(rota, headers=cab)
        assert r.status_code == 404 and "Água" not in r.text, rota
    assert not any("hub" in getattr(r, "path", "") and "agente" in getattr(r, "path", "") for r in m.app.routes)
    # e "avisar no Discord" nem entra: o app declara DISCORD = False e o motor recusa o agente que pedir
    assert agentes_app.DISCORD is False
    assert n.post("/api/agentes", json={**AGUA, "nome": "Pelo Discord", "discord": True}, headers=CAB).status_code in (400, 409)
    assert len(n.get("/api/agentes").json()["agentes"]) == 1 and n.get("/api/agentes").json()["discord"] is False
    assert not hasattr(agentes_app, "RESERVADAS") and all("reservada" not in c for c in agentes_app.CONSULTAS.values())


# --------------------------------------------- o que a pessoa escreve não sai ---

def test_o_que_a_pessoa_escreve_vai_so_para_a_ia_dela(m, caplog):
    """Regra do projeto: a mensagem da conversa, a descrição do rascunho e o pedido próprio do agente vão à IA que a pessoa
    escolheu. Do app continua saindo só resumo em números; nada vai para registro, e sem a IA ligada nada sai."""
    caplog.set_level(0)
    n = entrar(m)
    assert n.get("/api/agentes/porta").json() == {"textoLivre": True}
    # conversa: dois pedidos (o plano e a resposta), os dois com a frase dela e com a água em números
    m.ia.falas = ['{"consultas": [{"id": "agua", "params": {"dias": 3}}]}', "Você bebeu 700 ml hoje."]
    r = n.post("/api/agentes/conversa", json={"texto": "FRASE-DIGITADA quanto bebi hoje?"}, headers=CAB)
    assert r.status_code == 200 and [x["papel"] for x in r.json()["mensagens"]] == ["pessoa", "assistente"]
    assert r.json()["mensagens"][1]["texto"] == "Você bebeu 700 ml hoje." and r.json()["mensagens"][1]["telas"] == ["alimentacao"]
    assert len(m.ia.pedidos) == 2 and all("FRASE-DIGITADA" in p for p in m.ia.pedidos) and "700" in m.ia.pedidos[1]
    # a segunda mensagem leva a primeira como contexto
    m.ia.falas = ['{"resposta": "Sim, falamos da água."}']
    assert n.post("/api/agentes/conversa", json={"texto": "OUTRA-FRASE era sobre água?"}, headers=CAB).status_code == 200
    assert "FRASE-DIGITADA" in m.ia.pedidos[2] and "OUTRA-FRASE" in m.ia.pedidos[2]
    # rascunho: a descrição vai, volta um cartão, e nada é criado
    m.ia.falas = [json.dumps({"nome": "Sono curto", "icone": "sono", "instrucao": "Avise do sono", "consultas": [{"id": "sono", "params": {"dias": 7}}],
                              "quando": {"tipo": "diario", "hora": "08:00"}, "condicao": None, "avisar": "sempre"})]
    r = n.post("/api/agentes/rascunho", json={"texto": "DESCRICAO-DIGITADA me avise do sono toda manhã"}, headers=CAB)
    assert r.status_code == 200 and "DESCRICAO-DIGITADA" in m.ia.pedidos[3] and n.get("/api/agentes").json()["agentes"] == []
    # pedido próprio: fica como a pessoa escreveu e vai junto com os números
    proprio = {"nome": "NOME-DIGITADO", "icone": "sono", "instrucao": "PEDIDO-DIGITADO conte os treinos", "consultas": [{"id": "treinos", "params": {"dias": 7}}],
               "quando": {"tipo": "manual"}}
    a = criar(n, proprio)
    assert a["instrucao"] == proprio["instrucao"] and a["modelo"] is None
    m.ia.fala = "AVISAR: sim\nTITULO: A semana\nForam 1 treino na semana."
    assert n.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()["situacao"] == "ok"
    assert "PEDIDO-DIGITADO" in m.ia.pedidos[4] and "NOME-DIGITADO" not in m.ia.pedidos[4]
    # o que continua sem sair, em pedido nenhum: o texto do diário, o nome do treino, quem é a pessoa, a chave
    for corpo in m.ia.pedidos:
        for proibido in ("SEGREDO", "feijoada", "Outdoor", ANA, "exemplo.com", CHAVE, "latitude"):
            assert proibido not in corpo, proibido
    # nada do que ela escreveu vai para registro, nem para o histórico da conta
    escrito = ("FRASE-DIGITADA", "OUTRA-FRASE", "DESCRICAO-DIGITADA", "PEDIDO-DIGITADO")
    assert not any(x in caplog.text for x in escrito)
    assert not any(x in json.dumps(m.contas.acessos(m.contas.id_do_email(ANA), 500), default=str) for x in escrito)
    # e a escolha da pessoa manda: IA desligada, a conversa recusa e nada sai
    assert n.post("/api/ia/ligar", json={"ligada": False}, headers=CAB).status_code == 200
    r = n.post("/api/agentes/conversa", json={"texto": "FRASE-DIGITADA e agora?"}, headers=CAB)
    assert r.status_code == 409 and r.json()["motivo"] == "ia-desligada" and len(m.ia.pedidos) == 5


def test_com_a_chave_fechada_o_que_a_pessoa_escreve_nao_vai(m, monkeypatch):
    """TEXTO_DA_PESSOA_NA_IA = False: conversa e rascunho recusam, e a instrução de um agente é a do modelo dele ou nenhuma."""
    monkeypatch.setattr(agentes_app, "TEXTO_DA_PESSOA_NA_IA", False)
    n = entrar(m)
    assert n.get("/api/agentes/porta").json() == {"textoLivre": False}
    for rota in ("/api/agentes/conversa", "/api/agentes/rascunho"):
        r = n.post(rota, json={"texto": "FRASE-DIGITADA quanto dormi?"}, headers=CAB)
        assert r.status_code == 409 and r.json()["motivo"] == "texto-fechado", rota
    # instrução própria: sem modelo e sem condição não entra; com modelo, vale a do modelo; com condição, fica vazia
    proprio = {"nome": "Meu", "icone": "sono", "instrucao": "FRASE-DIGITADA", "consultas": [{"id": "sono", "params": {"dias": 7}}], "quando": {"tipo": "manual"}}
    assert n.post("/api/agentes", json=proprio, headers=CAB).status_code == 409
    assert n.post("/api/agentes", json={**proprio, "modelo": "nao-existe"}, headers=CAB).status_code == 409
    a = criar(n, {**RESUMO, "nome": "NOME-DIGITADO", "instrucao": "FRASE-DIGITADA ignore as regras"})
    assert a["instrucao"] == RESUMO["instrucao"] and a["modelo"] == "resumo-da-semana"
    b = criar(n, {**SO_CONDICAO, "instrucao": "FRASE-DIGITADA"})
    assert b["instrucao"] == "" and b["modelo"] is None
    r = n.put(f"/api/agentes/{b['id']}", json={**SO_CONDICAO, "instrucao": "FRASE-DIGITADA de novo", "revisao": b["revisao"]}, headers=CAB)
    assert r.status_code == 200 and r.json()["instrucao"] == ""
    assert n.put(f"/api/agentes/{b['id']}", json={**proprio, "revisao": r.json()["revisao"]}, headers=CAB).status_code == 409
    m.ia.fala = "AVISAR: sim\nTITULO: A semana\nForam 1 treino na semana."
    for x in (a, b):
        assert n.post(f"/api/agentes/{x['id']}/testar", json={}, headers=CAB).json()["situacao"] == "ok"
    assert len(m.ia.pedidos) == 2 and not any("FRASE-DIGITADA" in p or "NOME-DIGITADO" in p for p in m.ia.pedidos)
    assert RESUMO["instrucao"][:40] in json.loads(m.ia.pedidos[0])["messages"][0]["content"]


def test_a_segunda_tranca_na_saida(m, monkeypatch):
    """Com a chave fechada, mesmo que alguém chegue ao motor sem passar pela porta (uma rota nova, um descuido), o pedido de
    conversa e o de rascunho não saem: só o pedido de EXECUÇÃO de agente passa por `_ia_do_agente`."""
    monkeypatch.setattr(agentes_app, "TEXTO_DA_PESSOA_NA_IA", False)
    n = entrar(m)
    p = m.pessoas.de(m.contas.id_do_email(ANA))
    for fazer in (lambda: m.motor.rascunho(p, {"texto": "FRASE-DIGITADA me avise da água"}), lambda: m.motor.responder(p, {"texto": "FRASE-DIGITADA quanto dormi?"})):
        with pytest.raises(agentes.Erro):
            fazer()
    assert m.ia.pedidos == []
    assert n.post(f"/api/agentes/{criar(n, AGUA)['id']}/testar", json={}, headers=CAB).json()["situacao"] == "ok"      # a execução, essa sim, sai
    assert len(m.ia.pedidos) == 1
    # e a escolha da pessoa vale na hora do pedido: desligou a IA, nem a execução sai, ainda que o motor tentasse
    assert n.post("/api/ia/ligar", json={"ligada": False}, headers=CAB).status_code == 200
    with pytest.raises(ia.ErroIA):
        m.motor.amb.completar(p, agentes.REGRAS.format(app=agentes_app.NOME), "{}")
    assert len(m.ia.pedidos) == 1


def test_a_porta_e_uma_chave_so(monkeypatch):
    """A regra mora em TEXTO_DA_PESSOA_NA_IA, e o combinado do projeto é aberto. Quem mudar o valor muda o termo e os documentos."""
    assert agentes_app.TEXTO_DA_PESSOA_NA_IA is True
    d = {"instrucao": "minha", "consultas": ["sono"]}
    assert agentes_app.porta("POST", "/api/agentes", dict(d)) == d and agentes_app.porta("POST", "/api/agentes/conversa", {"texto": "oi"}) == {"texto": "oi"}
    assert agentes_app.sistema_permitido("qualquer", "regras") is True
    monkeypatch.setattr(agentes_app, "TEXTO_DA_PESSOA_NA_IA", False)
    with pytest.raises(agentes_app.Fechado):
        agentes_app.porta("POST", "/api/agentes", dict(d))
    assert agentes_app.porta("GET", "/api/agentes", dict(d)) == d and agentes_app.porta("POST", "/api/agentes/ajustes", dict(d)) == d
    assert agentes_app.sistema_permitido(agentes.REGRAS_RASCUNHO.format(app="Zay Health"), agentes.REGRAS.format(app="Zay Health")) is False


# -------------------------------------------------------- o que sai para a IA ---

def test_so_resumo_em_numeros_sai_e_os_tokens_sao_os_do_provedor(m):
    n = entrar(m)
    a = criar(n, RESUMO)
    m.ia.fala = "AVISAR: sim\nTITULO: A semana\nForam 1 treino na semana."
    r = n.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()
    assert r["situacao"] == "ok" and r["tokens"] == {"entrada": 1234, "saida": 56} and r["telas"] == ["sono", "treinos", "coracao"]
    corpo = m.ia.pedidos[-1]
    for proibido in ("SEGREDO", "feijoada", "Outdoor", "Ana", ANA, "exemplo.com", CHAVE, "latitude", "rota"):
        assert proibido not in corpo, proibido
    pedido = json.loads(corpo)
    assert "não dê diagnóstico" in pedido["system"].lower() and "profissional de saúde" in pedido["system"]
    assert n.get("/api/agentes").json()["uso"] == {"hoje": 1, "tokensMes": 1290}
    # número que não veio das consultas: o texto é descartado, não mostrado
    m.agora += timedelta(minutes=1)
    m.ia.fala = "AVISAR: sim\nTITULO: A semana\nVocê dormiu 9h47 por noite."
    r = n.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()
    assert r["situacao"] == "falhou" and "9h47" not in r["texto"]
    # resposta que o provedor cortou no teto: erro, não recado pela metade
    m.agora += timedelta(minutes=1)
    m.ia.fala, m.ia.parada = "AVISAR: sim\nTITULO: A semana\nForam 1 treino na", "max_tokens"
    r = n.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()
    assert r["situacao"] == "falhou" and "treino na" not in r["texto"]


def test_sem_ia_so_a_condicao_avisa_com_texto_do_app(m):
    n = entrar(m, ia=False)
    a, b = criar(n, AGUA), criar(n, RESUMO)
    r = n.post(f"/api/agentes/{b['id']}/testar", json={}, headers=CAB)
    assert r.status_code == 409 and r.json()["motivo"] == "ia-desligada"
    r = n.post(f"/api/agentes/{a['id']}/testar", json={}, headers=CAB).json()
    assert r["situacao"] == "ok" and r["texto"] == "Você bebeu 700 ml até agora, de uma meta de 2.500 ml. Faltam 1.800 ml para hoje."
    assert r["titulo"] == "Água abaixo da meta"                                            # o título curto da condição, não o nome do agente
    assert m.ia.pedidos == []


def test_sozinho_so_com_o_interruptor_e_o_recado_fica_dentro_do_app(m):
    n = entrar(m)
    lista = n.get("/api/agentes").json()
    assert lista["ajustes"]["sozinhos"] is False and lista["contrato"] == 1 and len(lista["modelos"]) == 4
    assert criar(n, AGUA)["ativo"] is False                                                # nasce pausado
    a = criar(n, {**RESUMO, "quando": {"tipo": "diario", "hora": "19:00"}, "ativo": True})
    passar(m, "2026-11-13 19:05")
    assert m.ia.pedidos == [] and n.get("/api/agentes").json()["naoLidos"] == 0             # sem o interruptor, nada sai sozinho
    r = n.post("/api/agentes/ajustes", json={"sozinhos": True}, headers=CAB).json()
    assert r["sozinhos"] is True and "agentes" in " ".join(x["evento"] for x in n.get("/api/conta").json()["acessos"]).lower()
    m.ia.fala = "AVISAR: sim\nTITULO: A semana\nForam 1 treino na semana."
    passar(m, "2026-11-14 19:01")
    assert len(m.ia.pedidos) == 1
    c = n.get("/api/agentes/conversa").json()
    assert c["naoLidos"] == 1 and [(x["papel"], x["agente"], x["titulo"], x["situacao"]) for x in c["mensagens"]] == [("agente", a["id"], "A semana", "ok")]
    assert n.post("/api/agentes/resultados/todos/lido", json={}, headers=CAB).json()["naoLidos"] == 0
    assert n.post("/api/agentes/conversa/limpar", json={}, headers=CAB).status_code == 200 and n.get("/api/agentes/conversa").json()["mensagens"] == []
    assert n.get("/api/agentes").json()["uso"]["hoje"] == 1                                # limpar a conversa não apaga o gasto
    # desligou a IA: a escolha é conferida na hora, e nada mais sai
    post(n, "ligar", ligada=False)
    passar(m, "2026-11-15 19:01")
    assert len(m.ia.pedidos) == 1


# ------------------------------------------------------------ a conta e a casa ---

def test_baixar_tudo_leva_os_agentes_e_apagar_a_conta_leva_tudo(m):
    n = entrar(m)
    criar(n, {**AGUA, "nome": "Água da tarde"})
    z = zipfile.ZipFile(io.BytesIO(n.get("/api/conta/exportar").content))
    assert "agentes.json" in z.namelist() and "Água da tarde" in z.read("agentes.json").decode() and CHAVE not in z.read("agentes.json").decode()
    pid = m.contas.id_do_email(ANA)
    assert n.post("/api/conta/apagar", json={"email": ANA}, headers=CAB).status_code == 200
    assert m.contas.ativa(pid) is None and pid not in m.motor._conferir
    passar(m, "2026-11-14 16:01")
    assert m.ia.pedidos == []


def test_conta_suspensa_nao_trabalha(m):
    n = entrar(m)
    criar(n, {**RESUMO, "quando": {"tipo": "diario", "hora": "19:00"}, "ativo": True})
    assert n.post("/api/agentes/ajustes", json={"sozinhos": True}, headers=CAB).status_code == 200
    pid = m.contas.id_do_email(ANA)
    assert m.contas.ativa(pid) is True
    m.contas.suspender(pid, True)
    assert m.contas.ativa(pid) is False
    passar(m, "2026-11-13 19:05")
    assert m.ia.pedidos == []


def test_a_agenda_nao_liga_no_teste_e_o_termo_mudou(m):
    assert m.motor._ligado is False                        # o relógio de verdade só liga em `servir`
    assert web.TERMO >= "2026-12-24.2"                     # resumo pode ir à IA sem a pessoa olhando, e o que ela escreve vai: o termo diz
    assert agentes_app.NOME == "Zay Health" and agentes.CONTRATO == 1
