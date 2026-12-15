# No PC: traz o backup mais novo do servidor para uma pasta sua. Pede a senha do root do Proxmox.
#   .\implantar\guardar.ps1 -Pasta E:\backups\zay-health
# O arquivo vem cifrado e sem a chave-mestra: sozinho, não abre. Guarde a chave em OUTRO lugar.
param([Parameter(Mandatory = $true)][string]$Pasta, [string]$Servidor = 'pve', [string]$Nome = 'zay-health')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Pasta | Out-Null
$alvo = "root@$Servidor"
# sem aspas duplas de propósito: o PowerShell 5.1 as perde ao chamar o ssh
$passos = 'set -e; set -- $(pct list | grep '' ' + $Nome + ' *$''); C=$1; test -n $C; ' +
          'F=$(pct exec $C -- sh -c ''ls -1t /var/lib/zay-health/backups/*.tar | head -1''); ' +
          'rm -rf /root/zay-guardar; mkdir -m 700 /root/zay-guardar; pct pull $C $F /root/zay-guardar/$(basename $F)'
ssh $alvo $passos
if ($LASTEXITCODE) { throw 'não consegui tirar o backup do container' }
scp "${alvo}:/root/zay-guardar/*.tar" $Pasta
if ($LASTEXITCODE) { throw 'a cópia falhou' }
ssh $alvo 'rm -rf /root/zay-guardar'
Get-ChildItem $Pasta -Filter *.tar | Sort-Object LastWriteTime | Select-Object -Last 1 Name, Length
