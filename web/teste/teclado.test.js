// O TECLADO DO IPHONE (interface/teclado.js): o que fica preso no pé da tela sobe a altura dele, e só com um campo em edição.
// O iPhone às vezes devolve o app com a área visível encolhida do tamanho de um teclado que não está na tela (WebKit 323322):
// sem a conferência do foco, o campo de perguntar e o botão de registrar ficavam parados no meio da tela.
// Largar o campo não desce nada na hora: o botão tocado com o teclado aberto tem de continuar debaixo do dedo até o clique sair.
// A página, a área visível, o foco e o relógio são de mentira: o teste roda sem navegador.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ESPERA, chamaTeclado, teclado, vigiarTeclado } from '../src/interface/teclado.js'

/** Quem ouve e avisa, como a janela, o documento e a área visível. */
function alvo() {
  const ouvintes = new Map()
  const de = n => { if (!ouvintes.has(n)) ouvintes.set(n, new Set()); return ouvintes.get(n) }
  return {
    addEventListener: (n, f) => de(n).add(f),
    removeEventListener: (n, f) => de(n).delete(f),
    avisar: (n, ev = {}) => { for (const f of [...de(n)]) f({ type: n, ...ev }) },
    ouvindo: () => [...ouvintes.values()].reduce((s, x) => s + x.size, 0),
  }
}
/** Um iPhone de 956 pontos de altura com o app aberto. */
function iphone({ altura = 956, comArea = true } = {}) {
  const vars = {}
  const classes = new Set()
  const raiz = {
    classList: { toggle: (c, sim) => (sim ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c), remove: c => classes.delete(c) },
    style: { setProperty: (n, v) => { vars[n] = v } },
  }
  const vv = Object.assign(alvo(), { height: altura, offsetTop: 0, scale: 1 })
  const doc = Object.assign(alvo(), { documentElement: raiz, activeElement: null, visibilityState: 'visible' })
  const quadros = []
  const relogios = new Map()
  let marcados = 0
  const janela = Object.assign(alvo(), {
    innerHeight: altura, visualViewport: comArea ? vv : undefined, requestAnimationFrame: f => quadros.push(f),
    setTimeout: (f, ms) => { relogios.set(++marcados, { f, ms }); return marcados }, clearTimeout: id => { relogios.delete(id) },
  })
  const t = {
    vv, doc, janela, vars, classes,
    campo(tagName = 'INPUT', type = 'text', naJanela = false) {
      const c = { tagName, type, vistas: 0, matches: () => naJanela, scrollIntoView() { c.vistas += 1 }, blur() { if (doc.activeElement === c) t.largar() } }
      return c
    },
    /** O foco chega em `c`, como no toque. */
    focar(c) { doc.activeElement = c; doc.avisar('focusin', { target: c }) },
    /** O foco sai de onde está; com `para`, vai direto para outro campo. */
    largar(para = null) {
      doc.activeElement = null
      doc.avisar('focusout', { relatedTarget: para })
      if (para) t.focar(para)
    },
    /** A área visível perde `px` no pé. `avisa: false` é o iPhone que muda sem avisar. */
    encolher(px, avisa = true) { vv.height = altura - px; if (avisa) vv.avisar('resize') },
    sair() { doc.visibilityState = 'hidden'; doc.avisar('visibilitychange') },
    voltar() { doc.visibilityState = 'visible'; doc.avisar('visibilitychange'); janela.avisar('pageshow') },
    quadros() { while (quadros.length) quadros.shift()() },
    /** As esperas marcadas, em ms. */
    espera: () => [...relogios.values()].map(r => r.ms),
    /** O tempo passa: cada espera marcada acontece. */
    passar() { for (const [id, r] of [...relogios]) { relogios.delete(id); r.f() } },
    pe: () => vars['--teclado'],
  }
  t.parar = vigiarTeclado(janela, doc)
  return t
}

