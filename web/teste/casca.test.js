// A CASCA DA INTERFACE: endereços, o caminho de volta (o gesto do iPhone), e as onze respostas que não se derrubam.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import Barreira from '../src/interface/barreira.jsx'
import { criarCaminho } from '../src/interface/caminho.js'
import { ABAS, PERGUNTAS, enderecoDe, lerEndereco, rotaDe } from '../src/interface/rotas.js'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const tela = vi.hoisted(() => ({ e: null }))
vi.mock('react', async original => ({ ...await original(), useSyncExternalStore: (_, foto) => foto(), useLayoutEffect() {} }))
vi.mock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => tela.e }))

describe('endereços', () => {
  it('cada pergunta e cada assunto de Ajustes tem o seu, e ele volta para o mesmo lugar', () => {
    for (const [id, area] of PERGUNTAS) expect(lerEndereco(enderecoDe(id))).toEqual({ rota: id, tela: 'pergunta', q: id, area, aba: null })
    for (const { id } of ABAS) expect(lerEndereco(enderecoDe(id))).toMatchObject({ tela: 'ajustes', aba: id })
    expect(lerEndereco('#/perfil').tela).toBe('perfil')
    expect(lerEndereco('')).toMatchObject({ rota: '', tela: 'inicio', q: 'hoje' })
  })
  it('os endereços da interface de antes (favorito, aviso, recado de agente) levam ao lugar certo', () => {
    const antes = { central: '', sono: 'dormi', coracao: 'coracao', treinos: 'treinar', habitos: 'falta', alimentacao: 'comi', tendencias: 'mudou', idade: 'idade',
      perfil: 'perfil', sistema: 'iphone', receptor: 'iphone', iphone: 'iphone', conta: 'conta', seguranca: 'seguranca', avisos: 'avisos', aparencia: 'aparencia', ia: 'ia',
      administracao: 'administracao', sobre: 'sobre' }
    for (const [a, b] of Object.entries(antes)) expect(rotaDe(a), a).toBe(b)
  })
  it('o que vem depois da barra ou da interrogação não atrapalha; endereço desconhecido é o começo', () => {
    expect(rotaDe('#/conta?aviso=ja-ligada')).toBe('conta')
    expect(rotaDe('#/treinos/abc')).toBe('treinar')
    for (const x of ['#/nada', '#/constructor', '#/__proto__', undefined, null]) expect(rotaDe(x), String(x)).toBe('')
  })
})

/** Um navegador de mentira: pilha de entradas, volta assíncrona e os eventos que ele dispara. */
function navegador(hash = '#/') {
  const pilha = [{ hash, state: null }]
  let i = 0
  const ouvintes = { popstate: [], hashchange: [] }
  const janela = {
    location: { get hash() { return pilha[i].hash } },
    history: {
      get state() { return pilha[i].state },
      pushState(state, _, h) { pilha.splice(i + 1); pilha.push({ hash: h, state }); i += 1 },
      replaceState(state, _, h) { pilha[i] = { hash: h, state } },
      go(n) { setTimeout(() => { const j = i + n; if (j < 0) return; i = j; ouvintes.popstate.forEach(f => f()) }, 5) },
    },
    addEventListener: (nome, f) => ouvintes[nome].push(f),
    gesto() { this.history.go(-1) },
    get altura() { return i },
    get tamanho() { return pilha.length },
  }
  return janela
}

