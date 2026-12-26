// A CASCA DAS JANELAS e o pé da tela (interface/janelas.jsx): o que o leitor de tela recebe, e o teclado, que não pode sair
// da janela nem ficar sem o Esc. O teclado roda numa página de mentira, com o Tab andando como no navegador.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fingirNavegador, textoDe } from './apoio.js'

let tela = { recado: null, velha: false }
vi.mock('react', async original => ({ ...await original(), useLayoutEffect() {} }))
vi.mock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => tela }))

let M, Tela
beforeAll(async () => {
  fingirNavegador(vi)
  M = await import('../src/interface/janelas.jsx')
  Tela = (await import('../src/interface/tela.js')).Tela
})
const FONE = { estreita: true }
const html = (no, t = {}) => renderToStaticMarkup(React.createElement(Tela.Provider, { value: t }, no))
const h = React.createElement

/* ------------------------------------------------ a página de mentira */
let doc
let ordem = 0
/** `classe`, `filhos` e o que a casca pergunta a um elemento. `foco`: entra no Tab; `foco: -1` só por programa (como `tabindex=-1`). */
class No {
  constructor(tag, { classe = '', foco, some = false, desligado = false, alto = 0, cabe = 0 } = {}, ...filhos) {
    Object.assign(this, { tagName: tag, classe, foco, some, desligado, scrollHeight: alto, clientHeight: cabe, scrollTop: 0, filhos, pai: null })
    filhos.forEach(f => { f.pai = this })
  }
  get tabIndex() { return this.foco === -1 ? -1 : 0 }
  get todos() { return this.filhos.flatMap(f => [f, ...f.todos]) }
  contains(k) { return k === this || this.todos.includes(k) }
  closest(sel) { return this.classe === sel.slice(1) ? this : this.pai && this.pai.closest(sel) }
  querySelectorAll(sel) { return sel === '*' ? this.todos : this.todos.filter(k => k.foco !== undefined && !k.desligado) }
  getClientRects() { return this.some ? [] : [{}] }
  compareDocumentPosition(k) { return k === this ? 0 : k.lugar > this.lugar ? 4 : 2 }
  numerar() { this.lugar = ++ordem; this.filhos.forEach(f => f.numerar()) }
  scrollBy(_, y) { this.scrollTop = Math.max(0, Math.min(this.scrollHeight - this.clientHeight, this.scrollTop + y)) }
  focus() { if (this.desligado) return; doc.activeElement = this; doc.partida = this; doc.dizer('focusin', { target: this }) }
}
function pagina(...filhos) {
  const body = new No('BODY', {}, ...filhos)
  const ouvintes = {}
  doc = {
    body, activeElement: body, partida: null,
    addEventListener: (n, f) => { (ouvintes[n] = ouvintes[n] || []).push(f) },
    removeEventListener: (n, f) => { ouvintes[n] = (ouvintes[n] || []).filter(x => x !== f) },
    dizer: (n, ev) => (ouvintes[n] || []).forEach(f => f(ev)),
    querySelectorAll: () => body.todos.filter(k => k.tagName === 'BUTTON' && k.closest('.z-recado')),
  }
  body.numerar()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('getComputedStyle', k => ({ overflowY: k.scrollHeight ? 'auto' : 'visible' }))
}
/** Uma tecla. O Tab que ninguém segurou anda como no navegador: pela página inteira, a partir de onde o foco está ou sumiu. */
function apertar(key, { shiftKey = false, tratada = false } = {}) {
  const ev = { key, shiftKey, defaultPrevented: tratada, preventDefault() { this.defaultPrevented = true } }
  doc.dizer('keydown', ev)
  if (key !== 'Tab' || ev.defaultPrevented) return
  const f = doc.body.todos.filter(k => k.foco !== undefined && k.foco !== -1 && !k.desligado && !k.some)
  const de = (doc.activeElement === doc.body ? doc.partida : doc.activeElement) || { lugar: 0 }
  const alvo = shiftKey ? f.filter(k => k.lugar < de.lugar).pop() : f.find(k => k.lugar > de.lugar)
  if (alvo) alvo.focus()
}
/** O foco cai na página: o botão se desligou (Salvando…) ou saiu da tela. */
const perderFoco = () => { doc.activeElement = doc.body }

