# -*- coding: utf-8 -*-
"""
O TREINO INTEIRO (1.5): do JSON bruto guardado em `treinos.bruto` para o que a tela mostra.

O Health Auto Export manda muito mais do que as colunas da tabela: FC por minuto, recuperação
de 2 min, parciais por km, passos/energia/distância por minuto, esforço, clima, altitude. O
export do app Saúde (treinos "x:…") traz o resumo em `statistics` + `metadata`. Aqui os dois
viram o MESMO formato; o que o treino não trouxe simplesmente não aparece na saída (a tela
nunca inventa zero).

Lógica pura (não toca banco nem disco). Testes: teste/test_treino_rico.py.
"""
import math
import re
from datetime import datetime

from . import ingestao

_MILHA = 1.609344


def _instante(texto):
    utc = ingestao.ler_data(texto)[0]
    try:
        return datetime.fromisoformat(utc).timestamp()
    except (TypeError, ValueError):
        return None


def _num(v):
    return ingestao._numero(v)


def _unid(v):
    return str((v or {}).get("units") or "").lower() if isinstance(v, dict) else ""


def em_km(valor, unidade):
    """Distância em km; unidade desconhecida → None (nunca chuta: 1640 yd não são 1640 km)."""
    u = (unidade or "").lower()
    fator = {"km": 1, "m": .001, "mi": _MILHA, "yd": .0009144, "ft": .0003048}.get(u)
    return None if valor is None or fator is None else valor * fator


def em_kcal(valor, unidade):
    if valor is None:
        return None
    return valor / 4.184 if (unidade or "").lower() == "kj" else valor


def em_celsius(valor, unidade):
    if valor is None:
        return None
    return (valor - 32) / 1.8 if (unidade or "").lower() == "degf" else valor


def _com_unidade(texto):
    """'69.3007 degF' → (69.3007, 'degF') — o metadata do export é texto."""
    m = re.match(r"^\s*(-?\d+(?:\.\d+)?)\s*(\S*)", str(texto or ""))
    return (float(m.group(1)), m.group(2)) if m else (None, "")


def _r(v, casas=1):
    return None if v is None or not math.isfinite(v) else round(v, casas)


def _serie(lista, t0, converter, casas, fator=1.0):
    """[{date, qty, units}] → [[segundos desde o início, valor]]."""
    saida = []
    for p in lista if isinstance(lista, list) else []:
        if not isinstance(p, dict):
            continue
        t, v = _instante(p.get("date")), converter(_num(p), p.get("units"))
        if t is None or v is None:
            continue
        saida.append([max(0, round(t - t0)), _r(v * fator, casas)])
    return sorted(saida)


def _serie_fc(lista, t0):
    saida = []
    for p in lista if isinstance(lista, list) else []:
        if not isinstance(p, dict):
            continue
        t = _instante(p.get("date"))
        med = _num(p.get("Avg"))
        med = _num(p) if med is None else med
        if t is None or med is None:
            continue
        mn, mx = _num(p.get("Min")), _num(p.get("Max"))
        saida.append([max(0, round(t - t0)), _r(med if mn is None else mn, 0), _r(med, 1),
                      _r(med if mx is None else mx, 0)])
    return sorted(saida)


def _recuperacao(lista, fim):
    """Os ~2 min depois do fim: [[s depois do fim, bpm]] e a queda em 1 e 2 min."""
    pontos = []
    for p in lista if isinstance(lista, list) else []:
        if not isinstance(p, dict):
            continue
        t = _instante(p.get("date"))
        v = _num(p.get("Avg"))
        v = _num(p) if v is None else v
        if t is not None and v is not None and t >= fim - 5:
            pontos.append([max(0, round(t - fim)), _r(v, 0)])
    pontos.sort()
    if not pontos:
        return {}
    inicio = pontos[0][1] if pontos[0][0] <= 20 else None

    def queda(alvo):
        perto = [p for p in pontos if abs(p[0] - alvo) <= 12]
        if inicio is None or not perto:
            return None
        return _r(inicio - min(perto, key=lambda p: abs(p[0] - alvo))[1], 0)
    return {"recuperacao": pontos, "queda1min": queda(60), "queda2min": queda(115)}


