// Os ícones da versão instalada (manifest.webmanifest) saem do MESMO desenho da marca: web/src/favicon.svg.
// Não redesenha nada: tira o canto arredondado (quem recorta é o sistema) e, no "maskable", encolhe o desenho
// para caber na área segura (o círculo de 80% do meio). Mudou a marca? Rode de novo:
//
//   node ferramentas/iphone/icones.mjs        → web/publico/icone-192.png, icone-512.png, icone-512-mascara.png
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(process.env.ZAY_COMUM || new URL('../../../comum/', import.meta.url))
const { chromium } = require('playwright')
const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web')
const svg = readFileSync(join(web, 'src', 'favicon.svg'), 'utf8')
const fundo = /<rect[^>]*fill="(#[0-9a-fA-F]{3,8})"/.exec(svg)[1]
const desenho = svg.replace(/^[\s\S]*?<rect[^>]*\/>/, '').replace(/<\/svg>\s*$/, '')   // tudo que vem depois do fundo
const caixa = /viewBox="0 0 (\d+) (\d+)"/.exec(svg)[1]

/** `escala`: quanto do quadro o desenho ocupa (1 = como no favicon). */
const montar = escala => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${caixa} ${caixa}"><rect width="${caixa}" height="${caixa}" fill="${fundo}"/>`
  + `<g transform="translate(${caixa / 2} ${caixa / 2}) scale(${escala}) translate(${-caixa / 2} ${-caixa / 2})">${desenho}</g></svg>`

const navegador = await chromium.launch({ channel: 'chrome' })
for (const [nome, lado, escala] of [['icone-192.png', 192, 0.92], ['icone-512.png', 512, 0.92], ['icone-512-mascara.png', 512, 0.7]]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado }, deviceScaleFactor: 1 })
  await pagina.setContent(`<style>html,body{margin:0;background:${fundo}}svg{display:block;width:${lado}px;height:${lado}px}</style>${montar(escala)}`)
  writeFileSync(join(web, 'publico', nome), await pagina.screenshot({ clip: { x: 0, y: 0, width: lado, height: lado } }))
  await pagina.close()
  console.log(nome)
}
await navegador.close()
