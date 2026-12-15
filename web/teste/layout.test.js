// GUARDA DA JANELA LARGA (1.2): o print do dono (15/11/2026) mostrou o app maximizado com uma
// faixa morta à direita — o miolo tinha max-width de 1480 px. Este teste lê o CSS e falha se
// alguém voltar a pôr TETO de largura no miolo (ou no palco / na tela). A medição de verdade,
// num motor de layout, é teste/layout-janela.js (roda na página, 1280–3440 px).
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const PASTA = join(import.meta.dirname, '..', 'src', 'interface')
const arquivos = [
  ...readdirSync(PASTA).filter(f => f.endsWith('.css')).map(f => join(PASTA, f)),
  ...readdirSync(join(PASTA, 'st')).filter(f => f.endsWith('.css')).map(f => join(PASTA, 'st', f)),
]
// a ordem de carga é a de src/interface/index.jsx: casca → telas → movimento → st/status → fusao → alimentacao
const ORDEM = ['tema.css', 'casca.css', 'telas.css', 'movimento.css', 'status.css', 'fusao.css', 'alimentacao.css']
arquivos.sort((a, b) => ORDEM.indexOf(a.split(/[\\/]/).pop()) - ORDEM.indexOf(b.split(/[\\/]/).pop()))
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

describe('janela larga', () => {
  it('o miolo termina sem teto de largura', () => {
    const v = maxWidthsDe('.p-fusao .miolo')
    expect(v.length).toBeGreaterThan(0)
    expect(v[v.length - 1]).toBe('none')                       // a última palavra é "sem teto"
    expect(v.filter(x => x !== 'none')).toEqual(['1480px'])    // só o valor antigo de casca.css, anulado
  })
  it('palco, casca e telas não têm teto', () => {
    for (const s of ['.p-fusao .palco', '.p-fusao .casca', '.p-fusao .tela', '.p-fusao .fu-dia']) {
      expect(maxWidthsDe(s).filter(x => x !== 'none'), s).toEqual([])
    }
  })
})

// GUARDA DO MONITOR GRANDE (0.3): a interface cresce com `zoom: var(--z)`. Altura em vh sem dividir por --z passa da
// janela, e o ponteiro lido sem xDoPonteiro aponta para o dia errado. Só aparece em tela larga, então o teste lê o código.
describe('monitor grande', () => {
  const raiz = join(import.meta.dirname, '..', 'src', 'interface')
  const todos = readdirSync(raiz, { recursive: true }).map(String)
  const ler = f => readFileSync(join(raiz, f), 'utf8')
  it('toda altura pela janela desconta a escala', () => {
    for (const f of todos.filter(x => x.endsWith('.css'))) {
      for (const m of ler(f).matchAll(/100vh(?! \/ var\(--z, 1\))/g)) expect.fail(`${f}: ${ler(f).slice(m.index - 40, m.index + 20)}`)
    }
  })
  it('a posição do ponteiro passa por xDoPonteiro (ou vira fração da largura medida)', () => {
    for (const f of todos.filter(x => x.endsWith('.jsx'))) {
      for (const l of ler(f).split('\n')) if (l.includes('clientX')) expect(l, f).toContain('/ r.width')
    }
  })
})
