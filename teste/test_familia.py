# -*- coding: utf-8 -*-
"""O padrão da família no receptor (1.2): config em config\\, a chave "sqlite" (onde fica o banco),
backups automáticos com poda, /api/vivo, /api/saude, /api/receptor e abrir pastas só no app."""
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import backups  # noqa: E402
import diario  # noqa: E402
import servidor  # noqa: E402
from test_receptor import BaseHTTP  # noqa: E402

PAINEL = {"Content-Type": "application/json", "X-Zay-Painel": "1"}


class TestConfigEBanco(unittest.TestCase):
    def setUp(self):
        self.casa = Path(tempfile.mkdtemp())

    def tearDown(self):
        shutil.rmtree(self.casa, ignore_errors=True)

    def test_config_vai_para_a_pasta_config(self):
        self.assertEqual(servidor.arquivo_config(self.casa), self.casa / "config" / "health-config.json")
        (self.casa / "health-config.json").write_text('{"token": "abcd-efgh"}', encoding="utf-8")
        self.assertEqual(servidor.arquivo_config(self.casa), self.casa / "health-config.json")
        self.assertTrue(servidor.realocar_config(self.casa))
        self.assertEqual(servidor.arquivo_config(self.casa), self.casa / "config" / "health-config.json")
        self.assertFalse((self.casa / "health-config.json").exists())
        self.assertFalse(servidor.realocar_config(self.casa))       # uma vez só
        cfg = servidor.carregar_config(servidor.arquivo_config(self.casa))
        self.assertIn("sqlite", cfg)
        self.assertIsNone(cfg["sqlite"])

    def test_sqlite_padrao_e_caminho_novo_copia_o_banco(self):
        padrao = self.casa / "dados" / "saude.db"
        padrao.parent.mkdir(parents=True)
        con = sqlite3.connect(padrao)
        con.execute("CREATE TABLE t (x)")
        con.execute("INSERT INTO t VALUES (42)")
        con.commit()
        con.close()
        diario.agir(padrao.parent, "agua", {"dia": "2026-11-15", "hora": "09:00", "ml": 250})
        self.assertEqual(servidor.banco_da_casa(self.casa, {"sqlite": None}), padrao)
        alvo = self.casa / "outro-disco" / "Databases" / "zay-health" / "saude.db"
        self.assertEqual(servidor.banco_da_casa(self.casa, {"sqlite": str(alvo)}), alvo)
        self.assertEqual(sqlite3.connect(alvo).execute("SELECT x FROM t").fetchone(), (42,))
        self.assertEqual(diario.ler(alvo.parent)["agua"][0]["ml"], 250)   # o diário veio junto
        self.assertTrue(padrao.exists())                                   # o original fica

    def test_sqlite_recusa_onedrive_e_caminho_relativo(self):
        with self.assertRaises(RuntimeError):
            servidor.banco_da_casa(self.casa, {"sqlite": "dados/saude.db"})
        nuvem = Path(os.environ.get("OneDrive") or (Path.home() / "OneDrive")) / "zh-teste" / "saude.db"
        if servidor.em_pasta_de_nuvem(nuvem):
            with self.assertRaises(RuntimeError):
                servidor.banco_da_casa(self.casa, {"sqlite": str(nuvem)})

    def test_valida_a_chave(self):
        base = {"porta": 8810, "receptor_na_rede": True, "limite_mb": 256, "token": "abcd-efgh-jkmn"}
        servidor._validar_config({**base, "sqlite": "D:/Databases/zay-health/saude.db"})
        for ruim in (True, 3, "D:/Databases/zay-health/", ""):
            with self.assertRaises(SystemExit):
                servidor._validar_config({**base, "sqlite": ruim})


class TestBackups(unittest.TestCase):
    def setUp(self):
        self.casa = Path(tempfile.mkdtemp())
        (self.casa / "dados").mkdir()

    def tearDown(self):
        shutil.rmtree(self.casa, ignore_errors=True)

    def test_um_por_dia_com_o_que_o_dono_produz(self):
        diario.agir(self.casa / "dados", "agua", {"dia": "2026-11-15", "hora": "09:00", "ml": 500})
        (self.casa / "dados" / "marcas.json").write_text('{"marcas": {}}', encoding="utf-8")
        hoje = date(2026, 11, 15)
        z = backups.fazer(self.casa, self.casa / "dados", self.casa / "dados", None, hoje=hoje)
        self.assertEqual(z.name, "backup_auto_2026-11-15.zip")
        import zipfile
        nomes = zipfile.ZipFile(z).namelist()
        self.assertIn("diario.db", nomes)
        self.assertIn("marcas.json", nomes)
        self.assertNotIn("saude.db", nomes)
        self.assertIsNone(backups.fazer(self.casa, self.casa / "dados", self.casa / "dados", None, hoje=hoje))

    def test_poda_30_mais_o_ultimo_de_cada_mes(self):
        p = backups.pasta(self.casa)
        p.mkdir()
        inicio = date(2026, 1, 1)
        for i in range(120):
            (p / f"backup_auto_{(inicio + timedelta(days=i)).isoformat()}.zip").write_bytes(b"x")
        (p / "meu-backup.zip").write_bytes(b"do dono")
        backups.podar(p)
        restam = sorted(b["dia"] for b in backups.listar(p))
        self.assertEqual(len([d for d in restam if d >= "2026-04-01"]), 30)
        self.assertIn("2026-03-31", restam)
        self.assertIn("2026-01-31", restam)
        self.assertIn("2026-02-28", restam)
        self.assertNotIn("2026-01-15", restam)
        self.assertTrue((p / "meu-backup.zip").exists())               # nunca mexe no do dono


class TestRotasDaFamilia(BaseHTTP):
    def test_vivo_saude_receptor(self):
        vivo = json.loads(self._req("/api/vivo")[1])
        self.assertEqual(vivo, {"vivo": True, "encerrando": False, "versao": servidor.VERSAO_APP})
        s = json.loads(self._req("/api/saude")[1])
        self.assertEqual(s["modo"], "sqlite")
        self.assertTrue(s["bancoNoPadrao"])
        self.assertNotIn(str(self.pasta), json.dumps(s))               # nenhuma pasta da máquina
        r = json.loads(self._req("/api/receptor")[1])
        self.assertEqual(r["token"], self.ctx.config["token"])
        self.assertIn("New-NetFirewallRule", r["regraFirewall"])
        self.assertEqual(len(r["codigo"] or ""), 6)
        for rota in ("/api/vivo", "/api/saude", "/api/receptor"):
            self.assertEqual(self._req(rota, cabecalhos={"Host": "evil.example:8810"})[0], 403, rota)

    def test_abrir_pasta_so_no_aplicativo(self):
        self.assertEqual(self._req("/api/sistema/abrir", b'{"alvo": "dados"}',
                                   {"Content-Type": "application/json"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/sistema/abrir", b'{"alvo": "C:/"}', PAINEL, "POST")[0], 400)
        self.assertEqual(self._req("/api/sistema/abrir", b'{"alvo": "dados"}', PAINEL, "POST")[0], 409)

    def test_encerrando_aparece_no_vivo(self):
        try:
            servidor.marcar_encerrando()
            self.assertTrue(json.loads(self._req("/api/vivo")[1])["encerrando"])
        finally:
            servidor._ENCERRANDO[0] = False


if __name__ == "__main__":
    unittest.main()
