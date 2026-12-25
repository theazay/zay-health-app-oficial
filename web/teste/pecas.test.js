// PEÇAS DE CONTROLE (interface/controles.jsx e campo-data.jsx): o que toda tela usa. Se uma trava daqui some, some em todas:
// a pergunta antes do que não tem volta, o rótulo e o erro ligados ao campo, a hora que se conserta sem virar outra; e o gráfico
// (graficos/base.jsx), que com o dedo nunca troca o dia sem a pessoa ter lido o que tocou.
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

let C, G, T, CampoData, e
let clicarNaPagina                                               // o que controles.jsx ouve no documento, para saber quando foi o último clique
let dia = '2026-12-20'                                           // o que a loja diz que está aberto
const h = React.createElement
beforeAll(async () => {
  fingirNavegador(vi)
  document.addEventListener = (n, f) => { if (n === 'click') clicarNaPagina = f }
  vi.doMock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => e, estado: () => ({ dia }) }))
  C = await import('../src/interface/controles.jsx')
  G = await import('../src/interface/graficos/base.jsx')
  T = await import('../src/interface/toque.js')
  CampoData = (await import('../src/interface/campo-data.jsx')).CampoData
})
const html = x => renderToStaticMarkup(x)
const atributo = (texto, nome) => (new RegExp(`${nome}="([^"]*)"`).exec(texto) || [])[1]

/** Um componente (ou um hook) vivo e sem navegador: guarda estado e refs, e roda cada efeito uma vez. `ver()` devolve o que ele dá agora. */
function vivo(Peca, ...props) {
  const quem = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.ReactCurrentDispatcher
  const gavetas = []
  const sair = []
  const ver = () => {
    let k = 0
    const guardar = inicio => { const i = k++; if (!(i in gavetas)) gavetas[i] = inicio(); return i }
    const antes = quem.current
    quem.current = {
      useState: inicio => { const i = guardar(() => (typeof inicio === 'function' ? inicio() : inicio)); return [gavetas[i], v => { gavetas[i] = v }] },
      useRef: inicio => gavetas[guardar(() => ({ current: inicio }))],
      useId: () => gavetas[guardar(() => `:${k}:`)],
      useCallback: f => f,
      useLayoutEffect() {},
      useEffect: fazer => { guardar(() => { sair.push(fazer()); return true }) },
    }
    try { return Peca(...props) } finally { quem.current = antes }
  }
  return Object.assign(ver, { sair: () => sair.forEach(f => f && f()) })
}
/** O primeiro elemento desta etiqueta num desenho. */
const achar = (x, tipo) => (!x || typeof x !== 'object' ? null : x.type === tipo ? x : React.Children.toArray(x.props.children).reduce((a, f) => a || achar(f, tipo), null))

