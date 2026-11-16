# -*- coding: utf-8 -*-
"""O aplicativo (launcher.py): o resgate da cópia presa no cache do Claude e as peças que não
precisam de janela (marca, comando do início com o Windows). A janela e a bandeja de verdade
só se veem no app aberto — estes testes não plantam ícone nem abrem janela."""
import os
import shutil
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import launcher  # noqa: E402


def casa_com(pasta, envios, brutos=()):
    (pasta / "dados" / "recebidos").mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(pasta / "dados" / "saude.db")
    con.execute("CREATE TABLE recebimentos (id INTEGER PRIMARY KEY)")
    con.executemany("INSERT INTO recebimentos (id) VALUES (?)", [(i,) for i in range(envios)])
    con.commit()
    con.close()
    (pasta / "health-config.json").write_text('{"token": "x"}', encoding="utf-8")
    for nome in brutos:
        (pasta / "dados" / "recebidos" / nome).write_bytes(b"bruto")
    return pasta


class TestResgate(unittest.TestCase):
    def setUp(self):
        self.raiz = Path(tempfile.mkdtemp())
        self._env = os.environ.get("LOCALAPPDATA")
        os.environ["LOCALAPPDATA"] = str(self.raiz)
        self.casa = self.raiz / "ZayHealth"
        self.presa = self.raiz / "Packages" / "Claude_teste123" / "LocalCache" / "Local" / "ZayHealth"

    def tearDown(self):
        os.environ["LOCALAPPDATA"] = self._env
        shutil.rmtree(self.raiz, ignore_errors=True)

    def test_acha_a_copia_e_conta_envios(self):
        casa_com(self.casa, 2)
        casa_com(self.presa, 363)
        self.assertEqual(launcher.copias_presas_no_claude(self.casa), [self.presa])
        self.assertEqual(launcher._envios(self.presa), 363)
        self.assertEqual(launcher._envios(self.raiz / "nada"), 0)

    def test_traz_com_backup_e_sem_perder_os_brutos_novos(self):
        casa_com(self.casa, 2, brutos=["novo-do-iphone.json.gz", "igual.json.gz"])
        casa_com(self.presa, 363, brutos=["igual.json.gz", "antigo.json.gz"])
        (self.presa / "janela").mkdir()
        (self.presa / "dados" / "servidor.lock").write_text("", encoding="utf-8")
        backup = launcher.trazer_copia(self.presa, self.casa)
        self.assertTrue(backup.name.startswith("ZayHealth.antes-"))
        self.assertEqual(launcher._envios(backup), 2)                 # a pasta de antes, intacta
        self.assertEqual(launcher._envios(self.casa), 363)            # a cópia, no lugar certo
        recebidos = {p.name for p in (self.casa / "dados" / "recebidos").iterdir()}
        self.assertEqual(recebidos, {"novo-do-iphone.json.gz", "igual.json.gz", "antigo.json.gz"})
        self.assertFalse((self.casa / "janela").exists())             # perfil da janela não vem
        self.assertFalse((self.casa / "dados" / "servidor.lock").exists())
        self.assertEqual(launcher._envios(self.presa), 363)           # a cópia do Claude fica

    def test_sem_casa_antes_nao_ha_backup(self):
        casa_com(self.presa, 5)
        self.assertIsNone(launcher.trazer_copia(self.presa, self.casa))
        self.assertEqual(launcher._envios(self.casa), 5)

    def test_a_propria_casa_nao_conta_como_copia(self):
        casa_com(self.casa, 1)
        self.assertEqual(launcher.copias_presas_no_claude(self.casa), [])


class _JanelaFalsa:
    disponivel = True

    def __init__(self):
        self.mostrou = 0
        self.js = []
        self.janela = self

    def mostrar(self):
        self.mostrou += 1
        return True

    def evaluate_js(self, js):
        self.js.append(js)