describe('o caminho de volta', () => {
  let j, mudancas, c
  beforeEach(() => { vi.useFakeTimers(); j = navegador(); mudancas = []; c = criarCaminho({ janela: j, aoMudar: (h, n) => mudancas.push([h, n]) }) })
  afterEach(() => vi.useRealTimers())
  const passar = () => vi.advanceTimersByTime(20)

  it('o gesto de voltar fecha a janela, não a tela', () => {
    c.ir('#/dormi', false)
    c.abriu()
    j.gesto(); passar()
    expect(mudancas.at(-1)).toEqual(['#/dormi', 0])
    expect(j.location.hash).toBe('#/dormi')
  })
  it('fechar pelo X consome a entrada da janela, sem avisar a tela de novo', () => {
    c.ir('#/dormi', false)
    c.abriu()
    const n = mudancas.length
    c.fechou(); passar()
    expect(mudancas.length).toBe(n)
    expect(j.altura).toBe(1)
    j.gesto(); passar()
    expect(mudancas.at(-1)[0]).toBe('#/')
  })
  it('voltar ao começo desfaz o caminho: nunca fica uma pilha de telas para o gesto percorrer', () => {
    c.ir('#/dormi', false); c.ir('#/coracao', false); c.ir('#/treinar', false)
    c.abriu()
    c.ir('#/', true); passar()
    expect(j.altura).toBe(0)
    expect(mudancas.at(-1)).toEqual(['#/', 0])
  })
  it('fechar uma janela e abrir outra em seguida não corta a que abriu', () => {
    c.ir('#/comi', false)
    c.abriu()
    const n = mudancas.length
    c.fechou()
    c.abriu()                                      // a volta ainda está no ar
    passar()
    expect(mudancas.length).toBe(n)
    expect(j.history.state.janelas).toBe(1)
  })
  it('ir para outra tela com janela aberta tira a janela do histórico', () => {
    c.ir('#/hoje', false)
    c.abriu(); c.abriu()
    c.ir('#/mudou', false); passar()
    expect(j.location.hash).toBe('#/mudou')
    j.gesto(); passar()
    expect(j.location.hash).toBe('#/hoje')
    expect(j.history.state.janelas).toBe(0)
  })
  it('quem chegou direto numa tela (favorito) ainda consegue voltar ao começo', () => {
    j = navegador('#/dormi'); mudancas = []
    c = criarCaminho({ janela: j, aoMudar: (h, n) => mudancas.push([h, n]) })
    c.ir('#/', true); passar()
    expect(j.location.hash).toBe('#/')
    expect(mudancas.at(-1)).toEqual(['#/', 0])
  })
  it('se o navegador não avisar da volta, a tela segue assim mesmo', () => {
    c.ir('#/dormi', false)
    j.history.go = () => {}
    c.ir('#/', true)
    vi.advanceTimersByTime(500)
    expect(mudancas.at(-1)).toEqual(['#/', 0])
    expect(c.parado()).toBe(true)
  })
})

describe('as onze respostas', () => {
  it('uma conta que quebra vira "Ainda não sei" só nela; as outras dez continuam', async () => {
    vi.stubGlobal('window', { location: { hash: '' }, addEventListener() {}, history: {} })
    vi.stubGlobal('document', { hidden: false, addEventListener() {}, documentElement: { classList: { contains: () => false } } })
    const { responder } = await import('../src/interface/respostas.js')
    const quais = Object.fromEntries(PERGUNTAS.map(([id]) => [id, () => ({ p: id, r: 'Sim', tom: 'bom', por: '', fatos: [null, ['a', 'b']] })]))
    quais.dormi = () => { throw new Error('dado torto') }
    const e = { dados: {}, noites: {}, dia: '2026-12-20', hoje: '2026-12-20', real: '2026-12-20', diario: {}, marcas: {}, perfil: {}, agoraMin: 0 }
    const R = responder(e, quais)
    expect(R.map(r => r.id)).toEqual(PERGUNTAS.map(p => p[0]))
    expect(R.filter(r => r.r === 'Sim').length).toBe(10)
    expect(R[2]).toMatchObject({ id: 'dormi', r: 'Ainda não sei', tom: 'sem' })
    expect(R[0].fatos).toEqual([['a', 'b']])
    vi.unstubAllGlobals()
  }, 30000)
})

