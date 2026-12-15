# Uma assinatura só para todos os arquivos que importam: igual em dois computadores = mesma versão nos dois.
#   .\ferramentas\assinatura.ps1
# Deixa de fora o que cada computador gera (node_modules, dist, caches).
$raiz = (Split-Path -Parent $PSScriptRoot)
$linhas = foreach ($pasta in 'app', 'docs', 'ferramentas', 'implantar', 'servidor', 'web') {
    Get-ChildItem (Join-Path $raiz $pasta) -Recurse -File |
        Where-Object { $_.FullName -notmatch '\\(node_modules|dist|__pycache__|\.ruff_cache|\.pytest_cache)\\' -and $_.Name -ne 'servidor.json' } |
        ForEach-Object { $_.FullName.Substring($raiz.Length + 1).Replace('\', '/') + ' ' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }
}
$lista = [string[]]$linhas
[Array]::Sort($lista, [StringComparer]::Ordinal)
$h = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($lista -join "`n"))
"$($lista.Count) arquivos  " + (-join ($h | ForEach-Object { $_.ToString('x2') })).Substring(0, 16)
