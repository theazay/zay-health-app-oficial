# -*- coding: utf-8 -*-
"""
Testes do receptor: parser puro, banco, painel e o servidor HTTP de verdade
numa porta livre de 127.0.0.1 (nada escuta na rede, nada toca a casa real).

Rodar na pasta do app:  python -m unittest discover -s teste -v
"""
import gzip
import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import parse_qsl, urlparse

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import banco_saude  # noqa: E402
import ingestao  # noqa: E402
import painel  # noqa: E402
import servidor  # noqa: E402
import vinculo  # noqa: E402

AMOSTRAS = Path(__file__).resolve().parent / "amostras"
TOKEN = "abcd-efgh-jkmn"
SEM_PROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def payload_basico():
    """Ilustrativo, montado com os nomes de campo documentados do formato v2."""
    return {"data": {
        "metrics": [
            {"name": "step_count", "units": "count", "data": [
                {"date": "2026-11-13 00:00:00 -0300", "qty": 8123, "source": "Ultra"},
                {"date": "2026-11-14 00:00:00 -0300", "qty": 4210, "source": "Ultra"}]},
            {"name": "heart_rate", "units": "count/min", "data": [
                {"date": "2026-11-14 08:00:00 -0300", "Min": 52, "Avg": 61.4, "Max": 88,
                 "source": "Ultra"}]},
            {"name": "blood_pressure", "units": "mmHg", "data": [
                {"date": "2026-11-14 09:00:00 -0300", "systolic": 120, "diastolic": 80}]},
            {"name": "sleep_analysis", "units": "hr", "data": [
                {"date": "2026-11-14 00:00:00 -0300", "totalSleep": 7.1, "asleep": 0,
                 "core": 3.9, "deep": 1.2, "rem": 2.0, "awake": 0.4, "inBed": 0,
                 "sleepStart": "2026-11-13 23:41:00 -0300",
                 "sleepEnd": "2026-11-14 07:12:00 -0300", "source": "Ultra"}]},
        ],
        "workouts": [{
            "id": "6F1B2C3D-0000-4000-8000-000000000001", "name": "Outdoor Run",
            "start": "2026-11-14 06:30:00 -0300", "end": "2026-11-14 07:05:00 -0300",
            "duration": 2100, "location": "Outdoor",
            "activeEnergyBurned": {"qty": 412.5, "units": "kcal"},
            "distance": {"qty": 5.62, "units": "km"},
            "heartRate": {"min": {"qty": 98, "units": "bpm"}, "avg": {"qty": 151, "units": "bpm"},
                          "max": {"qty": 178, "units": "bpm"}},
            "route": [{"latitude": -23.55, "longitude": -46.63, "altitude": 760,
                       "timestamp": "2026-11-14 06:30:05 -0300"}]}],
        "ecg": [{"classification": "Sinus Rhythm", "start": "2026-11-14 10:00:00 -0300",
                 "source": "ECG", "averageHeartRate": 64,
                 "voltageMeasurements": [{"date": 1763125200.0, "voltage": 0.1}]}],
    }}


# =============================================================== parser ======

class TestDatas(unittest.TestCase):
    def test_formato_do_app_vira_utc(self):
        utc, local = ingestao.ler_data("2026-11-14 21:57:00 -0300")
        self.assertEqual(utc, "2026-11-15T00:57:00+00:00")
        self.assertEqual(local, "2026-11-14 21:57:00 -0300")

    def test_doze_horas_com_espaco_estreito(self):
        self.assertEqual(ingestao.ler_data("2026-11-14 7:57:00 pm -0300")[0],
                         "2026-11-14T22:57:00+00:00")

    def test_iso_e_epoch(self):
        self.assertEqual(ingestao.ler_data("2026-11-14T21:57:00Z")[0], "2026-11-14T21:57:00+00:00")
        self.assertEqual(ingestao.ler_data(0)[0], "1970-01-01T00:00:00+00:00")
        self.assertEqual(ingestao.ler_data(1763125200000)[0], ingestao.ler_data(1763125200)[0])

    def test_fracao_de_segundo_nao_some(self):
        a = ingestao.ler_data(1763125200.25)[0]
        b = ingestao.ler_data(1763125200.75)[0]
        self.assertNotEqual(a, b)

    def test_mesmo_instante_em_fusos_diferentes_e_a_mesma_chave(self):
        self.assertEqual(ingestao.ler_data("2026-11-14 21:00:00 -0300")[0],
                         ingestao.ler_data("2026-11-15 00:00:00 +0000")[0])

    def test_lixo_nao_explode(self):
        self.assertEqual(ingestao.ler_data("ontem de noite"), ("ontem de noite", "ontem de noite"))
        self.assertEqual(ingestao.ler_data(None), (None, None))
        self.assertEqual(ingestao.ler_data(float("nan")), (None, None))
        self.assertEqual(ingestao.ler_data(True), (None, None))
        self.assertEqual(ingestao.ler_data({"x": 1}), (None, None))


class TestFonte(unittest.TestCase):
    def test_normalizacao(self):
        a = ingestao.normalizar_fonte("iPhone (64)|Ana’s Apple Watch")
        b = ingestao.normalizar_fonte("Ana's Apple Watch|iPhone (64)")
        self.assertEqual(a, b)
        self.assertEqual(ingestao.normalizar_fonte(None), "")
        self.assertEqual(ingestao.normalizar_fonte({"name": "X", "identifier": "y"}), "X")


