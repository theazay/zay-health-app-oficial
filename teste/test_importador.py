# -*- coding: utf-8 -*-
"""
Testes do importador do export do app Saúde, com um export.zip sintético
montado no formato real (export.xml + workout-routes + electrocardiograms).

Rodar na pasta do app:  python -m unittest discover -s teste -v
"""
import json
import shutil
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import banco_saude  # noqa: E402
import importador  # noqa: E402
import ingestao  # noqa: E402

EXPORT_XML = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary|ClinicalRecord)*)>
<!ATTLIST HealthData locale CDATA #REQUIRED>
]>
<HealthData locale="pt_BR">
 <ExportDate value="2026-11-14 23:20:00 -0300"/>
 <Me HKCharacteristicTypeIdentifierDateOfBirth="1990-01-01" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch de Ana" unit="count/min" startDate="2026-11-14 08:00:00 -0300" endDate="2026-11-14 08:00:00 -0300" value="72">
  <MetadataEntry key="HKMetadataKeyHeartRateMotionContext" value="1"/>
 </Record>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Apple Watch de Ana" unit="count/min" startDate="2026-11-14 08:00:00 -0300" endDate="2026-11-14 08:00:00 -0300" value="72"/>
 <Record type="HKQuantityTypeIdentifierActiveEnergyBurned" sourceName="Apple Watch de Ana" unit="Cal" startDate="2026-11-14 08:00:00 -0300" endDate="2026-11-14 08:01:00 -0300" value="1.5"/>
 <Record type="HKQuantityTypeIdentifierOxygenSaturation" sourceName="Apple Watch de Ana" unit="%" startDate="2026-11-14 03:00:00 -0300" endDate="2026-11-14 03:00:00 -0300" value="0.97"/>
 <Record type="HKQuantityTypeIdentifierNovaCoisa" sourceName="iPhone de Ana" unit="count" startDate="2026-11-14 09:00:00 -0300" endDate="2026-11-14 09:00:00 -0300" value="3"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch de Ana" startDate="2026-11-14 01:00:00 -0300" endDate="2026-11-14 01:30:00 -0300" value="HKCategoryValueSleepAnalysisAsleepCore"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Apple Watch de Ana" startDate="2026-11-14 01:30:00 -0300" endDate="2026-11-14 02:00:00 -0300" value="HKCategoryValueSleepAnalysisAsleepDeep"/>
 <Record type="HKCategoryTypeIdentifierAppleStandHour" sourceName="Apple Watch de Ana" startDate="2026-11-14 10:00:00 -0300" endDate="2026-11-14 11:00:00 -0300" value="HKCategoryValueAppleStandHourStood"/>
 <Record type="HKCategoryTypeIdentifierHighHeartRateEvent" sourceName="Apple Watch de Ana" startDate="2026-11-14 12:00:00 -0300" endDate="2026-11-14 12:10:00 -0300" value="HKCategoryValueNotApplicable">
  <MetadataEntry key="HKHeartRateEventThreshold" value="120 count/min"/>
 </Record>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="30" durationUnit="min" sourceName="Apple Watch de Ana" startDate="2026-11-14 17:00:00 -0300" endDate="2026-11-14 17:30:00 -0300">
  <MetadataEntry key="HKIndoorWorkout" value="0"/>
  <WorkoutEvent type="HKWorkoutEventTypePause" date="2026-11-14 17:10:00 -0300"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="2026-11-14 17:00:00 -0300" endDate="2026-11-14 17:30:00 -0300" sum="150" unit="Cal"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" startDate="2026-11-14 17:00:00 -0300" endDate="2026-11-14 17:30:00 -0300" sum="2.4" unit="km"/>
  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="2026-11-14 17:00:00 -0300" endDate="2026-11-14 17:30:00 -0300" average="110" minimum="90" maximum="130" unit="count/min"/>
  <WorkoutRoute sourceName="Apple Watch de Ana" startDate="2026-11-14 17:00:00 -0300" endDate="2026-11-14 17:30:00 -0300">
   <FileReference path="/workout-routes/route_2026-11-14_5.00pm.gpx"/>
  </WorkoutRoute>
 </Workout>
 <ActivitySummary dateComponents="2026-11-14" activeEnergyBurned="512" activeEnergyBurnedGoal="600" activeEnergyBurnedUnit="Cal" appleExerciseTime="35" appleStandHours="11"/>
