// As notas do release (Markdown), tiradas do HISTORICO que o Sobre mostra. Grava o arquivo aqui mesmo:
// passar o texto pelo PowerShell 5.1 estraga os acentos.
//   node empacotamento/notas.mjs <versao> <sha256> <arquivo>
import { writeFileSync } from 'node:fs'
import { HISTORICO } from '../src/nucleo/versao.js'

const [versao, hash, arquivo] = process.argv.slice(2)
const v = HISTORICO.find(x => x.versao === versao)
if (!v || !hash || !arquivo) process.exit(1)
writeFileSync(arquivo, `## ${v.titulo}

${v.itens.map(i => `- ${i}`).join('\n')}

**Como instalar:** baixe o \`Zay-Health-Setup-${versao}.exe\` e abra. Instala só para o seu usuário, sem administrador. Para atualizar, instale por cima: os dados ficam. O Windows pode avisar que o app não tem assinatura digital (Mais informações > Executar assim mesmo).

SHA-256: \`${hash}\`
`)
