# -*- coding: utf-8 -*-
"""
O RETRATO dos dados para a interface: lê o saude.db (SÓ LEITURA) e devolve um dict
no formato que o motor (src/motor/) espera. O servidor serve em GET /api/retrato
(só local) e guarda em memória até chegar envio novo (ver Contexto.retrato).

  dias[AAAA-MM-DD]   um número por métrica por dia (somas, médias, mín/máx)
  horas[AAAA-MM-DD]  24 baldes por dia desde o relógio (FC mín/méd/máx, passos, energia, HRV):
                     do Health Auto Export quando houver, senão do export (amostra crua).
                     A HRV por hora serve para separar a da noite (motor/idade.js, vfcDaNoite)
  trechosSono        trechos de sono (estágios) — as noites saem do motor
  treinos, eventos   treinos com rota simplificada; alertas, ECG, áudio, atenção plena

De onde vem cada número: as amostras "hours" do Health Auto Export já chegam
somadas pelo HealthKit (sem contar Watch e iPhone duas vezes) e têm prioridade;
dias antes delas usam o export ("export", amostra crua), onde a soma diária é a
da fonte que mais registrou (aproximação do que o app Saúde faz).
Energia sempre em kcal (o app manda kJ conforme a preferência).

Nasceu como lab/dados/gerar-retrato.py do laboratório de UI (15/11/2026).
"""
import json
from collections import defaultdict
from datetime import date, datetime

from . import treino_rico

SOMA = {  # métrica → campo do dia (soma no dia)
    "step_count": "passos", "active_energy": "energiaAtiva", "basal_energy_burned": "energiaBasal",
    "apple_exercise_time": "exercicioMin", "apple_stand_time": "emPeMin",
    "walking_running_distance": "distanciaKm", "flights_climbed": "andares",
    "time_in_daylight": "luzDiaMin", "apple_stand_hour": "emPeHoras",
}
MEDIA = {  # métrica → campo do dia (média no dia)
    "heart_rate_variability": "vfc", "respiratory_rate": "respiracao",
    "blood_oxygen_saturation": "spo2", "apple_sleeping_wrist_temperature": "tempPulso",
    "resting_heart_rate": "fcRepouso", "walking_heart_rate_average": "fcCaminhada",
    "physical_effort": "esforco", "environmental_audio_exposure": "ruido",
    "headphone_audio_exposure": "fones", "walking_speed": "velocidadeCaminhada",
    "walking_step_length": "passadaCm", "breathing_disturbances": "disturbiosResp",
    "vo2_max": "vo2max", "cardio_recovery": "recuperacaoFc",
    "walking_double_support_percentage": "apoioDuplo",
    "walking_asymmetry_percentage": "assimetria", "weight_body_mass": "pesoKg",
    # 1.5: o que chegava e a tela não mostrava
    "height": "alturaCm", "body_fat_percentage": "gorduraPct", "lean_body_mass": "massaMagraKg",
    "six_minute_walking_test_distance": "caminhada6min", "walking_steadiness": "estabilidade",
    "stair_speed_up": "escadaSubindo", "stair_speed_down": "escadaDescendo",
    "running_speed": "velocidadeCorrida", "running_power": "potenciaCorrida",
    "running_stride_length": "passadaCorrida", "running_ground_contact_time": "contatoSolo",
    "running_vertical_oscillation": "oscilacaoVertical",
}
KJ = {"active_energy", "basal_energy_burned"}


def dia_local(texto):
    """'AAAA-MM-DD', ou None se não for um dia que existe: um envio torto não pode travar a tela inteira."""
    d = (texto or "")[:10]
    try:
        return d if len(d) == 10 and date.fromisoformat(d).isoformat() == d else None
    except ValueError:
        return None


def hora_local(texto):
    try:
        h = int(texto[11:13])
    except (TypeError, ValueError):
        return None
    return h if 0 <= h <= 23 else None


def kcal(valor, unidade, metrica):
    if valor is None:
        return None
    if metrica in KJ and (unidade or "").lower() == "kj":
        return valor / 4.184
    if metrica == "height" and (unidade or "").lower() == "m":
        return valor * 100
    return valor


def montar(con):
    """saude.db (conexão aberta pelo cofre da pessoa) → dict do retrato. Só lê."""
    return _montar(con)


def _notas_de_esforco(con):
    """{campo: {inicio_utc do treino: nota 1-10}} — a nota do export tem o mesmo início do treino."""
    saida = {"esforco": {}, "esforcoEstimado": {}}
    for metrica, campo in (("workout_effort_score", "esforco"),
                           ("estimated_workout_effort_score", "esforcoEstimado")):
        for r in con.execute("SELECT inicio_utc, valor FROM amostras WHERE metrica = ?", (metrica,)):
            if r["valor"] is not None:
                saida[campo][r["inicio_utc"]] = round(r["valor"])
    return saida


