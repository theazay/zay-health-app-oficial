# -*- coding: utf-8 -*-
"""
As MARCAS do dono no alerta do corpo: "nesse dia eu fiquei mal" / "estava bem", e os
episódios que ele dispensou ("não lembro"). É o que calibra a conta de src/motor/alerta.js.

Moram no diario.db cifrado da pessoa (ajuste "marcasAlerta"):
  {"marcas": {"2026-07-21": "mal", ...}, "ignorados": {"2026-04-06": true, ...}}
"""
import re

from . import diario

_RE_DIA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ESTADOS = ("mal", "bem")
MAXIMO = 5000                     # dias marcados: muito mais que a vida do relógio


def vazio():
    return {"marcas": {}, "ignorados": {}}


def validar(obj):
    """Devolve só o que é válido; ValueError se o formato não for o esperado."""
    if not isinstance(obj, dict):
        raise ValueError("marcas deve ser um objeto")
    marcas, ignorados = obj.get("marcas", {}), obj.get("ignorados", {})
    if not isinstance(marcas, dict) or not isinstance(ignorados, dict):
        raise ValueError("marcas e ignorados devem ser objetos {dia: valor}")
    if len(marcas) > MAXIMO or len(ignorados) > MAXIMO:
        raise ValueError("marcas demais")
    limpo = vazio()
    for dia, estado in marcas.items():
        if not (isinstance(dia, str) and _RE_DIA.match(dia)) or estado not in ESTADOS:
            raise ValueError(f"marca inválida: {dia!r} → {estado!r}")
        limpo["marcas"][dia] = estado
    for dia, sim in ignorados.items():
        if not (isinstance(dia, str) and _RE_DIA.match(dia)):
            raise ValueError(f"dia inválido: {dia!r}")
        if sim is True:
            limpo["ignorados"][dia] = True
    return limpo


def ler(pessoa):
    try:
        return validar(diario.ler_ajuste(pessoa, "marcasAlerta", vazio()))
    except ValueError:
        return vazio()


def gravar(pessoa, obj):
    limpo = validar(obj)
    diario.gravar_ajuste(pessoa, "marcasAlerta", limpo)
    return limpo
