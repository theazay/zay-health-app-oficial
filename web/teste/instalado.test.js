// O registro do sw.js (nucleo/instalado.js): só depois da página carregada, nunca na janela do aplicativo do PC,
// e uma falha no registro não derruba nada (o app abre pela rede).
import { describe, expect, it } from 'vitest'
import { instalado, registrarCasca } from '../src/nucleo/instalado.js'

function janela({ ua = 'Mozilla/5.0 (iPhone)', pronto = true, falha = false, semSw = false, standalone, modo = false } = {}) {
  const j = { registros: [], ouvintes: {}, document: { readyState: pronto ? 'complete' : 'loading' },
    addEventListener: (nome, f) => { j.ouvintes[nome] = f }, matchMedia: () => ({ matches: modo }) }
  j.navigator = { userAgent: ua, standalone }
  if (!semSw) j.navigator.serviceWorker = { register: (arq, o) => { j.registros.push([arq, o.scope]); return falha ? Promise.reject(new Error('quebrou')) : Promise.resolve({}) } }
  return j
}

describe('versão instalada', () => {
  it('registra /sw.js na raiz, depois que a página carregou', () => {
    const j = janela()
    expect(registrarCasca(j)).toBe(true)
    expect(j.registros).toEqual([['/sw.js', '/']])
    const cedo = janela({ pronto: false })
    registrarCasca(cedo)
    expect(cedo.registros).toEqual([])
    cedo.ouvintes.load()
    expect(cedo.registros).toEqual([['/sw.js', '/']])
  })
  it('não registra na janela do aplicativo do PC nem onde não há service worker', () => {
    const app = janela({ ua: 'Mozilla/5.0 (Windows) ZayHealthApp/0.7.0' })
    expect(registrarCasca(app)).toBe(false)
    expect(app.registros).toEqual([])
    expect(registrarCasca(janela({ semSw: true }))).toBe(false)
    expect(registrarCasca(null)).toBe(false)
  })
  it('registro que falha não derruba o app', async () => {
    expect(registrarCasca(janela({ falha: true }))).toBe(true)
    const j = janela()
    j.navigator.serviceWorker.register = () => { throw new Error('proibido') }
    expect(() => registrarCasca(j)).not.toThrow()
    await new Promise(r => setTimeout(r, 5))
  })
  it('sabe quando está aberto pela Tela de Início', () => {
    expect(instalado(janela({ standalone: true }))).toBe(true)
    expect(instalado(janela({ modo: true }))).toBe(true)
    expect(instalado(janela())).toBe(false)
    expect(instalado(null)).toBe(false)
  })
})
