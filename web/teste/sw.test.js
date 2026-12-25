// GUARDA DO sw.js (a versão instalada no iPhone): ele só pode guardar a CASCA pública (a página e /assets/).
// Dado de pessoa (/api/), envio do Health Auto Export (/hae), login (/entrar/) e qualquer gravação passam direto
// para a rede: o sw.js nem responde por eles. O teste roda o arquivo de verdade num navegador de mentira, duas vezes:
// só a casca (src/sw.js) e o /sw.js inteiro que o build monta (pwa.js: a casca mais a parte dos avisos).
import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { montarSw, PARTES, QUEM } from '../pwa.js'

const ler = arquivo => readFileSync(join(import.meta.dirname, '..', arquivo), 'utf8')
const CODIGO = ler('src/sw.js')
const AVISOS = ler('src/avisos/sw-avisos.js')
const INTEIRO = montarSw()
const ORIGEM = 'https://zay-health.teste.ts.net'
const abs = u => new URL(typeof u === 'string' ? u : u.url, ORIGEM).href

class Resposta {
  constructor(corpo, { status = 200, headers = {} } = {}) { Object.assign(this, { corpo, status, headers, type: 'basic', redirected: false }) }
  get ok() { return this.status >= 200 && this.status < 300 }
  clone() { return Object.assign(new Resposta(this.corpo, this), { type: this.type, redirected: this.redirected }) }
  async text() { return this.corpo }
}

const HTML = js => `<!doctype html><link rel="icon" href="/assets/favicon-C1.svg"><link rel="stylesheet" href="/assets/index-B1.css"><script type="module" src="/assets/${js}"></script>`
const CSS = '@font-face{src:url(/assets/letra-1.woff2) format("woff2"),url(/assets/letra-1.woff) format("woff")}'

/** Um navegador de mentira com o sw.js carregado. `site` é o que o servidor responde; `semRede` derruba a rede.
 *  `mostrados` são os avisos que o aparelho mostrou; `gravacoes`, os pedidos que a parte dos avisos fez ao servidor. */
function mundo(codigo = CODIGO) {
  const m = { site: {}, semRede: false, pedidos: [], guardado: new Map(), ouvintes: {}, quebrarCache: false, mostrados: [], gravacoes: [], janelas: [], abriu: null, numero: null }
  m.site['/'] = HTML('index-A1.js')
  for (const p of ['/assets/index-A1.js', '/assets/index-A2.js', '/assets/favicon-C1.svg', '/assets/letra-1.woff2', '/assets/letra-1.woff']) m.site[p] = `arquivo ${p}`
  m.site['/assets/index-B1.css'] = CSS
  for (const p of ['/api/retrato', '/api/sessao', '/api/diario', '/hae', '/entrar/google', '/entrar/google/volta']) m.site[p] = '{"dado":"de pessoa"}'
  const rede = async pedido => {
    const url = new URL(abs(pedido))
    m.pedidos.push(url.pathname + url.search)
    if (m.semRede) throw new TypeError('sem rede')
    return url.pathname in m.site ? new Resposta(m.site[url.pathname]) : new Resposta('', { status: 404 })
  }
  const cache = {
    match: async p => { const r = m.guardado.get(abs(p)); return r ? r.clone() : undefined },
    put: async (p, r) => { m.guardado.set(abs(p), r) },
    delete: async p => m.guardado.delete(abs(p)),
    keys: async () => [...m.guardado.keys()].map(url => ({ url })),
  }
  const caches = { open: async () => { if (m.quebrarCache) throw new Error('cache quebrado'); return cache }, keys: async () => ['zay-health-casca-0', 'outro-app'], delete: async () => true }
  const self = { location: { origin: ORIGEM }, skipWaiting() {}, addEventListener: (nome, f) => { m.ouvintes[nome] = f },
    clients: { claim: async () => {}, matchAll: async () => m.janelas, openWindow: async caminho => { m.abriu = caminho } },
    registration: { showNotification: async (titulo, opcoes) => { m.mostrados.push({ titulo, ...opcoes }) }, pushManager: { subscribe: async () => null } },
    navigator: { setAppBadge: async n => { m.numero = n }, clearAppBadge: async () => { m.numero = 0 } },
    fetch: async (url, opcoes) => { m.gravacoes.push({ url, ...opcoes }); return new Resposta('{}') } }
  new Function('self', 'caches', 'fetch', 'Response', codigo)(self, caches, rede, Resposta)
  /** Um evento que não é pedido de página (push, toque no aviso, troca de assinatura): espera o que ele deixou para depois. */
  m.evento = async (nome, ev = {}) => { const espera = []; m.ouvintes[nome]({ ...ev, waitUntil: p => espera.push(p) }); await Promise.all(espera) }
  /** Dispara um evento e espera tudo o que ele deixou para depois. Devolve a resposta do sw.js, ou null se ele não respondeu. */
  m.disparar = async (nome, request) => {
    const espera = []
    let resposta = null
    m.ouvintes[nome]({ request, waitUntil: p => espera.push(p), respondWith: p => { resposta = p } })
    const r = resposta ? await resposta : null
    await Promise.all(espera)
    return r
  }
  m.pedir = (caminho, mais = {}) => m.disparar('fetch', { url: abs(caminho), method: 'GET', mode: 'cors', ...mais })
  m.abrirApp = (caminho = '/') => m.pedir(caminho, { mode: 'navigate' })
  m.caminhosGuardados = () => [...m.guardado.keys()].map(u => new URL(u).pathname).sort()
  return m
}

