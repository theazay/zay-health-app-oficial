# -*- coding: utf-8 -*-
"""A interface pelo receptor (1.0): o build em dist/ servido só a este PC, o retrato
ao vivo (/api/retrato + /api/marca), as marcas do alerta e o "Iniciar com o Windows"."""
import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import inicio  # noqa: E402
import marcas  # noqa: E402
import servidor  # noqa: E402
from test_receptor import BaseHTTP, payload_basico  # noqa: E402

PAINEL = {"Content-Type": "application/json", "X-Zay-Painel": "1"}


class TestMarcas(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.pasta, ignore_errors=True)

    def test_vazio_grava_e_le(self):
        self.assertEqual(marcas.ler(self.pasta), marcas.vazio())
        marcas.gravar(self.pasta, {"marcas": {"2026-07-21": "mal", "2026-07-30": "bem"},
                                   "ignorados": {"2026-04-06": True, "2026-04-07": False}})
        lido = marcas.ler(self.pasta)
        self.assertEqual(lido["marcas"], {"2026-07-21": "mal", "2026-07-30": "bem"})
        self.assertEqual(lido["ignorados"], {"2026-04-06": True})

    def test_recusa_o_que_nao_e_marca(self):
        for ruim in ({"marcas": {"2026-07-21": "talvez"}}, {"marcas": {"ontem": "mal"}},
                     {"marcas": []}, [], {"ignorados": {"x": True}}):
            with self.assertRaises(ValueError):
                marcas.gravar(self.pasta, ruim)
        self.assertEqual(marcas.ler(self.pasta), marcas.vazio())

    def test_arquivo_estragado_comeca_vazio(self):
        (self.pasta / "marcas.json").write_text("{lixo", encoding="utf-8")
        self.assertEqual(marcas.ler(self.pasta), marcas.vazio())


