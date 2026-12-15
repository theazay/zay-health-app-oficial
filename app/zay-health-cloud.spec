# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller do aplicativo (onedir, sem console). `servidor.json` ({"endereco": "https://..."}) é opcional e
fica fora do git: se existir, o instalador já sai apontando para o servidor e ninguém digita nada."""
from pathlib import Path

AQUI = Path(SPECPATH).resolve()                  # noqa: F821
datas = [(str(AQUI / "sem-servidor.html"), ".")]
if (AQUI / "servidor.json").exists():
    datas.append((str(AQUI / "servidor.json"), "."))
a = Analysis([str(AQUI / "launcher.py")], pathex=[str(AQUI)], datas=datas,
             hiddenimports=["webview", "webview.platforms.edgechromium"], excludes=["tkinter", "unittest", "pytest"])
exe = EXE(PYZ(a.pure), a.scripts, [], exclude_binaries=True, name="Zay Health Cloud", icon=str(AQUI / "icone.ico"),
          version=str(AQUI / "versao-info.txt"), console=False)
coll = COLLECT(exe, a.binaries, a.datas, name="Zay Health Cloud")
