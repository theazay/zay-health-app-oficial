"""Os dados: cada um vê só os seus, nada em claro no disco, e os dois lugares (app e site) veem o mesmo."""
import gzip
import io
import json
import shutil
import tarfile
import zipfile
from dataclasses import replace
from datetime import datetime, timedelta

import pytest
from conftest import AQUI, BASE, CAB

from zay.__main__ import backup, conferir, nova_chave, reembrulhar, restaurar
from zay.cofre import BLOCO, Chaveiro, CofrePessoa, ErroCofre, abrir_banco
from zay.contas import Contas, normalizar_email
from zay.pessoa import Pessoa, Pessoas

AGUA = {"acao": "agua", "dados": {"dia": "2026-12-15", "hora": "10:00", "ml": 333}}


def em_disco(pasta):
    return b"".join(p.read_bytes() for p in pasta.rglob("*") if p.is_file())


# -------------------------------------------------------------- isolamento ---

def test_cada_um_ve_so_o_seu(mundo):
    ana, bia = mundo.por_email("ana@exemplo.com"), mundo.por_email("bia@exemplo.com")
    assert mundo.enviar(mundo.token(ana)).status_code == 200
    ana.post("/api/diario", json=AGUA, headers=CAB)
    assert ana.get("/api/retrato").json()["treinos"] and ana.get("/api/diario").json()["agua"][0]["ml"] == 333
    assert bia.get("/api/retrato").json()["treinos"] == [] and bia.get("/api/diario").json()["agua"] == []
    # mexer no que é da outra pelo id também não
    c = ana.get("/api/conta").json()
    bia.post("/api/aparelhos/revogar", json={"id": c["aparelhos"][0]["id"]}, headers=CAB)
    bia.post("/api/sessoes/encerrar", json={"id": c["sessoes"][0]["id"]}, headers=CAB)
    assert len(ana.get("/api/conta").json()["aparelhos"]) == 1 and ana.get("/api/marca").status_code == 200


def test_app_e_site_veem_a_mesma_coisa(mundo):
    site, app = mundo.por_email("ana@exemplo.com"), mundo.por_email("ana@exemplo.com")
    antes = app.get("/api/marca").json()["diario"]
    site.post("/api/diario", json=AGUA, headers=CAB)
    site.post("/api/preferencias", json={"fusaoTema": "monarca"}, headers=CAB)
    assert app.get("/api/marca").json()["diario"] != antes
    assert app.get("/api/diario").json()["agua"][0]["ml"] == 333
    assert app.get("/api/preferencias").json() == {"fusaoTema": "monarca"}


def test_pedido_de_outro_site(mundo):
    n = mundo.por_email("ana@exemplo.com")
    for cab in ({}, {"Origin": BASE}, {"X-Zay-Painel": "1"}, {"Origin": "https://mal.exemplo.com", "X-Zay-Painel": "1"}, {"Origin": "null", "X-Zay-Painel": "1"}):
        assert n.post("/api/diario", json=AGUA, headers=cab).status_code == 403, cab
    assert n.get("/api/marca", headers={"Host": "mal.exemplo.com"}).status_code == 421
    assert n.get("/api/diario").json()["agua"] == []


# ------------------------------------------------------------------ iPhone ---

def test_token_do_iphone_so_envia(mundo):
    ana = mundo.por_email("ana@exemplo.com")
    r = ana.post("/api/aparelhos/criar", json={"nome": "iPhone"}, headers=CAB).json()
    assert r["url"] == BASE + "/hae" and r["token"] in r["automacoes"][0]["link"]
    assert mundo.enviar("zh_errado").status_code == 401
    assert mundo.enviar(r["token"]).json()["ok"] and mundo.enviar(r["token"]).json()["duplicado"]
    for rota in ("/api/retrato", "/api/conta"):
        assert mundo.navegador().get(rota, headers={"X-Zay-Token": r["token"]}).status_code == 401
    aparelho = ana.get("/api/conta").json()["aparelhos"][0]
    assert aparelho["usado_em"] and "token" not in aparelho
    ana.post("/api/aparelhos/revogar", json={"id": aparelho["id"]}, headers=CAB)
    assert mundo.enviar(r["token"], b'{"data": {}}').status_code == 401


