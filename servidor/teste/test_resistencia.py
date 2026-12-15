"""O que uma pessoa (ou um arquivo ruim) NÃO pode fazer com o servidor das outras."""
import gzip
import io
import json
import threading
import time
import zipfile

import pytest
from conftest import CAB
from zay import __main__ as mod
from zay import pessoa as mod_pessoa
from zay.cofre import ErroCofre
from zay.contas import Contas
from zay.motor import importador
from zay.pessoa import Pessoas, SemEspaco

AGUA = {"acao": "agua", "dados": {"data": "2026-12-15", "ml": 333}}


def metrica(nome, quando, qty=10, **mais):
    return {"data": {"metrics": [{"name": nome, "units": "count", "data": [{"date": quando, "qty": qty, "source": "Watch", **mais}]}]}}


def exportado(xml="", **arquivos):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("apple_health_export/export.xml", f"<HealthData>{xml}</HealthData>")
        for nome, v in arquivos.items():
            z.writestr("apple_health_export/" + nome.replace("__", "/").replace("_csv", ".csv").replace("_gpx", ".gpx"), v)
    return b.getvalue()


def pronto(mundo, email="ana@exemplo.com"):
    n = mundo.por_email(email)
    return n, mundo.pessoas.de(mundo.contas.id_do_email(email))


# ------------------------------------------------------------- memória ---

@pytest.mark.parametrize("xml", [
    '<Workout workoutActivityType="HKWorkoutActivityTypeWalking">' + '<WorkoutEvent type="x"/>' * 900000 + "</Workout>",
    '<Record type="' + "a" * (17 * 1024 * 1024) + '"/>'])
def test_export_com_item_sem_fim_para_no_teto(xml):
    with pytest.raises(ValueError, match="grande demais"):
        list(importador.ler_export(io.BytesIO(exportado(xml))))


def test_ecg_gigante_fica_de_fora_e_o_normal_entra():
    ecg = "Nome,Ana\nData,2026-12-01 10:00:00 -0300\nTaxa,512 hertz\n\n" + "0.1\n" * 1000
    b = exportado(electrocardiograms__a_csv=ecg, electrocardiograms__b_csv=ecg + "0.1\n" * 5_000_000)
    eventos = [e for lote in importador.ler_export(io.BytesIO(b)) for e in lote["eventos"]]
    assert len(eventos) == 1 and "Ana" not in json.dumps(eventos)


def test_envio_que_derruba_o_servidor_desiste_na_terceira(mundo, monkeypatch):
    _, p = pronto(mundo)
    _, _, rid = p.receber(json.dumps(metrica("step_count", "2026-12-15 10:00:00 -0300")).encode(), {})

    class Morreu(BaseException):
        """Como o sistema matando o processo: nenhum `except Exception` vê."""

    def morrer(*_):
        raise Morreu
    with monkeypatch.context() as m:
        m.setattr(mod_pessoa.ingestao, "normalizar", morrer)
        for _ in range(2):
            with pytest.raises(Morreu):
                p.traduzir(rid)
            assert p.pendentes() == [rid]
        p.traduzir(rid)
    assert p.pendentes() == []
    con = p.saude()
    assert tuple(con.execute("SELECT status, erro FROM recebimentos").fetchone()) == ("erro", "Interrompido")
    con.close()


def test_json_enorme_comprimido_nao_passa(mundo):
    n, _ = pronto(mundo)
    r = n.post("/hae", content=gzip.compress(b'{"a":"' + b"x" * (33 * 1024 * 1024) + b'"}'),
               headers={"X-Zay-Token": mundo.token(n), "Content-Encoding": "gzip"})
    assert r.status_code == 413


# --------------------------------------------------------------- disco ---

def test_um_historico_por_vez_e_dentro_do_limite(mundo):
    _, p = pronto(mundo)
    entrou, solta = threading.Event(), threading.Event()

    def devagar():
        yield b"PK"
        entrou.set()
        solta.wait(10)
    t = threading.Thread(target=lambda: pytest.raises(ValueError, p.guardar_export, devagar()))
    t.start()
    assert entrou.wait(10)
    with pytest.raises(ValueError, match="já há um histórico"):
        p.guardar_export(iter([b"x"]))
    solta.set()
    t.join()
    p._limite = p.ocupado() + 100
    with pytest.raises(SemEspaco):
        p.guardar_export(iter([b"x" * 101]))
    assert not list(p.pasta.rglob("*.parte"))


def test_banco_derivado_tambem_respeita_o_limite(mundo, monkeypatch):
    _, p = pronto(mundo)
    monkeypatch.setattr(importador, "TAMANHO_LOTE", 500)
    xml = "".join(f'<Record type="HKQuantityTypeIdentifierStepCount" sourceName="W" unit="count" value="1" startDate="2026-01-01 00:{m:02}:{s:02} -0300"'
                  f' endDate="2026-01-01 00:{m:02}:{s:02} -0300"/>' for m in range(60) for s in range(60))
    rid = p.guardar_export(iter([exportado(xml)]))
    p._limite = p.ocupado() + 200_000
    p.traduzir(rid)
    con = p.saude()
    assert con.execute("SELECT erro FROM recebimentos").fetchone()[0] == "SemEspaco"
    assert 0 < con.execute("SELECT COUNT(*) FROM amostras").fetchone()[0] < 3600
    con.close()