describe('o teclado preso na janela', () => {
  let atras, x, campo, aba, curva, salvar, desfazer, corpo, jan, depois, fechar, soltar
  const montar = (mais = {}) => {
    atras = new No('BUTTON', { foco: 0 })
    x = new No('BUTTON', { foco: 0 })
    campo = new No('INPUT', { foco: 0 })
    aba = new No('BUTTON', { foco: -1 })                       // as outras opções de um seletor: chega-se a elas pelas setas
    curva = new No('svg', { foco: 0 })                         // gráfico: não tem offsetParent, e o Tab para nele
    salvar = new No('BUTTON', { foco: 0 })
    corpo = new No('DIV', { classe: 'z-jan-c', alto: 800, cabe: 300, ...mais.corpo }, ...(mais.dentro || [campo, curva, salvar, aba]))
    jan = new No('DIV', { classe: 'z-jan-j' }, x, corpo)
    desfazer = new No('BUTTON', { foco: 0 })
    depois = new No('BUTTON', { foco: 0 })
    pagina(atras, jan, ...(mais.recado ? [new No('DIV', { classe: 'z-recado' }, desfazer)] : []), depois)
    fechar = vi.fn()
    soltar = M.prenderTeclado(jan, corpo, { presa: !!mais.presa, fechar })
    jan.focus()
  }
  beforeEach(() => montar())
  afterEach(() => fingirNavegador(vi))

  it('o Esc fecha de qualquer ponto, também com o foco perdido depois de uma recusa ou de apagar um item', () => {
    for (const onde of [jan, x, curva, salvar]) { onde.focus(); apertar('Escape') }
    expect(fechar).toHaveBeenCalledTimes(4)
    salvar.focus()
    perderFoco()
    apertar('Escape')
    expect(fechar).toHaveBeenCalledTimes(5)
  })
  it('num campo, o primeiro Esc só larga o campo', () => {
    campo.focus()
    apertar('Escape')
    expect(fechar).not.toHaveBeenCalled()
    expect(doc.activeElement).toBe(jan)
    apertar('Escape')
    expect(fechar).toHaveBeenCalledTimes(1)
  })
  it('o Esc de uma camada de dentro (lista aberta, pergunta) não fecha a janela', () => {
    apertar('Escape', { tratada: true })
    expect(fechar).not.toHaveBeenCalled()
  })
  it('a janela presa não fecha com Esc de lugar nenhum', () => {
    montar({ presa: true })
    for (const onde of [jan, x, salvar]) { onde.focus(); apertar('Escape') }
    perderFoco()
    apertar('Escape')
    expect(fechar).not.toHaveBeenCalled()
  })

  const passos = (n, op) => Array.from({ length: n }, () => { apertar('Tab', op); return doc.activeElement })
  it('o Tab dá a volta, para no gráfico, pula o que só as setas alcançam e nunca chega ao que está atrás', () => {
    expect(passos(5)).toEqual([x, campo, curva, salvar, x])
    jan.focus()
    expect(passos(5, { shiftKey: true })).toEqual([salvar, curva, campo, x, salvar])
  })
  it('sem nada para parar além do X, o Tab fica nele', () => {
    montar({ dentro: [] })
    expect(passos(3)).toEqual([x, x, x])
    expect(passos(3, { shiftKey: true })).toEqual([x, x, x])
  })
  it('com o foco perdido, o Tab segue dali; se cair fora da janela, volta para ela', () => {
    campo.focus(); perderFoco()
    expect(passos(1)).toEqual([curva])
    salvar.focus(); perderFoco()
    expect(passos(1)).toEqual([x])
    x.focus(); perderFoco()
    expect(passos(1, { shiftKey: true })).toEqual([x])
    atras.focus()
    expect(doc.activeElement).toBe(x)
  })
  it('o Desfazer do recado entra na volta: ele é visto por cima da janela', () => {
    montar({ recado: true })
    salvar.focus()
    expect(passos(2)).toEqual([desfazer, x])
    expect(passos(2, { shiftKey: true })).toEqual([desfazer, salvar])
    desfazer.focus()
    apertar('Escape')
    expect(fechar).toHaveBeenCalledTimes(1)
  })

  it('as setas rolam o texto com o foco no X, na janela ou em lugar nenhum', () => {
    for (const onde of [jan, x]) {
      onde.focus()
      apertar('ArrowDown'); expect(corpo.scrollTop).toBeGreaterThan(0)
      apertar('End'); expect(corpo.scrollTop).toBe(500)
      apertar('PageUp'); expect(corpo.scrollTop).toBeLessThan(500)
      apertar('Home'); expect(corpo.scrollTop).toBe(0)
    }
    perderFoco()
    apertar('PageDown'); expect(corpo.scrollTop).toBeGreaterThan(200)
  })
  it('dentro do texto quem rola é o navegador, e num campo as setas são do campo', () => {
    for (const onde of [campo, salvar]) { onde.focus(); apertar('End') }
    expect(corpo.scrollTop).toBe(0)
  })
  it('na conversa e no formulário de agente quem rola é a parte do meio', () => {
    const meio = new No('DIV', { alto: 900, cabe: 200 })
    const escrever = new No('TEXTAREA', { foco: 0 })
    montar({ corpo: { alto: 0, cabe: 0 }, dentro: [meio, escrever] })
    escrever.focus()
    apertar('End')
    expect(meio.scrollTop).toBe(0)
    x.focus()
    apertar('End')
    expect(meio.scrollTop).toBe(700)
  })
  it('fechada, a janela solta o teclado', () => {
    soltar()
    apertar('Escape')
    atras.focus()
    expect(fechar).not.toHaveBeenCalled()
    expect(doc.activeElement).toBe(atras)
  })
})