def test_envio_ruim_e_bomba_gzip(mundo, monkeypatch):
    t = mundo.token(mundo.por_email("ana@exemplo.com"))
    assert mundo.enviar(t, b"nao e json").status_code == 400
    ok = gzip.compress((AQUI / "amostras" / "ilustrativo_basico.json").read_bytes())
    assert mundo.enviar(t, ok, **{"Content-Encoding": "gzip"}).status_code == 200
    assert mundo.enviar(t, ok[:50], **{"Content-Encoding": "gzip"}).status_code == 400
    import zay.web
    monkeypatch.setattr(zay.web, "MAX_ENVIO", 100_000)
    assert mundo.enviar(t, gzip.compress(b" " * 50_000_000), **{"Content-Encoding": "gzip"}).status_code == 413
    assert mundo.enviar(t, b" " * 200_000).status_code == 413


def test_limite_de_espaco(outro_mundo):
    m = outro_mundo(limite_gb=0.00001)
    t = m.token(m.por_email("ana@exemplo.com"))
    assert m.enviar(t).status_code == 507


# -------------------------------------------------------------- export.zip ---

XML = """<?xml version="1.0"?>{dtd}<HealthData locale="pt_BR">
<Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" value="{v}"
 startDate="2024-01-02 10:00:00 -0300" endDate="2024-01-02 10:05:00 -0300"/></HealthData>"""


def export(v="120", dtd=""):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        # hora fixa: com a do momento, dois zips iguais podiam sair com bytes diferentes e o repetido não era visto
        z.writestr(zipfile.ZipInfo("apple_health_export/export.xml", (2026, 1, 1, 0, 0, 0)), XML.format(v=v, dtd=dtd), zipfile.ZIP_DEFLATED)
    return b.getvalue()


def test_importar_o_historico(mundo):
    n = mundo.por_email("ana@exemplo.com")
    assert n.post("/api/importar", content=b"nao e zip", headers=CAB).status_code == 400
    assert n.post("/api/importar", content=export(), headers=CAB).json()["recebimento"]
    mundo.pessoas.fila.join()
    assert n.get("/api/resumo").json()["totais"]["amostras"] == 1
    assert n.post("/api/importar", content=export(), headers=CAB).json()["duplicado"]


def test_bomba_xml_nao_derruba(mundo):
    n = mundo.por_email("ana@exemplo.com")
    dtd = '<!DOCTYPE HealthData [<!ENTITY a "' + "x" * 1000 + '">' + "".join(
        f'<!ENTITY {chr(98 + i)} "{("&" + chr(97 + i) + ";") * 40}">' for i in range(6)) + "]>"
    n.post("/api/importar", content=export("&g;", dtd), headers=CAB)
    mundo.pessoas.fila.join()
    assert n.get("/api/resumo").json()["totais"]["erros"] == 1


# ---------------------------------------------------------------- no disco ---

def test_nada_em_claro_no_disco(mundo):
    n = mundo.por_email("ana.silva@exemplo.com")
    t = mundo.token(n)
    mundo.enviar(t)
    n.post("/api/diario", json={"acao": "refeicao", "dados": {"dia": "2026-12-15", "hora": "12:00", "tipo": "almoco",
                                                              "descricao": "feijoada secreta", "itens": []}}, headers=CAB)
    assert n.get("/api/diario").json()["refeicoes"], "o teste precisa ter gravado a refeição"
    n.get("/api/retrato")
    tudo = em_disco(mundo.config.dados)
    for claro in (b"ana.silva", b"feijoada", b"step_count", b"heart_rate", b"SQLite format 3", b"\x1f\x8b\x08\x00", t.encode(),
                  n.cookies["__Host-zh"].encode()):
        assert claro not in tudo, claro