class TestInicio(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self._env = os.environ.get("ZAY_HEALTH_INICIO_DIR")
        os.environ["ZAY_HEALTH_INICIO_DIR"] = str(self.pasta / "Startup")

    def tearDown(self):
        if self._env is None:
            os.environ.pop("ZAY_HEALTH_INICIO_DIR", None)
        else:
            os.environ["ZAY_HEALTH_INICIO_DIR"] = self._env
        shutil.rmtree(self.pasta, ignore_errors=True)

    def test_nasce_desligado_liga_e_desliga(self):
        self.assertEqual(inicio.estado(), {"disponivel": True, "ligado": False})
        self.assertTrue(inicio.definir(True)["ligado"])
        vbs = (self.pasta / "Startup" / inicio.NOME).read_text(encoding="utf-16")
        self.assertIn("launcher.py", vbs)
        self.assertIn("--bandeja", vbs)
        self.assertIn(", 0, False", vbs)                  # sem janela, sem esperar
        self.assertFalse(inicio.definir(False)["ligado"])
        self.assertFalse((self.pasta / "Startup" / inicio.NOME).exists())
        self.assertFalse(inicio.definir(False)["ligado"])  # desligar de novo não quebra

    def test_so_aceita_booleano(self):
        with self.assertRaises(ValueError):
            inicio.definir("sim")


class TestAppHTTP(BaseHTTP):
    def setUp(self):
        super().setUp()
        dist = self.pasta / "dist"
        (dist / "assets").mkdir(parents=True)
        (dist / "index.html").write_text('<!doctype html><div id="root"></div>'
                                         '<script type="module" src="/assets/app-1a2b.js"></script>',
                                         encoding="utf-8")
        (dist / "assets" / "app-1a2b.js").write_text("console.log(1)", encoding="utf-8")
        (self.pasta / "segredo.txt").write_text("SEGREDO-42", encoding="utf-8")
        servidor.PASTA_APP = dist
        self._env = os.environ.get("ZAY_HEALTH_INICIO_DIR")
        os.environ["ZAY_HEALTH_INICIO_DIR"] = str(self.pasta / "Startup")

    def tearDown(self):
        if self._env is None:
            os.environ.pop("ZAY_HEALTH_INICIO_DIR", None)
        else:
            os.environ["ZAY_HEALTH_INICIO_DIR"] = self._env
        super().tearDown()

    def test_raiz_e_o_app_e_o_painel_continua(self):
        codigo, html, cab = self._req("/")
        self.assertEqual(codigo, 200)
        self.assertIn(b'id="root"', html)
        self.assertIn("script-src 'self'", cab["Content-Security-Policy"])
        self.assertIn("frame-ancestors 'none'", cab["Content-Security-Policy"])
        codigo, html, _ = self._req("/painel")
        self.assertEqual(codigo, 200)
        self.assertIn(b"Zay Health", html)
        codigo, js, cab = self._req("/assets/app-1a2b.js")
        self.assertEqual(codigo, 200)
        self.assertTrue(cab["Content-Type"].startswith("text/javascript"))
        self.assertIn("immutable", cab["Cache-Control"])

    def test_arquivos_so_de_dentro_do_build(self):
        for rota in ("/assets/../../segredo.txt", "/assets/%2e%2e/segredo.txt", "/assets/nada.js",
                     "/assets/app-1a2b.exe", "/segredo.txt", "/assets/sub/app.js"):
            codigo, corpo, _ = self._req(rota)
            self.assertEqual(codigo, 404, rota)
            self.assertNotIn(b"SEGREDO-42", corpo)

    def test_app_so_neste_pc(self):
        for rota in ("/", "/api/retrato", "/api/marcas", "/api/marca", "/api/inicio"):
            codigo, _, _ = self._req(rota, cabecalhos={"Host": "evil.example:8810"})
            self.assertEqual(codigo, 403, rota)

    def test_retrato_ao_vivo(self):
        codigo, r, _ = self._req("/api/retrato")
        self.assertEqual(codigo, 200)
        vazio = json.loads(r)
        self.assertEqual(vazio["dias"], {})
        marca0 = json.loads(self._req("/api/marca")[1])["marca"]
        self.assertEqual(vazio["marca"], marca0)
        self.assertEqual(self._post(payload_basico())[0], 200)
        self.ctx.aguardar()
        marca1 = json.loads(self._req("/api/marca")[1])
        self.assertNotEqual(marca1["marca"], marca0)
        self.assertEqual(marca1["naFila"], 0)
        novo = json.loads(self._req("/api/retrato")[1])
        self.assertEqual(novo["marca"], marca1["marca"])
        self.assertTrue(novo["dias"] or novo["treinos"] or novo["trechosSono"])

    def test_marcas_pela_tela(self):
        corpo = json.dumps({"marcas": {"2026-07-21": "mal"}, "ignorados": {}}).encode()
        self.assertEqual(self._req("/api/marcas", corpo, {"Content-Type": "application/json"},
                                   "POST")[0], 403)                     # sem o cabeçalho da tela
        self.assertEqual(self._req("/api/marcas", corpo, {**PAINEL, "Host": "evil.example:8810"},
                                   "POST")[0], 403)
        codigo, r, _ = self._req("/api/marcas", corpo, PAINEL, "POST")
        self.assertEqual(codigo, 200)
        self.assertEqual(json.loads(self._req("/api/marcas")[1])["marcas"], {"2026-07-21": "mal"})
        self.assertEqual(self._req("/api/marcas", b'{"marcas": {"x": "mal"}}', PAINEL, "POST")[0], 400)
        self.assertEqual(self._req("/api/marcas", b"lixo", PAINEL, "POST")[0], 400)

    def test_iniciar_com_o_windows_pela_tela(self):
        self.assertFalse(json.loads(self._req("/api/inicio")[1])["ligado"])
        self.assertEqual(self._req("/api/inicio", b'{"ligado": true}',
                                   {"Content-Type": "application/json"}, "POST")[0], 403)
        self.assertFalse((self.pasta / "Startup" / inicio.NOME).exists())
        codigo, r, _ = self._req("/api/inicio", b'{"ligado": true}', PAINEL, "POST")
        self.assertEqual(codigo, 200)
        self.assertTrue(json.loads(r)["ligado"])
        self.assertTrue((self.pasta / "Startup" / inicio.NOME).exists())
        self.assertEqual(self._req("/api/inicio", b'{"ligado": "sim"}', PAINEL, "POST")[0], 400)
        self.assertFalse(json.loads(self._req("/api/inicio", b'{"ligado": false}', PAINEL,
                                              "POST")[1])["ligado"])

    def test_painel_segue_o_tema_e_volta_ao_app(self):
        _, html, _ = self._req("/painel")
        self.assertIn(b"#b99cff", html)                     # sem escolha: Monarca, o padrão
        self.assertIn(b'href="/#/sistema"', html)           # "Voltar ao app" (o build existe)
        self.assertEqual(self._req("/api/tema", b'{"tema": "carmesim"}',
                                   {"Content-Type": "application/json"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/tema", b'{"tema": "neon"}', PAINEL, "POST")[0], 400)
        self.assertEqual(self._req("/api/tema", b'{"tema": "carmesim"}', PAINEL, "POST")[0], 200)
        _, html, cab = self._req("/painel")
        self.assertIn(b"#ff6b83", html)
        self.assertNotIn(b"#b99cff", html)
        self.assertIn("font-src 'self'", cab["Content-Security-Policy"])


if __name__ == "__main__":
    unittest.main()