describe('um pedaço que quebrou', () => {
  /** A barreira depois de desenhada: o que ela faz quando muda de `antes` para agora. */
  const depoisDe = (antes, agora) => {
    const b = new Barreira({ chave: agora.chave })
    b.state = { erro: agora.erro }
    b.setState = vi.fn()
    b.componentDidUpdate({ chave: antes.chave }, { erro: antes.erro })
    return b.setState.mock.calls.map(c => c[0])
  }
  const erro = new Error('dado torto')
  it('é tentado de novo no outro dia; o que está inteiro não é mexido', () => {
    expect(depoisDe({ chave: '19', erro }, { chave: '20', erro })).toEqual([{ erro: null }])
    expect(depoisDe({ chave: '19', erro: null }, { chave: '20', erro: null })).toEqual([])
  })
  it('no mesmo dia, ou se quebrou justo ao trocar de dia, fica o aviso: tentar de novo não acabaria nunca', () => {
    expect(depoisDe({ chave: '20', erro }, { chave: '20', erro })).toEqual([])
    expect(depoisDe({ chave: '19', erro: null }, { chave: '20', erro })).toEqual([])
  })
})

describe('a casca desenhada', () => {
  let Interface
  beforeAll(async () => { fingirNavegador(vi); Interface = (await import('../src/interface/index.jsx')).default }, 30000)
  afterAll(() => vi.unstubAllGlobals())
  const FONE = 390
  const desenhar = (largura, rota, mais = {}) => {
    window.innerWidth = largura
    tela.e = fazerEstado({ ...lerEndereco(enderecoDe(rota)), ...mais })
    return renderToString(React.createElement(Interface, { rota })).replace(/<!-- -->/g, '')
  }
  const conta = (html, re) => (html.match(re) || []).length

  it('toda tela tem uma região principal e um título, no computador e no telefone', () => {
    for (const largura of [1440, FONE]) {
      for (const rota of ['', ...PERGUNTAS.map(p => p[0]), 'perfil', 'conta']) {
        const html = desenhar(largura, rota)
        expect(conta(html, /<main[ >]|role="main"/g), `${largura} ${rota}: main`).toBe(1)
        expect(conta(html, /<h1[ >]/g), `${largura} ${rota}: h1`).toBe(1)
      }
    }
  })
  it('na lista do telefone cada linha diz de que tela é: é para ela que o foco volta', () => {
    const html = desenhar(FONE, '')
    expect([...html.matchAll(/data-linha="(\w+)"/g)].map(m => m[1])).toEqual([...PERGUNTAS.map(p => p[0]), 'perfil', 'iphone'])
  })
  it('o botão Hoje só aparece em dia que já passou: não no último com a noite, nem no de hoje, que ainda não tem a noite', () => {
    const semNoite = { mudar: (o, _, __, faltam) => { if (!faltam) { delete o.vfc; delete o.fcRepouso } }, hoje: '2026-12-19', real: '2026-12-20' }
    for (const largura of [1440, FONE]) {
      expect(desenhar(largura, 'dormi', { ...semNoite, dia: '2026-12-18' })).toContain('ir-hoje')
      expect(desenhar(largura, 'dormi', { ...semNoite, dia: '2026-12-19' })).not.toContain('ir-hoje')
      expect(desenhar(largura, 'dormi', { ...semNoite, dia: '2026-12-20' })).not.toContain('ir-hoje')
    }
  })
  it('quem abre no dia da última noite fica sabendo que hoje já tem outras medidas', () => {
    const html = desenhar(1440, '', { mudar: (o, _, __, faltam) => { if (!faltam) { delete o.vfc; delete o.fcRepouso } }, hoje: '2026-12-19', dia: '2026-12-19', real: '2026-12-20' })
    expect(html).toContain('A HRV e a FC em repouso mais recentes são de ontem. O dia de hoje já tem outras medidas: use a seta para vê-lo.')
    expect(textoDe(html)).not.toContain('ontem, o mais recente')
  })
  it('a seta do dia que não tem para onde ir só se diz desligada: desligada de verdade, largaria o foco na página', () => {
    for (const largura of [1440, FONE]) {
      const setas = [...desenhar(largura, 'dormi').matchAll(/<button[^>]*aria-label="(?:Dia anterior|Próximo dia)"[^>]*>/g)].map(m => m[0])
      expect(setas.length).toBe(2)
      for (const s of setas) expect(s).toMatch(/ aria-disabled="true"/)                // a ponte de mentira não tem dia nenhum
      for (const s of setas) expect(s).not.toMatch(/ disabled/)
    }
  })
  it('nas frases da casca, número e unidade não se separam na quebra de linha', () => {
    const solto = /\d (?:h|min|bpm|ms|kg|ml|L|km)(?![\wÀ-ú])/
    let juntos = 0
    for (const rota of ['', ...PERGUNTAS.map(p => p[0])]) {
      const html = desenhar(FONE, rota)
      const [faixa] = html.match(rota ? /<header class="faixa">.*?<\/header>/s : /<button[^>]*class="bl-h.*?<\/button>/s)
      const frases = [...faixa.matchAll(/<(p|dd|small)[^>]*>(.*?)<\/\1>/gs)].map(m => textoDe(m[2].replace(/\u00a0/g, '~')))
      for (const f of frases) expect(f, `${rota}: ${f}`).not.toMatch(solto)
      juntos += frases.filter(f => /\d~/.test(f)).length
    }
    expect(juntos).toBeGreaterThan(0)
  })
})

describe('regras da casca que se leem no código', () => {
  const ler = f => readFileSync(join(import.meta.dirname, '..', 'src', 'interface', f), 'utf8')
  it('trocar de tela leva o foco ao título também no computador, menos o de quem anda pela lista ao lado', () => {
    const fonte = ler('index.jsx')
    expect(fonte.match(/  useFocoNaTroca\(raiz, e\)/g)).toHaveLength(2)
    expect(fonte).toContain("raiz.current.querySelector('aside :focus')")
    // o "Hoje" que some ao ser apertado: na resposta o foco vai ao título; na lista, ao dia
    expect(fonte.match(/ = useFocoQueSumiu\(.*\)/g)).toEqual([" = useFocoQueSumiu(ref, 'h1', e.dia)", " = useFocoQueSumiu(lado, '.dn-d', e.dia)", " = useFocoQueSumiu(raiz, '.dn-d', dia)"])
  })
  it('trocar o dia não remonta nenhuma seção: o gráfico que abriu o dia continua com o foco', () => {
    expect(ler('index.jsx')).not.toMatch(/key=\{[^}]*\bdia\b/)
  })
  it('a chave que só se diz desligada (para não largar o foco) tem a cara da desligada', () => {
    expect(ler('estilo/controles.css')).toMatch(/\.z-chave:is\(:disabled, \[aria-disabled=true\]\) \{ opacity: \.45;/)
  })
  it('o texto preto translúcido da faixa se lê (4,5:1) em toda cor que ela pode ter', () => {
    const css = ler('estilo/casca.css')
    const base = ler('estilo/base.css')
    const canais = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
    const luz = c => { const [r, g, b] = c.map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const faixas = [css.match(/\.st-sem \{ --st: (#\w{6})/)[1], ...[...base.matchAll(/--(?:bom|ruim): (#\w{6})/g)].map(m => m[1]), ...[...ler('loja.js').matchAll(/acento: '(#\w{6})'/g)].map(m => m[1])]
    const letras = [...css.matchAll(/[ {]color: #000000(\w\w)/g)].map(m => parseInt(m[1], 16) / 255)
    expect(faixas.length).toBeGreaterThan(8)
    expect(letras.length).toBeGreaterThan(4)
    for (const f of faixas) for (const a of letras) expect((luz(canais(f)) + 0.05) / (luz(canais(f).map(v => v * (1 - a))) + 0.05), `${f} com ${a.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
  })
})
