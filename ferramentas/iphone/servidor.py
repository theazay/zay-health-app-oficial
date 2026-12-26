"""Servidor de conferência do iPhone: o Zay Health inteiro numa pasta temporária, só com dados INVENTADOS.

  python ferramentas/iphone/servidor.py [porta] [--site PASTA] [--sem-avisos]      (porta 8140; a tela servida é web/dist)

Cria seis contas e escreve em <temp>/zay-health-iphone-<porta>/sessoes.json o cookie de cada uma, para o roteiro
(ferramentas/iphone/roteiro.mjs) entrar sem passar pelo e-mail:

  dona      dono@exemplo.com: administra, 150 dias de medidas normais, diário, agentes e recados
  exagero   nome comprido, números grandes, listas longas (o pior caso de cada tela)
  pouco     quatro dias de medidas: o "seu normal" ainda não se formou
  falha     dados com buracos: relógio sem bateria, noites só com o iPhone, dias sem nada, treinos sem curva nem rota
  vazia     conta pronta, sem nenhum envio (os estados vazios e os primeiros passos)
  nova      entrou e ainda não fez o cadastro

Avisos no aparelho: a dona tem dois aparelhos ligados e a do exagero os dez do limite, com endereços inventados; o serviço
de push é de mentira (responde "entregue" sem sair da máquina; ao endereço inventado-recusa... responde 400 e ao
inventado-morta..., 410, para o roteiro ver o teste que não sai). O endereço do aparelho de cada sessão vai em sessoes.json.
Com --sem-avisos nenhum aparelho é ligado (nem as sessões a mais que isso pede): serve para comparar o computador de antes e
de depois com os mesmos dados (pc.mjs).

O último código de entrada pedido por e-mail vai para codigos.json na mesma pasta (o roteiro confere o login com ele).
A IA é de mentira e nada sai da máquina. O dia "de hoje" dos dados é fixo (FIM), para as fotos saírem iguais em qualquer dia.
"""
import json
import math
import random
import shutil
import sys
import tempfile
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

RAIZ = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RAIZ / "servidor"))

from zay import agentes_app, avisos, contas, web
from zay.cofre import Chaveiro
from zay.config import Config

FIM = date(2026, 12, 20)                                  # o "hoje" das fotos (o roteiro fixa o relógio do navegador nele)
FUSO = "-0300"
CHAVE_IA = "sk-ant-inventada-1234567890abcdef-WXYZ"
FALA = {"agente": "AVISAR: sim\nTITULO: A sua semana\nVocê dormiu bem e treinou com regularidade. Mantenha a hora de deitar.",
        "conversa": '{"resposta": "Pelo que os seus números mostram, a semana foi regular: sono estável e treinos em dia."}'}
LONGO = ("Supercalifragilisticoexpialidoso " * 3).strip()
NAVEGADORES = ("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)",
               "Mozilla/5.0 (Linux; Android 16)", "Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X)", "Mozilla/5.0 (X11; Linux x86_64)")


def aparelho_de_push(nome):
    """Um aparelho inventado, como o navegador o entregaria: um endereço da Apple que não existe e uma chave pública de verdade."""
    chave = ec.generate_private_key(ec.SECP256R1()).public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return {"endpoint": f"https://web.push.apple.com/inventado-{nome}", "chaves": {"p256dh": avisos.b64u(chave), "auth": avisos.b64u(bytes(range(16)))},
            "fuso": "America/Sao_Paulo"}


def push_falso(endereco, cabecalhos, corpo):
    """O serviço de push de mentira: "Mandar um teste" não sai da máquina. O começo do nome inventado escolhe a resposta, para o
    roteiro chegar ao teste recusado (400) e à assinatura que o serviço deu como morta (410)."""
    nome = endereco.rsplit("/", 1)[-1]
    return 400 if nome.startswith("inventado-recusa") else 410 if nome.startswith("inventado-morta") else 201


