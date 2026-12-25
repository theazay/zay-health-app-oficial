// GUARDA DA JANELA LARGA (1.2): o print do dono (15/11/2026) mostrou o app maximizado com uma
// faixa morta à direita, por causa de um max-width de 1480 px. Este teste lê o CSS e falha se
// alguém voltar a pôr TETO de largura na mesa, na resposta aberta ou nas seções dela.
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { medir } from '../src/interface/tela.js'

const PASTA = join(import.meta.dirname, '..', 'src', 'interface')
const arquivos = readdirSync(PASTA, { recursive: true }).map(String).filter(f => f.endsWith('.css')).map(f => join(PASTA, f))
const css = arquivos.map(f => readFileSync(f, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '')

/** Os valores de max-width das regras cujo seletor contém exatamente `seletor`, na ordem do CSS. */
function maxWidthsDe(seletor) {
  const achados = []
  for (const bloco of css.split('}')) {
    const i = bloco.lastIndexOf('{')
    if (i < 0) continue
    const seletores = bloco.slice(0, i).split(/[{,]/).map(s => s.trim())
    if (!seletores.includes(seletor)) continue
    const d = /max-width\s*:\s*([^;]+)/.exec(bloco.slice(i + 1))
    if (d) achados.push(d[1].replace('!important', '').trim())
  }
  return achados
}

describe('medidas lado a lado', () => {
  const regra = sel => css.split('}').find(b => b.slice(0, b.lastIndexOf('{')).trim() === sel)
  /** Quantas colunas o `auto-fit` faz numa caixa de `w` px, com a largura mínima que o CSS diz. */
  const colunas = (corpo, w, vao) => {
    const [, piso, parte, menos, cabe] = /max\((\d+)px, min\((\d+)% - ([\d.]+)px, \((\d+)px - 100%\) \* 999\)\)/.exec(corpo).map(Number)
    const minima = Math.min(w, Math.max(piso, Math.min(w * parte / 100 - menos, (cabe - w) * 999)))
    return Math.max(1, Math.floor((w + vao) / (minima + vao) + 1e-9))
  }
  it('nenhuma sobra sozinha na linha de baixo, em largura nenhuma', () => {
    const casos = [['.b-meds', 4, 30], ['.b-meds', 6, 30], ['.b-fatos', 4, 22]]
    for (const [peca, n, vao] of casos) {
      const corpo = regra(`.p-perguntas ${peca}:where(:has(> :nth-child(${n}):last-child))`)
      expect(corpo, `${peca} com ${n}`).toBeTruthy()
      const vistas = new Set()
      for (let w = 340; w <= 1800; w++) {
        const c = Math.min(n, colunas(corpo, w, vao)); vistas.add(c)
        if (c > 1) expect(n % c, `${peca}: ${n} em ${c}, caixa de ${w} px`).not.toBe(1)
      }
      expect(vistas.has(n), `${peca}: as ${n} lado a lado quando cabem`).toBe(true)
    }
  })
})

describe('as fases da noite', () => {
  it('a barra nunca some ao lado dos números: na coluna estreita, junto do normal, ela tem a linha de baixo', () => {
    const sono = readFileSync(join(PASTA, 'areas', 'sono', 'estilo.css'), 'utf8')
    const [, nome, duracao, parte, vao] = /\.p-perguntas \.b-fases li \{ display: grid; grid-template-columns: (\d+)px 1fr (\d+)px (\d+)px;[^}]*gap: (\d+)px/.exec(sono).map(Number)
    expect(sono).toContain('.p-perguntas .pp-fases { container-type: inline-size; }')
    const [, corte, dentro] = /@container \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/.exec(sono)
    expect(dentro).toMatch(/\.b-fases li \{ grid-template-columns: 1fr/)
    expect(dentro).toContain('.b-fases u { grid-column: 1 / -1; grid-row: 2; }')
    expect(Number(corte) + 1 - nome - duracao - parte - 3 * vao).toBeGreaterThanOrEqual(90)      // o trilho no pior caso, tudo numa linha
    expect(Number(corte)).toBeLessThan(440)                                 // a caixa em 860 e em 1440 px de janela (440 e 450): ali cabe tudo numa linha
  })
})

describe('janela larga', () => {
  it('a mesa, a resposta aberta e as seções dela não têm teto: a janela larga é toda usada', () => {
    for (const s of ['.p-perguntas', '.p-perguntas .mesa-q', '.p-perguntas main', '.p-perguntas main .resp', '.p-perguntas .faixa', '.p-perguntas .prova', '.p-perguntas .prova section']) {
      expect(maxWidthsDe(s).filter(x => x !== 'none'), s).toEqual([])
    }
  })
})

describe('a tela inteira em pixel lógico (tela.js)', () => {
  it('até 1600 px nada muda; em 4K a interface cresce até o dobro, sem passar da altura', () => {
    expect(medir(1440, 900)).toMatchObject({ z: 1, l: 1440, estreita: false, media: false, larga: false })
    const k4 = medir(3840, 2160)
    expect(k4.z).toBeGreaterThan(1.7)
    expect(k4.larga).toBe(true)
    expect(medir(3840, 700).z).toBe(1)                          // janela larga e baixa: crescer esconderia o conteúdo
  })
  it('telefone em pé, deitado e janela estreita do app usam a mesma forma de uma coluna', () => {
    for (const [l, a, d] of [[440, 956, false], [320, 568, false], [956, 440, true], [420, 640, false]]) expect(medir(l, a, d).estreita, `${l}`).toBe(true)
    expect(medir(320, 568).mini).toBe(true)
    expect(medir(1000, 700).media).toBe(true)
  })
  it('a lista só vai para o lado quando sobra para a resposta mais lugar que num telefone: até lá, iPad em pé inclusive, uma coluna', () => {
    for (const l of [760, 800, 820, 834, 859]) expect(medir(l, 700), `${l}`).toMatchObject({ estreita: true, media: false })
    expect(medir(860, 700)).toMatchObject({ estreita: false, media: true })
    const lista = Number(/\.media \.mesa-q \{ grid-template-columns: (\d+)px/.exec(css)[1])
    const recuo = Number(/\.media \.prova \{[^}]*padding: \d+px (\d+)px/.exec(css)[1])
    expect(860 - lista - 12 - 2 * recuo).toBeGreaterThan(440 - 2 * 18)          // 12: a margem direita da resposta; 440 e 18: o maior iPhone
  })
})

// GUARDA DO MONITOR GRANDE (0.3): a interface cresce com `zoom: var(--z)`. Altura em vh sem dividir por --z passa da
// janela, e o ponteiro lido sem dividir pela largura medida aponta para o dia errado. Só aparece em tela larga, então o teste lê o código.
describe('monitor grande', () => {
  const raiz = join(import.meta.dirname, '..', 'src', 'interface')
  const todos = readdirSync(raiz, { recursive: true }).map(String)
  const ler = f => readFileSync(join(raiz, f), 'utf8')
  it('toda altura pela janela desconta a escala', () => {
    for (const f of todos.filter(x => x.endsWith('.css'))) {
      for (const m of ler(f).matchAll(/100vh(?! \/ var\(--z, 1\))/g)) expect.fail(`${f}: ${ler(f).slice(m.index - 40, m.index + 20)}`)
    }
  })
  it('a posição do ponteiro vira fração da largura medida', () => {
    for (const f of todos.filter(x => x.endsWith('.jsx'))) {
      for (const l of ler(f).split('\n')) if (l.includes('clientX')) expect(l, f).toContain('/ r.width')
    }
  })
})
