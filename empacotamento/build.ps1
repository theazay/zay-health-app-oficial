# Build reproduzível do Zay Health.exe e do instalador (padrão dos irmãos).
#
#   .\empacotamento\build.ps1                # régua completa + exe + instalador
#   .\empacotamento\build.ps1 -PularTestes   # só quando a régua JÁ rodou neste código
#   .\empacotamento\build.ps1 -SemInstalador # para no onedir (pacote portátil)
#
# Saídas:
#   empacotamento\dist\instalador\Zay-Health-Setup-<v>.exe (+ .sha256)
#   empacotamento\dist\Zay-Health-<v>-portatil.zip
param(
    [switch]$PularTestes,
    [switch]$SemInstalador
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz

# A oficina do PyInstaller fica FORA do OneDrive (lição dos irmãos: milhares de arquivos
# reescritos a cada build e a sincronia travava um deles — "Acesso negado"). Só o resultado volta.
$baseOficina = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { $raiz }
$oficina = Join-Path $baseOficina 'zay-ferramentas\zay-health-desktop'
$appEmpacotado = Join-Path $oficina 'dist\Zay Health'
$saida = Join-Path $raiz 'empacotamento\dist'

function Passo($msg) { Write-Host "`n== $msg ==" -ForegroundColor Cyan }

if (-not $PularTestes) {
    Passo 'régua (motor + build + receptor)'
    npm run verificar
    if ($LASTEXITCODE -ne 0) { throw 'npm run verificar falhou' }
} else {
    Passo 'build da interface (testes pulados a pedido)'
    npm run build
    if ($LASTEXITCODE -ne 0) { throw 'npm run build falhou' }
}
if (-not (Test-Path 'dist\index.html')) { throw 'dist\index.html não existe — o build do Vite falhou?' }

Passo 'ícone'
python empacotamento\gerar_icone.py
if ($LASTEXITCODE -ne 0) { throw 'gerar_icone falhou' }

Passo 'PyInstaller (onedir, sem console)'
New-Item -ItemType Directory -Force $oficina | Out-Null
New-Item -ItemType Directory -Force $saida | Out-Null
if (Test-Path $appEmpacotado) { Remove-Item $appEmpacotado -Recurse -Force }
python -m PyInstaller empacotamento\zay-health.spec --noconfirm `
    --distpath (Join-Path $oficina 'dist') --workpath (Join-Path $oficina 'build')
if ($LASTEXITCODE -ne 0) { throw 'PyInstaller falhou' }
$exe = Join-Path $appEmpacotado 'Zay Health.exe'
if (-not (Test-Path $exe)) { throw "o exe não apareceu em $exe" }
Write-Host "executável pronto: $exe"

Passo 'pacote portátil (.zip)'
Get-ChildItem (Join-Path $saida 'Zay-Health-*-portatil.zip') -ErrorAction SilentlyContinue | Remove-Item -Force
$versao = (Select-String -Path 'empacotamento\instalador.iss' -Pattern '#define AppVersao "([^"]+)"').Matches[0].Groups[1].Value
$zip = Join-Path $saida "Zay-Health-$versao-portatil.zip"
Compress-Archive -Path $appEmpacotado -DestinationPath $zip -Force
Write-Host "pacote portátil: $zip"

if ($SemInstalador) { Write-Host 'ok (sem instalador, a pedido)'; exit 0 }

Passo 'Inno Setup'
$iscc = (Get-Command iscc -ErrorAction SilentlyContinue).Source
if (-not $iscc) {
    foreach ($c in @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
                     "$env:ProgramFiles\Inno Setup 6\ISCC.exe",
                     "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe")) {
        if (Test-Path $c) { $iscc = $c; break }
    }
}
if (-not $iscc) {
    Write-Warning ('Inno Setup 6 não encontrado — o instalador NÃO foi gerado. ' +
        'Instale de https://jrsoftware.org/isinfo.php e rode de novo.')
    exit 0
}
# o instalador também compila FORA do OneDrive (o Inno regrava o Setup.e32 e a sincronia o segura)
$saidaInno = Join-Path $oficina 'instalador'
& $iscc "/DPastaApp=$appEmpacotado" "/O$saidaInno" 'empacotamento\instalador.iss'
if ($LASTEXITCODE -ne 0) { throw 'ISCC falhou' }
$dirInstalador = Join-Path $saida 'instalador'
New-Item -ItemType Directory -Force $dirInstalador | Out-Null
$setupOficina = Get-ChildItem (Join-Path $saidaInno 'Zay-Health-Setup-*.exe') | Sort-Object LastWriteTime | Select-Object -Last 1
Copy-Item $setupOficina.FullName $dirInstalador -Force
$setup = Get-Item (Join-Path $dirInstalador $setupOficina.Name)
$hash = (Get-FileHash $setup.FullName -Algorithm SHA256).Hash.ToLower()
"$hash  $($setup.Name)" | Out-File -Encoding ascii "$($setup.FullName).sha256"
Write-Host "instalador pronto: $($setup.FullName)"
Write-Host "sha256: $hash"
