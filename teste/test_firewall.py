# -*- coding: utf-8 -*-
"""O conferidor do Firewall (1.3.2): só lê; diz se a porta está liberada para ESTE programa.
Nasceu do dia 15/11/2026, quando a regra ficou presa ao python.exe e o Zay Health.exe ficou barrado."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import firewall  # noqa: E402

EXE = r"C:\Users\x\AppData\Local\Programs\Zay Health\Zay Health.exe"
PY = r"C:\Python314\python.exe"


def regra(**k):
    base = {"nome": "Zay Health - receptor (8810)", "acao": "Allow", "perfil": "Any", "protocolo": "TCP",
            "porta": ["8810"], "programa": "Any"}
    base.update(k)
    return base


class TestAvaliar(unittest.TestCase):
    def test_o_caso_de_hoje_regra_presa_ao_python(self):
        r = firewall.avaliar([regra(programa=PY)], ["Public"], 8810, EXE)
        self.assertFalse(r["libera"])
        self.assertEqual(r["regraPresa"], "Zay Health - receptor (8810)")
        self.assertEqual(firewall.comando(8810, r["regraPresa"]),
                         'Set-NetFirewallRule -DisplayName "Zay Health - receptor (8810)" -Program Any')
        self.assertTrue(firewall.avaliar([regra(programa=PY)], ["Public"], 8810, PY)["libera"])

    def test_porta_para_qualquer_programa_ou_para_o_exe(self):
        self.assertTrue(firewall.avaliar([regra()], ["Public"], 8810, EXE)["libera"])
        self.assertTrue(firewall.avaliar([regra(programa=EXE.upper(), porta=["Any"])], ["Public"], 8810, EXE)["libera"])

    def test_sem_regra_nenhuma(self):
        r = firewall.avaliar([], ["Public"], 8810, EXE)
        self.assertFalse(r["libera"])
        self.assertIn("New-NetFirewallRule", firewall.comando(8810, r["regraPresa"]))
        self.assertIn("-LocalPort 8810", firewall.comando(8810, None))
        self.assertIn("LocalSubnet", firewall.comando(8810, None))

    def test_bloqueio_vence(self):
        r = firewall.avaliar([regra(), regra(nome="bloqueio", acao="Block", programa=EXE)], ["Public"], 8810, EXE)
        self.assertFalse(r["libera"])
        self.assertIn("BLOQUEANDO", r["motivo"])

    def test_perfil_da_rede(self):
        self.assertFalse(firewall.avaliar([regra(perfil="Private")], ["Public"], 8810, EXE)["libera"])
        self.assertTrue(firewall.avaliar([regra(perfil="Private, Public")], ["Public"], 8810, EXE)["libera"])

    def test_outra_porta_faixa_e_protocolo(self):
        self.assertFalse(firewall.avaliar([regra(porta=["8811"])], ["Public"], 8810, EXE)["libera"])
        self.assertTrue(firewall.avaliar([regra(porta=["8000-9000"])], ["Public"], 8810, EXE)["libera"])
        self.assertFalse(firewall.avaliar([regra(protocolo="UDP")], ["Public"], 8810, EXE)["libera"])

    def test_regra_de_outro_programa_em_qualquer_porta_nao_e_a_presa(self):
        r = firewall.avaliar([regra(nome="Stream Deck", porta=["Any"], programa=r"C:\x\deck.exe")], ["Public"], 8810, EXE)
        self.assertFalse(r["libera"])
        self.assertIsNone(r["regraPresa"])

    def test_firewall_desligado(self):
        self.assertTrue(firewall.avaliar([], ["Public"], 8810, EXE, firewall_ligado=False)["libera"])


class TestConferir(unittest.TestCase):
    def test_le_o_que_o_windows_devolve(self):
        saida = json.dumps({"regras": [regra(programa=PY)], "perfis": ["Public"], "ligado": True})
        r = firewall.conferir(8810, EXE, rodar=lambda script: saida)
        self.assertTrue(r["verificado"])
        self.assertFalse(r["libera"])
        self.assertIn("Set-NetFirewallRule", r["comando"])
        self.assertNotIn("Programs", r["comando"])                  # nenhuma pasta da máquina

    def test_uma_regra_so_vem_como_objeto(self):
        saida = json.dumps({"regras": regra(), "perfis": "Public", "ligado": True})
        self.assertTrue(firewall.conferir(8810, EXE, rodar=lambda s: saida)["libera"])

    def test_falha_na_consulta_nao_afirma_nada(self):
        def quebra(_):
            raise OSError("sem powershell")
        r = firewall.conferir(8810, EXE, rodar=quebra)
        self.assertFalse(r["verificado"])
        self.assertIsNone(r["libera"])

    def test_conferidor_guarda_por_um_tempo(self):
        chamadas = []

        def rodar(script):
            chamadas.append(1)
            return json.dumps({"regras": [regra()], "perfis": ["Public"], "ligado": True})
        c = firewall.Conferidor(8810, EXE, validade=60, rodar=rodar)
        self.assertTrue(c.estado()["libera"])
        self.assertTrue(c.estado()["libera"])
        self.assertEqual(len(chamadas), 1)
        c.estado(forcar=True, esperar=True)
        self.assertEqual(len(chamadas), 2)


if __name__ == "__main__":
    unittest.main()
