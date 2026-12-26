// A MARCA tem um desenho só: o do src/interface/marca.jsx. O ícone da aba é uma cópia em arquivo,
// e é dela que o ferramentas/gerar_icone.py tira o ícone do aplicativo e o do iPhone; se a cópia
// divergir, o app passa a ter duas logos sem ninguém notar. Rode com: npm run teste
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  FAVICON_COR, FAVICON_FUNDO, FAVICON_TINTA, MARCA_IDA, MARCA_PULSO, MARCA_VOLTA, TRACO_APP, TRACO_MIUDO, marcaSvgTexto,
} from '../src/interface/marca.jsx'

const ler = caminho => readFileSync(join(import.meta.dirname, '..', caminho), 'utf8')

describe('um desenho só', () => {
  it('o ícone da aba (arquivo) é exatamente o desenho e as cores da marca', () => {
    expect(ler('src/favicon.svg').trim()).toBe(marcaSvgTexto())
    expect(ler('index.html')).toContain('href="/src/favicon.svg"')
  })

  it('a tela "sem servidor" e o banner dos e-mails, desenhados à mão, têm os mesmos três riscos', () => {
    for (const arquivo of ['../app/sem-servidor.html', '../ferramentas/banner.html']) {
      const riscos = [...ler(arquivo).matchAll(/<path stroke="[^"]+" d="([^"]+)"/g)].map(m => m[1])
      expect(riscos, arquivo).toEqual([MARCA_VOLTA, MARCA_PULSO, MARCA_IDA])
    }
    // lá a ida vem por currentColor: quem pinta é o estilo da própria página, e tem de ser o claro
    expect(ler('../app/sem-servidor.html')).toContain(`.marca svg { color: ${FAVICON_COR}; }`)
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
  it('fundo preto, ida clara por cima, a volta e o pulso no roxo', () => {
    expect(FAVICON_FUNDO).toBe('#0a0d10')
    expect(FAVICON_COR).toBe('#eef3f5')
    const svg = marcaSvgTexto()
    const volta = svg.indexOf(`d="${MARCA_VOLTA}" fill="none" stroke="${FAVICON_TINTA}"`)
    const ida = svg.indexOf(`d="${MARCA_IDA}" fill="none" stroke="${FAVICON_COR}"`)
    const pulso = svg.indexOf(`d="${MARCA_PULSO}" fill="none" stroke="${FAVICON_TINTA}"`)
    expect(volta).toBeGreaterThan(0)
    expect(pulso).toBeGreaterThan(volta)
    expect(ida).toBeGreaterThan(pulso)
  })

  it('o pulso sai do pé do Z, bate e termina dentro do quadro; a ida e a volta são as da família', () => {
    expect(MARCA_IDA).toBe('M18 32H72C80 32 82 38 76 42L24 72')
    expect(MARCA_VOLTA).toBe('M24 72C18 76 15 69 20 65L72 35')
    const [, sobe, desce, fim, direita] = MARCA_PULSO.match(/^M24 72H[\d.]+L[\d.]+ ([\d.]+)L[\d.]+ ([\d.]+)L[\d.]+ ([\d.]+)H([\d.]+)$/).map(Number)
    expect(sobe).toBeLessThan(72)
    expect(desce).toBeGreaterThan(72)
    expect(fim).toBeLessThan(desce)
    // contando a espessura, nada passa da caixa segura da família (12 a 84): o iOS e o Android recortam o canto
    for (const borda of [desce, direita]) expect(borda + TRACO_MIUDO / 2).toBeLessThanOrEqual(84)
  })
})