def test_arquivo_trocado_cortado_ou_mexido_nao_abre(tmp_path):
    c, outra, arq = CofrePessoa(b"1" * 32), CofrePessoa(b"2" * 32), tmp_path / "x"
    for dado in (b"", b"a", b"b" * BLOCO, b"c" * (BLOCO * 2 + 7)):
        c.gravar(arq, "r", [dado[:5], dado[5:]])
        assert c.ler(arq, "r") == dado
        bruto = arq.read_bytes()
        for cofre, rotulo in ((outra, "r"), (c, "outro")):
            with pytest.raises(ErroCofre):
                cofre.ler(arq, rotulo)
        cortado = bruto[:36 + BLOCO + 16] if len(dado) > BLOCO else bruto[:-1]
        for ruim in (cortado, bruto[:-1] + bytes([bruto[-1] ^ 1]), bruto + b"z"):
            arq.write_bytes(ruim)
            with pytest.raises(ErroCofre):
                c.ler(arq, "r")


def test_banco_de_uma_nao_abre_com_a_chave_da_outra(mundo):
    mundo.por_email("ana@exemplo.com")
    mundo.por_email("bia@exemplo.com")
    ana, bia = (mundo.pessoas.de(i) for i in mundo.contas.ids())
    with pytest.raises(ErroCofre):
        bia.cofre.banco(ana.pasta / "diario.db")
    # e nem a DEK embrulhada de uma serve no lugar da da outra
    with mundo.contas._con() as con:
        linhas = con.execute("SELECT id, chave_id, dek FROM pessoas ORDER BY criada_em, rowid").fetchall()
    with pytest.raises(ErroCofre):
        Chaveiro.ler(mundo.config.chaves).desembrulhar(linhas[0]["chave_id"], linhas[0]["dek"], linhas[1]["id"])


# ---------------------------------------------------------- conta e backup ---

def test_exportar_e_apagar(mundo):
    n = mundo.por_email("ana@exemplo.com")
    t = mundo.token(n)
    mundo.enviar(t)
    z = zipfile.ZipFile(io.BytesIO(n.get("/api/conta/exportar").content))
    assert json.loads(z.read("saude.json"))["treinos"] and json.loads(z.read("conta.json"))["conta"]["email"] == "ana@exemplo.com"
    pid = mundo.contas.ids()[0]
    assert n.post("/api/conta/apagar", json={"email": "errado"}, headers=CAB).status_code == 400
    assert n.post("/api/conta/apagar", json={"email": "ana@exemplo.com"}, headers=CAB).status_code == 200
    assert mundo.contas.ids() == [] and not (mundo.config.dados / "pessoas" / pid).exists()
    assert n.get("/api/marca").status_code == 401 and mundo.enviar(t).status_code == 401


def test_backup_restaura_e_nao_leva_a_chave(mundo, tmp_path):
    n = mundo.por_email("ana@exemplo.com")
    mundo.enviar(mundo.token(n))
    n.post("/api/diario", json=AGUA, headers=CAB)
    alvo = backup(mundo.config)
    nova = tmp_path / "restaurado"
    with tarfile.open(alvo) as tar:
        assert not [x for x in tar.getnames() if "chaves" in x]
        tar.extractall(nova, filter="data")
    assert b"SQLite format 3" not in em_disco(nova)
    shutil.copy(mundo.config.chaves, nova / "chaves.json")
    contas = Contas(nova / "contas.db", Chaveiro.ler(nova / "chaves.json"))
    pid = contas.ids()[0]
    p = Pessoa(nova / "pessoas", pid, contas.dek(pid), 10**9)
    assert json.loads(gzip.decompress(p.retrato()))["treinos"]
    assert conferir(mundo.config) == 0


def test_restaurar_volta_no_tempo_e_recusa_o_que_nao_serve(mundo, tmp_path):
    n = mundo.por_email("ana@exemplo.com")
    mundo.enviar(mundo.token(n))
    n.post("/api/diario", json=AGUA, headers=CAB)
    c, pid = mundo.config, mundo.contas.ids()[0]
    alvo = backup(c)
    n.post("/api/diario", json={**AGUA, "ml": 999}, headers=CAB)

    def copos():
        from zay.motor import diario
        contas = Contas(c.dados / "contas.db", Chaveiro.ler(c.chaves))
        return len(diario.ler(Pessoas(c.dados / "pessoas", contas, 10**9).de(pid))["agua"])

    depois = copos()
    # um tar que tenta escrever fora da pasta, e um arquivo qualquer: nada muda
    mau, fora = tmp_path / "mau.tar", tmp_path / "x"
    fora.write_text("x")
    with tarfile.open(mau, "w") as tar:
        tar.add(fora, "pessoas/../../fora")
    for ruim in (mau, fora, tmp_path / "nao-existe.tar"):
        with pytest.raises(ErroCofre):
            restaurar(c, ruim)
    # backup feito com outra chave-mestra: recusa antes de trocar
    outra = tmp_path / "outra.json"
    Chaveiro.criar(outra)
    with pytest.raises(ErroCofre):
        restaurar(replace(c, chaves=outra), alvo)
    assert copos() == depois and not list(c.dados.glob("restaurando-*")) and not list(c.dados.glob("antes-*"))
    restaurar(c, alvo)
    assert copos() == depois - 1 and conferir(c) == 0
    assert len(list(c.dados.glob("antes-da-restauracao-*/contas.db"))) == 1