class _CtxFalso:
    def __init__(self, casa):
        self.pasta_dados = casa / "dados"
        self.arq_banco = casa / "dados" / "saude.db"
        self.arq_config = casa / "config" / "health-config.json"
        self.config = {"porta": 8810, "receptor_na_rede": True}

    def saude(self):
        import time
        return {"versao": "1.2", "noArDesde": time.time() - 3700, "envios": 363,
                "ultimoEnvio": "2026-11-15T15:58:14", "bancoNoPadrao": True, "bancoMb": 240.0,
                "backups": {"quantos": 1, "ultimo": "2026-11-15"}, "ia": False}


class TestBandeja(unittest.TestCase):
    """O menu é o dos irmãos (Track/Timesheet/Finance), item a item — e cada item faz o que diz."""
    FAMILIA = ["Abrir Zay Health", "Receptor do iPhone", "Status do servidor", "Relatório de diagnóstico",
               "Reiniciar o Zay Health", "Abrir pasta de dados", "Abrir backups", "Abrir logs",
               "Abrir configurações", "Iniciar com o Windows", "Encerrar"]

    def setUp(self):
        self.casa = Path(tempfile.mkdtemp())
        (self.casa / "logs").mkdir()
        self.janela = _JanelaFalsa()
        self.encerrou = []
        self.abertas = []
        self.caixas = []
        self._orig = (launcher.abrir_pasta, launcher.caixa)
        launcher.abrir_pasta = lambda p: self.abertas.append(Path(p))
        launcher.caixa = lambda msg, erro=False, na_bandeja=False: self.caixas.append(msg)
        self.icone = launcher.montar_bandeja("http://127.0.0.1:8810/", self.janela, self.casa,
                                             _CtxFalso(self.casa), self.encerrou.append)
        self.itens = {i.text: i for i in self.icone.menu.items if i.text}

    def tearDown(self):
        launcher.abrir_pasta, launcher.caixa = self._orig
        shutil.rmtree(self.casa, ignore_errors=True)

    def clicar(self, nome):
        self.itens[nome](self.icone)

    def test_ordem_igual_a_dos_irmaos(self):
        import pystray
        self.assertEqual([i.text for i in self.icone.menu.items if i is not pystray.Menu.SEPARATOR], self.FAMILIA)
        self.assertTrue(self.itens["Abrir Zay Health"].default)

    def test_abrir_e_receptor_ficam_na_janela_do_app(self):
        self.clicar("Abrir Zay Health")
        self.assertEqual(self.janela.mostrou, 1)
        self.clicar("Receptor do iPhone")
        self.assertEqual(self.janela.js, ["location.hash = '#/receptor'"])   # na janela, não no navegador

    def test_status_diagnostico_e_pastas(self):
        self.clicar("Status do servidor")
        import time
        time.sleep(0.05)
        self.assertIn("Envios recebidos: 363", self.caixas[-1])
        self.assertNotIn(str(self.casa), self.caixas[-1])                     # caixa sem pasta da máquina
        self.clicar("Relatório de diagnóstico")
        diag = self.casa / "logs" / "diagnostico.txt"
        self.assertEqual(self.abertas[-1], diag)
        self.assertIn(str(self.casa / "dados"), diag.read_text(encoding="utf-8"))  # o diagnóstico tem
        for item, alvo in (("Abrir pasta de dados", self.casa / "dados"), ("Abrir backups", self.casa / "backups"),
                           ("Abrir logs", self.casa / "logs"), ("Abrir configurações", self.casa / "config")):
            self.clicar(item)
            self.assertEqual(self.abertas[-1], alvo, item)

    def test_encerrar(self):
        self.clicar("Encerrar")
        self.assertEqual(self.encerrou, ["bandeja"])


class TestPecas(unittest.TestCase):
    def test_marca_no_tamanho_e_na_cor(self):
        img = launcher.desenhar_marca(64)
        self.assertEqual(img.size, (64, 64))
        self.assertEqual(img.getpixel((32, 32))[:3], launcher.COR_MARCA[:3])


if __name__ == "__main__":
    unittest.main()