def _montar(con):
    dias = defaultdict(dict)
    fontes_hours = defaultdict(set)     # (metrica) → dias cobertos pelo Health Auto Export

    # 1) Health Auto Export, resumido por hora
    acum = defaultdict(lambda: defaultdict(list))   # (dia, campo) → valores
    fc = defaultdict(lambda: {"min": None, "max": None, "medias": []})
    horas = defaultdict(lambda: [dict() for _ in range(24)])
    limite_horas = "2025-09-30"          # baldes por hora: a era do relógio inteira
    for r in con.execute("SELECT metrica, inicio_local, unidade, valor, minimo, media, maximo"
                         " FROM amostras WHERE agrupamento = 'hours'"):
        m, d = r["metrica"], dia_local(r["inicio_local"])
        if not d:
            continue
        fontes_hours[m].add(d)
        if m == "heart_rate":
            f = fc[d]
            if r["minimo"] is not None:
                f["min"] = r["minimo"] if f["min"] is None else min(f["min"], r["minimo"])
            if r["maximo"] is not None:
                f["max"] = r["maximo"] if f["max"] is None else max(f["max"], r["maximo"])
            if r["media"] is not None:
                f["medias"].append(r["media"])
            h = hora_local(r["inicio_local"])
            if d >= limite_horas and h is not None:
                horas[d][h]["fc"] = [r["minimo"], r["media"], r["maximo"]]
            continue
        v = kcal(r["valor"], r["unidade"], m)
        if v is None:
            continue
        if m in SOMA:
            acum[(d, SOMA[m])]["soma"].append(v)
            h = hora_local(r["inicio_local"])
            if d >= limite_horas and h is not None and m in ("step_count", "active_energy"):
                chave = "passos" if m == "step_count" else "energia"
                horas[d][h][chave] = round(horas[d][h].get(chave, 0) + v, 1)
        elif m in MEDIA:
            acum[(d, MEDIA[m])]["media"].append(v)
            if m == "heart_rate_variability":
                h = hora_local(r["inicio_local"])
                if d >= limite_horas and h is not None:
                    horas[d][h]["vfc"] = round(v, 1)
    for (d, campo), grupos in acum.items():
        if grupos.get("soma"):
            dias[d][campo] = round(sum(grupos["soma"]), 2)
        if grupos.get("media"):
            dias[d][campo] = round(sum(grupos["media"]) / len(grupos["media"]), 2)
    for d, f in fc.items():
        dias[d]["fcMin"] = f["min"]
        dias[d]["fcMax"] = f["max"]
        if f["medias"]:
            dias[d]["fcMed"] = round(sum(f["medias"]) / len(f["medias"]), 1)

    # 2) export do app Saúde (amostra crua) — só onde o Health Auto Export não cobre
    por_fonte = defaultdict(float)              # (dia, campo, fonte) → soma
    medias = defaultdict(list)
    fc_crua = defaultdict(list)
    for r in con.execute("SELECT metrica, inicio_local, unidade, valor, fonte FROM amostras"
                         " WHERE agrupamento = 'export'"):
        m, d = r["metrica"], dia_local(r["inicio_local"])
        if not d or d in fontes_hours.get(m, ()):
            continue
        v = kcal(r["valor"], r["unidade"], m)
        if v is None:
            continue
        if m == "heart_rate":
            fc_crua[d].append(v)
        elif m in SOMA:
            por_fonte[(d, SOMA[m], r["fonte"])] += v
        elif m in MEDIA:
            medias[(d, MEDIA[m])].append(v)
    melhor = {}
    for (d, campo, _), soma in por_fonte.items():
        melhor[(d, campo)] = max(melhor.get((d, campo), 0), soma)
    for (d, campo), soma in melhor.items():
        dias[d].setdefault(campo, round(soma, 2))
    for (d, campo), vs in medias.items():
        dias[d].setdefault(campo, round(sum(vs) / len(vs), 2))
    for d, vs in fc_crua.items():
        dias[d].setdefault("fcMin", min(vs))
        dias[d].setdefault("fcMax", max(vs))
        dias[d].setdefault("fcMed", round(sum(vs) / len(vs), 1))

    # 2b) baldes por hora a partir do export cru (FC, passos, energia, HRV) nos dias sem HAE
    fc_hora = defaultdict(list)
    vfc_hora = defaultdict(list)
    soma_hora = defaultdict(float)            # (dia, hora, campo, fonte) → soma
    for r in con.execute("SELECT metrica, inicio_local, unidade, valor, fonte FROM amostras"
                         " WHERE agrupamento = 'export' AND inicio_local >= ?"
                         " AND metrica IN ('heart_rate', 'step_count', 'active_energy', 'heart_rate_variability')",
                         (limite_horas,)):
        d, h = dia_local(r["inicio_local"]), hora_local(r["inicio_local"])
        if d is None or h is None or r["valor"] is None:
            continue
        if r["metrica"] == "heart_rate":
            if not horas.get(d) or not any("fc" in b for b in horas[d]):
                fc_hora[(d, h)].append(r["valor"])
        elif r["metrica"] == "heart_rate_variability":
            if d not in fontes_hours.get("heart_rate_variability", ()):
                vfc_hora[(d, h)].append(r["valor"])
        else:
            campo = "passos" if r["metrica"] == "step_count" else "energia"
            soma_hora[(d, h, campo, r["fonte"])] += kcal(r["valor"], r["unidade"], r["metrica"])
    for (d, h), vs in fc_hora.items():
        horas[d][h]["fc"] = [min(vs), round(sum(vs) / len(vs), 1), max(vs)]
    for (d, h), vs in vfc_hora.items():
        horas[d][h]["vfc"] = round(sum(vs) / len(vs), 1)
    melhor_hora = {}
    for (d, h, campo, _), v in soma_hora.items():
        melhor_hora[(d, h, campo)] = max(melhor_hora.get((d, h, campo), 0), v)
    for (d, h, campo), v in melhor_hora.items():
        if campo not in horas[d][h]:
            horas[d][h][campo] = round(v, 1)

    # 3) anéis (resumo de atividade do export)
    for r in con.execute("SELECT bruto FROM eventos WHERE secao = 'activitySummary'"):
        b = json.loads(r["bruto"])
        d = dia_local(b.get("dateComponents"))
        if not d:
            continue

        def num(k):
            try:
                return float(b[k])
            except (KeyError, TypeError, ValueError):
                return None
        dias[d]["aneis"] = {"mover": num("activeEnergyBurned"), "moverMeta": num("activeEnergyBurnedGoal"),
                            "exercicio": num("appleExerciseTime"), "exercicioMeta": num("appleExerciseTimeGoal"),
                            "emPe": num("appleStandHours"), "emPeMeta": num("appleStandHoursGoal")}

    # 4) sono: trechos (as noites saem do motor)
    trechos = [{"inicio": r["inicio_local"], "fim": r["fim_local"], "estagio": r["estagio"],
                "fonte": r["fonte"]}
               for r in con.execute("SELECT inicio_local, fim_local, estagio, fonte FROM sono_segmentos"
                                    " WHERE inicio_local IS NOT NULL ORDER BY inicio_utc")
               if dia_local(r["inicio_local"]) and dia_local(r["fim_local"])]

    # 5) treinos inteiros (treino_rico.py): séries por minuto, parciais, recuperação, rota
    notas = _notas_de_esforco(con)
    treinos = []
    for r in con.execute("SELECT * FROM treinos ORDER BY inicio_utc"):
        if not dia_local(r["inicio_local"]):
            continue
        t = treino_rico.detalhar(json.loads(r["bruto"]), r["inicio_local"], r["duracao_s"])
        t.setdefault("rota", [])
        for campo, lista in notas.items():          # o export guarda o esforço como amostra solta
            if campo not in t and r["inicio_utc"] in lista:
                t[campo] = lista[r["inicio_utc"]]
        km = treino_rico.em_km(r["distancia"], r["distancia_unid"])
        t.update({
            "id": r["id"], "nome": r["nome"], "tipoCodigo": r["tipo_codigo"],
            "inicio": r["inicio_local"], "duracaoS": r["duracao_s"], "local": r["local"],
            "energiaKcal": kcal(r["energia"], r["energia_unid"], "active_energy"),
            "distancia": r["distancia"] if km is None else round(km, 4),
            "distanciaUnid": r["distancia_unid"] if km is None else "km",
            "fcMedia": r["fc_media"], "fcMax": r["fc_maxima"]})
        treinos.append(t)

    # 6) eventos que contam história (sem os resumos de atividade, já nos dias)
    eventos = [{"secao": r["secao"], "inicio": r["inicio_local"], "resumo": r["resumo"]}
               for r in con.execute("SELECT secao, inicio_local, resumo FROM eventos"
                                    " WHERE secao != 'activitySummary' ORDER BY inicio_utc")]
    return {"origem": "receptor", "geradoEm": datetime.now().isoformat(timespec="seconds"),
            "dias": {d: {k: v for k, v in campos.items() if v is not None}
                     for d, campos in sorted(dias.items())},
            "horas": {d: hs for d, hs in sorted(horas.items())},
            "trechosSono": trechos, "treinos": treinos, "eventos": eventos}