def test_trocar_a_chave_mestra(mundo):
    n = mundo.por_email("ana@exemplo.com")
    n.post("/api/diario", json=AGUA, headers=CAB)
    antiga = json.loads(mundo.config.chaves.read_text())["chaves"]["k1"]
    nova_chave(mundo.config)
    reembrulhar(mundo.config)
    d = json.loads(mundo.config.chaves.read_text())
    assert d["atual"] == "k2" and d["chaves"]["k1"] == antiga
    so_nova = Chaveiro("k2", {"k2": __import__("base64").b64decode(d["chaves"]["k2"])})
    contas = Contas(mundo.config.dados / "contas.db", so_nova)
    from zay.motor import diario
    assert diario.ler(Pessoas(mundo.config.dados / "pessoas", contas, 10**9).de(contas.ids()[0]))["agua"][0]["ml"] == 333
    with pytest.raises(ErroCofre):
        abrir_banco(mundo.config.dados / "contas.db", Chaveiro("k1", {"k1": __import__("base64").b64decode(antiga)}).chaves_das_contas()[0])


def test_servidor_que_caiu_retoma_a_fila(mundo):
    mundo.por_email("ana@exemplo.com")
    p = mundo.pessoas.de(mundo.contas.ids()[0])
    _, _, rid = p.receber((AQUI / "amostras" / "ilustrativo_basico.json").read_bytes(), {})
    assert p.pendentes() == [rid]                                     # guardado, ninguém traduziu
    novo = Pessoas(mundo.config.dados / "pessoas", mundo.contas, 10**9)
    novo.iniciar()
    novo.fila.join()
    assert p.pendentes() == [] and p.resumo()["totais"]["treinos"] == 1


def test_email():
    assert normalizar_email(" Ana.Silva+x@Exemplo.COM ") == "ana.silva+x@exemplo.com"
    for ruim in ("", "a", "a@b", "a@@b.com", "a b@c.com", "a@b.com\nBcc: x@y.com", "<a@b.com>", None, "á@b.com", "a@b.com,c@d.com"):
        with pytest.raises(ValueError):
            normalizar_email(ruim)


def test_peso_registrado(mundo):
    n = mundo.por_email("ana@exemplo.com")

    def peso(acao="peso", **d):
        return n.post("/api/diario", json={"acao": acao, "dados": d}, headers=CAB)
    hoje = datetime.now().strftime("%Y-%m-%d")
    assert peso(dia=hoje, kg=82.55).json()["pesos"] == [{"dia": hoje, "kg": 82.55}]
    assert peso(dia=hoje, kg=81).json()["pesos"] == [{"dia": hoje, "kg": 81}]           # um por dia: o novo fica no lugar
    assert peso(dia="2026-01-02", kg=None).json()["pesos"][0] == {"dia": "2026-01-02", "kg": None}
    for ruim in ({"kg": 80}, {"dia": hoje}, {"dia": hoje, "kg": 500}, {"dia": hoje, "kg": "80"}, {"dia": hoje, "kg": True},
                 {"dia": "2026-02-30", "kg": 80}, {"dia": "2099-01-01", "kg": 80}):
        assert peso(**ruim).status_code == 400, ruim
    assert [p["dia"] for p in peso("apagar-peso", dia="2026-01-02").json()["pesos"]] == [hoje]
    outra = mundo.por_email("bia@exemplo.com")
    assert outra.get("/api/diario").json()["pesos"] == []