describe('para onde o foco volta quando a janela fecha', () => {
  /** Um elemento dentro de `pai`; `closest('section')` sobe até a primeira seção. */
  const el = (pai, mais = {}) => ({ isConnected: true, parentElement: pai, closest() { return this.secao ? this : pai && pai.closest() }, querySelector: () => null, ...mais })
  it('para quem a abriu; se ele sumiu com o que foi apagado, para o primeiro botão da seção que ficou', () => {
    const outra = el(null)
    const fora = el(null, { secao: true, querySelector: () => outra })
    const dentro = el(fora, { secao: true })
    const abriu = el(el(dentro))
    const lista = M.comAsSecoes(abriu)
    const { body } = document
    expect(lista).toEqual([abriu, dentro, fora])
    expect(M.volta(lista, body)).toBe(abriu)
    abriu.isConnected = dentro.isConnected = false
    expect(M.volta(lista, body)).toBe(outra)
    fora.isConnected = false
    expect(M.volta(lista, body)).toBe(null)
    expect(M.volta([], body)).toBe(null)
  })
  it('a seção que ficou sem botão nenhum segura o lugar no título dela, fora da ordem do Tab', () => {
    const titulo = {}
    const secao = el(null, { secao: true, querySelector: sel => (sel.startsWith('h1') ? titulo : null) })
    const abriu = el(secao, { isConnected: false })
    expect(M.volta(M.comAsSecoes(abriu), document.body)).toBe(titulo)
    expect(titulo.tabIndex).toBe(-1)
  })
  it('o Esc dado no recado também devolve; a tela que a janela abriu fica com o foco que pôs no título', () => {
    const abriu = el(null)
    expect(M.volta([abriu], { closest: sel => sel === '.z-recado' })).toBe(abriu)
    expect(M.volta([abriu], { closest: () => null })).toBe(null)
  })
})