class TestNormalizar(unittest.TestCase):
    def test_payload_basico(self):
        lote = ingestao.normalizar(payload_basico())
        por_nome = {}
        for a in lote["amostras"]:
            por_nome.setdefault(a["metrica"], []).append(a)
        self.assertEqual(len(por_nome["step_count"]), 2)
        fc = por_nome["heart_rate"][0]
        self.assertEqual((fc["minimo"], fc["media"], fc["maximo"], fc["valor"]), (52, 61.4, 88, 61.4))
        self.assertEqual(por_nome["blood_pressure"][0]["extra"], {"systolic": 120, "diastolic": 80})
        noite = lote["sono_noites"][0]
        self.assertEqual((noite["noite"], noite["profundo"]), ("2026-11-14", 1.2))
        t = lote["treinos"][0]
        self.assertEqual((t["energia"], t["distancia"], t["fc_media"], t["pontos_rota"]),
                         (412.5, 5.62, 151, 1))
        self.assertIn("Sinus Rhythm", lote["eventos"][0]["resumo"])

    def test_variantes_reais(self):
        lote = ingestao.normalizar(json.loads((AMOSTRAS / "variantes_reais.json").read_text("utf-8")))
        fc = [a for a in lote["amostras"] if a["metrica"] == "heart_rate"]
        self.assertEqual(len(fc), 2)
        self.assertTrue(all(a["fonte"] == "" for a in fc))           # sem 'source'
        repouso = [a for a in lote["amostras"] if a["metrica"] == "resting_heart_rate"][0]
        self.assertEqual(repouso["inicio_utc"], "2026-11-14T10:57:00+00:00")  # 12 h
        noite = lote["sono_noites"][0]                                # sem totalSleep
        self.assertEqual(noite["noite"], "2026-11-14")
        self.assertEqual(noite["core"], 4.1)
        self.assertEqual(noite["fonte"], "Ana's Apple Watch")
        mao = [a for a in lote["amostras"] if a["metrica"] == "handwashing"][0]
        self.assertEqual(mao["extra"], {"value": "Completed"})
        self.assertEqual(mao["fim_utc"], "2026-11-14T15:01:24+00:00")
        t = lote["treinos"][0]
        self.assertEqual((t["tipo_codigo"], t["energia_unid"], t["pontos_rota"]), ("52", "kJ", 2))
        alerta = lote["eventos"][0]
        self.assertEqual(alerta["secao"], "heartRateNotifications")
        self.assertTrue(alerta["chave"].startswith("k:low_heart_rate_notification|"))
        self.assertEqual(lote["avisos"], [])

    def test_sono_bruto_vira_segmento_com_cadeia_de_datas(self):
        lote = ingestao.normalizar({"data": {"metrics": [{"name": "sleep_analysis", "units": "hr",
            "data": [
                {"startDate": "2026-11-13 23:41:00 -0300", "endDate": "2026-11-14 00:10:00 -0300",
                 "value": "Core", "qty": 0.48, "source": "Ultra"},
                {"date": None, "start": "2026-11-14 00:10:00 -0300",
                 "end": "2026-11-14 00:40:00 -0300", "value": "REM", "qty": 0.5}]}]}})
        self.assertEqual(sorted(s["estagio"] for s in lote["sono_segmentos"]), ["Core", "REM"])

    def test_dia_e_chave_de_calendario(self):
        a = ingestao.normalizar({"data": {"metrics": [{"name": "step_count", "data": [
            {"date": "2026-11-13 00:00:00 -0300", "qty": 1}]}]}}, "days")["amostras"][0]
        b = ingestao.normalizar({"data": {"metrics": [{"name": "step_count", "data": [
            {"date": "2026-11-13 00:00:00 +0000", "qty": 1}]}]}}, "Days")["amostras"][0]
        self.assertEqual(a["chave_tempo"], b["chave_tempo"])     # viagem não duplica o dia
        c = ingestao.normalizar({"data": {"metrics": [{"name": "step_count", "data": [
            {"date": "2026-11-13 10:00:00 -0300", "qty": 1}]}]}}, "hours")["amostras"][0]
        self.assertEqual(c["chave_tempo"], "2026-11-13T13:00:00+00:00")

    def test_ecg_reenviado_nao_duplica(self):
        p1 = payload_basico()
        p2 = payload_basico()
        p2["data"]["ecg"][0]["voltageMeasurements"].append({"date": 1763125200.002, "voltage": 0.2})
        k1 = ingestao.normalizar(p1)["eventos"][0]["chave"]
        k2 = ingestao.normalizar(p2)["eventos"][0]["chave"]
        self.assertEqual(k1, k2)

    def test_secao_desconhecida_nao_se_perde(self):
        lote = ingestao.normalizar({"data": {"novidade2027": [{"x": 1}]}})
        self.assertEqual(lote["eventos"][0]["secao"], "novidade2027")
        self.assertTrue(lote["avisos"])

    def test_tipos_estranhos_nao_explodem(self):
        lote = ingestao.normalizar({"data": {"metrics": [None, 3, {"name": "x", "data": [None, 1,
            {"qty": 2}, {"date": "2026-11-14 00:00:00 -0300", "qty": "3,5"}]},
            {"name": "y", "data": "nada"}], "workouts": [None, {"name": "Yoga"}]}})
        self.assertEqual([a["valor"] for a in lote["amostras"]], [3.5])
        self.assertEqual(len(lote["treinos"]), 1)
        with self.assertRaises(ValueError):
            ingestao.normalizar([1, 2])
        self.assertTrue(ingestao.normalizar({"data": {"metrics": "x"}})["avisos"])

    def test_treino_repetido_sem_rota_herda_rota(self):
        p = payload_basico()
        sem_rota = dict(p["data"]["workouts"][0])
        sem_rota.pop("route")
        sem_rota["avgHeartRate"] = {"qty": 140, "units": "bpm"}
        p["data"]["workouts"].append(sem_rota)
        t = ingestao.normalizar(p)["treinos"]
        self.assertEqual(len(t), 1)
        self.assertEqual(t[0]["pontos_rota"], 1)
        self.assertIn("avgHeartRate", t[0]["bruto"])

    def test_json_com_infinito_vira_null(self):
        p = servidor.ler_json(b'{"data":{"metrics":[{"name":"x","data":[{"date":"2026-11-14 00:00:00 -0300",'
                              b'"qty":1e400,"y":NaN,"z":-Infinity}]}]}}')
        a = ingestao.normalizar(p)["amostras"][0]
        self.assertIsNone(a["valor"])
        self.assertEqual(a["extra"], {"y": None, "z": None})


