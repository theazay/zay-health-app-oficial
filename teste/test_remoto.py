# -*- coding: utf-8 -*-
"""1.5: o receptor pelo nome (MagicDNS / endereço público), o modo cliente e o perfil da idade biológica."""
import json
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import diario  # noqa: E402
import remoto  # noqa: E402
import servidor  # noqa: E402
from test_receptor import TOKEN, BaseHTTP  # noqa: E402

NOME = "meupc.exemplo.ts.net"
FORM = {"Content-Type": "application/x-www-form-urlencoded"}
PAINEL = {"Content-Type": "application/json", "X-Zay-Painel": "1"}


class TestNome(BaseHTTP):
    def setUp(self):
        super().setUp()
        p = mock.patch.object(servidor, "nome_tailscale", lambda: NOME)
        p.start()
        self.addCleanup(p.stop)

    def _parear(self, host, **cab):
        return self._req("/parear", f"codigo={self.ctx.codigo_pareamento()[0]}".encode(), dict(FORM, Host=host, **cab), "POST")

    def test_pareia_pelo_nome_completo_e_pelo_curto(self):
        for h in (f"{NOME}:{self.porta}", f"meupc:{self.porta}"):
            self.assertEqual(self._req("/parear", None, {"Host": h})[0], 200)
            codigo, r, _ = self._parear(h, Origin=f"http://{h}")
            self.assertEqual(codigo, 200)
            self.assertIn(f"http%3A%2F%2F{h.replace(':', '%3A')}%2Fhae", r.decode())

    def test_nome_de_fora_e_o_painel_pelo_nome_nao(self):
        for h in ("mal.ts.net", f"outro.ts.net:{self.porta}", f"{NOME}:1"):
            self.assertEqual(self._req("/parear", None, {"Host": h})[0], 403)
        self.assertEqual(self._req("/api/retrato", None, {"Host": f"{NOME}:{self.porta}"})[0], 403)

    def test_tela_mostra_o_nome_e_o_publico_vence(self):
        r = json.loads(self._req("/api/receptor")[1])
        self.assertEqual(r["urlParearDns"], f"http://{NOME}:{self.porta}/parear")
        self.ctx.config["endereco_publico"] = "https://zay.exemplo.ts.net:8810"
        r = json.loads(self._req("/api/receptor")[1])
        self.assertEqual((r["urlParearDns"], r["urlEnvio"]),
                         ("https://zay.exemplo.ts.net:8810/parear", "https://zay.exemplo.ts.net:8810/hae"))

    def test_endereco_mal_escrito_nao_sobe(self):
        base = dict(servidor.CONFIG_PADRAO, token=TOKEN)
        for ruim in ("zay", "ftp://x", "https://x/caminho", "https://a b", 5, 'https://x"'):
            for chave in ("endereco_publico", "servidor_remoto"):
                with self.assertRaises(SystemExit):
                    servidor._validar_config(dict(base, **{chave: ruim}))
        self.assertEqual(servidor._validar_config(dict(base, servidor_remoto="https://Zay.ts.net:8810/"))["servidor_remoto"],
                         "https://zay.ts.net:8810")


class TestNomeTailscale(unittest.TestCase):
    def test_so_vale_nome_da_tailscale(self):
        for resposta, esperado in (("meupc.tail1.ts.net.", "meupc.tail1.ts.net"), ("mal.exemplo.com", None)):
            servidor._NOME_TS["quando"] = 0.0
            with mock.patch.object(servidor, "ips_da_rede", lambda: ["192.168.0.2", "100.100.1.1"]), \
                    mock.patch.object(servidor.socket, "gethostbyaddr", lambda ip: (resposta, [], [ip])):
                self.assertEqual(servidor.nome_tailscale(), esperado)
        servidor._NOME_TS["quando"] = 0.0


class TestCliente(BaseHTTP):
    """O repasse do PC na frente de um receptor de verdade (o "servidor")."""

    def setUp(self):
        super().setUp()
        self.real = self.porta
        self.casa = Path(tempfile.mkdtemp())
        r = remoto.subir(self.casa, {"porta": 0, "token": TOKEN, "servidor_remoto": f"http://127.0.0.1:{self.real}"})
        self.rep = r["servidor"]
        self.remoto = r["ctx"]
        threading.Thread(target=self.rep.serve_forever, daemon=True).start()
        self.porta = r["porta"]

    def tearDown(self):
        servidor._ENCERRANDO[0] = False
        self.rep.shutdown()
        self.rep.server_close()
        shutil.rmtree(self.casa, ignore_errors=True)
        super().tearDown()

    def test_grava_la_e_nada_aqui(self):
        agua = json.dumps({"acao": "agua", "dados": {"dia": "2026-12-15", "hora": "10:00", "ml": 300}}).encode()
        codigo, r, _ = self._req("/api/diario", agua, dict(PAINEL, Origin=f"http://localhost:{self.porta}"), "POST")
        self.assertEqual((codigo, json.loads(r)["agua"][0]["ml"]), (200, 300))
        self.assertEqual(len(diario.ler(self.ctx.pasta_bancos)["agua"]), 1)
        self.assertEqual(list(self.casa.rglob("*.db")), [])
        self.assertEqual(self.remoto.saude()["versao"], servidor.VERSAO_APP)

    def test_so_este_pc_usa(self):
        self.assertEqual(self._req("/api/vivo", None, {"Host": "mal.exemplo.com"})[0], 403)
        self.assertEqual(self._req("/api/diario", b"{}", dict(PAINEL, Origin="https://mal.exemplo.com"), "POST")[0], 403)
        self.assertEqual(self.rep.server_address[0], "127.0.0.1")

    def test_janela_e_encerrar_sao_daqui(self):
        with mock.patch.object(servidor, "MOSTRAR_JANELA", lambda: True):
            self.assertTrue(json.loads(self._req("/api/janela")[1])["ok"])
        self.assertTrue(json.loads(self._req("/api/info")[1])["cliente"])
        self.assertEqual(self._req("/api/encerrar", b"", {"X-Zay-Token": "errado-errado"}, "POST")[0], 401)

    def test_servidor_fora_avisa_sem_fechar_a_tela(self):
        self.srv.shutdown()
        self.srv.server_close()
        v = json.loads(self._req("/api/vivo")[1])
        self.assertEqual((v["vivo"], v["servidorFora"]), (True, True))
        codigo, r, _ = self._req("/")
        self.assertEqual(codigo, 502)
        self.assertIn("O servidor não respondeu", r.decode())
        self.assertEqual(self._req("/api/retrato")[0], 502)


class TestPerfil(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.pasta, True)

    def test_guarda_e_valida(self):
        self.assertIsNone(diario.ler(self.pasta)["perfil"])
        p = {"nascimento": "1990-05-10", "sexo": "F", "alturaCm": 170}
        self.assertEqual(diario.agir(self.pasta, "perfil", dict(p, nome="não guarda"))["perfil"], p)
        for ruim in ({}, dict(p, nascimento="1990-13-10"), dict(p, nascimento="2020-01-01"), dict(p, sexo="x"),
                     dict(p, alturaCm=20), dict(p, alturaCm="170"), None):
            with self.assertRaises(ValueError):
                diario.agir(self.pasta, "perfil", ruim)
        self.assertEqual(diario.ler(self.pasta)["perfil"], p)


if __name__ == "__main__":
    unittest.main()
