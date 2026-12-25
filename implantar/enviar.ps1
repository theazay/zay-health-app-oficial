# No PC: monta o pacote e instala (ou atualiza) no mini PC. Pede a senha do root do Proxmox duas vezes.
#   .\implantar\enviar.ps1                       (ou  -Servidor 192.168.0.10)
# O pacote é só programa: nenhum dado, chave ou senha sai daqui.
# Na primeira vez dá para escolher o número do container e o armazenamento:  -Ctid 201 -Deposito nome-do-armazenamento
param([string]$Servidor = 'pve', [ValidateRange(0, 999999999)][int]$Ctid = 0, [ValidatePattern('^[A-Za-z0-9._-]*$')][string]$Deposito = '')
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$alvo = "root@$Servidor"
$pacote = Join-Path $env:TEMP 'zay-health-cloud-pacote.tgz'

Push-Location (Join-Path $raiz 'web')
try {
    # numa atualização, as bibliotecas da versão anterior estão aqui: se a lista é mais nova que elas, baixa de novo
    $lista = Get-Item package-lock.json
    $baixadas = Get-Item node_modules\.package-lock.json -Force -ErrorAction SilentlyContinue
    if (-not $baixadas -or $lista.LastWriteTime -gt $baixadas.LastWriteTime) { npm ci --no-audit --no-fund; if ($LASTEXITCODE) { throw 'npm ci falhou' } }
    npm run build
    if ($LASTEXITCODE) { throw 'o site não compilou' }
} finally { Pop-Location }

# o tar do Windows, pelo caminho: o do Git, se vier antes no PATH, não entende C:\
& "$env:SystemRoot\System32\tar.exe" --format ustar -czf $pacote -C $raiz --exclude __pycache__ servidor/zay servidor/requirements.txt web/dist implantar
if ($LASTEXITCODE) { throw 'o pacote não foi montado' }
try {
    Write-Host "Enviando para $alvo (a senha é a do root do Proxmox)..."
    scp $pacote "${alvo}:/root/zay-health-cloud.tgz"
    if ($LASTEXITCODE) { throw 'o envio falhou: confira o nome do servidor e a senha' }
    $passos = 'set -e; D=/root/zay-health-cloud; rm -rf $D; mkdir -p $D; mv /root/zay-health-cloud.tgz $D/pacote.tgz; ' +
              'tar -xzf $D/pacote.tgz -C $D --strip-components=1 --no-same-owner implantar/montar.sh; '
    if ($Ctid) { $passos += "export ZAY_CTID=$Ctid; " }
    if ($Deposito) { $passos += "export ZAY_DEPOSITO=$Deposito; " }
    $passos += 'bash $D/montar.sh'
    ssh -t $alvo $passos
    if ($LASTEXITCODE) { throw 'a instalação parou no meio: leia a mensagem acima e rode de novo' }
} finally { Remove-Item $pacote -Force -ErrorAction SilentlyContinue }