describe('a conta do teclado', () => {
  it('só há teclado com um campo em edição, a área visível bem mais curta que a página e sem pinça', () => {
    expect(teclado({ altura: 956, visivel: 620, campo: true })).toEqual({ aberto: true, coberto: 336, topo: 0 })
    expect(teclado({ altura: 956, visivel: 620, topo: 40, campo: true })).toEqual({ aberto: true, coberto: 296, topo: 40 })   // a página subiu 40 por baixo do teclado
    expect(teclado({ altura: 956, visivel: 589, campo: false })).toEqual({ aberto: false, coberto: 0, topo: 0 })               // o teclado que não está lá
    expect(teclado({ altura: 956, visivel: 880, campo: true })).toEqual({ aberto: false, coberto: 0, topo: 0 })                // a barra do Safari, não um teclado
    expect(teclado({ altura: 956, visivel: 478, topo: 200, escala: 2, campo: true })).toEqual({ aberto: false, coberto: 0, topo: 0 })
  })
  it('chama o teclado quem recebe texto; chave, botão, arquivo e a roda da data, não', () => {
    for (const tipo of ['text', 'search', 'email', 'number', 'tel', 'password', 'url']) expect(chamaTeclado({ tagName: 'INPUT', type: tipo }), tipo).toBe(true)
    for (const tipo of ['checkbox', 'radio', 'range', 'button', 'submit', 'file', 'color', 'date', 'time']) expect(chamaTeclado({ tagName: 'INPUT', type: tipo }), tipo).toBe(false)
    expect(chamaTeclado({ tagName: 'TEXTAREA' })).toBe(true)
    expect(chamaTeclado({ tagName: 'DIV', isContentEditable: true })).toBe(true)
    for (const outro of [null, undefined, {}, { tagName: 'BODY' }, { tagName: 'BUTTON' }, { tagName: 'SELECT' }, { tagName: 'DIV' }]) expect(chamaTeclado(outro)).toBe(false)
  })
})

