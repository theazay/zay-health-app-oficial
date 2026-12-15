# Gera o instalador do aplicativo.   .\app\build.ps1
# Ponha app\servidor.json ({"endereco": "https://zay-health.suarede.ts.net"}) antes, para o app já abrir no servidor.
$ErrorActionPreference = 'Stop'
$aqui = $PSScriptRoot
$oficina = Join-Path $env:TEMP 'zay-health-cloud-build'          # fora do OneDrive: a sincronia trava o build
$pacote = Join-Path $oficina 'dist\Zay Health Cloud'
$saida = Join-Path $aqui 'dist'
python -m PyInstaller (Join-Path $aqui 'zay-health-cloud.spec') --noconfirm --distpath (Join-Path $oficina 'dist') --workpath (Join-Path $oficina 'build')
if ($LASTEXITCODE) { throw 'PyInstaller falhou' }
$iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'falta o Inno Setup 6: https://jrsoftware.org/isinfo.php' }
& $iscc "/DPastaApp=$pacote" "/O$oficina\instalador" (Join-Path $aqui 'instalador.iss')
if ($LASTEXITCODE) { throw 'ISCC falhou' }
New-Item -ItemType Directory -Force $saida | Out-Null
$setup = Get-ChildItem "$oficina\instalador\Zay-Health-Cloud-Setup-*.exe" | Sort-Object LastWriteTime | Select-Object -Last 1
Copy-Item $setup.FullName $saida -Force
$hash = (Get-FileHash $setup.FullName -Algorithm SHA256).Hash.ToLower()
"$hash  $($setup.Name)" | Out-File -Encoding ascii (Join-Path $saida "$($setup.Name).sha256")
Write-Host "instalador pronto: $saida\$($setup.Name)"
