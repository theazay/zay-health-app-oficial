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
    """{"mudar": {"marcas": {dia: "mal"|"bem"|None}, "ignorados": {dia: True|None}}} mexe só nesses dias (None tira).
    Com o app e o site abertos juntos, mandar a lista inteira apagaria o que a outra tela marcou. A lista inteira
    ainda é aceita, para a página 0.2 que ficou aberta durante a atualização."""
    if isinstance(obj, dict) and "mudar" in obj:
        with pessoa.trava:                               # ler, juntar e gravar sem ninguém no meio
            return _gravar(pessoa, _juntar(ler(pessoa), obj["mudar"]))
    return _gravar(pessoa, obj)


def _juntar(atual, mudar):
    if not isinstance(mudar, dict):
        raise ValueError("mudar deve ser um objeto")
    for parte in ("marcas", "ignorados"):
        novos = mudar.get(parte, {})
        if not isinstance(novos, dict):
            raise ValueError("marcas e ignorados devem ser objetos {dia: valor}")
        for dia, valor in novos.items():
            if valor is None:
                atual[parte].pop(dia, None)
            else:
                atual[parte][dia] = valor
    return atual


def _gravar(pessoa, obj):
    limpo = validar(obj)
    diario.gravar_ajuste(pessoa, "marcasAlerta", limpo)
    return limpo