def test_automacoes_pedem_envio_frequente(mundo):
    r = mundo.por_email("ana@exemplo.com").post("/api/aparelhos/criar", json={"nome": "iPhone"}, headers=CAB).json()
    link = {a["titulo"]: a["link"] for a in r["automacoes"]}
    assert "syncinterval=minutes&syncquantity=5&" in link["Métricas de saúde"]
    assert "syncinterval=minutes&syncquantity=15&" in link["Treinos"] and "syncinterval=minutes&syncquantity=15&" in link["Fases do sono (detalhe)"]
    reforco = link.pop("VO₂ máx e peso (reforço)")
    assert all("period=none" in x for x in link.values())        # ontem e hoje: o relógio entrega atrasado
    # o reforço busca só as duas medidas raras, nos 7 dias anteriores, no mesmo resumo por hora das métricas
    assert "&period=previous7days&" in reforco and "&metrics=VO2%20Max,Weight%20%26%20Body%20Mass&" in reforco
    assert "&aggregatedata=true&interval=hours&" in reforco and "&syncinterval=hours&syncquantity=6&" in reforco
    assert [a["titulo"] for a in r["automacoes"] if a["recomendada"]] == ["Métricas de saúde", "VO₂ máx e peso (reforço)", "Treinos"]


def test_o_reforco_recupera_a_medida_perdida_sem_duplicar(mundo):
    """O VO₂ máx de 5 dias atrás não veio no envio de "ontem e hoje". O reforço manda os 7 dias anteriores no mesmo resumo
    por hora: entra, e quando a mesma hora chega de novo vale a última, sem virar duas medidas."""
    n = mundo.por_email("ana@exemplo.com")
    token = mundo.token(n)
    dia = f"{datetime.now() - timedelta(days=5):%Y-%m-%d}"

    def vo2(valor, fonte="Apple Watch"):
        ponto = {"date": f"{dia} 07:00:00 -0300", "qty": valor, "source": fonte}
        corpo = {"data": {"metrics": [{"name": "vo2_max", "units": "ml/(kg·min)", "data": [ponto]}]}}
        cab = {"automation-aggregation": "hours", "automation-period": "previous7days"}
        assert mundo.enviar(token, json.dumps(corpo).encode(), **cab).status_code == 200
        return n.get("/api/retrato").json()["dias"][dia]["vo2max"]
    assert [vo2(v) for v in (41.3, 41.3, 42.0)] == [41.3, 41.3, 42.0]
    # o app muda a lista de fontes da mesma hora ("Apple Watch" vira "Apple Watch|iPhone"): continua uma medida só,
    # e não a média das duas
    assert vo2(43.0, "Apple Watch|iPhone") == 43.0
    assert n.get("/api/resumo").json()["totais"]["amostras"] == 1


def test_corpo_ja_visto_e_repetido_mesmo_com_outro_no_meio(mundo):
    """A mesma automação pode mandar o período em partes (ontem, hoje, ontem, hoje), e ferramentas/levar.py pode rodar de novo.
    O corpo já visto não se grava outra vez, nem passa por cima do que chegou depois dele."""
    n = mundo.por_email("ana@exemplo.com")
    token = mundo.token(n)
    dias = [f"{datetime.now() - timedelta(days=k):%Y-%m-%d}" for k in (1, 0)]

    def passos(dia, valor, automacao="metricas"):
        corpo = {"data": {"metrics": [{"name": "step_count", "units": "count", "data": [{"date": f"{dia} 08:00:00 -0300", "qty": valor}]}]}}
        cab = {"automation-aggregation": "hours", "automation-id": automacao}
        r = mundo.enviar(token, json.dumps(corpo).encode(), **cab)
        assert r.status_code == 200
        return bool(r.json().get("duplicado"))
    assert [passos(d, v) for d, v in [(dias[0], 300), (dias[1], 200)] * 3] == [False, False, True, True, True, True]
    assert passos(dias[0], 820, "outra") is False and passos(dias[0], 300) is True          # o velho, de novo, não vence o novo
    assert n.get("/api/retrato").json()["dias"][dias[0]]["passos"] == 820