</HealthData>
"""

GPX = """<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Apple Health Export" xmlns="http://www.topografix.com/GPX/1/1">
 <trk><name>Route</name><trkseg>
  <trkpt lon="-46.6559" lat="-23.5612"><ele>781.2</ele><time>2026-11-14T20:00:01Z</time>
   <extensions><speed>1.3</speed><course>90.0</course><hAcc>3.1</hAcc><vAcc>2.0</vAcc></extensions></trkpt>
  <trkpt lon="-46.6561" lat="-23.5614"><ele>781.5</ele><time>2026-11-14T20:00:02Z</time></trkpt>
 </trkseg></trk>
</gpx>
"""

ECG_CSV = """Nome,Ana Teste
Data de Nascimento,1 de jan. de 1990
Data do Registro,2026-11-14 10:00:00 -0300
Classificação,Ritmo Sinusal
Sintomas,
Versão do Software,2
Dispositivo,Watch7.5
Taxa de Amostragem,512 hertz
Derivação,Derivação I
Unidade,µV

12.5
13.1
-4.2
"""


def montar_zip(destino, xml=EXPORT_XML):
    with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("apple_health_export/export.xml", xml)
        zf.writestr("apple_health_export/export_cda.xml", "<ClinicalDocument/>")
        zf.writestr("apple_health_export/workout-routes/route_2026-11-14_5.00pm.gpx", GPX)
        zf.writestr("apple_health_export/electrocardiograms/ecg_2026-11-14.csv", ECG_CSV)
    return destino


class TestImportador(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.dados = self.pasta / "dados"
        self.banco = self.dados / "saude.db"
        self.zip = montar_zip(self.pasta / "export.zip")

    def tearDown(self):
        shutil.rmtree(self.pasta, ignore_errors=True)

    def _con(self):
        return sqlite3.connect(self.banco)

    def test_importa_tudo_no_vocabulario_do_app(self):
        rid, tot = importador.registrar_e_importar(self.dados, self.banco, self.zip)
        self.assertEqual(tot["treinos"], 1)
        con = self._con()
        try:
            amostras = {r[0]: r[1:] for r in con.execute(
                "SELECT metrica, valor, unidade, agrupamento, fonte, media FROM amostras")}
            self.assertEqual(amostras["heart_rate"][:2], (72.0, "count/min"))
            self.assertEqual(amostras["heart_rate"][4], 72.0)                   # média = valor
            self.assertEqual(amostras["active_energy"][:2], (1.5, "kcal"))      # Cal → kcal
            self.assertEqual(amostras["blood_oxygen_saturation"][0], 97.0)      # fração → %
            self.assertEqual(amostras["nova_coisa"][0], 3.0)                    # desconhecida não some
            self.assertEqual(amostras["apple_stand_hour"][0], 1.0)
            self.assertEqual(amostras["heart_rate"][2], "export")
            self.assertEqual(con.execute("SELECT COUNT(*) FROM amostras WHERE metrica='heart_rate'"
                                         ).fetchone()[0], 1)                    # duplicado no xml
            sono = dict(con.execute("SELECT estagio, horas FROM sono_segmentos"))
            self.assertEqual(sono, {"Core": 0.5, "Deep": 0.5})
            t = con.execute("SELECT nome, tipo_codigo, duracao_s, energia, energia_unid, distancia,"
                            " fc_media, fc_maxima, pontos_rota, local, bruto FROM treinos").fetchone()
            self.assertEqual(t[:10], ("Walking", "52", 1800.0, 150.0, "kcal", 2.4, 110.0, 130.0,
                                      2, "Outdoor"))
            self.assertEqual(json.loads(t[10])["route"][0]["horizontalAccuracy"], 3.1)
            eventos = {r[0]: r[1] for r in con.execute("SELECT secao, bruto FROM eventos")}
            self.assertIn("high_heart_rate_event", eventos)
            self.assertIn("activitySummary", eventos)
            ecg = json.loads(eventos["ecg"])
            self.assertEqual(ecg["classification"], "Ritmo Sinusal")
            self.assertEqual(ecg["samplingFrequency"], 512.0)
            self.assertEqual(ecg["voltageMeasurements"], [12.5, 13.1, -4.2])
            texto_todo = " ".join(r[0] for r in con.execute("SELECT bruto FROM eventos"))
            self.assertNotIn("Ana Teste", texto_todo)                       # nome fora
            self.assertNotIn("1990", texto_todo)                                # nascimento fora
            st = con.execute("SELECT status FROM recebimentos WHERE id=?", (rid,)).fetchone()[0]
            self.assertEqual(st, "ok")
        finally:
            con.close()
        self.assertEqual(len(list((self.dados / "importacoes").glob("*.zip"))), 1)

    def test_mesmo_export_duas_vezes(self):
        importador.registrar_e_importar(self.dados, self.banco, self.zip)
        rid, tot = importador.registrar_e_importar(self.dados, self.banco, self.zip)
        self.assertTrue(tot.get("duplicado"))
        self.assertEqual(len(list((self.dados / "importacoes").glob("*.zip"))), 1)

    def test_sono_do_app_e_do_export_viram_um_so(self):
        con = banco_saude.conectar(self.banco)
        try:
            lote = ingestao.normalizar({"data": {"metrics": [{"name": "sleep_analysis", "data": [
                {"startDate": "2026-11-14 01:00:00 -0300", "endDate": "2026-11-14 01:30:00 -0300",
                 "value": "Core", "qty": 0.5, "source": "Apple Watch de Ana"}]}]}})
            banco_saude.gravar_lote(con, lote, 1)
        finally:
            con.close()
        importador.registrar_e_importar(self.dados, self.banco, self.zip)
        con = self._con()
        try:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM sono_segmentos").fetchone()[0], 2)
        finally:
            con.close()

    def test_treino_do_app_vence_o_do_export(self):
        app = {"data": {"workouts": [{"id": "UUID-DO-APP", "name": "Caminhada",
               "start": "2026-11-14 17:00:20 -0300", "end": "2026-11-14 17:30:00 -0300",
               "duration": 1790}]}}
        # export primeiro, app depois: o do export sai
        importador.registrar_e_importar(self.dados, self.banco, self.zip)
        con = banco_saude.conectar(self.banco)
        try:
            banco_saude.gravar_lote(con, ingestao.normalizar(app), 2)
            ids = [r[0] for r in con.execute("SELECT id FROM treinos")]
        finally:
            con.close()
        self.assertEqual(ids, ["UUID-DO-APP"])
        # app primeiro, export depois: o do export nem entra
        outro = self.pasta / "outro"
        banco = outro / "saude.db"
        con = banco_saude.conectar(banco)
        try:
            banco_saude.gravar_lote(con, ingestao.normalizar(app), 1)
        finally:
            con.close()
        importador.registrar_e_importar(outro, banco, self.zip)
        con = sqlite3.connect(banco)
        try:
            self.assertEqual([r[0] for r in con.execute("SELECT id FROM treinos")], ["UUID-DO-APP"])
        finally:
            con.close()

    def test_zip_que_nao_e_do_app_saude(self):
        ruim = self.pasta / "ruim.zip"
        with zipfile.ZipFile(ruim, "w") as zf:
            zf.writestr("qualquer.txt", "oi")
        with self.assertRaises(ValueError):
            importador.registrar_e_importar(self.dados, self.banco, ruim)
        con = self._con()
        try:
            self.assertEqual(con.execute("SELECT status FROM recebimentos").fetchone()[0], "erro")
        finally:
            con.close()


if __name__ == "__main__":
    unittest.main()
