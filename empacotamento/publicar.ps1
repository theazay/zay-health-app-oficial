# Publica no GitHub o instalador que o build.ps1 acabou de gerar: cria a tag v<versão> e um release
# com o .exe, o .sha256 e as novidades do HISTORICO. Quem baixa não precisa do repositório nem do Python.
#
#   .\empacotamento\build.ps1        # gera o instalador
#   .\empacotamento\publicar.ps1     # publica (pede commit e push feitos antes)
#
# O repositório é privado: só baixa quem tem acesso a ele, logado no GitHub.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$versao = (Select-String -Path 'empacotamento\instalador.iss' -Pattern '#define AppVersao "([^"]+)"').Matches[0].Groups[1].Value
$exe = "empacotamento\dist\instalador\Zay-Health-Setup-$versao.exe"
if (-not (Test-Path $exe)) { throw "falta o instalador da $versao : rode .\empacotamento\build.ps1" }

# o instalador tem que ser deste código: nada por commitar e o commit já no GitHub
if (git status --porcelain) { throw 'há mudanças sem commit: o release sairia de um código que ninguém tem' }
git fetch --quiet
if (git log '@{u}..HEAD' --oneline) { throw 'falta o git push' }

$hash = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLower()
if ((Get-Content "$exe.sha256") -notmatch $hash) { throw 'o .sha256 não bate com o instalador: gere de novo' }

# as novidades desta versão, do mesmo HISTORICO que o Sobre mostra
$notas = Join-Path $env:TEMP "zay-health-$versao.md"
node --input-type=module -e "import { HISTORICO as h } from './src/nucleo/versao.js'; const v = h.find(x => x.versao === '$versao'); if (!v) process.exit(1); const t = String.fromCharCode(96); console.log('## ' + v.titulo + '\n\n' + v.itens.map(i => '- ' + i).join('\n') + '\n\n**Como instalar:** baixe o ' + t + 'Zay-Health-Setup-$versao.exe' + t + ' e abra. Instala só para o seu usuário, sem administrador. Para atualizar, instale por cima: os dados ficam. O Windows pode avisar que o app não tem assinatura digital (Mais informações > Executar assim mesmo).\n\nSHA-256: ' + t + '$hash' + t)" | Out-File $notas -Encoding utf8
if ($LASTEXITCODE) { throw "a versão $versao não está no HISTORICO" }
$commit = git rev-parse HEAD
gh release create "v$versao" $exe "$exe.sha256" --title "Zay Health $versao" --notes-file $notas --target $commit --latest
if ($LASTEXITCODE) { throw 'o gh não publicou (motivo acima)' }
Remove-Item $notas
