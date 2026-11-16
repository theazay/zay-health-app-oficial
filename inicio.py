# -*- coding: utf-8 -*-
"""
"Subir junto com o Windows": um atalho .vbs na pasta Inicializar do usuário que abre o
APLICATIVO escondido na bandeja (`Zay Health.exe --bandeja`; rodando do código-fonte,
`pythonw launcher.py --bandeja`) — o receptor fica no ar sem abrir janela nenhuma.

Por que existe: o receptor não subia sozinho depois de desligar o PC, e o iPhone não
tinha para onde mandar (15/11/2026: o dia só entrou às 14h35). DESLIGADO por padrão —
quem liga é o dono, em Sistema · Iniciar com o Windows (regra da família: nada obrigatório).

Só biblioteca padrão. ZAY_HEALTH_INICIO_DIR desvia a pasta (é o que os testes fazem).
"""
import os
import sys
from pathlib import Path

NOME = "Zay Health.vbs"
AQUI = Path(__file__).resolve().parent


def pasta_inicializar():
    env = os.environ.get("ZAY_HEALTH_INICIO_DIR")
    if env:
        return Path(env)
    appdata = os.environ.get("APPDATA")
    if not appdata:
        return None
    return Path(appdata) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"


def _pythonw():
    exe = Path(sys.executable)
    w = exe.with_name("pythonw.exe")
    return w if w.exists() else exe


def comando():
    """(programa, argumentos, pasta) do que o Windows abre no login."""
    if getattr(sys, "frozen", False):                # o Zay Health.exe instalado
        exe = Path(sys.executable)
        return exe, ["--bandeja"], exe.parent
    return _pythonw(), [str(AQUI / "launcher.py"), "--bandeja"], AQUI


def _vbs():
    programa, args, pasta = comando()
    # aspas dobradas: o caminho tem espaço ("My Claude", "PROJETOS PESSOAIS", "Zay Health")
    partes = [f'""{programa}""'] + [f'""{a}""' if " " in a else a for a in args]
    cmd = " ".join(partes)
    return ("' Zay Health: abre o aplicativo na bandeja com o Windows (Sistema · Iniciar com o Windows)\r\n"
            'Set s = CreateObject("WScript.Shell")\r\n'
            f's.CurrentDirectory = "{pasta}"\r\n'
            f's.Run "{cmd}", 0, False\r\n')


def estado():
    pasta = pasta_inicializar()
    if pasta is None:
        return {"disponivel": False, "ligado": False}
    return {"disponivel": True, "ligado": (pasta / NOME).exists()}


def definir(ligado):
    if not isinstance(ligado, bool):
        raise ValueError("ligado deve ser true ou false")
    pasta = pasta_inicializar()
    if pasta is None:
        raise RuntimeError("pasta Inicializar do Windows não encontrada")
    arq = pasta / NOME
    if ligado:
        pasta.mkdir(parents=True, exist_ok=True)
        arq.write_text(_vbs(), encoding="utf-16")  # WScript lê ANSI ou UTF-16 com BOM: acento no caminho sobrevive
    elif arq.exists():
        arq.unlink()
    return estado()