def ia_falsa(req):
    if req.url.host != "api.anthropic.com":
        return httpx.Response(404, json={})
    corpo = req.content.decode()
    texto = FALA["conversa"] if "CATÁLOGO (JSON)" in corpo else FALA["agente"]
    return httpx.Response(200, json={"content": [{"type": "text", "text": texto}], "stop_reason": "end_turn",
                                     "usage": {"input_tokens": 1234, "output_tokens": 56}})


def hora(d, h, m=0, s=0):
    return f"{d} {h:02d}:{m:02d}:{s:02d} {FUSO}"


def instante(t):
    return t.strftime("%Y-%m-%d %H:%M:%S ") + FUSO


def medidas(dias, exagero=False, semente=7):
    """Os envios do Health Auto Export (por hora) de `dias` dias até FIM. Devolve uma lista de corpos de até 20 dias."""
    r = random.Random(semente)
    corpos, metricas, treinos, extras = [], {}, [], {}

    def por(nome, unidade, ponto):
        metricas.setdefault((nome, unidade), []).append(ponto)

    def fechar():
        if metricas or treinos or extras:
            corpos.append({"data": {"metrics": [{"name": n, "units": u, "data": d} for (n, u), d in metricas.items()],
                                    "workouts": list(treinos), **{k: list(v) for k, v in extras.items()}}})
        metricas.clear()
        treinos.clear()
        extras.clear()

    k = 12 if exagero else 1
    for i in range(dias):
        d = FIM - timedelta(days=dias - 1 - i)
        ds = d.isoformat()
        doente = 0 <= (FIM - d).days - 9 <= 3 or (FIM - d).days <= 1          # um episódio há dez dias e um começando agora
        onda = math.sin(i / 9)
        treina = d.weekday() in (1, 3, 5) and not doente
        passos = 0
        for h in range(24):
            ativo = 7 <= h <= 22
            p = (r.randint(200, 900) if ativo else r.randint(0, 20)) * k
            if treina and h == 7:
                p += 4200 * k
            passos += p
            por("step_count", "count", {"date": hora(ds, h), "qty": p})
            por("active_energy", "kcal", {"date": hora(ds, h), "qty": round(p * 0.045 + (20 if ativo else 2), 1)})
            por("basal_energy_burned", "kcal", {"date": hora(ds, h), "qty": 68.5})
            por("walking_running_distance", "km", {"date": hora(ds, h), "qty": round(p * 0.00074, 3)})
            if ativo:
                por("apple_stand_time", "min", {"date": hora(ds, h), "qty": r.randint(2, 14)})
                por("apple_stand_hour", "count", {"date": hora(ds, h), "qty": 1 if r.random() > 0.25 else 0})
                por("apple_exercise_time", "min", {"date": hora(ds, h), "qty": (38 if treina and h == 7 else r.choice((0, 0, 0, 2, 5))) * k})
                por("flights_climbed", "count", {"date": hora(ds, h), "qty": r.choice((0, 0, 1, 2))})
                if 9 <= h <= 16:
                    por("time_in_daylight", "min", {"date": hora(ds, h), "qty": r.randint(0, 9)})
            base = 52 + (9 if doente else 0) + (0 if not ativo else 14) + (60 if treina and h == 7 else 0)
            por("heart_rate", "count/min", {"date": hora(ds, h), "Min": base - r.randint(2, 6), "Avg": base + r.random() * 4,
                                            "Max": base + r.randint(8, 38)})
        vfc = 52 + onda * 6 + r.uniform(-4, 4) - (17 if doente else 0)
        for h in (1, 3, 5):
            por("heart_rate_variability", "ms", {"date": hora(ds, h), "qty": round(vfc + r.uniform(-5, 5), 1)})
        soltas = (("resting_heart_rate", "count/min", 53 - onda * 2 + (8 if doente else 0) + r.uniform(-1, 1), 0),
                  ("respiratory_rate", "count/min", 14.6 + (2.1 if doente else 0) + r.uniform(-.4, .4), 1),
                  ("blood_oxygen_saturation", "%", 96.5 - (2.2 if doente else 0) + r.uniform(-.6, .6), 1),
                  ("apple_sleeping_wrist_temperature", "degC", 35.6 + (0.9 if doente else 0) + r.uniform(-.15, .15), 2),
                  ("walking_heart_rate_average", "count/min", 96 + r.uniform(-5, 5), 0),
                  ("physical_effort", "kcal/hr·kg", 2.1 + r.uniform(-.4, .9), 1),
                  ("environmental_audio_exposure", "dBASPL", 62 + r.uniform(-8, 14), 1),
                  ("walking_speed", "km/hr", 4.9 + r.uniform(-.4, .4), 2), ("walking_step_length", "cm", 71 + r.uniform(-3, 3), 1),
                  ("walking_double_support_percentage", "%", 27 + r.uniform(-2, 2), 1),
                  ("walking_asymmetry_percentage", "%", 1.5 + r.uniform(-1, 2), 1),
                  ("cardio_recovery", "count/min", 27 + r.uniform(-4, 4), 0))
        for nome, un, v, casas in soltas:
            por(nome, un, {"date": hora(ds, 6), "qty": round(v, casas) if casas else round(v)})
        if i % 2 == 0:
            por("headphone_audio_exposure", "dBASPL", {"date": hora(ds, 18), "qty": round(70 + r.uniform(-6, 12), 1)})
        if i % 6 == 0:
            por("weight_body_mass", "kg", {"date": hora(ds, 7), "qty": round((78.4 if not exagero else 148.9) - i * 0.012 + r.uniform(-.3, .3), 1)})
            por("body_fat_percentage", "%", {"date": hora(ds, 7), "qty": round(21.5 - i * 0.004, 1)})
        if i % 17 == 3:
            por("vo2_max", "ml/(kg·min)", {"date": hora(ds, 8), "qty": round(41 + i * 0.012, 1)})
        # a noite que termina neste dia, em trechos
        ontem = (d - timedelta(days=1)).isoformat()
        t = datetime.fromisoformat(f"{ontem}T23:00:00") + timedelta(minutes=r.randint(-50, 70))
        fim_noite = datetime.fromisoformat(f"{ds}T06:30:00") + timedelta(minutes=r.randint(-40, 60) - (70 if doente else 0))
        ciclo = ("Core", "Deep", "Core", "REM", "Awake")
        j = 0
        while t < fim_noite:
            est = ciclo[j % len(ciclo)]
            dur = {"Core": r.randint(28, 62), "Deep": r.randint(14, 34), "REM": r.randint(12, 30), "Awake": r.randint(1, 6)}[est]
            f = min(fim_noite, t + timedelta(minutes=dur))
            por("sleep_analysis", "hr", {"startDate": instante(t), "endDate": instante(f), "qty": round((f - t).seconds / 3600, 3),
                                         "value": est, "source": "Relógio de teste"})
            t, j = f, j + 1
        if i % 11 == 5:                                    # um cochilo de vez em quando
            por("sleep_analysis", "hr", {"startDate": hora(ds, 14, 10), "endDate": hora(ds, 14, 40), "qty": 0.5, "value": "Core",
                                         "source": "Relógio de teste"})
        extras.setdefault("activitySummary", []).append({
            "dateComponents": ds, "activeEnergyBurned": round(passos * 0.045 + 300), "activeEnergyBurnedGoal": 620,
            "appleExerciseTime": 44 * k if treina else 12, "appleExerciseTimeGoal": 30, "appleStandHours": 11, "appleStandHoursGoal": 12})
        if treina:
            treinos.append(treino(r, d, i, exagero))
        if i % 23 == 4:
            extras.setdefault("heartRateNotifications", []).append({"heartNotification": "high_heart_rate_notification",
                                                                    "start": hora(ds, 15, 20, 10), "end": hora(ds, 15, 30, 10), "threshold": 120})
        if i % 31 == 8:
            extras.setdefault("ecg", []).append({"classification": "Sinus Rhythm", "start": hora(ds, 9, 15, 2), "end": hora(ds, 9, 15, 32),
                                                 "averageHeartRate": 64, "source": "ECG"})
        for nome, passo, quando in (("hypertension_event", 41, 16), ("audio_exposure_event", 13, 21), ("headphone_audio_exposure_event", 29, 19),
                                    ("mindful_session", 5, 22), ("high_heart_rate_event", 37, 11)):
            if i % passo == passo // 2:
                extras.setdefault(nome, []).append({"start": hora(ds, quando, 5), "end": hora(ds, quando, 9)})
        if i % 20 == 19:
            fechar()
    fechar()
    return corpos