# ================================================================ banco ======

class TestBanco(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.con = banco_saude.conectar(self.pasta / "t.db")

    def tearDown(self):
        self.con.close()
        shutil.rmtree(self.pasta, ignore_errors=True)

    def _gravar(self, payload, agrupamento=""):
        lote = ingestao.normalizar(payload, agrupamento)
        rid = banco_saude.abrir_recebimento(self.con, "2026-11-14T22:00:00", "x", 1, "s", "ip", {})
        banco_saude.gravar_lote(self.con, lote, rid)

    def _um(self, sql, *args):
        return self.con.execute(sql, args).fetchone()

    def test_reenvio_nao_duplica_e_valor_novo_vence(self):
        self._gravar(payload_basico())
        p = payload_basico()
        p["data"]["metrics"][0]["data"][1]["qty"] = 9999      # "hoje" cresceu
        self._gravar(p)
        passos = self.con.execute("SELECT valor FROM amostras WHERE metrica='step_count'"
                                  " ORDER BY inicio_utc").fetchall()
        self.assertEqual([r[0] for r in passos], [8123, 9999])
        self.assertEqual(self._um("SELECT COUNT(*) FROM treinos")[0], 1)
        self.assertEqual(self._um("SELECT COUNT(*) FROM eventos")[0], 1)

    def test_fonte_em_outra_ordem_nao_duplica(self):
        p = {"data": {"metrics": [{"name": "step_count", "data": [
            {"date": "2026-11-14 09:00:00 -0300", "qty": 10, "source": "A|B"}]}]}}
        self._gravar(p)
        p["data"]["metrics"][0]["data"][0]["source"] = "B|A"
        p["data"]["metrics"][0]["data"][0]["qty"] = 12
        self._gravar(p)
        self.assertEqual(self._um("SELECT COUNT(*), MAX(valor) FROM amostras")[:], (1, 12))

    def test_agrupamentos_diferentes_nao_se_sobrescrevem(self):
        self._gravar(payload_basico(), "days")
        self._gravar(payload_basico(), "hours")
        self.assertEqual(self._um("SELECT COUNT(*) FROM amostras WHERE metrica='step_count'")[0], 4)

    def test_noite_cortada_nao_substitui_noite_inteira(self):
        self._gravar(payload_basico())
        p = payload_basico()
        noite = p["data"]["metrics"][3]["data"][0]
        noite.update(totalSleep=3.6, core=2.0, deep=0.6, rem=1.0, awake=0.1,
                     sleepStart="2026-11-14 03:30:00 -0300")             # janela cortada
        self._gravar(p)
        self.assertEqual(self._um("SELECT core FROM sono_noites")[0], 3.9)
        noite.update(totalSleep=7.5, core=4.0, deep=1.3, rem=2.2, awake=0.4,
                     sleepStart="2026-11-13 23:30:00 -0300")             # maior: vence
        self._gravar(p)
        self.assertEqual(self._um("SELECT core FROM sono_noites")[0], 4.0)

    def test_reenvio_sem_rota_mantem_rota_e_traz_campos_novos(self):
        self._gravar(payload_basico())
        p = payload_basico()
        p["data"]["workouts"][0].pop("route")
        p["data"]["workouts"][0]["heartRateData"] = [{"date": "2026-11-14 06:31:00 -0300",
                                                      "Min": 1, "Avg": 2, "Max": 3}]
        self._gravar(p)
        pontos, bruto = self._um("SELECT pontos_rota, bruto FROM treinos")
        bruto = json.loads(bruto)
        self.assertEqual(pontos, 1)
        self.assertIn("route", bruto)
        self.assertIn("heartRateData", bruto)

    def test_fonte_que_cresce_no_balde_resumido_nao_duplica(self):
        base = {"data": {"metrics": [{"name": "step_count", "data": [
            {"date": "2026-11-14 09:00:00 -0300", "qty": 10, "source": ""}]}]}}
        self._gravar(base, "hours")
        base["data"]["metrics"][0]["data"][0].update(qty=15, source="Watch")
        self._gravar(base, "hours")
        base["data"]["metrics"][0]["data"][0].update(qty=18, source="Watch|iPhone")
        self._gravar(base, "hours")
        self.assertEqual(tuple(self._um("SELECT COUNT(*), MAX(valor), MAX(fonte_original) FROM amostras")),
                         (1, 18, "Watch|iPhone"))

    def test_qualificador_separa_amostras_do_mesmo_instante(self):
        self._gravar({"data": {"metrics": [{"name": "blood_glucose", "data": [
            {"date": "2026-11-14 09:00:00 -0300", "qty": 90, "mealTime": "Before Meal"},
            {"date": "2026-11-14 09:00:00 -0300", "qty": 140, "mealTime": "After Meal"}]}]}})
        self.assertEqual(self._um("SELECT COUNT(*) FROM amostras")[0], 2)

    def test_reenvio_de_treino_com_menos_campos_nao_apaga(self):
        self._gravar(payload_basico())
        p = payload_basico()
        w = p["data"]["workouts"][0]
        for k in ("route", "heartRate", "activeEnergyBurned", "location"):
            w.pop(k)
        w["intensity"] = {"qty": 7, "units": "kcal/hr·kg"}
        self._gravar(p)
        fc, energia, local, bruto = self._um("SELECT fc_media, energia, local, bruto FROM treinos")
        bruto = json.loads(bruto)
        self.assertEqual((fc, energia, local), (151, 412.5, "Outdoor"))
        self.assertIn("route", bruto)
        self.assertIn("intensity", bruto)

    def test_bug_da_fc_do_ultra2_nao_estraga_treino_bom(self):
        p = payload_basico()
        w = p["data"]["workouts"][0]
        w["heartRateData"] = [{"date": "2026-11-14 06:40:00 -0300", "Min": 140, "Avg": 150, "Max": 160}]
        self._gravar(p)
        ruim = payload_basico()
        rw = ruim["data"]["workouts"][0]
        rw["heartRateData"] = [{"date": f"2026-11-14 07:05:{s:02d} -0300", "Min": 120, "Avg": 120,
                                "Max": 120} for s in range(0, 60, 10)]      # recuperação no lugar
        rw["heartRate"] = {"avg": {"qty": 120}, "max": {"qty": 125}}
        self._gravar(ruim)
        fc, bruto = self._um("SELECT fc_media, bruto FROM treinos")
        bruto = json.loads(bruto)
        self.assertEqual(fc, 151)
        self.assertEqual(bruto["heartRateData"][0]["Avg"], 150)
        self.assertTrue(bruto["zay_fc_trocada"])
        self.assertEqual(len(bruto["heartRateRecovery"]), 6)

    def test_resumo_e_painel_renderizam(self):
        self._gravar(payload_basico())
        dados = banco_saude.resumo(self.con)
        self.assertEqual(dados["totais"]["treinos"], 1)
        html = painel.renderizar(dados, {"receptor_na_rede": True, "token": TOKEN},
                                 ["192.168.0.10"], "0.2", nonce="abc", nome_local="pc.local",
                                 codigo="123456")
        self.assertIn("Frequência cardíaca", html)
        self.assertIn("http://pc.local:8810/parear", html)
        self.assertIn("123 456", html)
        self.assertIn('<script nonce="abc">', html)
        self.assertNotIn(str(self.pasta), html)        # nenhum caminho da máquina na tela

    def test_painel_escapa_tudo_que_veio_do_iphone(self):
        ataque = "<img src=x onerror=alert(1)>"
        self._gravar({"data": {
            "metrics": [{"name": ataque, "units": ataque, "data": [{"date": ataque, "qty": 1,
                                                                     "source": ataque}]}],
            "workouts": [{"id": "w1", "name": ataque, "start": ataque, "location": ataque}],
            "ecg": [{"start": ataque, "classification": ataque}],
            ataque: [{"x": 1}]}})
        html = painel.renderizar(banco_saude.resumo(self.con), {"receptor_na_rede": True,
                                 "token": TOKEN}, ["192.168.0.10"], "0.2")
        self.assertNotIn(ataque, html)
        self.assertIn("&lt;img", html)

    def test_painel_nao_quebra_com_numero_absurdo(self):
        self._gravar({"data": {"metrics": [{"name": "blood_pressure", "data": [
            {"date": "2099-01-01 00:00:00 -0300", "systolic": float("inf"), "diastolic": 10 ** 400}]}]}})
        html = painel.renderizar(banco_saude.resumo(self.con), {"receptor_na_rede": True,
                                 "token": TOKEN}, [], "0.2")
        self.assertIn("Pressão arterial", html)

    def test_painel_vazio_renderiza(self):
        html = painel.renderizar(banco_saude.resumo(self.con),
                                 {"receptor_na_rede": True, "token": TOKEN}, [], "0.2")
        self.assertIn("Nenhuma rede local", html)


# ========================================================= rede e config =====

class TestOrigemEHost(unittest.TestCase):
    def test_redes(self):
        for ip in ("127.0.0.1", "::1", "192.168.0.50", "10.1.2.3", "172.16.0.9",
                   "100.101.102.103", "::ffff:192.168.0.50", "fe80::1%12"):
            self.assertTrue(servidor.origem_permitida(ip), ip)
        for ip in ("8.8.8.8", "200.147.67.142", "2001:4860::8888", "lixo"):
            self.assertFalse(servidor.origem_permitida(ip), ip)

    def test_host_local(self):
        for h in ("localhost", "localhost:8810", "127.0.0.1:8810", "[::1]:8810", "LOCALHOST"):
            self.assertTrue(servidor.host_local(h), h)
        for h in (None, "", "rebind.atacante.com:8810", "192.168.0.207:8810",
                  "localhost.atacante.com", "127.0.0.1.nip.io:8810"):
            self.assertFalse(servidor.host_local(h), h)

    def test_painel_so_local(self):
        self.assertTrue(servidor.cliente_local("127.0.0.1"))
        self.assertTrue(servidor.cliente_local("::ffff:127.0.0.1"))
        self.assertFalse(servidor.cliente_local("192.168.0.50"))

    def test_token(self):
        pasta = Path(tempfile.mkdtemp())
        try:
            ctx = servidor.Contexto(pasta, {"token": TOKEN})
            self.assertTrue(ctx.token_confere("ABCD-EFGH-JKMN"))
            self.assertTrue(ctx.token_confere(" abcdefghjkmn "))
            self.assertFalse(ctx.token_confere("abcd-efgh-jkmm"))
            self.assertFalse(ctx.token_confere(None))
            self.assertFalse(servidor.Contexto(pasta, {"token": ""}).token_confere(""))
        finally:
            shutil.rmtree(pasta, ignore_errors=True)
        t = servidor.gerar_token()
        self.assertRegex(t, r"^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$")
        self.assertFalse(set(t) & set("01oli,"))


class TestConfig(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.arq = self.pasta / "health-config.json"

    def tearDown(self):
        shutil.rmtree(self.pasta, ignore_errors=True)

    def _escrever(self, texto, bom=False):
        self.arq.write_bytes((b"\xef\xbb\xbf" if bom else b"") + texto.encode("utf-8"))

    def test_cria_com_token_e_mantem(self):
        cfg = servidor.carregar_config(self.arq)
        self.assertTrue(cfg["token"])
        self.assertEqual(servidor.carregar_config(self.arq)["token"], cfg["token"])

    def test_ilegivel_nao_e_sobrescrito(self):
        self._escrever("{quebrado")
        with self.assertRaises(SystemExit):
            servidor.carregar_config(self.arq)
        self.assertEqual(self.arq.read_text(encoding="utf-8"), "{quebrado")

    def test_bom_do_bloco_de_notas(self):
        self._escrever(json.dumps({"token": TOKEN}), bom=True)
        self.assertEqual(servidor.carregar_config(self.arq)["token"], TOKEN)

    def test_tipos(self):
        self._escrever(json.dumps({"token": TOKEN, "receptor_na_rede": "false",
                                   "porta": "8811", "limite_mb": "1,5"}))
        cfg = servidor.carregar_config(self.arq)
        self.assertIs(cfg["receptor_na_rede"], False)
        self.assertEqual((cfg["porta"], cfg["limite_mb"]), (8811, 1.5))
        for ruim in ({"porta": 70000}, {"porta": True}, {"limite_mb": -1}, {"limite_mb": "256MB"},
                     {"receptor_na_rede": "talvez"}, {"token": "a,b,c,d,e,f,g,h"}, {"token": "curto"}):
            with self.subTest(ruim):
                self._escrever(json.dumps(dict({"token": TOKEN}, **ruim)))
                with self.assertRaises(SystemExit):
                    servidor.carregar_config(self.arq)
        for ruim in ("[]", "null"):
            self._escrever(ruim)
            with self.assertRaises(SystemExit):
                servidor.carregar_config(self.arq)


class TestVinculo(unittest.TestCase):
    def test_links_na_ordem_que_o_app_exige(self):
        for titulo, _, _, params in vinculo.AUTOMACOES:
            link = vinculo.link_automacao("http://pc.local:8810/hae", TOKEN, titulo, params)
            self.assertTrue(link.startswith("com.HealthExport://automation?"))
            pares = parse_qsl(urlparse(link).query)
            chaves = [k for k, _ in pares]
            d = dict(pares)
            self.assertEqual(d["url"], "http://pc.local:8810/hae")
            self.assertEqual(d["headers"], f"X-Zay-Token,{TOKEN}")
            self.assertEqual(d["format"], "json")
            self.assertLess(chaves.index("datatype"), len(chaves))
            for especifica in ("aggregatedata", "interval", "aggregatesleep", "metrics",
                               "includeroutes", "batchrequests"):
                if especifica in chaves:
                    self.assertLess(chaves.index("datatype"), chaves.index(especifica))
                    self.assertLess(chaves.index("format"), chaves.index(especifica))
            self.assertLess(len(link), 1500)

    def test_host_permitido(self):
        meus = {"meupc.local:8810", "192.168.0.207:8810"}
        self.assertEqual(vinculo.host_permitido("MEUPC.local:8810", meus), "meupc.local:8810")
        self.assertEqual(vinculo.host_permitido("192.168.0.207:8810", meus), "192.168.0.207:8810")
        for ruim in ("evil.com:8810", "evil.com", 'a"b', "192.168.0.207:9999", "", None):
            self.assertIsNone(vinculo.host_permitido(ruim, meus), ruim)

    def test_codigo_queima_e_trava_ate_pedir_outro(self):
        p = vinculo.Pareamento()
        codigo, _ = p.atual()
        errado = f"{(int(codigo) + 1) % 10 ** 6:06d}"
        self.assertFalse(p.conferir("abc"))              # lixo não conta tentativa
        self.assertFalse(p.conferir("１２３４５６"))     # dígito não ASCII: não explode
        for _ in range(vinculo.MAX_ERROS_CODIGO):
            self.assertFalse(p.conferir(errado))
        self.assertFalse(p.conferir(codigo))             # queimado
        self.assertEqual(p.atual(), (None, 0))           # recarregar o painel não destrava
        self.assertTrue(p.renovar())
        novo, _ = p.atual()
        self.assertTrue(p.conferir(novo[:3] + " " + novo[3:]))
        self.assertLessEqual(p.atual()[1], vinculo.Pareamento.VALIDADE_APOS_USO_S)


# ================================================================ HTTP =======

class BaseHTTP(unittest.TestCase):
    """Sobe o servidor de verdade (127.0.0.1, porta livre) e conversa por HTTP."""
    LIMITE_MB = 1

    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        # sem build da interface: "/" é o painel (test_app.py monta um dist/ de mentira)
        self._pasta_app = servidor.PASTA_APP
        servidor.PASTA_APP = self.pasta / "sem-app"
        self.ctx = servidor.Contexto(self.pasta, {"token": TOKEN, "limite_mb": self.LIMITE_MB,
                                                  "receptor_na_rede": True, "porta": 1})
        self.srv = servidor.ServidorHTTP(("127.0.0.1", 0), servidor.Servidor, self.ctx)
        self.porta = self.srv.server_address[1]
        self.ctx.config["porta"] = self.porta
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.ctx.aguardar()
        self.srv.shutdown()
        self.srv.server_close()
        servidor.PASTA_APP = self._pasta_app
        shutil.rmtree(self.pasta, ignore_errors=True)

    def _req(self, caminho, corpo=None, cabecalhos=None, metodo=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.porta}{caminho}", data=corpo,
                                     headers=cabecalhos or {}, method=metodo)
        try:
            with SEM_PROXY.open(req, timeout=10) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            with e:
                return e.code, e.read(), dict(e.headers)

    def _post(self, payload, token=TOKEN, extra=None, bruto=None):
        cab = {"Content-Type": "application/json"}
        if token:
            cab["X-Zay-Token"] = token
        cab.update(extra or {})
        corpo = bruto if bruto is not None else json.dumps(payload).encode()
        codigo, r, _ = self._req("/hae", corpo, cab, "POST")
        return codigo, r

    def _cru(self, dados, ler_ate=5.0):
        """Fala HTTP na unha: devolve tudo o que o servidor respondeu."""
        s = socket.create_connection(("127.0.0.1", self.porta), timeout=ler_ate)
        try:
            s.sendall(dados)
            partes = []
            while True:
                try:
                    b = s.recv(65536)
                except socket.timeout:
                    break
                if not b:
                    break
                partes.append(b)
            return b"".join(partes)
        finally:
            s.close()

    def _brutos(self):
        return sorted((self.pasta / "recebidos").rglob("*.json.gz"))


class TestServidorHTTP(BaseHTTP):
    def test_fluxo_completo(self):
        codigo, r = self._post(payload_basico())
        self.assertEqual(codigo, 200, r)
        r = json.loads(r)
        self.assertTrue(r["ok"])
        self.ctx.aguardar()
        # bruto guardado comprimido, idêntico, com o meta ao lado
        brutos = self._brutos()
        self.assertEqual(len(brutos), 1)
        self.assertEqual(json.loads(gzip.decompress(brutos[0].read_bytes())), payload_basico())
        meta = json.loads(brutos[0].with_name(brutos[0].name.replace(".json.gz", ".meta.json"))
                          .read_text("utf-8"))
        self.assertNotIn("x-zay-token", meta["cabecalhos"])
        # mesmo corpo de novo: aceito, mas não regravado
        codigo, r = self._post(payload_basico())
        self.assertTrue(json.loads(r)["duplicado"])
        self.assertEqual(len(self._brutos()), 1)
        # painel e resumo
        codigo, html, cab = self._req("/")
        self.assertEqual(codigo, 200)
        self.assertIn("Outdoor Run", html.decode("utf-8"))
        csp = cab["Content-Security-Policy"]
        nonce = csp.split("'nonce-")[1].split("'")[0]
        self.assertIn(f'<script nonce="{nonce}">', html.decode("utf-8"))
        _, resumo, _ = self._req("/api/resumo")
        resumo = json.loads(resumo)
        self.assertEqual(resumo["totais"]["recebimentos"], 1)
        self.assertEqual(resumo["recebimentos"][0]["status"], "ok")

    def test_amostras_da_pasta(self):
        """Fixtures em teste/amostras/*.json: todas chegam e são traduzidas sem erro."""
        arqs = sorted(AMOSTRAS.glob("*.json"))
        self.assertGreaterEqual(len(arqs), 4)
        for arq in arqs:
            with self.subTest(arq.name):
                codigo, r = self._post(None, bruto=arq.read_bytes())
                self.assertEqual(codigo, 200, r)
        self.ctx.aguardar()
        con = banco_saude.conectar(self.ctx.arq_banco)
        try:
            ruins = con.execute("SELECT arquivo, erro FROM recebimentos WHERE status != 'ok'").fetchall()
        finally:
            con.close()
        self.assertEqual([tuple(r) for r in ruins], [])

    def test_bearer_tambem_vale(self):
        codigo, _ = self._post(payload_basico(), token=None,
                               extra={"Authorization": f"Bearer {TOKEN}"})
        self.assertEqual(codigo, 200)

    def test_token_errado_bloqueia_mas_o_certo_passa(self):
        for _ in range(servidor.MAX_FALHAS_POR_MINUTO):
            self.assertEqual(self._post(payload_basico(), token="errado")[0], 401)
        self.assertEqual(self._post(payload_basico(), token="errado")[0], 429)
        self.assertEqual(self._post(payload_basico())[0], 200)
        self.assertEqual(len(self._brutos()), 1)

    def test_sem_token_nao_conta_como_tentativa(self):
        for _ in range(servidor.MAX_FALHAS_POR_MINUTO + 3):
            self.assertEqual(self._post(payload_basico(), token=None)[0], 401)
        self.assertEqual(self._post(payload_basico(), token="errado")[0], 401)   # não 429

    def test_json_invalido_guarda_bruto_e_responde_400(self):
        codigo, r = self._post(None, bruto=b"date,qty\n2026-11-14,3")
        self.assertEqual(codigo, 400)
        self.assertIn("JSON", json.loads(r)["erro"])
        self.assertEqual(len(self._brutos()), 1)

    def test_csv_recusado_pelo_content_type(self):
        self.assertEqual(self._post(None, bruto=b"a,b", extra={"Content-Type": "text/csv"})[0], 415)

    def test_limite_de_tamanho(self):
        grande = json.dumps({"data": {"x": "a" * (1024 * 1024 + 10)}}).encode()
        self.assertEqual(self._post(None, bruto=grande)[0], 413)

    def test_corpo_gzip(self):
        corpo = gzip.compress(json.dumps(payload_basico()).encode())
        codigo, r = self._post(None, bruto=corpo, extra={"Content-Encoding": "gzip"})
        self.assertEqual(codigo, 200, r)

    def test_gzip_invalido_responde_na_hora(self):
        inicio = time.monotonic()
        codigo, _ = self._post(None, bruto=b"isto nao e gzip", extra={"Content-Encoding": "gzip"})
        self.assertEqual(codigo, 400)
        corpo = gzip.compress(b'{"data":{}}')[:-6]                       # truncado
        self.assertEqual(self._post(None, bruto=corpo, extra={"Content-Encoding": "gzip"})[0], 400)
        bomba = gzip.compress(b" " * (3 * 1024 * 1024))
        self.assertEqual(self._post(None, bruto=bomba, extra={"Content-Encoding": "gzip"})[0], 413)
        self.assertLess(time.monotonic() - inicio, 5)

    def test_chunked(self):
        corpo = json.dumps(payload_basico()).encode()
        pedido = (b"POST /hae HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\n"
                  b"X-Zay-Token: " + TOKEN.encode() + b"\r\nTransfer-Encoding: chunked\r\n\r\n"
                  + f"{len(corpo):x}\r\n".encode() + corpo + b"\r\n0\r\n\r\n")
        self.assertTrue(self._cru(pedido, 3).startswith(b"HTTP/1.1 200"))

    def test_chunk_negativo_ou_estranho_e_400(self):
        for tamanho in (b"-1", b"0x10", b"+10", b"1_0"):
            with self.subTest(tamanho):
                pedido = (b"POST /hae HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Zay-Token: " + TOKEN.encode()
                          + b"\r\nTransfer-Encoding: chunked\r\n\r\n" + tamanho + b"\r\nabc\r\n")
                self.assertTrue(self._cru(pedido, 3).startswith(b"HTTP/1.1 400"))

    def test_expect_100_com_token_errado_nao_pede_o_corpo(self):
        pedido = (b"POST /hae HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Zay-Token: errado\r\n"
                  b"Content-Length: 50000000\r\nExpect: 100-continue\r\n\r\n")
        resposta = self._cru(pedido, 3)
        self.assertTrue(resposta.startswith(b"HTTP/1.1 401"), resposta[:60])
        self.assertNotIn(b"100 Continue", resposta)

    def test_expect_100_com_token_certo_continua(self):
        corpo = json.dumps(payload_basico()).encode()
        s = socket.create_connection(("127.0.0.1", self.porta), timeout=5)
        try:
            s.sendall(b"POST /hae HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Zay-Token: " + TOKEN.encode()
                      + b"\r\nContent-Type: application/json\r\nContent-Length: "
                      + str(len(corpo)).encode() + b"\r\nExpect: 100-continue\r\n\r\n")
            self.assertTrue(s.recv(100).startswith(b"HTTP/1.1 100"))
            s.sendall(corpo)
            self.assertTrue(s.recv(4096).startswith(b"HTTP/1.1 200"))
        finally:
            s.close()

    def test_get_com_corpo_fecha_a_conexao(self):
        resposta = self._cru(b"GET /hae HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 9\r\n\r\n"
                             b'{"a":"b"}', 3)
        self.assertTrue(resposta.startswith(b"HTTP/1.1 200"))
        self.assertIn(b"Connection: close", resposta)
        self.assertEqual(resposta.count(b"HTTP/1."), 1)

    def test_dns_rebinding_barrado(self):
        for rota in ("/", "/api/resumo", "/api/info"):
            codigo, corpo, _ = self._req(rota, cabecalhos={"Host": "rebind.atacante.com:8810"})
            self.assertEqual(codigo, 403, rota)
            self.assertNotIn(TOKEN.encode(), corpo)

    def test_encerrar_exige_post_com_token(self):
        self.assertEqual(self._req("/api/encerrar")[0], 404)
        self.assertEqual(self._req("/api/encerrar", metodo="HEAD")[0], 404)
        self.assertEqual(self._req("/api/encerrar", b"", {}, "POST")[0], 401)
        self.assertEqual(self._req("/api/encerrar", b"", {"X-Zay-Token": TOKEN,
                                   "Host": "atacante.com"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/info")[0], 200)              # continua no ar

    def test_get_no_receptor_e_diagnostico(self):
        codigo, r, _ = self._req("/hae")
        self.assertEqual(codigo, 200)
        self.assertIn("no ar", r.decode("utf-8"))

    def test_rotas_desconhecidas(self):
        self.assertEqual(self._req("/nada")[0], 404)
        self.assertEqual(self._req("/api/dados", b"{}", {"X-Zay-Token": TOKEN}, "POST")[0], 404)

    def test_pareamento(self):
        codigo, html, cab = self._req("/parear")
        self.assertEqual(codigo, 200)
        self.assertIn("Content-Security-Policy", cab)
        self.assertNotIn(TOKEN, html.decode("utf-8"))
        certo, _ = self.ctx.codigo_pareamento()
        errado = f"{(int(certo) + 1) % 10 ** 6:06d}"
        meu = f"127.0.0.1:{self.porta}"
        cab = {"Content-Type": "application/x-www-form-urlencoded", "Host": meu}
        codigo, html, _ = self._req("/parear", f"codigo={errado}".encode(), cab, "POST")
        self.assertEqual(codigo, 403)
        self.assertNotIn(TOKEN, html.decode("utf-8"))
        # Host de fora: o link nunca aponta para outro servidor (nem com o código certo)
        for ruim in ({"Host": "evil.com:8810"},
                     {"Host": meu, "Origin": "http://evil.com"},
                     {"Host": meu, "Content-Type": "text/plain"}):
            c = dict(cab, **ruim)
            codigo, html, _ = self._req("/parear", f"codigo={certo}".encode(), c, "POST")
            self.assertEqual(codigo, 403, ruim)
            self.assertNotIn(TOKEN, html.decode("utf-8"))
        self.assertEqual(self._req("/parear", cabecalhos={"Host": "evil.com"})[0], 403)
        # 19/11/2026: o Safari mandava "Origin: null" (a página saía com no-referrer) e o código
        # certo era recusado. Agora a página sai com same-origin; o "null" só passa com o
        # Sec-Fetch-Site do próprio navegador dizendo que é a mesma origem
        self.assertEqual(self._req("/parear")[2].get("Referrer-Policy"), "same-origin")
        for ruim in ({"Origin": "null"}, {"Origin": "null", "Sec-Fetch-Site": "cross-site"}):
            codigo, html, _ = self._req("/parear", f"codigo={certo}".encode(), dict(cab, **ruim), "POST")
            self.assertEqual(codigo, 403, ruim)
            self.assertNotIn(TOKEN, html.decode("utf-8"))
        codigo, html, cab_r = self._req("/parear", f"codigo={certo}".encode(),
                                        dict(cab, Origin="null", **{"Sec-Fetch-Site": "same-origin"}), "POST")
        self.assertEqual(codigo, 200)
        self.assertEqual(cab_r.get("Referrer-Policy"), "same-origin")
        codigo, html, _ = self._req("/parear", f"codigo={certo[:3]}+{certo[3:]}".encode(),
                                    dict(cab, Origin=f"http://{meu}"), "POST")
        texto = html.decode("utf-8")
        self.assertEqual(codigo, 200)
        self.assertIn("com.HealthExport://automation?", texto)
        self.assertIn(f"http%3A%2F%2F127.0.0.1%3A{self.porta}%2Fhae", texto)
        self.assertIn(f"X-Zay-Token,{TOKEN}", texto)

    def test_pareamento_queima_codigo_e_so_o_painel_destrava(self):
        certo, _ = self.ctx.codigo_pareamento()
        errado = f"{(int(certo) + 1) % 10 ** 6:06d}"
        cab = {"Content-Type": "application/x-www-form-urlencoded",
               "Host": f"127.0.0.1:{self.porta}"}
        for _ in range(vinculo.MAX_ERROS_CODIGO):
            self._req("/parear", f"codigo={errado}".encode(), cab, "POST")
        codigo, _, _ = self._req("/parear", f"codigo={certo}".encode(), cab, "POST")
        self.assertEqual(codigo, 403)
        self.assertEqual(self.ctx.codigo_pareamento(), (None, 0))
        _, html, _ = self._req("/")
        self.assertIn(b"data-novo-codigo", html)
        # site nenhum destrava: precisa do cabeçalho do painel (preflight barra)
        self.assertEqual(self._req("/api/parear/novo", b"", {}, "POST")[0], 403)
        self.assertEqual(self._req("/api/parear/novo", b"", {"X-Zay-Painel": "1"}, "POST")[0], 200)
        self.assertIsNotNone(self.ctx.codigo_pareamento()[0])
        _, resumo, _ = self._req("/api/resumo")

    def test_retomar_pendentes(self):
        corpo = json.dumps(payload_basico()).encode()
        con = banco_saude.conectar(self.ctx.arq_banco)
        try:
            rel = servidor._guardar_bruto(self.ctx, corpo, "f" * 64, servidor.datetime.now(),
                                          "192.168.0.50", {})
            banco_saude.abrir_recebimento(con, "2026-11-14T22:00:00", rel, len(corpo), "f" * 64,
                                          "192.168.0.50", {})
        finally:
            con.close()
        self.assertEqual(self.ctx.retomar_pendentes(), 1)
        self.ctx.aguardar()
        _, resumo, _ = self._req("/api/resumo")
        resumo = json.loads(resumo)
        self.assertEqual(resumo["recebimentos"][0]["status"], "ok")
        self.assertEqual(resumo["totais"]["treinos"], 1)

    def test_reprocessar_recusa_com_servidor_no_ar(self):
        self.assertIsNone(servidor.reprocessar(self.ctx))


class TestReprocessar(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.ctx = servidor.Contexto(self.pasta, {"token": TOKEN, "porta": 1})

    def tearDown(self):
        shutil.rmtree(self.pasta, ignore_errors=True)

    def _totais(self):
        con = banco_saude.conectar(self.ctx.arq_banco)
        try:
            return banco_saude.resumo(con)["totais"]
        finally:
            con.close()

    def test_reconstroi_igual_na_ordem_de_chegada(self):
        p_velho = payload_basico()
        p_novo = payload_basico()
        p_novo["data"]["metrics"][0]["data"][1]["qty"] = 9999
        base = servidor.datetime(2026, 11, 14, 22, 0, 0)
        servidor.ingerir(self.ctx, json.dumps(p_velho).encode(), "ip", {"automation-aggregation": "days"},
                         agora=base)
        # mesmo segundo, sha "menor": a ordem tem que vir do instante exato, não do nome
        servidor.ingerir(self.ctx, json.dumps(p_novo).encode(), "ip", {"automation-aggregation": "days"},
                         agora=base.replace(microsecond=500))
        servidor.ingerir(self.ctx, b"nao e json", "ip", {})
        self.ctx.aguardar()
        (self.pasta / "recebidos" / "2026-11").mkdir(parents=True, exist_ok=True)
        (self.pasta / "recebidos" / "2026-11" / "2026-11-30_000000_000000_corrompido.json.gz"
         ).write_bytes(b"lixo")
        antes = self._totais()
        aberta = banco_saude.conectar(self.ctx.arq_banco)    # painel com o banco aberto
        aberta.close()
        ok, erro = servidor.reprocessar(self.ctx)
        self.assertEqual((ok, erro), (2, 2))
        depois = self._totais()
        self.assertEqual(antes["amostras"], depois["amostras"])
        con = banco_saude.conectar(self.ctx.arq_banco)
        try:
            valor = con.execute("SELECT valor FROM amostras WHERE metrica='step_count' AND "
                                "agrupamento='days' ORDER BY chave_tempo DESC").fetchone()[0]
        finally:
            con.close()
        self.assertEqual(valor, 9999)                        # o mais recente venceu
        self.assertEqual(len(list(self.pasta.glob("saude.db.bak-*"))), 1)


@unittest.skipUnless(os.environ.get("ZAY_TESTE_REDE") == "1",
                     "defina ZAY_TESTE_REDE=1 para testar pela rede (pode abrir o aviso do Firewall)")
class TestServidorNaRede(unittest.TestCase):
    """O painel recusa quem não é este PC, mesmo vindo da rede de casa."""

    def test_painel_recusa_ip_da_rede(self):
        ips = servidor.ips_da_rede()
        if not ips:
            self.skipTest("sem rede local nesta máquina")
        pasta = Path(tempfile.mkdtemp())
        ctx = servidor.Contexto(pasta, {"token": TOKEN})
        srv = servidor.ServidorHTTP(("0.0.0.0", 0), servidor.Servidor, ctx)
        porta = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            for caminho, esperado in (("/", 403), ("/api/resumo", 403), ("/hae", 200),
                                      ("/parear", 200)):
                try:
                    with SEM_PROXY.open(f"http://{ips[0]}:{porta}{caminho}", timeout=5) as r:
                        codigo = r.status
                except urllib.error.HTTPError as e:
                    codigo = e.code
                self.assertEqual(codigo, esperado, caminho)
        finally:
            srv.shutdown()
            srv.server_close()
            shutil.rmtree(pasta, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
