# -*- mode: python ; coding: utf-8 -*-
"""
Spec do PyInstaller para o Zay Health.exe (onedir, sem console) — o padrão dos irmãos.

DENTRO do executável (somente leitura): dist/ (o build do Vite — rode `npm run build` ANTES)
e o exemplo do config. Dados NUNCA vão aqui: moram em %LOCALAPPDATA%\ZayHealth.

O receptor é biblioteca padrão: os módulos nossos entram pela análise do launcher (imports
estáticos); o importador é importado só no `reprocessar`, por isso vai nomeado.

Rodar (da raiz do projeto): python -m PyInstaller empacotamento/zay-health.spec --noconfirm
(o build.ps1 faz isso com a oficina fora do OneDrive — prefira ele)
"""
from pathlib import Path

RAIZ = Path(SPECPATH).resolve().parent          # noqa: F821 — SPECPATH é do PyInstaller

datas = [
    (str(RAIZ / "dist"), "dist"),
    (str(RAIZ / "health-config.exemplo.json"), "."),
]
hiddenimports = ["servidor", "banco_saude", "ingestao", "importador", "ia", "inicio", "marcas",
                 "diario", "retrato", "trava", "vinculo", "painel", "backups", "firewall",
                 # importado só com "api_externa": true no config — sem estar aqui, o exe
                 # de quem ligar a flag não acharia o módulo
                 "api_externa",
                 # (1.5) idem: só com "servidor_remoto" no config
                 "remoto", "treino_rico",
                 "webview", "webview.platforms.edgechromium"]

a = Analysis(
    [str(RAIZ / "launcher.py")],
    pathex=[str(RAIZ)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "unittest", "pytest"],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="Zay Health",
    icon=str(RAIZ / "empacotamento" / "icone.ico"),
    version=str(RAIZ / "empacotamento" / "versao-info.txt"),
    console=False,               # app de janela e bandeja: nada de janela preta
    disable_windowed_traceback=False,
)

coll = COLLECT(exe, a.binaries, a.datas, name="Zay Health")