describe('o pé da tela e o teclado do iPhone', () => {
  it('com o campo em edição, o que fica no pé sobe a altura do teclado; largado o campo e fechado o teclado, desce', () => {
    const t = iphone()
    expect(t.pe()).toBe('0px')
    t.focar(t.campo())
    expect(t.pe()).toBe('0px')                               // o teclado ainda não subiu
    t.encolher(336)
    expect([t.pe(), t.vars['--topo-visivel'], t.classes.has('zh-teclado')]).toEqual(['336px', '0px', true])
    t.vv.offsetTop = 40                                      // a página rola por baixo do teclado
    t.vv.avisar('scroll')
    expect([t.pe(), t.vars['--topo-visivel']]).toEqual(['296px', '40px'])
    t.vv.offsetTop = 0
    t.largar()
    t.encolher(0)
    expect([t.pe(), t.vars['--topo-visivel'], t.classes.has('zh-teclado')]).toEqual(['0px', '0px', false])
  })

  it('o app que volta com a área visível encolhida e nada em foco não levanta o pé: era o campo de perguntar no meio da tela', () => {
    const t = iphone()
    t.encolher(367)                                          // o aviso chega quase um segundo depois da volta, com o app na frente
    expect([t.pe(), t.classes.has('zh-teclado')]).toEqual(['0px', false])
    t.vv.offsetTop = 138                                     // a primeira rolagem ainda arrasta a área visível
    t.vv.avisar('scroll')
    expect([t.pe(), t.vars['--topo-visivel']]).toEqual(['0px', '0px'])
    // e o app que já abre assim
    const outro = iphone()
    outro.parar()
    outro.vv.height = 589
    vigiarTeclado(outro.janela, outro.doc)
    expect(outro.pe()).toBe('0px')
  })

  it('com a área encolhida de mentira, o teclado de verdade ainda sobe o pé, e largar o campo o desce sem aviso nenhum da área', () => {
    const t = iphone()
    t.encolher(367)
    t.focar(t.campo())                                       // a área não muda de tamanho: o iPhone não avisa
    expect(t.pe()).toBe('367px')
    t.largar()
    t.passar()
    expect([t.pe(), t.classes.has('zh-teclado')]).toEqual(['0px', false])
  })

  it('largar o campo não desce o pé na hora: o botão tocado com o teclado aberto fica debaixo do dedo até o clique sair', () => {
    const t = iphone()
    const c = t.campo()
    t.focar(c)
    t.encolher(336)
    t.largar()                                               // o dedo desceu num botão: o campo perdeu o foco e o clique ainda não saiu
    expect([t.pe(), t.classes.has('zh-teclado'), t.espera()]).toEqual(['336px', true, [ESPERA]])
    t.passar()
    expect([t.pe(), t.classes.has('zh-teclado'), t.espera()]).toEqual(['0px', false, []])
    // o foco que vai para o botão também espera, e as duas notícias (saiu, chegou) marcam uma espera só
    t.focar(c)
    expect(t.pe()).toBe('336px')
    t.largar({ tagName: 'BUTTON' })
    expect([t.pe(), t.espera()]).toEqual(['336px', [ESPERA]])
    // o teclado que desce de verdade avisa pela área visível: aí é na hora, e a espera se desfaz
    t.encolher(0)
    expect([t.pe(), t.espera()]).toEqual(['0px', []])
    // quem volta a um campo antes do fim da espera continua com o pé no alto
    t.focar(c)
    t.encolher(336)
    t.largar()
    t.focar(c)
    expect([t.pe(), t.espera()]).toEqual(['336px', []])
    // sem teclado nenhum (o computador), largar o campo não marca espera
    const pc = iphone()
    pc.focar(pc.campo())
    pc.largar()
    expect([pc.pe(), pc.espera()]).toEqual(['0px', []])
  })

  it('de um campo para outro o teclado segue aberto e o pé não desce no meio do caminho', () => {
    const t = iphone()
    const [a, b] = [t.campo(), t.campo('TEXTAREA')]
    t.focar(a)
    t.encolher(336)
    t.doc.activeElement = null
    t.doc.avisar('focusout', { relatedTarget: b })           // o foco já saiu de `a` e ainda não chegou em `b`
    expect(t.pe()).toBe('336px')
    t.focar(b)
    expect([t.pe(), t.espera()]).toEqual(['336px', []])      // a chegada em `b` desfez a espera
    t.largar(t.campo('INPUT', 'checkbox'))                   // para uma chave: o teclado fecha
    t.passar()
    expect(t.pe()).toBe('0px')
  })

  it('quem sai do app com o teclado aberto larga o campo; na volta, com a área ainda encolhida, o pé está no pé', () => {
    const t = iphone()
    const c = t.campo()
    t.focar(c)
    t.encolher(336)
    t.sair()
    expect([t.doc.activeElement, t.pe(), t.espera()]).toEqual([null, '0px', []])     // ninguém está tocando: desce na hora
    t.voltar()
    expect([t.pe(), t.classes.has('zh-teclado')]).toEqual(['0px', false])
    // sem teclado na tela (o computador, o teclado de fora) o campo continua com o foco
    const pc = iphone()
    const d = pc.campo()
    pc.focar(d)
    pc.sair()
    pc.voltar()
    expect(pc.doc.activeElement).toBe(d)
  })

  it('a volta ao app refaz a conta: a área que voltou ao tamanho sem avisar não deixa o pé no alto', () => {
    for (const aviso of [t => t.doc.avisar('visibilitychange'), t => t.janela.avisar('pageshow'), t => t.janela.avisar('resize'), t => t.doc.avisar('focusin')]) {
      const t = iphone()
      t.focar(t.campo())
      t.encolher(336)
      t.encolher(0, false)
      expect(t.pe()).toBe('336px')
      aviso(t)
      expect(t.pe()).toBe('0px')
    }
  })

  it('a pinça de dois dedos também encolhe a área visível, e não é teclado', () => {
    const t = iphone()
    t.focar(t.campo())
    t.vv.scale = 2
    t.encolher(478)
    expect([t.pe(), t.classes.has('zh-teclado')]).toEqual(['0px', false])
  })

  it('quando a altura muda, o campo da janela volta à vista dois quadros depois; rolar por baixo do teclado não o puxa', () => {
    const t = iphone()
    const c = t.campo('INPUT', 'text', true)
    t.focar(c)
    t.encolher(336)
    expect(c.vistas).toBe(0)
    t.quadros()
    expect(c.vistas).toBe(1)
    t.vv.avisar('scroll')
    t.quadros()
    expect(c.vistas).toBe(1)
    const fora = t.campo()                                   // o campo de perguntar, fora de janela: quem sobe é o pé
    t.largar(fora)
    t.vv.avisar('resize')
    t.quadros()
    expect(fora.vistas).toBe(0)
  })

  it('parar de vigiar tira todos os ouvintes, a espera marcada e a classe; sem área visível (navegador antigo) nada é vigiado', () => {
    const t = iphone()
    t.focar(t.campo())
    t.encolher(336)
    expect(t.vv.ouvindo() + t.doc.ouvindo() + t.janela.ouvindo()).toBe(7)
    t.largar()
    expect(t.espera()).toEqual([ESPERA])
    t.parar()
    expect(t.vv.ouvindo() + t.doc.ouvindo() + t.janela.ouvindo()).toBe(0)
    expect([t.classes.has('zh-teclado'), t.espera()]).toEqual([false, []])
    const velho = iphone({ comArea: false })
    expect(velho.doc.ouvindo() + velho.janela.ouvindo()).toBe(0)
    expect(velho.pe()).toBeUndefined()
    velho.parar()
  })
})

describe('regras do teclado que se leem no código', () => {
  const ler = f => readFileSync(join(import.meta.dirname, '..', 'src', 'interface', f), 'utf8')
  it('a casca vigia o teclado por este arquivo, e ninguém mais lê a área visível', () => {
    const casca = ler('index.jsx')
    expect(casca).toContain("import { useTeclado } from './teclado.js'")
    expect(casca).toMatch(/\n {2}useTeclado\(\)\n/)
    expect(casca).not.toContain('visualViewport')
  })
  it('o que fica preso no pé usa a medida daqui', () => {
    expect(ler('estilo/casca.css')).toMatch(/\.fo-p \{\s*position: fixed;[^}]*bottom: var\(--teclado, 0px\)/)
    expect(ler('estilo/janelas.css')).toContain('.p-perguntas .z-jan { position: fixed; inset: var(--topo-visivel, 0px) 0 var(--teclado, 0px);')
  })
})