def com_falhas(corpos):
    """A vida real: relógio sem bateria, noites só com o iPhone, dias sem nada, treinos sem curva nem rota."""
    ultimo = {(FIM - timedelta(days=j)).isoformat() for j in range(3)}
    buraco = {(FIM - timedelta(days=j)).isoformat() for j in range(4, 60, 9)}
    cama = {(FIM - timedelta(days=j)).isoformat() for j in (0, 6, 7, 13, 20)}
    sem_noite = {(FIM - timedelta(days=j)).isoformat() for j in (1, 2, 11)}
    for c in corpos:
        for m in c["data"]["metrics"]:
            if m["name"] == "sleep_analysis":
                m["data"] = [x for x in m["data"] if x["endDate"][:10] not in cama | sem_noite | buraco]
                for d in sorted(cama):
                    v = (date.fromisoformat(d) - timedelta(days=1)).isoformat()
                    m["data"].append({"startDate": hora(v, 23, 20), "endDate": hora(d, 6, 50), "qty": 7.5, "value": "In Bed", "source": "iPhone de teste"})
                continue
            m["data"] = [x for x in m["data"] if x["date"][:10] not in buraco and not (m["name"] in ("heart_rate_variability", "vo2_max") and x["date"][:10] in ultimo)]
        c["data"]["metrics"] = [m for m in c["data"]["metrics"] if m["data"]]
        for j, t in enumerate(c["data"].get("workouts", [])):
            if j % 2 == 0:
                for k in ("heartRateData", "route", "splits", "heartRate", "distance", "heartRateRecovery", "speed", "maxSpeed", "walkingAndRunningDistance", "activeEnergy", "stepCount", "effortScore"):
                    t.pop(k, None)
            elif "route" in t:
                t["route"] = []
        for e in c["data"].get("ecg", []):
            e.pop("classification", None)
        c["data"]["activitySummary"] = [a for a in c["data"].get("activitySummary", []) if a["dateComponents"] not in buraco | ultimo]
    return corpos