describe('Confirmar: o que não tem volta pergunta antes', () => {
  afterEach(() => fingirNavegador(vi))
  const montar = onSim => vivo(C.Confirmar, { pergunta: 'Apagar a chave?', sim: 'Apagar', onSim, children: abrir => h(C.B, { onClick: abrir }, 'Apagar a chave') })
  /** A pergunta aberta por dentro: o grupo, e os botões dele. Sai da tela em seguida: a que ficasse receberia o Esc dos outros testes. */
  const aberta = x => { const p = vivo(x.type, x.props); const grupo = p(); p.sair(); return grupo }
  const botoes = x => React.Children.toArray(aberta(x).props.children).filter(f => f.type === C.B)
  /** Um clique no instante `ms`. `detail`: 1 do mouse e do dedo, 0 do teclado. */
  const clicou = (ms, detail = 1) => ({ timeStamp: ms, detail })
  const tecla = (key, mais) => ({ key, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, stopPropagation: vi.fn(), ...mais })

  it('o primeiro toque só abre a pergunta; quem faz é o segundo, uma vez', () => {
    const onSim = vi.fn()
    const ver = montar(onSim)
    expect(textoDe(html(ver()))).toBe('Apagar a chave')
    ver().props.onClick()
    expect(onSim).not.toHaveBeenCalled()
    expect(textoDe(html(ver()))).toBe('Apagar a chave? Apagar Cancelar')
    botoes(ver())[0].props.onClick(clicou(2000))
    expect(onSim).toHaveBeenCalledTimes(1)
    expect(textoDe(html(ver()))).toBe('Apagar a chave')
  })
  it('o segundo toque do mesmo gesto que abriu a pergunta não responde a ela; o do teclado, depois de soltar a tecla, vale', () => {
    const onSim = vi.fn()
    const ver = montar(onSim)
    clicarNaPagina(clicou(7000))
    ver().props.onClick()
    for (const ms of [7090, 7300, 7500]) botoes(ver())[0].props.onClick(clicou(ms))
    expect([onSim.mock.calls.length, ver().props.sim]).toEqual([0, 'Apagar'])          // a pergunta continua aberta
    botoes(ver())[0].props.onClick(clicou(7600))
    expect(onSim).toHaveBeenCalledTimes(1)
    ver().props.onClick()
    botoes(ver())[0].props.onClick(clicou(7090, 0))
    expect(onSim).toHaveBeenCalledTimes(2)
    clicarNaPagina(clicou(0))
  })
  it('Cancelar desiste sem fazer nada', () => {
    const onSim = vi.fn()
    const ver = montar(onSim)
    ver().props.onClick()
    botoes(ver())[1].props.onClick()
    expect(ver().type).toBe(C.B)
    expect(onSim).not.toHaveBeenCalled()
  })
  /** Uma página em que se aperta uma tecla. `por`: a janela aberta por cima e onde está o foco. `perguntar(nome)` abre uma pergunta. */
  function paginaComTeclado() {
    const ouvintes = []
    const doc = { querySelector: () => doc.jan, jan: null, activeElement: 'página', addEventListener: (n, f, antes) => { if (n === 'keydown' && antes) ouvintes.push(f) },
      removeEventListener: (_, f) => { ouvintes.splice(ouvintes.indexOf(f), 1) } }
    vi.stubGlobal('document', doc)
    const apertar = (key, mais) => { const ev = tecla(key, mais); [...ouvintes].forEach(f => f(ev)); return ev }
    const perguntar = (nome, largar) => {
      const p = vivo(montarAberta().type, { texto: nome, sim: 'Apagar', fazer: vi.fn(), largar })
      p().ref.current = { contains: k => k === nome }
      return p
    }
    return { doc, ouvintes, apertar, perguntar }
  }
  it('Esc desiste só da pergunta, esteja o foco onde estiver; com uma janela aberta por cima, o Esc é da janela', () => {
    const { doc, ouvintes, apertar, perguntar } = paginaComTeclado()
    const largar = vi.fn()
    const pergunta = perguntar('Apagar?', largar)
    expect(apertar('a').stopPropagation).not.toHaveBeenCalled()
    doc.jan = { contains: () => false }
    expect(apertar('Escape').defaultPrevented).toBe(false)                    // a pergunta ficou atrás da janela
    doc.jan = { contains: () => true }
    apertar('Escape', { defaultPrevented: true })                            // uma lista aberta por cima dela já respondeu
    expect(largar).not.toHaveBeenCalled()
    for (doc.jan of [doc.jan, null]) expect(apertar('Escape').stopPropagation).toHaveBeenCalled()
    expect(largar).toHaveBeenCalledTimes(2)
    pergunta.sair()
    expect(ouvintes).toEqual([])
  })
  it('com duas perguntas abertas, o Esc desiste da que tem o foco; sem foco em nenhuma, da mais nova', () => {
    const { doc, apertar, perguntar } = paginaComTeclado()
    const foram = []
    const abrir = nome => { const p = perguntar(nome, () => { foram.push(nome); p.sair() }) }
    const foco = onde => { doc.activeElement = onde; apertar('Escape'); return foram.splice(0) }
    abrir('um'); abrir('dois')
    expect(foco('dois')).toEqual(['dois'])
    abrir('dois')
    expect(foco('um')).toEqual(['um'])
    abrir('um')
    expect([foco('página'), foco('página'), foco('página')]).toEqual([['um'], ['dois'], []])
  })
  function montarAberta() { const ver = montar(() => {}); ver().props.onClick(); return ver() }
  it('o Enter que continua preso não responde à pergunta que ele abriu, nem a abre de novo depois da resposta', () => {
    const presa = onKeyDown => { const ev = tecla('Enter', { repeat: true }); onKeyDown(ev); return ev.defaultPrevented }
    const solta = onKeyDown => { const ev = tecla('Enter', { repeat: false }); onKeyDown(ev); return ev.defaultPrevented }
    const ver = montar(() => {})
    for (const onKeyDown of [ver().props.onKeyDown, aberta(montarAberta()).props.onKeyDown]) expect([presa(onKeyDown), solta(onKeyDown)]).toEqual([true, false])
  })
  it('a pergunta recebe o foco, e ao fechar ele volta ao botão que a abriu; antes disso ninguém rouba o foco', () => {
    const ver = montar(() => {})
    expect(ver().props.autoFocus).toBe(false)
    ver().props.onClick()
    expect(botoes(ver())[0].props.autoFocus).toBe(true)
    botoes(ver())[1].props.onClick()
    expect(ver().props.autoFocus).toBe(true)
  })
})