def test_disco_do_servidor_cheio_recusa_com_aviso(mundo, monkeypatch):
    n, p = pronto(mundo)
    t = mundo.token(n)
    mundo.enviar(t)
    mundo.pessoas.fila.join()
    antes = mod.backup(mundo.config)
    livre = type("U", (), {"free": 10 * 1024 * 1024})
    monkeypatch.setattr(mod_pessoa.shutil, "disk_usage", lambda _: livre)
    r = mundo.enviar(t, json.dumps(metrica("step_count", "2026-12-15 10:00:00 -0300")).encode())
    assert r.status_code == 507 and "sem espaço" in r.json()["erro"]
    with pytest.raises(mod.cfg.ErroConfig, match="GB livres"):
        mod.backup(mundo.config)
    assert antes.exists()                                             # o último bom não foi sacrificado


# ----------------------------------------- o problema de um não é de todos ---

def estragar(p):
    arq = p.pasta / "saude.db"
    for resto in ("-wal", "-shm"):
        arq.with_name(arq.name + resto).unlink(missing_ok=True)
    arq.write_bytes(b"estragado" * 2000)


def test_banco_estragado_de_um_nao_derruba_os_outros(mundo, capsys):
    n, ana = pronto(mundo)
    mundo.enviar(mundo.token(n))
    m, bia = pronto(mundo, "bia@exemplo.com")
    mundo.enviar(mundo.token(m))
    mundo.pessoas.fila.join()
    bom = mod.backup(mundo.config)
    estragar(ana)
    novo = Pessoas(mundo.config.dados / "pessoas", mundo.contas, 10**9)
    novo.iniciar()
    assert "não abriu" in capsys.readouterr().out
    assert n.get("/api/retrato").status_code == 500 and m.get("/api/retrato").status_code == 200
    assert mod.backup(mundo.config) is None and mod.conferir(mundo.config) == 1
    import tarfile
    with tarfile.open(next(bom.parent.glob("*-incompleto.tar"))) as tar:
        nomes = tar.getnames()
    assert f"pessoas/{bia.id}/saude.db" in nomes and f"pessoas/{ana.id}/saude.db" not in nomes
    assert [x for x in nomes if x.startswith(f"pessoas/{ana.id}/brutos/")]            # o que não se refaz foi junto
    for _ in range(4):
        mod.backup(mundo.config)
    assert bom.exists() and len(list(bom.parent.glob("*-incompleto.tar"))) == 1


def test_backup_com_conta_saindo_no_meio(mundo, monkeypatch):
    n, ana = pronto(mundo)
    mundo.enviar(mundo.token(n))
    m, _ = pronto(mundo, "bia@exemplo.com")
    mundo.enviar(mundo.token(m))
    mundo.pessoas.fila.join()
    real = mod._guardar_pessoa

    def saindo(c, contas, pid, t, tar):
        if pid == ana.id:
            mundo.contas.apagar(pid)
            mundo.pessoas.esquecer(pid)
        real(c, contas, pid, t, tar)
    monkeypatch.setattr(mod, "_guardar_pessoa", saindo)
    assert mod.backup(mundo.config)


# ------------------------------------------------------------ data torta ---

@pytest.mark.parametrize("quando", ["2026-12-15 99:00:00 -0300", "2026-13-45 10:00:00 -0300", "ontem", "0000-00-00", "2026-12-15", 1e30, -5, None, "x" * 5000])
def test_data_torta_nao_trava_a_tela(mundo, quando):
    n, _ = pronto(mundo)
    t = mundo.token(n)
    corpo = {"data": {"metrics": [
        {"name": nome, "units": "count", "data": [{"date": quando, "qty": 5, "Min": 50, "Avg": 60, "Max": 70, "source": "W", "startDate": quando,
                                                   "endDate": quando, "value": "Core", "sleepStart": quando, "sleepEnd": quando}]}
        for nome in ("step_count", "heart_rate", "active_energy", "sleep_analysis", "vo2_max")],
        "workouts": [{"id": "T", "name": "Caminhada", "start": quando, "end": quando, "duration": 60,
                      "heartRateData": [{"date": quando, "Avg": 100, "Min": 90, "Max": 110}], "route": [{"latitude": 1, "longitude": 1, "timestamp": quando}]}]}}
    for agrupamento in ("hours", "none"):
        assert mundo.enviar(t, json.dumps({**corpo, "n": agrupamento}).encode(), **{"automation-aggregation": agrupamento}).status_code == 200
    assert mundo.enviar(t, json.dumps(metrica("step_count", "2026-12-14 10:00:00 -0300", 1234)).encode(),
                        **{"automation-aggregation": "hours"}).status_code == 200
    mundo.pessoas.fila.join()
    r = n.get("/api/retrato")
    assert r.status_code == 200 and n.get("/api/resumo").status_code == 200 and n.get("/api/conta/exportar").status_code == 200
    d = r.json()
    assert d["dias"]["2026-12-14"]["passos"] == 1234 and d["horas"]["2026-12-14"][10]["passos"] == 1234
    assert all(len(k) == 10 and k[4] == "-" for k in d["dias"])


