# -*- coding: utf-8 -*-
"""A API externa OPCIONAL (1.4): só água, só números, e DESLIGADA por padrão.

Três coisas travadas aqui:
  1. a meta bate número a número com `metaAgua` de src/motor/diario.js (os mesmos casos de
     teste/diario.test.js) — mudou a semântica de um, atualize o outro;
  2. o que sai é só água: peso, treino e refeição não aparecem na resposta;
  3. sem `"api_externa": true` as rotas devolvem o 404 de sempre, e ligada só respondem a este
     computador (e o POST, só com o cabeçalho X-Zay-Hub)."""
import json
import shutil
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import api_externa  # noqa: E402
import diario  # noqa: E402
import servidor  # noqa: E402
from test_receptor import TOKEN, BaseHTTP  # noqa: E402

METAS = {"aguaModo": "peso", "aguaMlKg": 35, "aguaFixaMl": 3000, "pesoKg": None,
         "extraTreinoMl": 500, "kcalMeta": None}
HUB = {"Content-Type": "application/json", "X-Zay-Hub": "1"}
DIA = "2026-11-15"


def dias_com_peso(kg=98, dia="2026-11-10"):
    """O peso foi medido uns dias antes: a meta usa o último até o dia (pesoAte)."""
    return {dia: {"pesoKg": kg}, DIA: {}}


class TestMeta(unittest.TestCase):
    """Os casos de `describe('meta de água')` em teste/diario.test.js."""

    def test_peso_vezes_35_ml_mais_treino(self):
        dias = dias_com_peso()
        self.assertEqual(api_externa.meta_agua(METAS, dias, DIA),
                         {"metaMl": 3450, "baseMl": 3450, "extraMl": 0, "modo": "peso"})
        dias[DIA]["exercicioMin"] = 60
        self.assertEqual(api_externa.meta_agua(METAS, dias, DIA)["metaMl"], 4450)

    def test_peso_do_ajuste_ganha_e_meta_fixa_ignora_tudo(self):
        dias = dias_com_peso()
        self.assertEqual(api_externa.meta_agua(dict(METAS, pesoKg=80), dias, DIA)["baseMl"], 2800)
        fixa = api_externa.meta_agua(dict(METAS, aguaModo="fixa", aguaFixaMl=3200), dias, DIA)
        self.assertEqual(fixa, {"metaMl": 3200, "baseMl": 3200, "extraMl": 0, "modo": "fixa"})

    def test_sem_peso_nenhum_parte_de_2_5_litros(self):
        self.assertEqual(api_externa.meta_agua(METAS, {DIA: {}}, DIA)["baseMl"], 2500)
        self.assertEqual(api_externa.meta_agua(None, {}, DIA)["metaMl"], 2500)

    def test_peso_medido_depois_do_dia_nao_vale(self):
        dias = {"2026-11-20": {"pesoKg": 60}, DIA: {}}
        self.assertIsNone(api_externa.peso_ate(dias, DIA))
        self.assertEqual(api_externa.peso_ate(dict(dias, **{"2026-11-01": {"pesoKg": 98}}), DIA),
                         (98, "2026-11-01"))

    def test_arredonda_como_o_javascript(self):
        # 71 kg × 35 = 2485 → 49,7 passos de 50 → 2500; o meio passo sobe (Math.round é half-up)
        self.assertEqual(api_externa.meta_agua(dict(METAS, pesoKg=71), {}, DIA)["baseMl"], 2500)
        self.assertEqual(api_externa._arred(2475, 50), 2500)
        self.assertEqual(api_externa._arred(2525, 50), 2550)

    def test_extra_do_treino_zerado_pelo_dono(self):
        dias = {DIA: {"exercicioMin": 90, "pesoKg": 80}}
        self.assertEqual(api_externa.meta_agua(dict(METAS, extraTreinoMl=0), dias, DIA)["extraMl"], 0)
        self.assertEqual(api_externa.meta_agua(METAS, dias, DIA)["extraMl"], 1500)