describe('Campo: rótulo, dica e erro ligados ao que se preenche', () => {
  it('um controle: o rótulo aponta para ele, e o erro é dele', () => {
    const t = html(h(C.Campo, { rotulo: 'Peso', erro: 'Digite o peso.' }, (id, a) => h(C.Texto, { id, ...a, valor: '', onChange() {} })))
    const id = atributo(t, 'for')
    expect(t).toContain('<label')
    expect(t).toMatch(new RegExp(`<input[^>]*id="${id}"`))
    expect(t).toMatch(/<input[^>]*aria-invalid="true"/)
    expect(atributo(t, 'aria-describedby')).toBe(atributo(/<small[^>]*>/.exec(t)[0], 'id'))
    expect(t).toMatch(/<small[^>]*role="alert"[^>]*>Digite o peso\.<\/small>/)
    expect(t).not.toContain('role="group"')
  })
  it('a lista que abre também recebe o id e o erro', () => {
    const t = html(h(C.Campo, { rotulo: 'Só se', erro: 'Escolha outra condição.' }, (id, a) => h(C.Escolha, { id, ...a, rotulo: 'Só se', opcoes: [{ id: '', nome: 'Sempre' }], valor: '', onChange() {} })))
    const botao = /<button[^>]*>/.exec(t)[0]
    expect(atributo(botao, 'id')).toBe(atributo(t, 'for'))
    expect(atributo(botao, 'aria-describedby')).toBe(atributo(/<small[^>]*>/.exec(t)[0], 'id'))
    expect(botao).toContain('aria-invalid="true"')
  })
  it('sem erro nem dica, o controle não aponta para um texto que não existe', () => {
    const t = html(h(C.Campo, { rotulo: 'Peso' }, (id, a) => h(C.Texto, { id, ...a, valor: '', onChange() {} })))
    expect(t).not.toMatch(/aria-describedby|aria-invalid|<small/)
  })
  it('vários controles: o grupo tem o nome e o erro, e nenhum rótulo aponta para o nada', () => {
    const t = html(h(C.Campo, { rotulo: 'O que ele pode olhar', erro: 'Escolha ao menos uma consulta.', className: 'x' }, h('button', null, 'Sono')))
    const grupo = /^<div[^>]*>/.exec(t)[0]
    expect(grupo).toContain('role="group"')
    expect(t).toContain(`<span id="${atributo(grupo, 'aria-labelledby')}" class="z-rot">O que ele pode olhar</span>`)
    expect(t).toMatch(new RegExp(`<small id="${atributo(grupo, 'aria-describedby')}" role="alert">Escolha`))
    expect(t).not.toContain('<label')
  })
})