def treino(r, d, i, exagero):
    """Um treino inteiro: curva por minuto, parciais, recuperação e, na corrida de rua, a rota."""
    tipo, nome, fora = ((37, "Outdoor Run", True), (52, "Outdoor Walk", True), (50, "Traditional Strength Training", False),
                        (13, "Indoor Cycle", False))[(i // 2) % 4]
    minutos = (38 + (i % 5) * 4) * (6 if exagero else 1)
    ini = datetime.fromisoformat(f"{d.isoformat()}T07:02:00")
    fim = ini + timedelta(minutes=minutos)
    km = round(minutos * (0.155 if tipo == 37 else 0.09 if tipo == 52 else 0.4 if tipo == 13 else 0) * (1 + i * 0.0008), 2)
    fc, kcal, passos, dist, rota = [], [], [], [], []
    for m in range(minutos):
        t = ini + timedelta(minutes=m)
        b = 118 + min(m, 12) * 2.6 + math.sin(m / 5) * 6 - i * 0.03
        fc.append({"date": instante(t), "Min": round(b - 4), "Avg": round(b, 1), "Max": round(b + 6), "units": "count/min"})
        kcal.append({"date": instante(t), "qty": round(8.5 + math.sin(m / 7) * 1.5, 2), "units": "kcal"})
        if tipo in (37, 52):
            passos.append({"date": instante(t), "qty": 160 + r.randint(-6, 6), "units": "count"})
        if km:
            dist.append({"date": instante(t), "qty": round(km / minutos, 4), "units": "km"})
        if fora:
            for s in (0, 30):
                a = (m * 60 + s) / (minutos * 60) * 2 * math.pi
                rota.append({"latitude": -10.0 + math.sin(a) * 0.006 + math.sin(3 * a) * 0.001, "longitude": -50.0 + math.cos(a) * 0.009,
                             "altitude": 760 + math.sin(a * 2) * 14, "speed": km * 1000 / (minutos * 60), "timestamp": instante(t + timedelta(seconds=s))})
    t = {"id": f"00000000-0000-4000-8000-{i:012d}", "name": nome, "start": instante(ini), "end": instante(fim), "duration": minutos * 60,
         "location": "Outdoor" if fora else "Indoor", "isIndoor": not fora, "activities": [{"activityTypeCode": tipo}],
         "source": {"name": "Relógio de teste"}, "activeEnergyBurned": {"qty": round(minutos * 8.6, 1), "units": "kcal"},
         "totalEnergy": {"qty": round(minutos * 9.8, 1), "units": "kcal"}, "intensity": {"qty": 8.4, "units": "kcal/hr·kg"},
         "heartRate": {"min": {"qty": 96, "units": "bpm"}, "avg": {"qty": round(146 - i * 0.03), "units": "bpm"}, "max": {"qty": 171, "units": "bpm"}},
         "heartRateData": fc, "activeEnergy": kcal, "effortScore": 6 + i % 3, "temperature": {"qty": 22.5, "units": "degC"}, "humidity": {"qty": 71, "units": "%"},
         "heartRateRecovery": [{"date": instante(fim + timedelta(seconds=s)), "Avg": 150 - s * 0.3, "units": "count/min"} for s in range(0, 121, 10)]}
    if km:
        t.update(distance={"qty": km, "units": "km"}, speed={"qty": round(km / (minutos / 60), 2), "units": "km/hr"},
                 maxSpeed={"qty": round(km / (minutos / 60) * 1.4, 1), "units": "km/hr"}, walkingAndRunningDistance=dist)
    if passos:
        t.update(stepCount=passos, stepCadence={"qty": 162, "units": "count/min"})
    if fora:
        t.update(route=rota, elevationUp={"qty": 38.4, "units": "m"}, elevationDown={"qty": 36.9, "units": "m"})
        if tipo == 37:
            itens = [{"index": n + 1, "activeDuration": round(minutos * 60 / km * (0.94 + 0.03 * (n % 4))), "isPartial": False,
                      "metrics": {"distance": {"qty": 1, "units": "km"}, "heartRateAverage": 140 + n, "heartRateMaximum": 152 + n,
                                  "activeEnergy": {"qty": 61, "units": "kcal"}}} for n in range(int(km))]
            t["splits"] = [{"targetDistance": {"qty": 1, "units": "km"}, "items": itens}]
    return t


class Navegador:
    """Um navegador de mentira que guarda os cookies à mão: eles são Secure, e o cliente de teste não os devolveria em http."""

    def __init__(self, app, base):
        self.cliente, self.cookies = TestClient(app, base_url=base, follow_redirects=False), {}

    def pedir(self, metodo, rota, **mais):
        cab = {**mais.pop("headers", {}), **({"Cookie": "; ".join(f"{k}={v}" for k, v in self.cookies.items())} if self.cookies else {})}
        self.cliente.cookies.clear()
        r = self.cliente.request(metodo, rota, headers=cab, **mais)
        for linha in r.headers.get_list("set-cookie"):
            nome, _, valor = linha.split(";", 1)[0].partition("=")
            if valor.strip('"') and "max-age=0" not in linha.lower():
                self.cookies[nome.strip()] = valor
            else:
                self.cookies.pop(nome.strip(), None)
        return r

    def get(self, rota, **mais):
        return self.pedir("GET", rota, **mais)

    def post(self, rota, **mais):
        return self.pedir("POST", rota, **mais)


class Semeador:
    def __init__(self, app, base):
        self.app, self.base = app, base
        self.cab = {"Origin": base, "X-Zay-Painel": "1"}
        self.contas, self.pessoas = app.state.contas, app.state.pessoas

    def navegador(self):
        return Navegador(self.app, self.base)

    def post(self, n, rota, corpo):
        r = n.post(rota, json=corpo, headers=self.cab)
        assert r.status_code == 200, f"{rota}: {r.status_code} {r.text[:200]}"
        return r.json()

    def entrar(self, email, codigos, cadastro=None):
        n = self.navegador()
        self.post(n, "/api/entrar/email", {"email": email})
        for _ in range(300):
            if email in codigos:
                break
            __import__("time").sleep(0.01)
        self.post(n, "/api/entrar/codigo", {"codigo": codigos.pop(email)})
        if cadastro:
            self.post(n, "/api/cadastro", {**cadastro, "termoLido": web.TERMO})
        return n

    def enviar(self, n, corpos):
        token = self.post(n, "/api/aparelhos/criar", {"nome": "iPhone de teste"})["token"]
        for c in corpos:
            r = self.navegador().post("/hae", content=json.dumps(c).encode(),
                                      headers={"X-Zay-Token": token, "Content-Type": "application/json", "automation-aggregation": "hours"})
            assert r.status_code == 200, r.text[:200]
        self.pessoas.fila.join()

    def ligar_avisos(self, n, nome, navegador=0):
        """Liga os avisos na sessão `n`, como se fosse daquele navegador. Devolve o endereço inventado do aparelho."""
        ap = aparelho_de_push(nome)
        r = n.post("/api/avisos/aparelho", json=ap, headers={**self.cab, "User-Agent": NAVEGADORES[navegador % len(NAVEGADORES)]})
        assert r.status_code == 200, f"avisos: {r.status_code} {r.text[:200]}"
        return ap["endpoint"]

    def diario(self, n, acao, dados):
        return self.post(n, "/api/diario", {"acao": acao, "dados": dados})

    def vida(self, n, dias, exagero=False):
        """O que a pessoa digitou: água, refeições, alimentos, metas, peso, marcas do alerta."""
        r = random.Random(11)
        self.diario(n, "metas", {"aguaModo": "peso", "aguaMlKg": 35, "extraTreinoMl": 500, "kcalMeta": 2400 if not exagero else 6000})
        self.diario(n, "metas-aneis", {"desde": (FIM - timedelta(days=40)).isoformat(), "moverMeta": 620, "exercicioMeta": 30, "emPeMeta": 12})
        nomes = ["Pão integral da padaria", "Iogurte natural", "Arroz com feijão"] + ([f"{LONGO} número {j}" for j in range(60)] if exagero else [])
        for j, nome in enumerate(nomes):
            self.diario(n, "alimento", {"id": f"al{j}", "nome": nome[:80], "kcal": 120 + j, "prot": 6, "carb": 20, "gord": 3,
                                        "porcoes": [{"rotulo": "1 fatia" if not exagero else LONGO[:40], "gramas": 30}]})
        refeicoes = (("cafe", "07:40", "Pão integral, ovos mexidos e café sem açúcar"), ("almoco", "12:30", "Arroz, feijão, frango grelhado e salada"),
                     ("lanche", "16:10", "Iogurte natural com granola e banana"), ("jantar", "20:05", "Sopa de legumes com torrada"))
        for i in range(dias):
            ds = (FIM - timedelta(days=i)).isoformat()
            copos = (range(4) if i else range(3)) if not exagero else range(40 if i == 0 else 6)
            for c in copos:
                self.diario(n, "agua", {"id": f"a{i}x{c}", "dia": ds, "hora": f"{8 + c % 13:02d}:{(c * 7) % 60:02d}",
                                        "ml": (250, 500, 350)[c % 3] if not exagero else 3000})
            for j, (tipo, h, texto) in enumerate(refeicoes if i % 5 else refeicoes[:2]):
                itens = [{"nome": nomes[q % len(nomes)][:80], "gramas": 120 + 30 * q, "kcal": 180 + 40 * q, "prot": 9, "carb": 30, "gord": 5}
                         for q in range((12 if exagero else 2) if j == 1 else 0)]
                self.diario(n, "refeicao", {"id": f"r{i}x{j}", "dia": ds, "hora": h, "tipo": tipo, "porcao": ("leve", "normal", "pesado")[(i + j) % 3],
                                            "qualidade": 1 + (i + j) % 5, "itens": itens,
                                            "descricao": texto if not exagero else ((texto + ", " + LONGO + " ") * 3)[:300]})
        for i in range(0, dias, 9):
            self.diario(n, "peso", {"dia": (FIM - timedelta(days=i)).isoformat(), "kg": round((78.1 if not exagero else 299.9) + r.uniform(-.4, .4), 1)})
        dia = lambda k: (FIM - timedelta(days=k)).isoformat()
        self.post(n, "/api/marcas", {"mudar": {"marcas": {dia(10): "mal", dia(30): "bem", dia(45): "bem"}, "ignorados": {dia(60): True}}})

    def agentes(self, n, motor, exagero=False):
        self.post(n, "/api/ia/chave", {"provedor": "anthropic", "chave": CHAVE_IA})
        self.post(n, "/api/ia/ligar", {"ligada": True})
        self.post(n, "/api/agentes/ajustes", {"sozinhos": True})
        modelos = [{**{k: v for k, v in m.items() if k not in ("id", "descricao")}, "modelo": m["id"]} for m in agentes_app.MODELOS]
        criados = [self.post(n, "/api/agentes", {**m, "ativo": j < 2}) for j, m in enumerate(modelos[:3])]
        if exagero:
            for j in range(12):
                criados.append(self.post(n, "/api/agentes", {**modelos[j % 4], "nome": f"{LONGO} {j}"[:60], "modelo": None,
                                                              "instrucao": ((LONGO + " ") * 20)[:1000], "ativo": False}))
            FALA["agente"] = "AVISAR: sim\nTITULO: " + LONGO[:60] + "\n" + ("Texto comprido de teste para ver a quebra de linha. " + LONGO + " ") * 8
            FALA["conversa"] = json.dumps({"resposta": ("Resposta comprida de teste. " + LONGO + " ") * 8})
        for a in criados[:3 if not exagero else 8]:
            self.post(n, f"/api/agentes/{a['id']}/testar", {})
        for texto in (("Como foi o meu sono nesta semana?", "E os treinos, estão em dia?") if not exagero
                      else [("Pergunta comprida de teste " + LONGO + " ") * 4] * 6):
            self.post(n, "/api/agentes/conversa", {"texto": texto[:900]})
        FALA.update(agente="AVISAR: sim\nTITULO: A sua semana\nVocê dormiu bem e treinou com regularidade. Mantenha a hora de deitar.",
                    conversa='{"resposta": "Pelo que os seus números mostram, a semana foi regular: sono estável e treinos em dia."}')


def montar(porta, site, com_avisos=True):
    pasta = Path(tempfile.gettempdir()) / f"zay-health-iphone-{porta}"
    shutil.rmtree(pasta, ignore_errors=True)
    pasta.mkdir()
    Chaveiro.criar(pasta / "chaves.json")
    p8 = ec.generate_private_key(ec.SECP256R1()).private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                                               serialization.NoEncryption()).decode()
    base = f"http://localhost:{porta}"
    config = Config(endereco=base, porta=porta, dados=pasta / "dados", chaves=pasta / "chaves.json", site=Path(site), dono="dono@exemplo.com",
                    google_id="id-de-mentira", apple_id="id.de.mentira", apple_time="TIME", apple_chave_id="CHAVE",
                    segredos={"google": "segredo-de-mentira", "apple": p8})
    codigos = {}

    def mandar(_, para, codigo):
        codigos[para] = codigo
        (pasta / "codigos.json").write_text(json.dumps(codigos), encoding="utf-8")
    web.Ritmo.contar = lambda *a, **k: None               # o roteiro entra dezenas de vezes: aqui o teto de tentativas só atrapalha
    contas.RECENTE = 10 * 365 * 86400                     # "baixar tudo" e "apagar a conta" pedem login recente: aqui a sessão semeada vale sempre
    app = web.criar(config, httpx.Client(transport=httpx.MockTransport(ia_falsa)), mandar, lambda *a: None)
    motor = app.state.agentes
    motor.relogio = lambda: datetime(FIM.year, FIM.month, FIM.day, 18, 20, tzinfo=UTC)
    avisar = app.state.avisos
    avisar.relogio = motor.relogio
    avisar.amb.rede = push_falso
    s = Semeador(app, base)
    perfil = {"nascimento": "1990-05-10", "sexo": "F", "alturaCm": 170}
    dona = s.entrar("dono@exemplo.com", codigos, {"nome": "Ana Lima", **perfil})
    s.enviar(dona, medidas(150))
    s.vida(dona, 21)
    s.agentes(dona, motor)
    for j in range(6):
        s.post(dona, "/api/admin/convidar", {"email": f"convidada{j}@exemplo.com"})
    s.post(dona, "/api/admin/convidar", {"email": "um.endereco.de.email.bem.comprido.para.testar.a.quebra@subdominio.exemplo.com"})
    exagero = s.entrar("exagero@exemplo.com", codigos, {"nome": ("Maria Antonieta das Neves Albuquerque e Vasconcelos de Bragança")[:60],
                                                        "nascimento": "1931-01-01", "sexo": "M", "alturaCm": 250})
    s.enviar(exagero, medidas(400, exagero=True, semente=3))
    s.vida(exagero, 8, exagero=True)
    s.agentes(exagero, motor, exagero=True)
    pouco = s.entrar("pouco@exemplo.com", codigos, {"nome": "Caio", **perfil})
    s.enviar(pouco, medidas(4, semente=9))
    falha = s.entrar("falha@exemplo.com", codigos, {"nome": "Duda", "nascimento": "2004-03-02", "sexo": "M", "alturaCm": 160})
    s.enviar(falha, com_falhas(medidas(60, semente=5)))
    vazia = s.entrar("vazia@exemplo.com", codigos, {"nome": "Bia", **perfil})
    nova = s.entrar("nova@exemplo.com", codigos)
    for n in (vazia, exagero):
        assert n.get("/api/sessao").json()["pessoa"]
    # avisos no aparelho: o aparelho da sessão que o roteiro usa, mais os de outras sessões da mesma conta (uma sessão liga um só)
    ligados = {}
    if com_avisos:
        ligados = {"dona": s.ligar_avisos(dona, "dona"), "exagero": s.ligar_avisos(exagero, "exagero-0")}
        s.ligar_avisos(s.entrar("dono@exemplo.com", codigos), "dona-1", 1)
        for j in range(1, avisos.MAX_APARELHOS):
            s.ligar_avisos(s.entrar("exagero@exemplo.com", codigos), f"exagero-{j}", j)
        for n in (dona, exagero):                         # um teste já enviado: a lista mostra também o "último aviso"
            assert s.post(n, "/api/avisos/teste", {})["falhas"] == 0
    sessoes = {nome: n.cookies[web.COOKIE] for nome, n in (("dona", dona), ("exagero", exagero), ("vazia", vazia), ("nova", nova), ("pouco", pouco), ("falha", falha))}
    (pasta / "sessoes.json").write_text(json.dumps({"base": base, "hoje": FIM.isoformat(), "sessoes": sessoes, "avisos": ligados}), encoding="utf-8")
    return app, pasta


if __name__ == "__main__":
    import uvicorn
    args = sys.argv[1:]
    porta = int(next((a for a in args if a.isdigit()), "8140"))
    site = args[args.index("--site") + 1] if "--site" in args else RAIZ / "web" / "dist"
    app, pasta = montar(porta, site, "--sem-avisos" not in args)
    print(f"no ar: http://localhost:{porta}  (dados inventados em {pasta})", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=porta, access_log=False, server_header=False, log_level="warning")