def test_retrato_guardado_pela_versao_anterior_nao_e_servido(mundo, monkeypatch):
    """O formato do retrato mudou (a HRV por hora). O que a versão anterior guardou não tem ela, e quem só importou o
    histórico não manda envio novo que o refaça: a versão do retrato sobe e o guardado deixa de valer."""
    from zay import pessoa as modulo
    from zay.motor import retrato
    n = mundo.por_email("ana@exemplo.com")
    hoje = f"{datetime.now():%Y-%m-%d}"
    corpo = {"data": {"metrics": [{"name": "heart_rate_variability", "units": "ms", "data": [{"date": f"{hoje} 02:00:00 -0300", "qty": 61.0}]}]}}
    assert mundo.enviar(mundo.token(n), json.dumps(corpo).encode(), **{"automation-aggregation": "hours"}).status_code == 200
    atual, montar = modulo.VERSAO_RETRATO, retrato.montar

    def sem_hrv_por_hora(con):                    # o retrato como a versão 1 o montava
        obj = montar(con)
        for horas in obj["horas"].values():
            for h in horas:
                h.pop("vfc", None)
        return obj
    monkeypatch.setattr(modulo, "VERSAO_RETRATO", 1)
    monkeypatch.setattr(retrato, "montar", sem_hrv_por_hora)
    velho = n.get("/api/retrato").json()
    assert velho["marca"].startswith("1.") and "vfc" not in velho["horas"][hoje][2]
    monkeypatch.setattr(modulo, "VERSAO_RETRATO", atual)
    monkeypatch.setattr(retrato, "montar", montar)
    novo = n.get("/api/retrato").json()
    assert atual >= 2 and novo["marca"].startswith(f"{atual}.") and novo["horas"][hoje][2]["vfc"] == 61.0
    assert n.get("/api/marca").json()["marca"] == novo["marca"]        # o site pergunta a marca e, vendo outra, busca de novo


def test_a_hrv_chega_por_hora_para_separar_a_da_noite(mundo):
    """A idade biológica compara a HRV da noite: o retrato leva a de cada hora, e a do dia todo continua a média."""
    n = mundo.por_email("ana@exemplo.com")
    hoje = f"{datetime.now():%Y-%m-%d}"
    pontos = [{"date": f"{hoje} {h:02d}:00:00 -0300", "qty": v} for h, v in ((2, 61.26), (4, 58.0), (15, 30.0))]
    corpo = {"data": {"metrics": [{"name": "heart_rate_variability", "units": "ms", "data": pontos}]}}
    assert mundo.enviar(mundo.token(n), json.dumps(corpo).encode(), **{"automation-aggregation": "hours"}).status_code == 200
    d = n.get("/api/retrato").json()
    assert d["dias"][hoje]["vfc"] == 49.75
    assert [d["horas"][hoje][h].get("vfc") for h in (2, 3, 4, 15)] == [61.3, None, 58.0, 30.0]


def _importar_hrv(mundo, n, leituras):
    """Importa um export do app Saúde só com leituras de HRV: [(dia, "hh:mm", ms)]."""
    xml = "".join(
        f'<Record type="HKQuantityTypeIdentifierHeartRateVariabilitySDNN" sourceName="Watch" unit="ms" value="{v}"'
        f' startDate="{dia} {hm}:00 -0300" endDate="{dia} {hm}:59 -0300"/>' for dia, hm, v in leituras)
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("apple_health_export/export.xml", f'<?xml version="1.0"?><HealthData locale="pt_BR">{xml}</HealthData>')
    assert n.post("/api/importar", content=b.getvalue(), headers=CAB).json()["recebimento"]
    mundo.pessoas.fila.join()


def _enviar_por_hora(mundo, token, metrica, unidade, pontos):
    """Um envio do Health Auto Export resumido por hora: [(dia, hora, valor)]."""
    dados = [{"date": f"{dia} {h:02d}:00:00 -0300", "qty": v} for dia, h, v in pontos]
    corpo = {"data": {"metrics": [{"name": metrica, "units": unidade, "data": dados}]}}
    assert mundo.enviar(token, json.dumps(corpo).encode(), **{"automation-aggregation": "hours"}).status_code == 200