describe('a hora que se digita', () => {
  /** Cada passo é o que o campo mostra depois de uma tecla; devolve o que ficou nele. */
  const digitar = (antes, ...passos) => passos.reduce((valor, t) => C.mascaraHora(t, valor), antes)
  it('do começo: os dois-pontos entram sozinhos, e a hora de um algarismo ganha o zero', () => {
    expect(digitar('', '1', '12', '123', '12:30')).toBe('12:30')
    expect(digitar('', '9', '93', '9:30')).toBe('9:30')          // o zero entra ao sair do campo: falta saber se vem mais um número
    expect(digitar('', '9', '9:', '9:3', '9:30')).toBe('9:30')
    expect(digitar('', '0', '09', '093', '09:30')).toBe('09:30')
    expect(digitar('', '2', '23', '235', '23:59')).toBe('23:59')
    expect(C.mascaraHora('9:30')).toBe('09:30')                  // colado de uma vez
  })
  it('nunca inventa hora: a que está inteira e não vale fica como foi escrita', () => {
    /** Tecla por tecla, como no campo, que não aceita mais de cinco letras. */
    const teclar = texto => [...texto].reduce((v, c) => (v.length < 5 ? C.mascaraHora(v + c, v) : v), '')
    expect(['24:00', '2400', '240', '2530', '30:15', '3015', '99:99', '9:75', '930'].map(teclar))
      .toEqual(['24:00', '24:00', '24:0', '25:30', '30:15', '30:15', '99:99', '9:75', '9:30'])                 // 240 não é 2h40
    for (const v of ['24:00', '2400', '2530', '3015']) expect(C.horaValida(C.mascaraHora(v)), v).toBe(false)      // coladas de uma vez
    expect(C.mascaraHora('93:0', '93:01')).toBe('09:30')         // apagou o número a mais
    const erro = v => /role="alert"[^>]*>([^<]*)/.exec(html(h(C.CampoHora, { valor: v, onChange() {} })))
    for (const v of ['24', '24:0', '24:00', '93:01', '09:75']) expect(erro(v)[1], v).toBe('Use o formato 13:30.')
    for (const v of ['', '2', '23', '9:3', '9:30', '09:3', ':30', '23:59']) expect(erro(v), v).toBe(null)
  })
  it('trocar só a hora não mexe nos minutos, nem no meio do caminho', () => {
    expect(digitar('16:00', '1:00')).toBe('1:00')
    expect(digitar('16:00', '1:00', '12:00')).toBe('12:00')      // selecionou o 16 e escreveu 12
    expect(digitar('15:20', '1:20', '18:20')).toBe('18:20')      // apagou o 5 e escreveu 8
    expect(digitar('16:00', '1:00', ':00', '1:00', '12:00')).toBe('12:00')   // apagou os dois e escreveu 12
    expect(digitar('15:20', '25:20')).toBe('25:20')              // no meio de virar 23: não vale, e a tela diz; antes virava 02:52 calada
  })
  it('trocar só os minutos não mexe na hora, e apagar tudo esvazia', () => {
    expect(digitar('16:00', '16:', '16:3', '16:30')).toBe('16:30')
    expect(digitar('12:30', '12:3', '12:', '12', '1', '')).toBe('')
    expect(C.mascaraHora(':')).toBe('')
  })
  it('sair do campo completa o zero que faltou, e só ele', () => {
    const sair = valor => { const f = vi.fn(); vivo(C.CampoHora, { valor, onChange: f })().props.children('i', {}).props.onBlur(); return f.mock.calls }
    expect(sair('9:30')).toEqual([['09:30']])
    for (const v of ['09:30', '1', ':00', '']) expect(sair(v), v).toEqual([])
  })
})

describe('Ctrl+Z num campo que o app ajeita enquanto se escreve', () => {
  /** Aperta Z e diz se o navegador ficou de fora. */
  const z = (campo, mais) => { const ev = { key: 'z', preventDefault: vi.fn(), ...mais }; campo().onKeyDown(ev); return ev.preventDefault.mock.calls.length === 1 }
  it('na data, volta ao que estava escrito quando o campo recebeu o foco, e dali se continua a escrever', () => {
    const aoMudar = vi.fn()
    const ver = vivo(CampoData, { rotulo: 'Dia', valor: '2026-12-20', max: '2026-12-22', aoMudar })
    const campo = () => achar(ver(), 'input').props
    const escrever = value => campo().onChange({ target: { value, selectionStart: value.length } })
    vi.stubGlobal('document', { activeElement: { closest: () => null } })
    campo().onFocus()
    escrever('19/12/2026')
    for (const mais of [{ ctrlKey: true }, { ctrlKey: true }, { metaKey: true }, { ctrlKey: true, key: 'Z' }]) {
      expect(z(campo, mais)).toBe(true)
      expect([campo().value, aoMudar.mock.lastCall]).toEqual(['20/12/2026', ['2026-12-20']])
    }
    escrever('20/12/202')
    escrever('20/12/2025')
    expect(aoMudar).toHaveBeenLastCalledWith('2025-12-20')
    campo().onFocus()                                             // saiu e voltou: é daqui que o próximo desfaz
    escrever('')
    z(campo, { ctrlKey: true })
    expect(campo().value).toBe('20/12/2025')
    fingirNavegador(vi)
  })
  it('na hora também; e a letra z, ou o refazer, não são desfazer', () => {
    let valor = '15:20'
    const ver = vivo(() => C.CampoHora({ valor, onChange: v => { valor = v } }))
    const campo = () => ver().props.children('i', {}).props
    campo().onFocus()
    campo().onChange('12:30')
    expect([z(campo, {}), z(campo, { ctrlKey: true, shiftKey: true }), valor]).toEqual([false, false, '12:30'])
    expect([z(campo, { ctrlKey: true }), valor]).toEqual([true, '15:20'])
  })
})