describe('o que o leitor de tela recebe', () => {
  const janela = mais => html(h(M.Janela, { titulo: 'Água', chave: 1, fechar() {}, ...mais }, h('p', null, 'corpo')))
  it('a janela é um diálogo modal com nome, e o X diz o que faz', () => {
    expect(janela()).toMatch(/<div class="z-jan-j" role="dialog" aria-modal="true" aria-label="Água" tabindex="-1">/)
    expect(janela()).toMatch(/<h2>Água<\/h2><button type="button" class="z-fechar" aria-label="Fechar">/)
    expect(janela({ presa: true })).toContain('aria-label="Fechar"')       // presa: o X continua sendo a saída
  })
  const fonte = readFileSync(new URL('../src/interface/janelas.jsx', import.meta.url), 'utf8')
  it('o fundo fecha; o de uma janela presa, não, seja presa pelo desenho dela ou por quem a abriu', () => {
    expect(M.fundoFecha(false, 9000, 3000)).toBe(true)
    expect(M.fundoFecha(true, 9000, 3000)).toBe(false)
    expect(fonte).toContain('className="z-jan-f" onClick={ev => { if (fundoFecha(presa, ev.timeStamp, abriuCom.current)) fechar() }}')
    expect(fonte).toContain('presa={x.presa || j.presa}')
  })
  it('o segundo clique de quem clicou duas vezes para abrir não fecha o que abriu', () => {
    expect(M.fundoFecha(false, 3180, 3000)).toBe(false)
    expect(M.fundoFecha(false, 3500, 3000)).toBe(false)
    expect(M.fundoFecha(false, 3600, 3000)).toBe(true)
  })
  const recado = (r, mais = {}, t = {}) => { tela = { recado: r && { n: 1, erro: false, desfazer: null, ...r }, velha: false, ...mais }; return html(h(M.Recado), t) }
  it('o recado é anunciado: a caixa que fala existe antes dele', () => {
    expect(recado(null)).toContain('<div class="z-recado" role="status" aria-live="polite"></div>')
    expect(recado({ texto: 'Peso registrado.' })).toMatch(/role="status" aria-live="polite"><div class=""><span>Peso registrado\.<\/span>/)
  })
  it('traz Desfazer quando há volta, só então, e sempre como dispensar', () => {
    expect(textoDe(recado({ texto: 'Água: +250 ml.', desfazer() {} }))).toBe('Água: +250 ml. Desfazer')
    expect(textoDe(recado({ texto: 'Desfeito.' }))).toBe('Desfeito.')
    expect(recado({ texto: 'O disco está cheio.', erro: true })).toMatch(/class="erro".*aria-label="Fechar aviso"/)
  })
  const comFaixa = [{ texto: 'Peso registrado.' }, { velha: true }]
  it('no telefone a faixa de versão nova divide a pilha com o recado; no computador fica no alto, sozinha', () => {
    expect(textoDe(recado(...comFaixa, FONE))).toBe('Peso registrado. O Zay Health foi atualizado. Recarregue para usar a versão nova. Recarregar')
    expect(html(h(M.VersaoVelha), FONE)).toBe('')
    expect(textoDe(recado(...comFaixa))).toBe('Peso registrado.')
    expect(textoDe(html(h(M.VersaoVelha)))).toContain('Recarregar')
    tela = { ...tela, velha: false }
    expect(html(h(M.VersaoVelha)) + recado(null, {}, FONE)).not.toContain('Recarregar')
  })
})

describe('o pé da tela não tapa o que se usa', () => {
  const css = readFileSync(new URL('../src/interface/estilo/janelas.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  it('fica acima da barra de perguntar; com janela aberta sobe para o título dela, longe dos botões, e a faixa espera', () => {
    expect(css).toContain('.p-perguntas.estreita .z-pe { bottom: calc(84px + max(12px, var(--sab)) + var(--teclado, 0px)); }')
    expect(css).toMatch(/html\.zh-janela-aberta \.p-perguntas\.estreita \.z-pe \{[^}]*top: var\(--topo-visivel, 0px\);[^}]*bottom: calc\(anchor\(--janela top\) - \d+px\);/)
    expect(css).toContain('html.zh-janela-aberta .p-perguntas .z-velha { display: none; }')
  })
  it('o botão da faixa não encolhe: o texto dele não vaza', () => {
    expect(css).toMatch(/\.z-velha button \{\s*flex: none;/)
  })
})
