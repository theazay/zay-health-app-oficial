# -*- coding: utf-8 -*-
"""O treino completo (1.5): bruto do Health Auto Export e do export.zip → os campos da tela."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from treino_rico import detalhar  # noqa: E402

INI, FIM = "2026-12-14 12:00:00 -0300", "2026-12-14 12:20:00 -0300"


def em(minuto, seg=0):
    return f"2026-12-14 12:{minuto:02d}:{seg:02d} -0300"


class TestApi(unittest.TestCase):
    def bruto(self, **mais):
        return dict({"start": INI, "end": FIM}, **mais)

    def test_series_e_numeros(self):
        d = detalhar(self.bruto(
            heartRate={"min": {"qty": 90, "units": "bpm"}},
            heartRateData=[{"date": em(1), "Min": 100, "Avg": 110.4, "Max": 120}, {"date": em(0), "Min": 90, "Avg": 95, "Max": 99}],
            stepCount=[{"date": em(0), "qty": 100.4, "units": "count"}, {"date": em(1), "qty": 110.2, "units": "count"}],
            intensity={"qty": 6.04, "units": "kcal/hr·kg"}, effortScore={"qty": 7, "units": "score"},
            totalEnergy={"qty": 418.4, "units": "kJ"}), INI, 1200)
        self.assertEqual(d["serieFc"], [[0, 90, 95, 99], [60, 100, 110.4, 120]])
        self.assertEqual((d["fcMin"], d["passos"], d["mets"], d["esforco"], d["energiaTotalKcal"]), (90, 211, 6.0, 7, 100))
        self.assertNotIn("pausadoS", d)

    def test_recuperacao(self):
        d = detalhar(self.bruto(heartRateRecovery=[{"date": em(20, 2), "Avg": 160}, {"date": em(21), "Avg": 140},
                                                   {"date": em(21, 55), "Avg": 120}]), INI, 1200)
        self.assertEqual((d["queda1min"], d["queda2min"]), (20, 40))
        # sem a leitura logo no fim não há de onde medir a queda
        d = detalhar(self.bruto(heartRateRecovery=[{"date": em(21), "Avg": 140}]), INI, 1200)
        self.assertNotIn("queda1min", d)

    def test_parciais_de_1_km_e_nao_de_milha(self):
        def grupo(u):
            return {"targetDistance": {"qty": 1, "units": u}, "items": [{"index": 1, "activeDuration": 900, "isPartial": False,
                    "metrics": {"distance": {"qty": 1, "units": "km"}, "heartRateAverage": {"qty": 140, "units": "bpm"}}}]}
        p = detalhar(self.bruto(splits=[grupo("mi"), grupo("km")]), INI, 1200)["parciais"]
        self.assertEqual([(x["n"], x["ritmoS"], x["fcMed"]) for x in p], [(1, 900, 140)])

    def test_pausa(self):
        self.assertEqual(detalhar(self.bruto(), INI, 1000)["pausadoS"], 200)

    def test_lixo_nao_derruba(self):
        self.assertEqual(detalhar(None, INI, 1), {})
        self.assertEqual(detalhar({}, None, None), {})
        detalhar(self.bruto(heartRate=3, heartRateData=[1, None, {"date": "x"}], splits=[None, {"items": None}], route="x",
                            stepCount={}, totalEnergy="a", heartRateRecovery=[{}]), INI, None)


class TestExport(unittest.TestCase):
    def test_textos_da_apple(self):
        d = detalhar({"start": INI, "end": FIM,
                      "statistics": {"HeartRate": {"minimum": "88"}, "ActiveEnergyBurned": {"sum": "100", "unit": "kcal"},
                                     "BasalEnergyBurned": {"sum": "30", "unit": "kcal"}, "StepCount": {"sum": "2100"}},
                      "metadata": {"HKAverageMETs": "5.2 kcal/hr·kg", "HKWeatherTemperature": "77 degF",
                                   "HKWeatherHumidity": "8400 %", "HKElevationAscended": "1250 cm"}}, INI, 1200)
        self.assertEqual([d[k] for k in ("fcMin", "energiaTotalKcal", "mets", "tempC", "umidade", "subidaM", "passos")],
                         [88, 130, 5.2, 25, 84, 12, 2100])


if __name__ == "__main__":
    unittest.main()