def _parciais(splits):
    """As parciais de 1 km (o app manda também as de 1 milha)."""
    for grupo in splits if isinstance(splits, list) else []:
        if not isinstance(grupo, dict):
            continue
        alvo = grupo.get("targetDistance") or {}
        if _unid(alvo) != "km" or _num(alvo) != 1:
            continue
        saida = []
        for it in grupo.get("items") or []:
            if not isinstance(it, dict):
                continue
            m = it.get("metrics") or {}
            km = em_km(_num(m.get("distance")), _unid(m.get("distance")))
            seg = _num(it.get("activeDuration"))
            if not km or not seg:
                continue
            saida.append(_limpo({
                "n": it.get("index"), "km": _r(km, 3), "seg": _r(seg, 0), "ritmoS": _r(seg / km, 0),
                "fcMed": _r(_num(m.get("heartRateAverage")), 0), "fcMax": _r(_num(m.get("heartRateMaximum")), 0),
                "kcal": _r(em_kcal(_num(m.get("activeEnergy")), _unid(m.get("activeEnergy"))), 0),
                "parcial": bool(it.get("isPartial"))}))
        return saida
    return []


def _limpo(d):
    return {k: v for k, v in d.items() if v is not None and v != [] and v != ""}


def _rota(lista, t0):
    """[[lat, lon, altitude, km/h, s]] — 1 ponto a cada ~300 (o desenho não precisa de mais)."""
    pts = [p for p in (lista if isinstance(lista, list) else []) if isinstance(p, dict)]
    passo = max(1, len(pts) // 300)
    saida = []
    for p in pts[::passo]:
        lat, lon = _num(p.get("latitude", p.get("lat"))), _num(p.get("longitude", p.get("lon")))
        if lat is None or lon is None:
            continue
        v, t = _num(p.get("speed")), _instante(p.get("timestamp"))
        saida.append([lat, lon, _r(_num(p.get("altitude")), 1),
                      _r(v * 3.6, 1) if v is not None and v >= 0 else None,
                      None if t is None else max(0, round(t - t0))])
    return saida


def _do_export(b):
    """Treino do export.zip: `statistics` e `metadata` em texto."""
    st, md = b.get("statistics") or {}, b.get("metadata") or {}
    fc = st.get("HeartRate") or {}
    basal, ativa = st.get("BasalEnergyBurned") or {}, st.get("ActiveEnergyBurned") or {}
    temp = _com_unidade(md.get("HKWeatherTemperature"))
    umid = _com_unidade(md.get("HKWeatherHumidity"))[0]
    sobe = _com_unidade(md.get("HKElevationAscended"))
    a = _num(ativa.get("sum"))
    bs = _num(basal.get("sum"))
    subida = None if sobe[0] is None else sobe[0] * {"cm": .01, "m": 1, "ft": .3048}.get(sobe[1], float("nan"))
    return {
        "fcMin": _r(_num(fc.get("minimum")), 0),
        "energiaTotalKcal": _r(em_kcal(a, ativa.get("unit")) + em_kcal(bs, basal.get("unit")), 0)
        if a is not None and bs is not None else None,
        "mets": _r(_com_unidade(md.get("HKAverageMETs"))[0], 1),
        "tempC": _r(em_celsius(*temp), 0),
        # o export escreve '8400 %' para 84 %
        "umidade": _r(umid / 100 if umid is not None and umid > 100 else umid, 0),
        "subidaM": _r(subida, 0),
        "passos": _r(_num((st.get("StepCount") or {}).get("sum")), 0),
    }


def detalhar(b, inicio_local, duracao_s):
    """bruto do treino → os campos ricos (só os que existem)."""
    if not isinstance(b, dict):
        return {}
    t0 = _instante(b.get("start") or inicio_local)
    if t0 is None:
        return {}
    fim = _instante(b.get("end"))
    fim = t0 + (duracao_s or 0) if fim is None else fim
    if "statistics" in b:
        d = _do_export(b)
    else:
        fc = b.get("heartRate") if isinstance(b.get("heartRate"), dict) else {}
        passos = _serie(b.get("stepCount"), t0, lambda v, u: v, 0)
        brutos = b.get("stepCount") if isinstance(b.get("stepCount"), list) else []
        soma = sum(x for x in (_num(p) for p in brutos if isinstance(p, dict)) if x is not None)
        total = b.get("totalEnergy")
        vel = b.get("speed")
        dist = b.get("walkingAndRunningDistance") or b.get("walkingRunningDistance") \
            or b.get("cyclingDistance") or b.get("swimDistance")
        trocada = bool(b.get("zay_fc_trocada")) and not b.get("heartRateData")
        temp = b.get("temperature")
        d = {
            "fcMin": None if trocada else _r(_num(fc.get("min")), 0),
            "fcTrocada": trocada or None,
            "energiaTotalKcal": _r(em_kcal(_num(total), _unid(total)), 0),
            "mets": _r(_num(b.get("intensity")), 1),
            "tempC": _r(em_celsius(_num(temp), _unid(temp)), 0),
            "umidade": _r(_num(b.get("humidity")), 0),
            "subidaM": _r((em_km(_num(b.get("elevationUp")), _unid(b.get("elevationUp"))) or 0) * 1000, 0)
            if b.get("elevationUp") else None,
            "descidaM": _r((em_km(_num(b.get("elevationDown")), _unid(b.get("elevationDown"))) or 0) * 1000, 0)
            if b.get("elevationDown") else None,
            "passos": round(soma) if soma else None,
            "cadencia": _r(_num(b.get("stepCadence")), 0),
            "velocidadeKmh": _r(_num(vel), 1) if _unid(vel) in ("km/hr", "km/h", "kmph", "km") else None,
            "velocidadeMaxKmh": _r(_num(b.get("maxSpeed")), 1) if _unid(b.get("maxSpeed")).startswith("km") else None,
            "esforco": _r(_num(b.get("effortScore")), 0),
            "esforcoEstimado": _r(_num(b.get("estimatedEffortScore")), 0),
            "serieFc": _serie_fc(b.get("heartRateData"), t0),
            "serieKcal": _serie(b.get("activeEnergy"), t0, em_kcal, 1),
            "seriePassos": passos,
            "serieKm": _serie(dist, t0, em_km, 4),
            "serieCadencia": _serie(b.get("cyclingCadence"), t0, lambda v, u: v, 0),
            "seriePotencia": _serie(b.get("cyclingPower"), t0, lambda v, u: v, 0),
            "parciais": _parciais(b.get("splits")),
            "estiloNado": b.get("strokeStyle"), "swolf": _r(_num(b.get("swolfScore")), 0),
            "bracadas": _r(_num(b.get("totalSwimmingStrokeCount")), 0),
            "piscinaM": _r((em_km(_num(b.get("lapLength")), _unid(b.get("lapLength"))) or 0) * 1000, 0)
            if b.get("lapLength") else None,
            "rota": _rota(b.get("route"), t0),
        }
        d.update(_recuperacao(b.get("heartRateRecovery"), fim))
    fonte = b.get("source")
    d["fonte"] = fonte.get("name") if isinstance(fonte, dict) else fonte
    # tempo de relógio maior que o ativo = houve pausa
    if duracao_s and fim - t0 - duracao_s >= 10:
        d["pausadoS"] = round(fim - t0 - duracao_s)
    d["fim"] = b.get("end")
    return _limpo(d)
