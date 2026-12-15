# Desenha o banner dos e-mails a partir de banner.html, com o Edge que já vem no Windows.
# Precisa do "npm install" da pasta web (a letra da marca vem de lá).
param([string]$Nome = 'Health', [string]$Cor = '#b99cff')
$ErrorActionPreference = 'Stop'
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$saida = Join-Path (Split-Path $PSScriptRoot) 'servidor\zay\cartas_img\banner.png'
New-Item -ItemType Directory -Force (Split-Path $saida) | Out-Null
$pagina = ([Uri](Join-Path $PSScriptRoot 'banner.html')).AbsoluteUri + '?nome=' + [Uri]::EscapeDataString($Nome) + '&cor=' + [Uri]::EscapeDataString($Cor)
$perfil = Join-Path $env:TEMP 'zay-banner'
Start-Process $edge -Wait -WindowStyle Hidden -ArgumentList '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
  "--user-data-dir=`"$perfil`"", '--window-size=1200,400', '--force-device-scale-factor=1', '--virtual-time-budget=3000', "--screenshot=`"$saida`"", "`"$pagina`""
Get-Item $saida | Select-Object Name, Length