describe.each([['só a casca (src/sw.js)', CODIGO], ['o /sw.js inteiro, com a parte dos avisos', INTEIRO]])('sw.js: só a casca pública · %s', (_, codigo) => {
  let m
  beforeEach(async () => { m = mundo(codigo); await m.disparar('install', null); await m.disparar('activate', null) })

  it('instalar guarda a página, o JS, o CSS, a letra e o ícone, e mais nada', () => {
    expect(m.caminhosGuardados()).toEqual(['/', '/assets/favicon-C1.svg', '/assets/index-A1.js', '/assets/index-B1.css', '/assets/letra-1.woff2'])
  })

  it('nunca responde por /api/, /hae, /entrar/, gravação, outro site, nem guarda nada disso', async () => {
    m.pedidos.length = 0
    const antes = m.caminhosGuardados()
    const fora = [
      ['/api/retrato'], ['/api/sessao'], ['/api/diario', { method: 'POST' }], ['/api/agentes/conversa'],
      ['/api/avisos'], ['/api/avisos/aparelho', { method: 'POST' }], ['/api/avisos/visto', { method: 'POST' }],
      ['/hae'], ['/hae', { method: 'POST' }], ['/entrar/google', { mode: 'navigate' }], ['/entrar/google/volta?code=x&state=y', { mode: 'navigate' }],
      ['/api/retrato', { mode: 'navigate' }], ['/sw.js'], ['/manifest.webmanifest'], ['/', { mode: 'cors' }], ['/assets/index-A1.js?x=1'],
      ['/assets/../api/retrato'], ['/assets/retrato.json'], ['https://outro.exemplo.com/assets/index-A1.js'], ['/assets/index-A1.js', { method: 'POST' }],
    ]
    for (const [caminho, mais] of fora) expect(await m.pedir(caminho, mais), caminho).toBeNull()
    expect(m.pedidos).toEqual([])                               // o sw.js nem foi à rede por eles
    expect(m.caminhosGuardados()).toEqual(antes)
    expect(m.caminhosGuardados().some(c => !(c === '/' || c.startsWith('/assets/')))).toBe(false)
  })

  it('arquivo de /assets/ sai do que está guardado; o que não estava, busca e guarda', async () => {
    m.pedidos.length = 0
    expect((await m.pedir('/assets/index-A1.js')).corpo).toBe('arquivo /assets/index-A1.js')
    expect(m.pedidos).toEqual([])
    expect((await m.pedir('/assets/letra-1.woff')).corpo).toBe('arquivo /assets/letra-1.woff')
    expect(m.pedidos).toEqual(['/assets/letra-1.woff'])
    expect((await m.pedir('/assets/nao-existe.js')).status).toBe(404)
    expect(m.caminhosGuardados()).not.toContain('/assets/nao-existe.js')
  })

  it('sem rede, o app abre com a casca guardada', async () => {
    m.semRede = true
    const r = await m.abrirApp()
    expect(r.status).toBe(200)
    expect(r.corpo).toBe(HTML('index-A1.js'))
  })

  it('sem rede e sem a casca inteira, diz "Sem conexão", lembra da Tailscale e oferece tentar de novo', async () => {
    m.semRede = true
    m.guardado.delete(abs('/assets/index-A1.js'))
    const r = await m.abrirApp()
    expect(r.status).toBe(503)
    for (const trecho of ['Sem conexão', 'Tailscale', 'Tentar de novo', 'href="/"']) expect(r.corpo).toContain(trecho)
    expect(r.corpo).not.toContain('<script')
  })

  it('com rede, a página vem do servidor: a versão nova entra na abertura seguinte e a antiga sai', async () => {
    m.site['/'] = HTML('index-A2.js')
    const r = await m.abrirApp('/?de=atalho')
    expect(r.corpo).toBe(HTML('index-A2.js'))
    expect(m.caminhosGuardados()).toEqual(['/', '/assets/favicon-C1.svg', '/assets/index-A2.js', '/assets/index-B1.css', '/assets/letra-1.woff2'])
    m.semRede = true
    expect((await m.abrirApp()).corpo).toBe(HTML('index-A2.js'))
  })

  it('página de erro do servidor não vira casca', async () => {
    m.site['/'] = undefined
    delete m.site['/']
    expect((await m.abrirApp()).status).toBe(404)
    m.semRede = true
    expect((await m.abrirApp()).corpo).toBe(HTML('index-A1.js'))
  })

  it('se o cache quebrar, o pedido segue para a rede', async () => {
    m.quebrarCache = true
    expect((await m.pedir('/assets/index-A1.js')).corpo).toBe('arquivo /assets/index-A1.js')
    expect((await m.abrirApp()).corpo).toBe(HTML('index-A1.js'))
  })
})

