// A MARCA tem um desenho só: o do src/interface/marca.jsx. O ícone da aba é uma cópia em arquivo,
// e é dela que o ferramentas/gerar_icone.py tira o ícone do aplicativo e o do iPhone; se a cópia
// divergir, o app passa a ter duas logos sem ninguém notar. Rode com: npm run teste
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  FAVICON_COR, FAVICON_FUNDO, FAVICON_TINTA, MARCA_IDA, MARCA_VOLTA, TRACO_APP, TRACO_MIUDO, marcaSvgTexto,
} from '../src/interface/marca.jsx'

const ler = caminho => readFileSync(join(import.meta.dirname, '..', caminho), 'utf8')

describe('um desenho só', () => {
  it('o ícone da aba (arquivo) é exatamente o desenho e as cores da marca', () => {
    expect(ler('src/favicon.svg').trim()).toBe(marcaSvgTexto())
    expect(ler('index.html')).toContain('href="/src/favicon.svg"')
  })

  it('dá para pedir sem moldura e com outra espessura', () => {
    expect(marcaSvgTexto({ fundo: null })).not.toContain('<rect')
    expect(marcaSvgTexto({ traco: TRACO_APP })).toContain(`stroke-width="${TRACO_APP}"`)
    expect(TRACO_MIUDO).toBeGreaterThan(TRACO_APP)
    expect(TRACO_MIUDO).toBeLessThanOrEqual(8)
  })
})

describe('o gesto do Health sobre a fita da família', () => {
  // desde 24/12/2026: fundo preto em toda a família, a ida clara por cima e a volta na tinta do app
  it('fundo preto, ida clara por cima e a volta no roxo', () => {
    expect(FAVICON_FUNDO).toBe('#0a0d10')
    expect(FAVICON_COR).toBe('#eef3f5')
    const svg = marcaSvgTexto()
    const volta = svg.indexOf(`d="${MARCA_VOLTA}" fill="none" stroke="${FAVICON_TINTA}"`)
    const ida = svg.indexOf(`d="${MARCA_IDA}" fill="none" stroke="${FAVICON_COR}"`)
    expect(volta).toBeGreaterThan(0)
    expect(ida).toBeGreaterThan(volta)
  })

  it('o pulso bate na barra de cima: sai da linha, sobe, desce e volta para ela', () => {
    const [, antes, sobe, desce, depois] = MARCA_IDA.match(/^M18 32H([\d.]+)L[\d.]+ ([\d.]+)L[\d.]+ ([\d.]+)L([\d.]+) 32H72/)
    expect(Number(antes)).toBeLessThan(Number(depois))
    expect(Number(sobe)).toBeLessThan(32)
    expect(Number(desce)).toBeGreaterThan(32)
    // abaixo do batimento passa a volta (a 51.7 nesse ponto): a ponta de baixo não pode encostar nela
    expect(Number(desce) + TRACO_MIUDO / 2).toBeLessThan(47)
    // e o resto da ida segue igual ao da família
    expect(MARCA_IDA.endsWith('H72C80 32 82 38 76 42L24 72')).toBe(true)
  })
})
