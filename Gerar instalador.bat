@echo off
chcp 65001 >nul
title Zay Health - gerar instalador
cd /d "%~dp0"

rem  GERAR INSTALADOR - o atalho de duplo clique (padrao dos irmaos). Confere o que falta,
rem  gera o Zay Health.exe e o instalador, e abre a pasta com o resultado.
rem  Linha de comando: .\empacotamento\build.ps1 [-PularTestes] [-SemInstalador]

echo.
echo   ZAY HEALTH - gerar instalador
echo   =============================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo   [FALTA] Node.js - baixe em https://nodejs.org ^(18 ou mais novo^).
  pause
  exit /b 1
)
where python >nul 2>nul
if errorlevel 1 (
  echo   [FALTA] Python - baixe em https://python.org ^(marque "Add to PATH"^).
  pause
  exit /b 1
)
python -c "import PyInstaller, webview, pystray, PIL" >nul 2>nul
if errorlevel 1 (
  echo   Instalando o que falta para empacotar ^(PyInstaller, janela, bandeja^)...
  python -m pip install --quiet pyinstaller pystray pillow pywebview
  if errorlevel 1 (
    echo   [ERRO] Rode manualmente: python -m pip install pyinstaller pystray pillow pywebview
    pause
    exit /b 1
  )
)
if not exist "node_modules" (
  echo   Instalando as dependencias da interface ^(so na primeira vez^)...
  call npm install
  if errorlevel 1 (
    echo   [ERRO] npm install falhou.
    pause
    exit /b 1
  )
)
echo   Gerando. Leva alguns minutos.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0empacotamento\build.ps1" %*
if errorlevel 1 (
  echo.
  echo   [ERRO] A geracao parou. A mensagem acima diz onde.
  pause
  exit /b 1
)
echo.
if exist "%~dp0empacotamento\dist\instalador\*.exe" (
  echo   PRONTO. O instalador esta na pasta que vou abrir agora.
  start "" "%~dp0empacotamento\dist\instalador"
) else (
  echo   PRONTO - pacote portatil gerado ^(sem instalador: falta o Inno Setup 6^).
  start "" "%~dp0empacotamento\dist"
)
pause