describe('os campos que se preenchem', () => {
  it('o nome falado de uma aba separa o nome do número', () => {
    const t = html(h(C.Seg, { rotulo: 'Avisos', valor: 'a', onChange() {}, opcoes: [{ id: 'a', nome: 'Todos', nota: 67 }, { id: 'b', nome: 'ECG', nota: 0 }, { id: 'c', nome: 'Som', nota: null }] }))
    expect([...t.matchAll(/<button[^>]*>/g)].map(m => atributo(m[0], 'aria-label'))).toEqual(['Todos, 67', 'ECG, 0', undefined])
  })
  it('a chave que está gravando só se diz desligada, para não largar o foco, e o Enter preso não a liga e desliga sem parar', () => {
    const mudou = vi.fn()
    const chave = disabled => C.Chave({ rotulo: 'Usar IA', ligado: false, onChange: mudou, disabled }).props
    expect(html(h(C.Chave, { rotulo: 'Usar IA', onChange: mudou, disabled: true }))).toMatch(/^<button(?=[^>]* aria-disabled="true")(?![^>]* disabled)/)
    expect(html(h(C.Chave, { rotulo: 'Usar IA', onChange: mudou, disabled: false }))).not.toContain('disabled')
    chave(true).onClick()
    expect(mudou).not.toHaveBeenCalled()
    chave(false).onClick()
    expect(mudou.mock.calls).toEqual([[true]])
    const presa = { key: 'Enter', repeat: true, preventDefault: vi.fn() }
    chave(false).onKeyDown(presa)
    expect(presa.preventDefault).toHaveBeenCalled()
  })
  it('a opção escolhida com o mouse ou com o dedo devolve o foco ao botão da lista; Home e End vão às pontas', () => {
    const mudou = vi.fn()
    const focou = vi.fn()
    const opcoes = ['a', 'b', 'c'].map(id => ({ id, nome: id.toUpperCase() }))
    const ver = vivo(C.Escolha, { rotulo: 'Só se', opcoes, valor: 'b', onChange: mudou })
    ver().ref.current = { querySelector: s => (s === 'button' ? { focus: focou } : null) }
    const linhas = () => { const ul = achar(ver(), 'ul'); return ul && React.Children.toArray(ul.props.children) }
    const apertar = key => achar(ver(), 'button').props.onKeyDown({ key, preventDefault() {}, stopPropagation() {} })
    const marcada = () => linhas().findIndex(l => l.props.className === 'foco')
    apertar('Enter')
    expect(marcada()).toBe(1)
    apertar('End')
    expect(marcada()).toBe(2)
    apertar('Home')
    expect(marcada()).toBe(0)
    expect(focou).not.toHaveBeenCalled()
    linhas()[2].props.onClick()
    expect([linhas(), mudou.mock.calls, focou.mock.calls.length]).toEqual([null, [['c']], 1])
  })
  it('a data consertada ganha os zeros que faltam ao sair do campo e no Enter, e só então vira data', () => {
    const aoMudar = vi.fn()
    const ver = vivo(CampoData, { rotulo: 'Dia', valor: '2026-12-20', max: '2026-12-22', aoMudar })
    const campo = () => achar(ver(), 'input').props
    const escrever = t => campo().onChange({ target: { value: t, selectionStart: t.length } })
    escrever('1/12/2026')
    expect(aoMudar).toHaveBeenLastCalledWith('')                  // no meio do conserto não há data nenhuma
    escrever('19/12/2026')
    expect([campo().value, aoMudar.mock.lastCall]).toEqual(['19/12/2026', ['2026-12-19']])
    escrever('1/12/2026')
    campo().onKeyDown({ key: 'Tab' })
    expect(campo().value).toBe('1/12/2026')
    campo().onBlur()
    expect([campo().value, aoMudar.mock.lastCall]).toEqual(['01/12/2026', ['2026-12-01']])
    escrever('01/2/2026')
    campo().onKeyDown({ key: 'Enter' })
    expect([campo().value, aoMudar.mock.lastCall]).toEqual(['01/02/2026', ['2026-02-01']])
    const n = aoMudar.mock.calls.length
    campo().onBlur()
    expect(aoMudar).toHaveBeenCalledTimes(n)                      // inteira: sair do campo não grava de novo
  })
})