class TestRotas(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        self.dias = dias_com_peso(80)

    def tearDown(self):
        shutil.rmtree(self.pasta, ignore_errors=True)

    def chamar(self, comando, rota, corpo=None, consulta=None):
        bruto = json.dumps(corpo).encode("utf-8") if corpo is not None else b""
        return api_externa.tratar(comando, rota, consulta or {}, bruto, self.pasta, lambda: self.dias)

    def test_dia_vazio(self):
        codigo, r = self.chamar("GET", "/api/agua", consulta={"dia": [DIA]})
        self.assertEqual(codigo, 200)
        self.assertEqual((r["bebidoMl"], r["metaMl"], r["faltaMl"]), (0, 2800, 2800))
        self.assertEqual((r["ultimo"], r["lancamentos"]), (None, []))

    def test_lanca_soma_e_diz_o_que_falta(self):
        codigo, r = self.chamar("POST", "/api/agua", {"ml": 250, "dia": DIA, "hora": "09:10"})
        self.assertEqual(codigo, 200)
        self.assertEqual(r["lancamento"]["ml"], 250)
        self.assertRegex(r["lancamento"]["id"], r"^[0-9a-f]{16}$")
        codigo, r = self.chamar("POST", "/api/agua", {"ml": 500, "dia": DIA, "hora": "11:00"})
        self.assertEqual((r["resumo"]["bebidoMl"], r["resumo"]["faltaMl"]), (750, 2050))
        self.assertEqual(r["resumo"]["ultimo"], "11:00")
        self.assertEqual([a["ml"] for a in r["resumo"]["lancamentos"]], [250, 500])
        # o que a tela do app lê é o mesmo diário
        self.assertEqual(sum(a["ml"] for a in diario.ler(self.pasta)["agua"]), 750)

    def test_sem_dia_e_hora_usa_o_agora(self):
        codigo, r = self.chamar("POST", "/api/agua", {"ml": 300})
        self.assertEqual(codigo, 200)
        self.assertEqual(r["lancamento"]["dia"], date.today().isoformat())
        self.assertRegex(r["lancamento"]["hora"], r"^\d{2}:\d{2}$")
        self.assertEqual(self.chamar("GET", "/api/agua")[1]["bebidoMl"], 300)

    def test_meta_batida_nao_fica_negativa(self):
        diario.agir(self.pasta, "metas", dict(METAS, aguaModo="fixa", aguaFixaMl=500))
        self.chamar("POST", "/api/agua", {"ml": 400, "dia": DIA, "hora": "09:00"})
        codigo, r = self.chamar("POST", "/api/agua", {"ml": 400, "dia": DIA, "hora": "10:00"})
        self.assertEqual((r["resumo"]["metaMl"], r["resumo"]["faltaMl"], r["resumo"]["modo"]),
                         (500, 0, "fixa"))

    def test_recusa_o_que_nao_e_agua(self):
        for ruim in ({"ml": 5}, {"ml": 5000}, {"ml": "250"}, {}, {"ml": 250, "dia": "ontem"},
                     {"ml": 250, "dia": "2026-02-30"}, {"ml": 250, "hora": "25:00"}, {"ml": True}):
            self.assertEqual(self.chamar("POST", "/api/agua", ruim)[0], 400, ruim)
        self.assertEqual(api_externa.tratar("POST", "/api/agua", {}, b"nao e json", self.pasta,
                                            lambda: {})[0], 400)
        self.assertEqual(self.chamar("POST", "/api/agua", [1])[0], 400)
        self.assertEqual(self.chamar("GET", "/api/agua", consulta={"dia": ["hoje"]})[0], 400)
        self.assertEqual(diario.ler(self.pasta)["agua"], [])

    def test_remover_e_cirurgico(self):
        _, a = self.chamar("POST", "/api/agua", {"ml": 250, "dia": DIA, "hora": "09:00"})
        _, b = self.chamar("POST", "/api/agua", {"ml": 250, "dia": DIA, "hora": "09:00"})   # um gêmeo
        codigo, r = self.chamar("POST", "/api/agua/remover", {"id": b["lancamento"]["id"]})
        self.assertEqual(codigo, 200)
        self.assertEqual(r["removido"]["ml"], 250)
        self.assertEqual(r["resumo"]["bebidoMl"], 250)
        self.assertEqual([x["id"] for x in diario.ler(self.pasta)["agua"]], [a["lancamento"]["id"]])
        # de novo: já saiu — e por valor, nunca
        self.assertEqual(self.chamar("POST", "/api/agua/remover", {"id": b["lancamento"]["id"]})[0], 404)
        self.assertEqual(self.chamar("POST", "/api/agua/remover", {"ml": 250})[0], 400)
        self.assertEqual(self.chamar("POST", "/api/agua/remover", {"id": "1 OR 1=1"})[0], 404)
        self.assertEqual(len(diario.ler(self.pasta)["agua"]), 1)

    def test_so_agua_sai(self):
        """Peso, treino e refeição entram na conta ou moram no mesmo banco — e não saem."""
        self.dias = {DIA: {"pesoKg": 98, "exercicioMin": 45, "fcRepouso": 52}}
        diario.agir(self.pasta, "refeicao", {"dia": DIA, "hora": "12:30", "tipo": "almoco",
                                             "descricao": "SEGREDO feijoada da vó"})
        self.chamar("POST", "/api/agua", {"ml": 250, "dia": DIA, "hora": "09:00"})
        _, r = self.chamar("GET", "/api/agua", consulta={"dia": [DIA]})
        self.assertEqual(sorted(r), ["baseMl", "bebidoMl", "dia", "extraMl", "faltaMl", "lancamentos",
                                     "metaMl", "modo", "ok", "ultimo"])
        self.assertEqual(sorted(r["lancamentos"][0]), ["hora", "id", "ml"])
        # as chaves acima são a lista fechada; nenhum valor delas é o peso nem os minutos
        texto = json.dumps(r, ensure_ascii=False).lower()
        # ("modo": "peso" diz só COMO a meta é calculada, não quanto o dono pesa)
        for vazou in ("segredo", "pesokg", "exercicio", "fcrepouso", "refeic", "feijoada"):
            self.assertNotIn(vazou, texto)
        self.assertNotIn(98, [v for v in r.values() if not isinstance(v, list)])
        self.assertNotIn(45, [v for v in r.values() if not isinstance(v, list)])
        self.assertEqual(r["extraMl"], 750)        # o treino aparece só como ml a mais na meta

    def test_rota_desconhecida(self):
        self.assertEqual(self.chamar("GET", "/api/retrato")[0], 404)
        self.assertEqual(self.chamar("POST", "/api/diario", {})[0], 404)


class TestDesligadaHTTP(BaseHTTP):
    """O padrão: sem a flag, o módulo nem é carregado e as rotas não existem."""

    def test_nasce_desligada(self):
        self.assertIs(servidor.CONFIG_PADRAO["api_externa"], False)
        self.assertIsNone(self.ctx.api_externa)

    def test_rotas_devolvem_o_404_de_sempre(self):
        corpo = json.dumps({"ml": 250}).encode()
        for pedido in (("/api/agua", None, {}, None), ("/api/agua", corpo, HUB, "POST"),
                       ("/api/agua/remover", corpo, HUB, "POST")):
            codigo, r, _ = self._req(*pedido)
            self.assertEqual(codigo, 404, pedido[0])
            self.assertEqual(json.loads(r), {"erro": "nao encontrado"})
        self.assertEqual(diario.ler(self.pasta)["agua"], [])

    def test_flag_precisa_ser_booleana(self):
        base = {"porta": 8810, "receptor_na_rede": True, "limite_mb": 256, "token": "abcd-efgh-jkmn"}
        self.assertIs(servidor._validar_config(dict(base))["api_externa"], False)
        self.assertIs(servidor._validar_config(dict(base, api_externa="true"))["api_externa"], True)
        with self.assertRaises(SystemExit):
            servidor._validar_config(dict(base, api_externa="sim"))


class TestLigadaHTTP(BaseHTTP):
    def setUp(self):
        super().setUp()
        # o mesmo que o Contexto faz com "api_externa": true no config
        self.ctx.api_externa = api_externa

    def test_contexto_liga_pela_flag(self):
        pasta = Path(tempfile.mkdtemp())
        try:
            ctx = servidor.Contexto(pasta, {"token": TOKEN, "limite_mb": 1, "receptor_na_rede": False,
                                            "porta": 1, "api_externa": True})
            self.assertIs(ctx.api_externa, api_externa)
            for nao_liga in ("true", 1, None):
                self.assertIsNone(servidor.Contexto(pasta, {"token": TOKEN, "limite_mb": 1, "porta": 1,
                                                            "api_externa": nao_liga}).api_externa)
        finally:
            shutil.rmtree(pasta, ignore_errors=True)

    def test_le_lanca_e_desfaz(self):
        codigo, r, _ = self._req("/api/agua")
        self.assertEqual(codigo, 200)
        self.assertEqual((json.loads(r)["bebidoMl"], json.loads(r)["metaMl"]), (0, 2500))   # banco vazio: sem peso

        codigo, r, _ = self._req("/api/agua", json.dumps({"ml": 250}).encode(), HUB, "POST")
        self.assertEqual(codigo, 200)
        lanc = json.loads(r)
        self.assertEqual(lanc["resumo"]["bebidoMl"], 250)
        self.assertEqual(json.loads(self._req("/api/diario")[1])["agua"][0]["ml"], 250)   # a tela vê

        codigo, r, _ = self._req("/api/agua/remover", json.dumps({"id": lanc["lancamento"]["id"]}).encode(),
                                 HUB, "POST")
        self.assertEqual(codigo, 200)
        self.assertEqual(json.loads(r)["resumo"]["bebidoMl"], 0)
        self.assertEqual(json.loads(self._req("/api/agua")[1])["lancamentos"], [])

    def test_a_tela_fica_sabendo_da_agua_que_entrou_pelo_hub(self):
        """1.4.1: o dono anotou 750 ml pelo Discord e a janela aberta continuou em 0 ml — a tela
        só lia o diário ao abrir. O /api/marca (que ela pergunta a cada 30 s) agora traz a marca
        do diário, que muda a cada gravação, venha da tela ou do Hub."""
        def marcas():
            m = json.loads(self._req("/api/marca")[1])
            return m["marca"], m["diario"]

        retrato0, diario0 = marcas()
        self.assertEqual(marcas(), (retrato0, diario0))                       # parado, não muda

        codigo, r, _ = self._req("/api/agua", json.dumps({"ml": 500}).encode(), HUB, "POST")
        self.assertEqual(codigo, 200)
        retrato1, diario1 = marcas()
        self.assertNotEqual(diario1, diario0)                                 # o Hub anotou: a tela relê
        self.assertEqual(retrato1, retrato0)                                  # ...sem refazer o retrato

        self.assertEqual(self._req("/api/agua", json.dumps({"ml": -5}).encode(), HUB, "POST")[0], 400)
        self.assertEqual(marcas()[1], diario1)                                # recusado não mexe na marca

        self._req("/api/agua/remover", json.dumps({"id": json.loads(r)["lancamento"]["id"]}).encode(),
                  HUB, "POST")
        diario2 = marcas()[1]
        self.assertNotEqual(diario2, diario1)                                 # o Desfazer também avisa

        painel = {"Content-Type": "application/json", "X-Zay-Painel": "1"}    # e a gravação da própria tela
        corpo = json.dumps({"acao": "agua", "dados": {"dia": "2026-12-01", "hora": "09:00", "ml": 250}})
        self.assertEqual(self._req("/api/diario", corpo.encode(), painel, "POST")[0], 200)
        self.assertNotEqual(marcas()[1], diario2)

    def test_post_so_com_o_cabecalho_e_so_deste_computador(self):
        corpo = json.dumps({"ml": 250}).encode()
        sem = {"Content-Type": "application/json"}
        self.assertEqual(self._req("/api/agua", corpo, sem, "POST")[0], 403)
        # formulário de site (sem preflight) não consegue pôr o cabeçalho
        self.assertEqual(self._req("/api/agua", corpo, {"Content-Type": "text/plain"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/agua", corpo, {**sem, "X-Zay-Painel": "1"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/agua", corpo, {**HUB, "Host": "evil.example:8810"}, "POST")[0], 403)
        self.assertEqual(self._req("/api/agua/remover", corpo, sem, "POST")[0], 403)
        self.assertEqual(self._req("/api/agua", cabecalhos={"Host": "evil.example:8810"})[0], 403)
        self.assertEqual(diario.ler(self.pasta)["agua"], [])

    def test_pedido_ruim_e_400_e_nao_grava(self):
        self.assertEqual(self._req("/api/agua", json.dumps({"ml": -5}).encode(), HUB, "POST")[0], 400)
        self.assertEqual(self._req("/api/agua", b"{", HUB, "POST")[0], 400)
        self.assertEqual(self._req("/api/agua?dia=ontem")[0], 400)
        self.assertEqual(self._req("/api/agua/remover", json.dumps({"id": "naoexiste"}).encode(),
                                   HUB, "POST")[0], 404)
        self.assertEqual(diario.ler(self.pasta)["agua"], [])


if __name__ == "__main__":
    unittest.main()