def test_a_hrv_por_hora_tambem_sai_do_historico_importado(mundo):
    """No export do app Saúde a HRV vem leitura a leitura: vira a média de cada hora, onde o Health Auto Export não cobre."""
    n = mundo.por_email("ana@exemplo.com")
    hoje = f"{datetime.now():%Y-%m-%d}"
    _importar_hrv(mundo, n, [(hoje, "03:10", 50), (hoje, "03:40", 60), (hoje, "16:05", 28)])
    d = n.get("/api/retrato").json()
    assert d["dias"][hoje]["vfc"] == 46.0
    assert [d["horas"][hoje][h].get("vfc") for h in (3, 4, 16)] == [55.0, None, 28.0]


def test_no_dia_que_o_health_auto_export_cobre_o_historico_nao_entra_na_hrv(mundo):
    """As leituras do export e o resumo por hora do Health Auto Export são a mesma medida. No dia em que há o resumo, o export
    não entra por cima dele nem ao lado; no dia que só o export tem, vale o export."""
    n = mundo.por_email("ana@exemplo.com")
    hoje, ontem = f"{datetime.now():%Y-%m-%d}", f"{datetime.now() - timedelta(days=1):%Y-%m-%d}"
    _enviar_por_hora(mundo, mundo.token(n), "heart_rate_variability", "ms", [(hoje, 2, 61.0)])
    _importar_hrv(mundo, n, [(hoje, "02:20", 20), (hoje, "03:10", 50), (ontem, "03:10", 44)])
    d = n.get("/api/retrato").json()
    assert d["dias"][hoje]["vfc"] == 61.0 and [d["horas"][hoje][h].get("vfc") for h in (2, 3)] == [61.0, None]
    assert d["dias"][ontem]["vfc"] == 44.0 and d["horas"][ontem][3]["vfc"] == 44.0


def test_a_hrv_por_hora_comeca_na_mesma_data_das_outras_medidas(mundo):
    """O retrato leva hora a hora só de 30/09/2025 em diante; antes disso vai o resumo do dia. A HRV segue a regra dos passos,
    venha do Health Auto Export ou do histórico importado."""
    n = mundo.por_email("ana@exemplo.com")
    token = mundo.token(n)
    antes, limite, sem_resumo = "2025-09-29", "2025-09-30", ("2025-09-27", "2025-10-02")
    _enviar_por_hora(mundo, token, "heart_rate_variability", "ms", [(antes, 2, 61.0), (limite, 2, 62.0)])
    _enviar_por_hora(mundo, token, "step_count", "count", [(antes, 2, 300), (limite, 2, 310)])
    _importar_hrv(mundo, n, [(sem_resumo[0], "03:10", 40), (sem_resumo[1], "03:10", 42)])
    d = n.get("/api/retrato").json()
    assert [d["dias"][k]["vfc"] for k in (antes, limite, *sem_resumo)] == [61.0, 62.0, 40.0, 42.0]      # o resumo do dia vai sempre

    def na_hora(dia, h):
        return d["horas"].get(dia, [{}] * 24)[h]
    assert na_hora(antes, 2) == {} and na_hora(limite, 2) == {"vfc": 62.0, "passos": 310}
    assert na_hora(sem_resumo[0], 3) == {} and na_hora(sem_resumo[1], 3) == {"vfc": 42.0}


def test_a_hora_que_veio_pela_metade_e_corrigida_pelo_envio_seguinte(mundo):
    """Com envio a cada 5 min a hora corrente chega várias vezes, cada vez maior: vale a última, sem somar."""
    n = mundo.por_email("ana@exemplo.com")
    token = mundo.token(n)
    hoje = f"{datetime.now():%Y-%m-%d}"

    def passos(qtd):
        corpo = {"data": {"metrics": [{"name": "step_count", "units": "count",
                                       "data": [{"date": f"{hoje} 00:00:00 -0300", "qty": qtd, "source": "iPhone"}]}]}}
        assert mundo.enviar(token, json.dumps(corpo).encode(), **{"automation-aggregation": "hours"}).status_code == 200
        return n.get("/api/retrato").json()["dias"][hoje]["passos"]
    assert [passos(q) for q in (100, 250, 400)] == [100, 250, 400]
