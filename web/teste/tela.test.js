// A TELA QUE MUDA DE FORMA (interface/tela.js e movimento.js): girar o aparelho ou arrastar a janela não faz a pessoa perder o lugar, e
// o segundo toque de quem tocou duas vezes para abrir uma tela não aciona nada nela.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { B } from '../src/interface/controles.jsx'
import { useMedidas, useMesmaParte } from '../src/interface/tela.js'
import { useUmGesto } from '../src/interface/movimento.js'

/** Um hook vivo e sem navegador: guarda estado e refs, e roda cada efeito quando o que ele observa muda. `ver(...)` é um desenho. */
function vivo(usar) {
  const quem = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.ReactCurrentDispatcher
  const gavetas = []
  return (...props) => {
    let k = 0
    const feitos = []
    const guardar = inicio => { const i = k++; if (!(i in gavetas)) gavetas[i] = inicio(); return i }
    const mudou = (g, deps) => !g.deps || g.deps.some((d, i) => d !== deps[i])
    const efeito = (fazer, deps) => { const g = gavetas[guardar(() => ({}))]; if (mudou(g, deps)) { g.deps = deps; feitos.push(fazer) } }
    const antes = quem.current
    quem.current = {
      useState: inicio => { const i = guardar(() => (typeof inicio === 'function' ? inicio() : inicio)); return [gavetas[i], v => { gavetas[i] = v }] },
      useRef: inicio => gavetas[guardar(() => ({ current: inicio }))],
      useMemo: (conta, deps) => { const g = gavetas[guardar(() => ({}))]; if (mudou(g, deps)) Object.assign(g, { deps, v: conta() }); return g.v },
      useEffect: efeito, useLayoutEffect: efeito,
    }
    try { return usar(...props) } finally { quem.current = antes; feitos.forEach(f => f()) }
  }
}
afterEach(() => vi.unstubAllGlobals())

describe('girar o iPhone grande', () => {
  it('continua na forma do telefone já no primeiro aviso, o do tamanho: passar pela do computador montaria tudo de novo', () => {
    const ouvintes = {}
    const w = { innerWidth: 440, innerHeight: 956, addEventListener: (n, f) => { ouvintes[n] = f }, removeEventListener() {} }
    w.matchMedia = () => ({ matches: w.innerHeight <= 500, addEventListener() {}, removeEventListener() {} })      // de toque; o aviso da consulta ainda não veio
    vi.stubGlobal('window', w)
    const ver = vivo(useMedidas)
    ver()
    expect(ver()).toMatchObject({ estreita: true, deitado: false })
    Object.assign(w, { innerWidth: 956, innerHeight: 440 })
    ouvintes.resize()
    expect(ver()).toMatchObject({ l: 956, estreita: true, deitado: true })
  })
})

