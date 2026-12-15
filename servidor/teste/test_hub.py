"""A entrada do Zay Hub: uma chave por pessoa, que alcança a água dela e mais nada."""
import json
from pathlib import Path

import pytest
from conftest import CAB

from zay import hub

DIA = "2026-12-15"
CASOS = json.loads((Path(__file__).parent / "amostras" / "meta-agua.json").read_text(encoding="utf-8"))
RESUMO = {"dia", "bebidoMl", "metaMl", "faltaMl", "baseMl", "extraMl", "modo", "ultimo", "lancamentos"}


def criar(n):
    r = n.post("/api/conta/hub", json={}, headers=CAB)
    assert r.status_code == 200, r.text
    return {"X-Zay-Hub": r.json()["chave"]}


@pytest.mark.parametrize("c", CASOS, ids=[c["caso"] for c in CASOS])
def test_a_meta_e_a_mesma_da_tela(c):
    m = hub.meta(c["metas"], c["dias"], c["pesos"], DIA)
    assert (m["metaMl"], m["baseMl"], m["extraMl"]) == (c["meta"], c["base"], c["extra"])


def test_le_lanca_e_desfaz(mundo):
    ana, fora = mundo.por_email("ana@exemplo.com"), mundo.navegador()
    cab = criar(ana)
    assert fora.get("/api/hub", headers=cab).json() == {"contrato": 1, "app": "health", "nome": "Zay Health", "versao": ana.get("/api/sessao").json()["versao"]}
    marca = ana.get("/api/marca").json()["diario"]
    r = fora.get(f"/api/hub/agua?dia={DIA}", headers=cab).json()
    assert set(r) == RESUMO and (r["bebidoMl"], r["metaMl"], r["ultimo"]) == (0, 2500, None)
    r = fora.post("/api/hub/agua", json={"ml": 300, "dia": DIA, "hora": "14:10"}, headers=cab).json()
    assert set(r["lancamento"]) == {"id", "hora", "ml"} and r["resumo"]["faltaMl"] == 2200 and r["resumo"]["ultimo"] == "14:10"
    assert ana.get("/api/diario").json()["agua"][0]["ml"] == 300 and ana.get("/api/marca").json()["diario"] != marca     # a tela aberta relê
    r2 = fora.post("/api/hub/agua/remover", json={"id": r["lancamento"]["id"]}, headers=cab).json()
    assert r2["removido"] == {"hora": "14:10", "ml": 300} and r2["resumo"]["bebidoMl"] == 0
    assert fora.post("/api/hub/agua/remover", json={"id": r["lancamento"]["id"]}, headers=cab).status_code == 404


def test_so_agua_sai(mundo):
    ana, fora = mundo.por_email("ana@exemplo.com"), mundo.navegador()
    cab = criar(ana)
    for acao, dados in (("peso", {"dia": DIA, "kg": 87.3}), ("refeicao", {"dia": DIA, "hora": "12:00", "tipo": "almoco", "descricao": "segredo", "porcao": "normal", "qualidade": "boa"})):
        ana.post("/api/diario", json={"acao": acao, "dados": dados}, headers=CAB)
    assert ana.get("/api/diario").json()["pesos"]
    r = fora.get(f"/api/hub/agua?dia={DIA}", headers=cab)
    assert set(r.json()) == RESUMO and r.json()["metaMl"] == 3050 and "87.3" not in r.text and "segredo" not in r.text


def test_pedido_ruim_nao_grava(mundo):
    ana, fora = mundo.por_email("ana@exemplo.com"), mundo.navegador()
    cab = criar(ana)
    bom = {"ml": 300, "dia": DIA, "hora": "14:10"}
    for muda in ({"ml": 5}, {"ml": 3001}, {"ml": "muito"}, {"ml": None}, {"dia": "2026-02-30"}, {"dia": None}, {"hora": "25:00"}, {"hora": None}):
        assert fora.post("/api/hub/agua", json={**bom, **muda}, headers=cab).status_code == 400, muda
    assert fora.get("/api/hub/agua?dia=ontem", headers=cab).status_code == fora.get("/api/hub/agua", headers=cab).status_code == 400
    assert fora.post("/api/hub/agua", content=b"x" * 20000, headers=cab).status_code == 413
    assert fora.post("/api/hub/agua/remover", json={"id": {"a": 1}}, headers=cab).status_code == 404
    assert ana.get("/api/diario").json()["agua"] == []