describe('o /sw.js que o build monta: a casca mais os avisos', () => {
  let m
  beforeEach(() => { m = mundo(INTEIRO) })
  const push = dados => m.evento('push', { data: dados === undefined ? null : { json: () => dados } })

  it('é: quem é o app, a casca e a parte dos avisos, nesta ordem, separadas por ponto e vírgula', () => {
    expect(QUEM).toEqual({ nome: 'Zay Health', icone: '/icone-192.png', cabecalhos: { 'X-Zay-Painel': '1' } })
    expect(PARTES).toEqual(['./src/sw.js', './src/avisos/sw-avisos.js'])
    expect(INTEIRO).toBe(`self.ZAY_AVISOS = ${JSON.stringify(QUEM)};\n${CODIGO.trimEnd()}\n;\n${AVISOS.trimEnd()}\n;\n`)
    expect(Object.keys(m.ouvintes)).toEqual(['install', 'activate', 'fetch', 'push', 'notificationclick', 'pushsubscriptionchange'])
    expect(INTEIRO).not.toMatch(/importScripts|\beval\(/)
  })

  it('sem o ponto e vírgula entre as partes o arquivo quebraria: a parte dos avisos começa com parêntese', () => {
    expect(AVISOS.replace(/^(\/\/.*\n)+/, '')).toMatch(/^\(function \(sw\) \{/)
    expect(CODIGO.trimEnd().endsWith('})')).toBe(true)
    expect(() => new Function('self', 'caches', 'fetch', 'Response', CODIGO.trimEnd() + '\n' + AVISOS)({ addEventListener() {}, location: { origin: ORIGEM } }, {}, () => {}, Resposta)).toThrow()
  })

  it('um push mostra o aviso com o nome e o ícone do Health; pacote vazio ou torto também mostra', async () => {
    await push({ titulo: 'Zay Health', texto: 'Um agente terminou.', caminho: '/#/conversa', tag: 'abc', naoLidos: 2 })
    expect(m.mostrados).toEqual([{ titulo: 'Zay Health', body: 'Um agente terminou.', tag: 'abc', data: { caminho: '/#/conversa' }, icon: '/icone-192.png', badge: '/icone-192.png' }])
    expect(m.numero).toBe(2)
    await push(undefined)
    await push({ titulo: 7, texto: null, caminho: 'https://outro.exemplo.com/x' })
    expect(m.mostrados.slice(1).map(a => [a.titulo, a.body, a.data.caminho])).toEqual([['Zay Health', 'Há um aviso novo.', '/'], ['Zay Health', 'Há um aviso novo.', '/']])
    expect(m.pedidos).toEqual([])                               // mostrar um aviso não vai à rede nem guarda nada
    expect(m.gravacoes).toEqual([])
    expect(m.caminhosGuardados()).toEqual([])
  })

  it('o toque no aviso abre a conversa: com o app fechado abre o caminho; com ele aberto, traz para a frente e avisa a página', async () => {
    const aviso = caminho => ({ notification: { data: { caminho }, close() {} } })
    await m.evento('notificationclick', aviso('/#/conversa'))
    expect(m.abriu).toBe('/#/conversa')
    const ditas = []
    m.janelas = [{ url: ORIGEM + '/#/sono', focus: async () => {}, postMessage: d => ditas.push(d) }]
    m.abriu = null
    await m.evento('notificationclick', aviso('/#/conversa'))
    expect(m.abriu).toBeNull()
    expect(ditas).toEqual([{ tipo: 'zay-aviso', caminho: '/#/conversa' }])
    m.janelas = []
    await m.evento('notificationclick', aviso('//outro.exemplo.com/x'))      // caminho de fora do app vira a entrada
    expect(m.abriu).toBe('/')
  })

  it('o navegador trocou a assinatura: a gravação vai a /api/avisos/aparelho com o cabeçalho que o servidor exige', async () => {
    const nova = { toJSON: () => ({ endpoint: 'https://web.push.apple.com/novo', keys: { p256dh: 'p', auth: 'a' } }) }
    await m.evento('pushsubscriptionchange', { oldSubscription: { endpoint: 'https://web.push.apple.com/antigo' }, newSubscription: nova })
    expect(m.gravacoes).toHaveLength(1)
    const g = m.gravacoes[0]
    expect([g.url, g.method, g.credentials, g.cache]).toEqual(['/api/avisos/aparelho', 'POST', 'same-origin', 'no-store'])
    expect(g.headers).toEqual({ 'Content-Type': 'application/json', 'X-Zay-Painel': '1' })
    expect(JSON.parse(g.body)).toEqual({ endpoint: 'https://web.push.apple.com/novo', chaves: { p256dh: 'p', auth: 'a' }, troca: 'https://web.push.apple.com/antigo' })
    await m.evento('pushsubscriptionchange', { oldSubscription: null, newSubscription: nova })      // sem a antiga não dá para provar de quem era
    expect(m.gravacoes).toHaveLength(1)
  })
})