describe('trocar de forma (girar o iPad, arrastar a janela)', () => {
  let rolar, quadros, tela, ver
  /** Uma tela de mentira: a faixa da resposta e as seções, cada uma com o fim dela na altura dada. */
  const montar = fins => {
    const partes = Object.entries(fins).map(([id, fim]) => ({ dataset: id === 'faixa' ? {} : { parte: id }, fim, getBoundingClientRect() { return { bottom: this.fim } }, scrollIntoView: vi.fn() }))
    tela.current = { querySelectorAll: s => partes.filter(p => p.dataset.parte || s.includes('.faixa')), querySelector: s => partes.find(p => s === `[data-parte=${p.dataset.parte}]`) || null }
    return Object.fromEntries(partes.map(p => [p.dataset.parte || 'faixa', p]))
  }
  beforeEach(() => {
    quadros = []; tela = { current: null }
    vi.stubGlobal('document', { addEventListener: (n, f, o) => { if (n === 'scroll' && o.capture) rolar = f }, removeEventListener() {} })
    vi.stubGlobal('requestAnimationFrame', f => quadros.push(f))
    ver = vivo((rota, estreita) => useMesmaParte(tela, rota, estreita))
  })
  const passar = () => { while (quadros.length) quadros.shift()() }

  it('a seção que estava no alto volta para o alto', () => {
    montar({ faixa: -400, hrv: 60, repouso: 300, eventos: 900 })
    ver('coracao', true); rolar()
    const agora = montar({ faixa: 340, hrv: 700, repouso: 1000, eventos: 1400 })
    ver('coracao', false)
    expect(agora.repouso.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
    expect(agora.hrv.scrollIntoView).not.toHaveBeenCalled()
  })
  it('com a resposta ainda à vista no alto, ou numa tela que acabou de abrir, nada rola', () => {
    const antes = montar({ faixa: 180, hrv: 600 })
    ver('coracao', true); rolar(); ver('coracao', false)
    expect(antes.hrv.scrollIntoView).not.toHaveBeenCalled()
    montar({ faixa: -10, fora: 600 }); rolar()
    const outra = montar({ faixa: 340, fora: 900 })
    ver('mudou', false); ver('mudou', true)
    expect(outra.fora.scrollIntoView).not.toHaveBeenCalled()
  })
  it('a última seção, que não chega ao alto da tela larga, continua sendo ela ao desgirar', () => {
    montar({ faixa: -400, hora: 60, eventos: 900 })
    ver('coracao', true); rolar()
    montar({ faixa: -400, hora: 300, eventos: 760 })
    ver('coracao', false); rolar(); passar()
    const volta = montar({ faixa: 340, hora: 700, eventos: 1100 })
    ver('coracao', true)
    expect(volta.eventos.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(volta.hora.scrollIntoView).not.toHaveBeenCalled()
  })
})

describe('tocar duas vezes para abrir uma tela', () => {
  const toque = (timeStamp, clientX = 100, clientY = 300, detail = 1) => {
    const nativeEvent = { timeStamp, clientX, clientY, detail }
    return { ...nativeEvent, nativeEvent, target: { closest: () => null }, preventDefault: vi.fn(), stopPropagation: vi.fn() }
  }
  const parou = ev => ev.stopPropagation.mock.calls.length > 0 && ev.preventDefault.mock.calls.length > 0
  /** Uma lista aberta; o toque dado aos 1000 ms abre uma pergunta. Devolve se o que vem depois é parado. */
  const depoisDeAbrir = (...evs) => {
    const ver = vivo(useUmGesto)
    const abre = toque(1000)
    ver('')(abre)
    expect(parou(abre)).toBe(false)
    ver('doente')
    return evs.map(ev => { ver('doente')(ev); return parou(ev) })
  }
  it('o segundo toque, e o terceiro, ainda são os de abrir', () => {
    expect(depoisDeAbrir(toque(1120))).toEqual([true])
    expect(depoisDeAbrir(toque(1280, 112, 290))).toEqual([true])
    expect(depoisDeAbrir(toque(1200), toque(1400), toque(1600))).toEqual([true, true, false])
  })
  it('um toque de verdade passa: mais tarde, noutro lugar da tela, ou pelo teclado', () => {
    expect(depoisDeAbrir(toque(1501), toque(1100, 180, 300), toque(1100, 100, 300, 0))).toEqual([false, false, false])
  })
  it('sem troca de tela, toques seguidos no mesmo botão valem todos (as setas do dia, a água)', () => {
    const ver = vivo(useUmGesto)
    ver('comi')
    expect([toque(1000), toque(1100), toque(1200)].map(ev => { ver('comi')(ev); return parou(ev) })).toEqual([false, false, false])
  })
  it('depois de uma lixeira, a linha que sobe para o lugar dela não leva o segundo toque; quem quer apagar outra, apaga', () => {
    const ver = vivo(useUmGesto)
    const lixeira = (...onde) => { const ev = { ...toque(...onde), target: { closest: s => (s === '[data-some]' ? {} : null) } }; ver('comi')(ev); return parou(ev) }
    expect([lixeira(1000), lixeira(1120), lixeira(1400), lixeira(1600)]).toEqual([false, true, true, false])
    expect([lixeira(3000), lixeira(3100, 100, 360), lixeira(3200, 100, 300, 0)]).toEqual([false, false, false])
    // toda lixeira é assim, e as linhas do peso que trocam de botão também
    expect(renderToString(React.createElement(B, { icone: 'lixo' }))).toContain('data-some')
    expect(renderToString(React.createElement(B, { icone: 'lapis' }))).not.toContain('data-some')
    const peso = readFileSync(join(import.meta.dirname, '..', 'src', 'interface', 'areas', 'perfil', 'peso.jsx'), 'utf8')
    expect(peso.match(/data-some disabled=\{travado\} aria-label=\{`(Ignorar|Voltar)/g)).toHaveLength(2)
  })
  it('a casca usa os dois: o clique passa primeiro por ali, e a seção no alto segue a forma da tela', () => {
    const fonte = readFileSync(join(import.meta.dirname, '..', 'src', 'interface', 'index.jsx'), 'utf8')
    expect(fonte).toContain('const umGesto = useUmGesto(e.rota)')
    expect(fonte).toMatch(/className=\{cx\('p-perguntas', classesDa\(t\)\)\}[^>]*onClickCapture=\{umGesto\}/)
    expect(fonte).toContain('useMesmaParte(raiz, e.rota, t.estreita)')
  })
})
