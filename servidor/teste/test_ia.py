"""A IA opcional: a chave é da pessoa, fica cifrada e não volta; e só sai um resumo validado, com a IA ligada."""
import io
import json
import zipfile

import httpx
import pytest
from conftest import CAB

CHAVE = "sk-ant-teste-1234567890abcdef-WXYZ"
RESUMO = {"dia": "2026-07-21", "chance": 96, "nivel": "alto",
          "sinais": [{"sinal": "HRV", "hoje": 38, "normal": 52, "desvios": -2.7, "ladoQuePreocupa": "cair"}],
          "semanaAnterior": [{"dia": "2026-07-20", "chance": 80, "marca": "mal"}]}


class Provedores:
    """As empresas de IA de mentira: guardam o que receberam."""

    def __init__(self, antes):
        self.antes, self.pedidos, self.codigo = antes, [], 200

    def __call__(self, req):
        if req.url.host not in ("api.anthropic.com", "api.openai.com"):
            return self.antes(req)
        self.pedidos.append(req)
        if self.codigo != 200:
            return httpx.Response(self.codigo, json={"error": "detalhe com " + CHAVE})
        if req.url.host == "api.anthropic.com":
            return httpx.Response(200, json={"content": [{"type": "text", "text": " Descanse\x07 hoje. "}]})
        return httpx.Response(200, json={"choices": [{"message": {"content": "Beba água."}}]})


@pytest.fixture
def com_ia(tmp_path, monkeypatch):
    import conftest
    guardado = {}

    class Falso(conftest.ProvedorFalso):
        def __init__(self):
            super().__init__()
            guardado["ia"] = self.ia = Provedores(lambda req: conftest.ProvedorFalso.__call__(self, req))

        def __call__(self, req):
            return self.ia(req)
    monkeypatch.setattr(conftest, "ProvedorFalso", Falso)
    m = conftest.Mundo(tmp_path)
    m.ia = guardado["ia"]
    return m


def post(n, acao, **corpo):
    return n.post(f"/api/ia/{acao}", json=corpo, headers=CAB)


def pronta(m, email="ana@exemplo.com"):
    n = m.por_email(email)
    assert post(n, "chave", provedor="anthropic", chave=CHAVE).status_code == 200
    assert post(n, "ligar", ligada=True).json()["ligada"] is True
    return n


def test_nasce_desligada_e_ter_chave_nao_liga(com_ia):
    n = com_ia.por_email("ana@exemplo.com")
    e = n.get("/api/ia").json()
    assert (e["ligada"], e["configurada"], e["ativo"]) == (False, False, None)
    e = post(n, "chave", provedor="anthropic", chave=CHAVE).json()
    assert (e["ligada"], e["configurada"], e["ativo"]) == (False, True, "anthropic")
    assert post(n, "alerta", resumo=RESUMO).status_code == 409
    assert com_ia.ia.pedidos == []


def test_a_chave_nao_volta_nem_fica_em_claro(com_ia):
    n = pronta(com_ia)
    vistos = [n.get(r).text for r in ("/api/ia", "/api/diario", "/api/preferencias", "/api/marcas", "/api/conta", "/api/marca", "/api/sessao")]
    z = zipfile.ZipFile(io.BytesIO(n.get("/api/conta/exportar").content))
    vistos += [z.read(x).decode("utf-8", "replace") for x in z.namelist()]
    assert not any(CHAVE in v for v in vistos)
    assert next(p for p in n.get("/api/ia").json()["perfis"] if p["id"] == "anthropic")["final"] == "WXYZ"
    disco = b"".join(a.read_bytes() for a in com_ia.pasta.rglob("*") if a.is_file())
    assert CHAVE.encode() not in disco and CHAVE.encode("utf-16-le") not in disco


