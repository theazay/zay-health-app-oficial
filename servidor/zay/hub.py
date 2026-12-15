"""O que o Zay Hub (o bot do Discord) alcança: ÁGUA, e só em números. Bebido, meta, quanto falta e os lançamentos.

Peso, exercício, sono e todo o resto entram na conta da meta e não saem na resposta. Rota nova que devolva outra coisa
não cabe aqui sem a pessoa decidir de novo. O dia e a hora vêm sempre do Hub.

A conta da meta é a mesma de web/src/motor/diario.js (juntarPesos, pesoAte, metaAgua). Os dois lados conferem os mesmos
casos, em servidor/teste/amostras/meta-agua.json: se um mudar sozinho, o Discord e a tela discordam da mesma garrafa."""
import gzip
import json
import math
import secrets
from datetime import date

from .motor import diario


class NaoAchei(Exception):
    pass


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _arred(v, passo):
    return math.floor(v / passo + 0.5) * passo           # como o Math.round da tela: meio sobe


def _dia(v):
    try:
        if isinstance(v, str) and date.fromisoformat(v).isoformat() == v:
            return v
    except ValueError:
        pass
    raise ValueError("dia inválido (AAAA-MM-DD)")


def _peso(metas, dias, manuais, dia):
    """O registrado à mão; senão o número fixo das metas; senão o do app Saúde. Manual com kg vazio ignora o daquele dia."""
    meus = {p["dia"]: p["kg"] for p in manuais}
    todos = {d: (v["pesoKg"], False) for d, v in dias.items() if _num(v.get("pesoKg")) and d not in meus}
    todos.update({d: (kg, True) for d, kg in meus.items() if kg is not None})
    ultimo = max((d for d in todos if d <= dia), default=None)
    kg, manual = todos[ultimo] if ultimo else (None, False)
    return metas["pesoKg"] if _num(metas.get("pesoKg")) and not manual else kg


def meta(metas, dias, manuais, dia):
    if metas.get("aguaModo") == "fixa":
        fixa = metas.get("aguaFixaMl") or 3000
        return {"metaMl": fixa, "baseMl": fixa, "extraMl": 0, "modo": "fixa"}
    kg = _peso(metas, dias, manuais, dia)
    base = _arred(kg * (metas.get("aguaMlKg") or 35), 50) if kg is not None else 2500
    minutos, treino = (dias.get(dia) or {}).get("exercicioMin"), metas.get("extraTreinoMl")
    extra = _arred((minutos if _num(minutos) else 0) / 30 * (500 if treino is None else treino), 50)
    return {"metaMl": base + extra, "baseMl": base, "extraMl": extra, "modo": "peso"}


def _resumo(p, lido, dia):
    copos = [a for a in lido["agua"] if a["dia"] == dia]     # já vêm em ordem de hora
    bebido = sum(a["ml"] for a in copos)
    dias = json.loads(gzip.decompress(p.retrato()))["dias"]
    m = meta(lido["metas"], dias, lido["pesos"], dia)
    return {"dia": dia, "bebidoMl": bebido, "faltaMl": max(0, m["metaMl"] - bebido), **m, "ultimo": copos[-1]["hora"] if copos else None,
            "lancamentos": [{k: a[k] for k in ("id", "hora", "ml")} for a in copos]}


def agua(p, dia):
    dia = _dia(dia)
    return _resumo(p, diario.ler(p), dia)


def beber(p, d):
    novo = {"id": secrets.token_hex(8), "dia": _dia(d.get("dia")), "hora": d.get("hora"), "ml": d.get("ml")}
    lido = diario.agir(p, "agua", novo)                      # valida hora e ml; o id é nosso, então nunca troca um copo que já existe
    copo = next(a for a in lido["agua"] if a["id"] == novo["id"])
    return {"lancamento": {k: copo[k] for k in ("id", "hora", "ml")}, "resumo": _resumo(p, lido, novo["dia"])}


def remover(p, d):
    """Desfaz UM lançamento de água, só pelo id."""
    with p.trava:
        copo = next((a for a in diario.ler(p)["agua"] if a["id"] == d.get("id")), None)
        if not copo:
            raise NaoAchei
        lido = diario.agir(p, "apagar-agua", {"id": copo["id"]})
    return {"removido": {k: copo[k] for k in ("hora", "ml")}, "resumo": _resumo(p, lido, copo["dia"])}