describe('a tecla que o campo de data não aceita', () => {
  const abrir = () => { const ver = vivo(CampoData, { rotulo: 'Dia', valor: '2026-12-20', max: '2026-12-22', aoMudar() {} }); return () => achar(ver(), 'input').props }
  const tecla = (campo, value, selectionStart) => { const c = { value, selectionStart, setSelectionRange: vi.fn() }; campo().onChange({ target: c }); return [c.value, c.setSelectionRange.mock.calls] }
  it('sai na hora e deixa o cursor onde a pessoa está; o navegador não corta o que se cola', () => {
    const campo = abrir()
    expect(campo().maxLength).toBe(undefined)
    expect(tecla(campo, '205/12/2026', 3)).toEqual(['20/12/2026', [[2, 2]]])
    expect(tecla(campo, '2/12/2026', 1)).toEqual(['2/12/2026', []])                 // aceita como veio: o cursor é do navegador
    expect(tecla(campo, ' 19/12/2026', 11)).toEqual(['19/12/2026', [[10, 10]]])
    expect(campo().value).toBe('19/12/2026')
  })
})

describe('o calendário do campo de data', () => {
  it('fica inteiro à vista também ao trocar de mês, contando com as seis semanas que um mês pode ter', () => {
    const fonte = readFileSync(new URL('../src/interface/campo-data.jsx', import.meta.url), 'utf8')
    expect(fonte).toMatch(/const faltam = semanas \? \(6 - semanas\) \*/)
    expect(fonte).toMatch(/molde\.current\.scrollIntoView\(\{ block: 'nearest' \}\)\n  \}, \[vendo, chave\]\)/)
  })
})

describe('o gráfico lido com o dedo', () => {
  const caixa = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) }
  /** Um toque inteiro no ponto `x` (de 0 a 100) do gráfico de agora. */
  const tocar = (ver, x) => {
    const liga = ver()[1]
    const ev = { clientX: x, clientY: 50, pointerType: 'touch' }
    liga.ref.current = caixa
    liga.onPointerDown(ev)
    liga.onPointerLeave(ev)
    ver()[1].onClick(ev)
  }
  afterEach(() => { dia = '2026-12-20'; T.fingirPonteiro('mouse') })
  const comDedo = () => { T.fingirPonteiro('touch'); const abrir = vi.fn(); return [vivo(G.usePonto, 11, 100, 0, 100, abrir), abrir] }

  it('o primeiro toque lê, o segundo no mesmo ponto abre', () => {
    const [ver, abrir] = comDedo()
    tocar(ver, 50)
    expect([ver()[0], abrir.mock.calls.length]).toEqual([5, 0])
    tocar(ver, 80)
    expect(abrir).not.toHaveBeenCalled()
    tocar(ver, 80)
    expect(abrir.mock.calls).toEqual([[8]])
  })
  it('depois de trocar de dia, o mesmo lugar é outra data: o primeiro toque volta a só ler, também se a pessoa voltou ao dia de antes', () => {
    const [ver, abrir] = comDedo()
    tocar(ver, 50)
    dia = '2026-12-19'
    tocar(ver, 50)
    expect(abrir).not.toHaveBeenCalled()
    ver()[1].onBlur()                                             // tocou nas setas do dia: foi e voltou
    tocar(ver, 50)
    expect([ver()[0], abrir.mock.calls.length]).toEqual([5, 0])
    tocar(ver, 50)
    expect(abrir).toHaveBeenCalledTimes(1)
  })
  it('na linha dos avisos vale o mesmo, e filtrar a lista não passa a leitura de um aviso para outro', () => {
    const [tocarNo, apagou] = (T.fingirPonteiro('touch'), vivo(G.useSegundoToque)())
    const abrir = vi.fn()
    expect([tocarNo('ecg-1', abrir), tocarNo('som-1', abrir), tocarNo('som-1', abrir)]).toEqual([false, false, true])
    tocarNo('som-1', abrir)
    apagou()
    tocarNo('som-1', abrir)
    expect(abrir).toHaveBeenCalledTimes(1)
  })
  it('com mouse, um clique abre na hora', () => {
    const abrir = vi.fn()
    T.fingirPonteiro('mouse')
    tocar(vivo(G.usePonto, 11, 100, 0, 100, abrir), 30)
    expect(abrir.mock.calls).toEqual([[3]])
  })
})