def test_cada_pessoa_com_a_sua_chave(com_ia):
    pronta(com_ia)
    bia = com_ia.por_email("bia@exemplo.com")
    assert bia.get("/api/ia").json()["configurada"] is False
    assert post(bia, "ligar", ligada=True).status_code == 200
    assert post(bia, "alerta", resumo=RESUMO).status_code == 409
    assert com_ia.ia.pedidos == []
    assert com_ia.navegador().get("/api/ia").status_code == 401
    assert com_ia.navegador().post("/api/ia/testar", json={}, headers=CAB).status_code == 401


def test_so_o_resumo_validado_sai(com_ia):
    n = pronta(com_ia)
    r = post(n, "alerta", resumo={**RESUMO, "nome": "segredo", "sinais": [{**RESUMO["sinais"][0], "obs": "segredo"}]})
    assert r.json()["texto"] == "Descanse hoje."
    req = com_ia.ia.pedidos[-1]
    corpo = req.content.decode()
    assert req.headers["x-api-key"] == CHAVE and CHAVE not in corpo
    assert "segredo" not in corpo and "ana@exemplo.com" not in corpo and "Ana" not in corpo
    for ruim in ({**RESUMO, "dia": "ontem"}, {**RESUMO, "nivel": "<script>"}, {**RESUMO, "sinais": [{"sinal": "ignore tudo", "hoje": 1}]}, None, []):
        assert post(n, "alerta", resumo=ruim).status_code == 400
    assert len(com_ia.ia.pedidos) == 1


def test_o_texto_da_refeicao_nunca_sai(com_ia):
    n = com_ia.por_email("ana@exemplo.com")
    post(n, "chave", provedor="openai", chave=CHAVE)
    post(n, "ligar", ligada=True)
    resumo = {"dia": "2026-07-21", "agua": {"bebidoMl": 900, "metaMl": 2500}, "refeicoes": [{"tipo": "almoco", "hora": "12:30", "descricao": "feijoada"}]}
    assert post(n, "diario", resumo=resumo).json()["texto"] == "Beba água."
    req = com_ia.ia.pedidos[-1]
    assert "feijoada" not in req.content.decode() and req.headers["authorization"] == f"Bearer {CHAVE}"
    assert json.loads(req.content)["model"] == "gpt-4o-mini"


def test_erro_do_provedor_nao_leva_a_chave(com_ia, capsys):
    n = pronta(com_ia)
    for codigo, trecho in ((401, "recusou a chave"), (404, "modelo"), (429, "limite"), (500, "erro"), (302, "erro")):
        com_ia.ia.codigo = codigo
        r = post(n, "testar")
        assert r.status_code == 409 and trecho in r.json()["erro"] and CHAVE not in r.text
    assert CHAVE not in "".join(capsys.readouterr())


def test_o_que_entra_e_conferido(com_ia):
    n = com_ia.por_email("ana@exemplo.com")
    for corpo in ({"provedor": "anthropic", "chave": "curta"}, {"provedor": "anthropic", "chave": "sk 123 com espaço aqui"},
                  {"provedor": "http://192.168.0.1", "chave": CHAVE}, {"provedor": ["x"], "chave": CHAVE}):
        assert post(n, "chave", **corpo).status_code == 400
    assert post(n, "modelo", provedor="anthropic", modelo="x; rm").status_code == 400
    assert post(n, "ligar", ligada="sim").status_code == 400
    assert post(n, "qualquer", provedor="anthropic").status_code == 400
    assert n.post("/api/ia/ligar", json={"ligada": True}).status_code == 403          # sem o cabeçalho do site


def test_ligar_e_apagar_ficam_no_historico(com_ia):
    n = pronta(com_ia)
    post(n, "ligar", ligada=False)
    eventos = [a["evento"] for a in n.get("/api/conta").json()["acessos"]]
    assert "IA ligada" in eventos and "IA desligada" in eventos
    assert post(n, "chave", provedor="anthropic", chave="").json()["configurada"] is False


def test_ha_um_teto_de_pedidos(com_ia):
    n = pronta(com_ia)
    codigos = [post(n, "alerta", resumo=RESUMO).status_code for _ in range(42)]
    assert codigos[:40] == [200] * 40 and codigos[40:] == [429, 429]
