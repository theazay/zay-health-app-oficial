// O /sw.js DA VERSÃO INSTALADA, no build (docs/iphone.md). O arquivo que o servidor entrega na raiz é a soma de:
//   quem é o app (self.ZAY_AVISOS: o nome e o ícone do aviso, e o cabeçalho que o servidor exige em toda gravação)
//   src/sw.js                 a casca pública, para abrir sem rede. Nunca toca em /api/, /hae nem /entrar/
//   src/avisos/sw-avisos.js   a parte dos avisos, igual em todos os apps Zay
// O ponto e vírgula entre as partes impede que a segunda vire uma chamada ao resultado da primeira.
// Em `npm run dev` nada disto existe: não há app instalado em desenvolvimento.
import { readFileSync } from 'node:fs'

const ler = caminho => readFileSync(new URL(caminho, import.meta.url), 'utf8')
export const QUEM = { nome: 'Zay Health', icone: '/icone-192.png', cabecalhos: { 'X-Zay-Painel': '1' } }
export const PARTES = ['./src/sw.js', './src/avisos/sw-avisos.js']

/** O texto do /sw.js: quem é o app e as partes, nesta ordem. */
export function montarSw(partes = PARTES.map(ler)) {
  return [`self.ZAY_AVISOS = ${JSON.stringify(QUEM)};`, ...partes.map(p => p.trimEnd() + '\n;')].join('\n') + '\n'
}

export default function pwa() {
  return {
    name: 'zay-sw',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'sw.js', source: montarSw() }) },
  }
}
