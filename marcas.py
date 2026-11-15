# -*- coding: utf-8 -*-
"""
As MARCAS do dono no alerta do corpo: "nesse dia eu fiquei mal" / "estava bem", e os
episódios que ele dispensou ("não lembro"). É o que calibra a conta de src/motor/alerta.js.

Moram em <casa>/dados/marcas.json (fora do projeto e do git, como o resto dos dados):
  {"marcas": {"2026-07-21": "mal", ...}, "ignorados": {"2026-04-06": true, ...}}

Só biblioteca padrão. Gravação atômica (arquivo novo + troca), uma por vez.
"""
import json
import os
import re
import threading
from pathlib import Path

_RE_DIA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ESTADOS = ("mal", "bem")
MAXIMO = 5000                     # dias marcados: muito mais que a vida do relógio
_trava = threading.Lock()


def _arquivo(pasta_dados):
    return Path(pasta_dados) / "marcas.json"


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


def ler(pasta_dados):
    arq = _arquivo(pasta_dados)
    try:
        return validar(json.loads(arq.read_text(encoding="utf-8")))
    except FileNotFoundError:
        return vazio()
    except (ValueError, OSError):
        return vazio()            # arquivo estragado não derruba a tela: começa vazio


def gravar(pasta_dados, obj):
    limpo = validar(obj)
    arq = _arquivo(pasta_dados)
    with _trava:
        tmp = arq.with_name(arq.name + ".tmp")
        tmp.write_text(json.dumps(limpo, ensure_ascii=False, indent=1, sort_keys=True),
                       encoding="utf-8")
        os.replace(tmp, arq)
    return limpo