# ------------------------------------------------------ quem saiu, saiu ---

def test_conta_apagada_nao_volta_para_o_disco(mundo, monkeypatch):
    n, p = pronto(mundo)
    mundo.enviar(mundo.token(n))
    mundo.pessoas.fila.join()
    no_meio, real = threading.Event(), mod_pessoa.retrato.montar

    def devagar(con):
        no_meio.set()
        time.sleep(.5)
        return real(con)
    monkeypatch.setattr(mod_pessoa.retrato, "montar", devagar)
    t = threading.Thread(target=p.retrato)
    t.start()
    assert no_meio.wait(10)
    mundo.contas.apagar(p.id)
    mundo.pessoas.esquecer(p.id)
    t.join()
    assert not p.pasta.exists()
    for grava in (p.retrato, p.saude, lambda: p.receber(b"{}", {}), lambda: p.guardar_export(iter([b"x"]))):
        with pytest.raises((ErroCofre, OSError)):
            grava()
    assert not p.pasta.exists()


def test_exclusao_interrompida_termina_na_volta_e_o_backup_nao_ressuscita(mundo):
    n, p = pronto(mundo)
    mundo.enviar(mundo.token(n))
    pronto(mundo, "bia@exemplo.com")
    mundo.pessoas.fila.join()
    alvo = mod.backup(mundo.config)
    mundo.contas.apagar(p.id)                                         # e o servidor caiu antes de limpar o disco
    assert p.pasta.exists()
    Pessoas(mundo.config.dados / "pessoas", mundo.contas, 10**9).iniciar()
    assert not p.pasta.exists()
    mod.restaurar(mundo.config, alvo)
    contas = Contas(mundo.config.dados / "contas.db", mod.Chaveiro.ler(mundo.config.chaves))
    assert contas.id_do_email("ana@exemplo.com") is None and contas.id_do_email("bia@exemplo.com")
    assert not p.pasta.exists()


def test_quem_nao_aceitou_o_termo_tambem_pode_sair(mundo):
    n = mundo.por_email("ana@exemplo.com", cadastrar=False)
    assert n.post("/api/conta/apagar", json={"email": "ana@exemplo.com"}, headers=CAB).status_code == 200
    assert mundo.contas.ids() == []


# --------------------------------------------------- abas, códigos, export ---

def test_aba_velha_nao_le_nem_grava_na_conta_de_quem_entrou_depois(mundo):
    n = mundo.por_email("ana@exemplo.com")
    da_ana = n.get("/api/sessao").json()["pessoa"]["etiqueta"]
    assert n.get("/api/marcas", headers={"X-Zay-Conta": da_ana}).status_code == 200
    n.post("/api/sair", headers=CAB)
    c = mundo.pedir_codigo(n, "bia@exemplo.com")
    n.post("/api/entrar/codigo", json={"codigo": c}, headers=CAB)
    mundo.cadastrar(n)
    for r in (n.get("/api/marcas", headers={"X-Zay-Conta": da_ana}), n.get("/api/retrato", headers={"X-Zay-Conta": da_ana}),
              n.post("/api/preferencias", json={"tema": "x"}, headers={**CAB, "X-Zay-Conta": da_ana}),
              n.post("/api/conta/apagar", json={"email": "bia@exemplo.com"}, headers={**CAB, "X-Zay-Conta": da_ana})):
        assert (r.status_code, r.json()["motivo"]) == (409, "outra-conta")
    assert n.get("/api/preferencias").json() == {}
    assert mundo.contas.ids()[0] not in json.dumps(n.get("/api/sessao").json())


def test_pedir_codigo_com_o_email_de_alguem_nao_tranca_essa_pessoa(mundo):
    from fastapi.testclient import TestClient
    mau = TestClient(mundo.app, base_url=mundo.config.endereco, client=("100.64.0.9", 1))
    codigos = [mau.post("/api/entrar/email", json={"email": "ana@exemplo.com"}, headers=CAB).status_code for _ in range(20)]
    assert codigos[:4] == [200] * 4 and codigos[4] == 429
    assert mundo.por_email("ana@exemplo.com").get("/api/conta").status_code == 200


def test_exportar_leva_os_envios_originais(mundo):
    n, p = pronto(mundo)
    corpo = json.dumps(metrica("blood_glucose", "2026-12-15 10:00:00 -0300", 99)).encode()
    mundo.enviar(mundo.token(n), corpo)
    n.post("/api/preferencias", json={"tema": "ambar"}, headers=CAB)
    z = zipfile.ZipFile(io.BytesIO(n.get("/api/conta/exportar").content))
    assert z.testzip() is None
    originais = [x for x in z.namelist() if x.startswith("envios/")]
    assert len(originais) == 1 and gzip.decompress(z.read(originais[0])) == corpo
    assert json.loads(z.read("preferencias.json")) == {"tema": "ambar"}