describe('o calendário de escolher o dia', () => {
  const mes = (valor, m) => html(h(C.Mes, { mes: m || valor.slice(0, 7), setMes() {}, valor, onDia() {} }))
  const dia = (t, n) => new RegExp(`<button[^>]*><span>${n}</span>`).exec(t)[0]
  const seguinte = t => /<button[^>]*aria-label="Mês seguinte"[^>]*>/.exec(t)[0]
  /** O dia do calendário (1 de janeiro) já tem passos, mas a última noite medida é a de 31 de dezembro. */
  const semNoiteHoje = () => fazerEstado({ ate: '2027-01-01', sono: (_d, _i, faltam) => (faltam ? { deitou: -45, horas: 7 } : null),
    mudar: (o, _d, _i, faltam) => { if (!faltam) { o.vfc = null; o.fcRepouso = null } }, hoje: '2026-12-31', dia: '2026-12-31', real: '2027-01-01' })
  it('o dia de hoje que já mandou medida se abre, é o marcado como hoje, e o mês dele se alcança', () => {
    e = semNoiteHoje()
    expect(seguinte(mes('2026-12-31'))).not.toContain('disabled')
    expect(seguinte(mes('2026-12-31', '2027-01'))).not.toContain(' disabled')      // só se diz desligada: desligada de verdade, largaria o foco
    const t = mes('2026-12-31', '2027-01')
    expect(dia(t, 1)).not.toContain('disabled')
    expect(atributo(dia(t, 1), 'class')).toMatch(/\bhoje\b/)
    expect(seguinte(t)).toContain('disabled')
    expect(atributo(dia(mes('2026-12-31'), 31), 'class')).not.toMatch(/\bhoje\b/)
  })
  it('sem nada do dia do calendário, hoje é o último dia com medida', () => {
    e = fazerEstado({ ate: '2026-12-20', real: '2026-12-22' })
    const t = mes('2026-12-20')
    expect(atributo(dia(t, 20), 'class')).toMatch(/\bhoje\b/)
    expect(dia(t, 22)).toContain('disabled')
    expect(seguinte(t)).toContain('disabled')
  })
})

describe('o resto das peças', () => {
  it('Bloco é um assunto da página: título de segundo nível, logo abaixo do h1 dela', () => {
    expect(html(h(C.Bloco, { titulo: 'Backup', texto: 'Sai sozinho.' }, 'x'))).toContain('<h2>Backup</h2>')
  })
  it('CampoData: o rótulo, a dica e o erro são do campo, e o calendário nasce fechado', () => {
    const t = html(h(CampoData, { rotulo: 'Dia', valor: '2026-12-20', max: '2026-12-22', aoMudar() {}, erro: 'Escolha o dia.' }))
    expect(t).toMatch(new RegExp(`<input[^>]*id="${atributo(t, 'for')}"[^>]*value="20/12/2026"`))
    expect(t).toMatch(new RegExp(`<small id="${atributo(t, 'aria-describedby')}" role="alert">Escolha o dia\\.`))
    expect(t).toMatch(/aria-label="Abrir o calendário: Dia" aria-expanded="false"/)
    expect(t).not.toContain('dt-pop')
  })
})