def test_a_chave_de_uma_pessoa_nao_alcanca_a_outra(mundo):
    ana, bia, fora = mundo.por_email("ana@exemplo.com"), mundo.por_email("bia@exemplo.com"), mundo.navegador()
    da_ana, da_bia = criar(ana), criar(bia)
    copo = fora.post("/api/hub/agua", json={"ml": 300, "dia": DIA, "hora": "14:10"}, headers=da_ana).json()["lancamento"]["id"]
    assert fora.get(f"/api/hub/agua?dia={DIA}", headers=da_bia).json()["bebidoMl"] == 0
    assert fora.post("/api/hub/agua/remover", json={"id": copo}, headers=da_bia).status_code == 404
    assert bia.get(f"/api/hub/agua?dia={DIA}", headers=da_ana).json()["bebidoMl"] == 300               # o cookie que vem junto não conta
    assert len(ana.get("/api/diario").json()["agua"]) == 1 and bia.get("/api/diario").json()["agua"] == []


def test_a_chave_nao_abre_mais_nada_e_nenhuma_outra_abre_o_hub(outro_mundo):
    m = outro_mundo(dono="ana@exemplo.com")
    ana, fora = m.por_email("ana@exemplo.com"), m.navegador()
    cab = criar(ana)
    for rota in ("/api/admin", "/api/central", "/api/resumo", "/api/retrato", "/api/diario", "/api/conta", "/api/conta/exportar", "/api/ia"):
        assert fora.get(rota, headers={**cab, "X-Zay-Central": cab["X-Zay-Hub"]}).status_code == 401, rota
    assert fora.post("/api/diario", json={"acao": "agua", "dados": {}}, headers={**cab, **CAB}).status_code == 401
    assert fora.post("/hae", json={}, headers={"Authorization": f"Bearer {cab['X-Zay-Hub']}"}).status_code == 401
    central = ana.post("/api/admin/central", json={}, headers=CAB).json()["chave"]
    for outra in (central, m.token(ana), "", "x" * 5000):
        assert fora.get("/api/hub", headers={"X-Zay-Hub": outra}).status_code == 401
    assert ana.get("/api/hub").status_code == ana.get(f"/api/hub/agua?dia={DIA}").status_code == 401     # nem a sessão da própria pessoa


def test_trocar_retirar_suspender_e_apagar_derrubam_a_chave(outro_mundo):
    m = outro_mundo(dono="ana@exemplo.com")
    ana, bia, fora = m.por_email("ana@exemplo.com"), m.por_email("bia@exemplo.com"), m.navegador()

    def vale(cab):
        return fora.get("/api/hub", headers=cab).status_code == 200
    velha, nova = criar(bia), criar(bia)
    assert not vale(velha) and vale(nova)
    ana.post("/api/admin/suspender", json={"email": "bia@exemplo.com", "sim": True}, headers=CAB)
    assert not vale(nova)
    da_ana = criar(ana)
    assert ana.post("/api/conta/hub", json={"vale": False}, headers=CAB).status_code == 200
    assert not vale(da_ana) and ana.get("/api/conta").json()["hub"] is None
    assert {"Zay Hub ligado", "Zay Hub desligado"} <= {a["evento"] for a in ana.get("/api/conta").json()["acessos"]}
    da_ana = criar(ana)
    ana.post("/api/conta/apagar", json={"email": "ana@exemplo.com"}, headers=CAB)
    assert not vale(da_ana)


def test_a_chave_nao_fica_em_lugar_nenhum(mundo, capfd):
    ana, fora = mundo.por_email("ana@exemplo.com"), mundo.navegador()
    chave = criar(ana)["X-Zay-Hub"]
    fora.post("/api/hub/agua", json={"ml": 300, "dia": DIA, "hora": "14:10"}, headers={"X-Zay-Hub": chave})
    assert chave not in ana.get("/api/conta").text and ana.get("/api/conta").json()["hub"]["usada_em"]
    assert chave.encode() not in b"".join(a.read_bytes() for a in mundo.pasta.rglob("*") if a.is_file())
    assert chave not in "".join(capfd.readouterr())


def test_criar_pede_login_recente_e_so_a_partir_do_site(mundo):
    ana = mundo.por_email("ana@exemplo.com")
    assert ana.post("/api/conta/hub", json={}).status_code == 403 and ana.get("/api/conta").json()["hub"] is None
    with mundo.contas._con() as con:
        con.execute("UPDATE sessoes SET criada_em = criada_em - 3600")
    assert ana.post("/api/conta/hub", json={}, headers=CAB).status_code == 403


def test_chave_errada_muitas_vezes_para_de_ser_ouvida(mundo):
    fora = mundo.navegador()
    codigos = [fora.post("/api/hub/agua", json={}, headers={"X-Zay-Hub": f"x{i}"}).status_code for i in range(21)]
    assert codigos == [401] * 20 + [429]
