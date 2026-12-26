// OS AVISOS NO APARELHO, o lado da tela (src/avisos/avisos.js) e o pedaço do service worker (src/avisos/sw-avisos.js).
// ESTE TESTE VAI JUNTO com a pasta src/avisos para os outros apps, sem alterar. Navegador, servidor e serviço de push de mentira.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as avisos from '../src/avisos/avisos.js'

const b64u = bytes => Buffer.from(bytes).toString('base64url')
const CHAVE = b64u(Uint8Array.from({ length: 65 }, (_, i) => (i * 7) % 256))
const OUTRA_CHAVE = b64u(Uint8Array.from({ length: 65 }, (_, i) => (i * 11) % 256))
const idDe = endereco => createHash('sha256').update(endereco).digest('hex').slice(0, 16)
const marcaDe = sub => idDe(`${sub.endpoint}\n${sub.toJSON().keys.p256dh}`)
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

let m   // o mundo de mentira de cada teste

function assinaturaFalsa(endereco, chave = CHAVE) {
  const sub = { endpoint: endereco, options: { applicationServerKey: Buffer.from(chave, 'base64url') },
    toJSON: () => ({ endpoint: endereco, expirationTime: null, keys: { p256dh: 'P256', auth: 'AUTH' } }),
    unsubscribe: vi.fn(async () => { if (m.sub === sub) m.sub = null; return true }) }
  return sub
}

/** Um navegador e um servidor. `m.servidor.aparelhos` é o que o GET /api/avisos devolve; `m.pedidos` é o que saiu. */
function mundo({ ua = IPHONE, standalone = true, push = true, permissao = 'default', resposta = 'granted', etiqueta = 'conta-ana' } = {}) {
  m = { pedidos: [], sub: null, guardado: new Map(), etiqueta, pediuPermissao: 0, selo: [], ouvintes: [],
    servidor: { contrato: 1, chave: CHAVE, limite: 10, naoLidos: 0, tipos: [], silencio: { ligado: true, de: '22:00', ate: '08:00' }, detalhes: false, aparelhos: [] } }
  const pushManager = { getSubscription: vi.fn(async () => m.sub),
    subscribe: vi.fn(async o => { m.assinou = o; m.sub = assinaturaFalsa(`https://web.push.apple.com/novo-${m.pedidos.length}`, b64u(o.applicationServerKey)); return m.sub }) }
  const reg = { pushManager }
  vi.stubGlobal('navigator', { userAgent: ua, platform: /iPhone/.test(ua) ? 'iPhone' : 'Win32', maxTouchPoints: /iPhone/.test(ua) ? 5 : 0, standalone,
    serviceWorker: { ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener: (_, f) => m.ouvintes.push(f), removeEventListener: () => {} },
    clearAppBadge: vi.fn(async () => { m.selo.push(0) }) })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  if (push) vi.stubGlobal('PushManager', function PushManager() {}); else vi.stubGlobal('PushManager', undefined)
  vi.stubGlobal('Notification', { permission: permissao, requestPermission: vi.fn(async () => { m.pediuPermissao += 1; m.ordem = m.pedidos.length; globalThis.Notification.permission = resposta; return resposta }) })
  vi.stubGlobal('localStorage', { getItem: k => (m.guardado.has(k) ? m.guardado.get(k) : null), setItem: (k, v) => m.guardado.set(k, String(v)), removeItem: k => m.guardado.delete(k) })
  m.pushManager = pushManager
  avisos.configurarAvisos({
    etiqueta: () => m.etiqueta,
    pegar: async rota => { m.pedidos.push({ rota }); return JSON.parse(JSON.stringify(m.servidor)) },
    postar: async (rota, corpo) => {
      m.pedidos.push({ rota, corpo })
      if (m.falha) throw new Error(m.falha)
      if (rota === '/api/avisos/aparelho') m.servidor.aparelhos = [...m.servidor.aparelhos.filter(a => !a.este), { id: idDe(corpo.endpoint), nome: 'site · iPhone', este: true }]
      if (rota === '/api/avisos/aparelho/desligar') m.servidor.aparelhos = m.servidor.aparelhos.filter(a => a.id !== (corpo.id || idDe(corpo.endpoint)))
      if (rota === '/api/avisos/visto') return { ok: true, naoLidos: 0 }
      if (rota === '/api/avisos/teste') return { enviados: m.servidor.aparelhos.length, falhas: 0, ...m.teste, estado: JSON.parse(JSON.stringify(m.servidor)) }
      return JSON.parse(JSON.stringify(m.servidor))
    },
  })
  return m
}
const postados = rota => m.pedidos.filter(p => p.rota === rota && p.corpo)

beforeEach(() => { vi.unstubAllGlobals(); mundo() })

describe('o que este aparelho pode', () => {
  it('iPhone numa aba do Safari: explica como instalar, e nada é pedido', async () => {
    mundo({ standalone: false, push: false })
    expect(avisos.situacao()).toBe('instalar')
    await expect(avisos.ligar()).rejects.toMatchObject({ motivo: 'instalar' })
    expect(await avisos.aoAbrir()).toBe(null)
    expect(m.pediuPermissao).toBe(0)
    expect(m.pedidos).toEqual([])
    expect(avisos.frase('instalar', 'Zay Exemplo')).toContain('Adicionar à Tela de Início')
    expect(avisos.frase('instalar', 'Zay Exemplo')).toContain('Zay Exemplo')
  })
  it('iPad que se apresenta como Mac também é iPhone para isto', () => {
    mundo({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15', standalone: false })
    globalThis.navigator.platform = 'MacIntel'; globalThis.navigator.maxTouchPoints = 5
    expect(avisos.situacao()).toBe('instalar')
  })
  it('aberto pela Tela de Início: pronto', () => { expect(avisos.situacao()).toBe('pronto'); expect(avisos.instalado()).toBe(true) })
  it('navegador sem Web Push: diz que não dá', async () => {
    mundo({ ua: PC, standalone: false, push: false })
    expect(avisos.situacao()).toBe('sem-suporte')
    await expect(avisos.ligar()).rejects.toMatchObject({ motivo: 'sem-suporte' })
  })
  it('permissão negada nos ajustes: explica onde religar e não insiste', async () => {
    mundo({ permissao: 'denied' })
    expect(avisos.situacao()).toBe('negada')
    await expect(avisos.ligar()).rejects.toMatchObject({ motivo: 'negada' })
    expect(m.pediuPermissao).toBe(0)
    expect(avisos.frase('negada', 'Zay Exemplo')).toContain('Ajustes > Notificações > Zay Exemplo')
  })
})

describe('ligar', () => {
  it('pede a permissão ANTES de qualquer pedido ao servidor (o iPhone só mostra dentro do toque), assina com a chave do servidor e manda o aparelho', async () => {
    const estado = await avisos.ligar()
    expect(m.pediuPermissao).toBe(1)
    expect(m.ordem).toBe(0)
    expect(m.assinou.userVisibleOnly).toBe(true)
    expect(b64u(m.assinou.applicationServerKey)).toBe(CHAVE)
    const [p] = postados('/api/avisos/aparelho')
    expect(Object.keys(p.corpo).sort()).toEqual(['chaves', 'endpoint', 'fuso'])
    expect(p.corpo).toMatchObject({ endpoint: m.sub.endpoint, chaves: { p256dh: 'P256', auth: 'AUTH' } })
    expect(typeof p.corpo.fuso).toBe('string')
    expect(estado.esteLigado).toBe(true)
    expect(estado.aparelhos.map(a => a.este)).toEqual([true])
    expect([...m.guardado]).toEqual([['zay-avisos-conta', 'conta-ana']])      // o navegador lembra só de quem é: nenhum dado do app
  })
  it('a pessoa não deu a permissão: nada é assinado nem enviado', async () => {
    for (const [resposta, motivo] of [['denied', 'negada'], ['default', 'adiada']]) {
      mundo({ resposta })
      await expect(avisos.ligar()).rejects.toMatchObject({ motivo })
      expect(m.pushManager.subscribe).not.toHaveBeenCalled()
      expect(m.pedidos).toEqual([])
      expect(m.guardado.size).toBe(0)
    }
  })
  it('assinatura antiga feita com a chave de outro servidor é refeita', async () => {
    m.sub = assinaturaFalsa('https://web.push.apple.com/velha', OUTRA_CHAVE)
    const velha = m.sub
    await avisos.ligar()
    expect(velha.unsubscribe).toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho')[0].corpo.endpoint).not.toBe('https://web.push.apple.com/velha')
  })
  it('sem service worker pronto, desiste com uma frase em vez de esperar para sempre', async () => {
    vi.useFakeTimers()
    globalThis.navigator.serviceWorker.ready = new Promise(() => {})
    const espera = expect(avisos.ligar()).rejects.toMatchObject({ motivo: 'sem-sw' })
    await vi.advanceTimersByTimeAsync(9000)
    await espera
    vi.useRealTimers()
  })
  it('o id do aparelho é a mesma conta que o servidor faz', async () => {
    const endereco = 'https://web.push.apple.com/QGuQyavXutnMH_abc-123'
    expect(await avisos.idDoAparelho(endereco)).toBe(idDe(endereco))
    expect(await avisos.idDoAparelho(endereco)).toMatch(/^[0-9a-f]{16}$/)
  })
  it('a marca da assinatura é a mesma conta que o servidor faz', async () => {
    // o mesmo exemplo está em servidor/teste/test_avisos_motor.py: se um lado mudar a conta, a morta deixa de ser reconhecida
    const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'
    const sub = chave => ({ toJSON: () => ({ endpoint: 'https://web.push.apple.com/QGuQyavXutnMH_abc-123', keys: { p256dh: chave, auth: 'AUTH' } }) })
    expect(await avisos.marcaDaAssinatura(sub(p256dh))).toBe('7d148e930d070103')
    expect(await avisos.marcaDaAssinatura(sub(`${p256dh}=`))).toBe('7d148e930d070103')      // com ou sem enchimento
    expect(await avisos.marcaDaAssinatura(sub('OUTRA'))).not.toBe('7d148e930d070103')         // a chave entra na conta
  })
  it('a assinatura que o serviço de avisos deu como morta é desfeita, e outra entra no lugar', async () => {
    m.sub = assinaturaFalsa('https://web.push.apple.com/morta')
    const morta = m.sub
    m.servidor.mortas = ['0000000000000000', marcaDe(morta)]
    const estado = await avisos.ligar()
    expect(morta.unsubscribe).toHaveBeenCalledTimes(1)
    expect(postados('/api/avisos/aparelho').map(p => p.corpo.endpoint)).toEqual([m.sub.endpoint])
    expect(m.sub.endpoint).not.toBe(morta.endpoint)
    expect(estado.esteLigado).toBe(true)
  })
  it('a morta que o navegador não deixa desfazer não derruba o "Ligar avisos"', async () => {
    m.sub = assinaturaFalsa('https://web.push.apple.com/morta')
    m.sub.unsubscribe = vi.fn(async () => { throw new Error('o navegador não deixou') })
    m.servidor.mortas = [marcaDe(m.sub)]
    expect((await avisos.ligar()).esteLigado).toBe(true)
  })
  it('assinatura viva não é desfeita por haver outras mortas', async () => {
    m.sub = assinaturaFalsa('https://web.push.apple.com/viva')
    const viva = m.sub
    m.servidor.mortas = [marcaDe(assinaturaFalsa('https://web.push.apple.com/outra')), idDe(viva.endpoint)]
    await avisos.ligar()
    expect(viva.unsubscribe).not.toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho').map(p => p.corpo.endpoint)).toEqual([viva.endpoint])
  })
})

describe('ao abrir o app', () => {
  it('quem nunca ligou: nada é pedido, assinado nem enviado', async () => {
    const estado = await avisos.aoAbrir()
    expect(estado.esteLigado).toBe(false)
    expect(m.pediuPermissao).toBe(0)
    expect(m.pushManager.subscribe).not.toHaveBeenCalled()
    expect(m.pedidos.filter(p => p.corpo)).toEqual([])
    await avisos.ler()
    expect(m.pediuPermissao).toBe(0)
  })
  it('permissão dada, mas por outra conta: a assinatura dela é desfeita e esta pessoa não recebe nada sem ligar', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()                                   // Ana ligou
    const deAna = m.sub
    m.pedidos.length = 0
    m.etiqueta = 'conta-bia'                               // Bia entrou no mesmo navegador
    m.servidor.aparelhos = []
    const estado = await avisos.aoAbrir()
    expect(deAna.unsubscribe).toHaveBeenCalled()
    expect(m.sub).toBe(null)
    expect(postados('/api/avisos/aparelho')).toEqual([])
    expect(m.pushManager.subscribe).toHaveBeenCalledTimes(1)       // só a de Ana, lá atrás
    expect(m.guardado.size).toBe(0)
    expect(estado.esteLigado).toBe(false)
  })
  it('assinatura sem dono lembrado também é desfeita', async () => {
    mundo({ permissao: 'granted' })
    m.sub = assinaturaFalsa('https://web.push.apple.com/orfa')
    const orfa = m.sub
    await avisos.aoAbrir()
    expect(orfa.unsubscribe).toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho')).toEqual([])
  })
  it('a mesma conta entrou de novo (sessão nova): religa sem perguntar', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    m.pedidos.length = 0
    m.servidor.aparelhos = []                              // a sessão que tinha ligado acabou: o servidor não tem mais o aparelho
    const estado = await avisos.aoAbrir()
    expect(postados('/api/avisos/aparelho').map(p => p.corpo.endpoint)).toEqual([m.sub.endpoint])
    expect(m.pediuPermissao).toBe(1)
    expect(estado.esteLigado).toBe(true)
    m.pedidos.length = 0
    await avisos.aoAbrir()                                 // já está certo: não manda de novo
    expect(m.pedidos.filter(p => p.corpo)).toEqual([])
    m.servidor.aparelhos = m.servidor.aparelhos.map(a => ({ ...a, este: false }))      // ligado, mas preso a outra sessão dela
    await avisos.aoAbrir()
    expect(postados('/api/avisos/aparelho').length).toBe(1)
  })
  it('o servidor trocou de chave: assina de novo com a nova', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    const velha = m.sub
    m.servidor.chave = OUTRA_CHAVE
    m.pedidos.length = 0
    await avisos.aoAbrir()
    expect(velha.unsubscribe).toHaveBeenCalled()
    expect(b64u(m.assinou.applicationServerKey)).toBe(OUTRA_CHAVE)
    expect(postados('/api/avisos/aparelho').length).toBe(1)
  })
  it('o serviço deu a assinatura como morta (o aviso voltou 404 ou 410): desfaz e assina outra, em vez de religar a morta', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    const morta = m.sub
    m.servidor.aparelhos = []                              // o servidor apagou o aparelho quando o aviso voltou
    m.servidor.mortas = [marcaDe(morta)]
    const estado = await avisos.aoAbrir()                  // (o navegador de mentira dá nome à assinatura pelo número de pedidos: sem zerar)
    expect(morta.unsubscribe).toHaveBeenCalledTimes(1)
    expect(m.sub.endpoint).not.toBe(morta.endpoint)
    expect(postados('/api/avisos/aparelho').map(p => p.corpo.endpoint)).toEqual([morta.endpoint, m.sub.endpoint])
    expect(m.pediuPermissao).toBe(1)                       // ela já tinha ligado aqui: nada é perguntado de novo
    expect(estado.esteLigado).toBe(true)
    const nova = m.sub
    await avisos.aoAbrir()                                 // a nova está viva: fica como está
    expect(nova.unsubscribe).not.toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho').length).toBe(2)
  })
  it('assinatura morta com a permissão tirada nos ajustes: nada é religado nem assinado', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    const morta = m.sub
    m.servidor.aparelhos = []
    m.servidor.mortas = [marcaDe(morta)]
    globalThis.Notification.permission = 'denied'
    m.pedidos.length = 0
    await avisos.aoAbrir()
    expect(m.pushManager.subscribe).toHaveBeenCalledTimes(1)
    expect(m.pedidos.filter(p => p.corpo)).toEqual([])
  })
  it('desligado pela lista, de outro aparelho: a assinatura daqui é desfeita e nada religa sozinho; só o toque liga de novo', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    const minha = m.sub
    m.servidor.aparelhos = []                              // ela desligou este aparelho pela lista, em outro
    m.servidor.desligadas = [idDe('https://web.push.apple.com/de-outro'), idDe(minha.endpoint)]
    let estado = await avisos.aoAbrir()
    expect(minha.unsubscribe).toHaveBeenCalledTimes(1)
    expect(m.sub).toBe(null)
    expect(m.guardado.has('zay-avisos-conta')).toBe(false)
    expect(estado.esteLigado).toBe(false)
    await avisos.aoAbrir()                                 // e continua assim nas aberturas seguintes
    expect(postados('/api/avisos/aparelho').length).toBe(1)
    expect(m.pushManager.subscribe).toHaveBeenCalledTimes(1)
    estado = await avisos.ligar()                          // "Ligar avisos", pelo toque, neste aparelho
    expect(estado.esteLigado).toBe(true)
    expect(postados('/api/avisos/aparelho').length).toBe(2)
  })
  it('desligado pela lista e o navegador não deixa desfazer: mesmo assim nada é religado', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    m.sub.unsubscribe = vi.fn(async () => { throw new Error('o navegador não deixou') })
    m.servidor.aparelhos = []
    m.servidor.desligadas = [idDe(m.sub.endpoint)]
    const estado = await avisos.aoAbrir()
    expect(estado.esteLigado).toBe(false)
    expect(m.guardado.has('zay-avisos-conta')).toBe(false)
    expect(postados('/api/avisos/aparelho').length).toBe(1)
  })
  it('o toque em "Ligar avisos" no aparelho desligado pela lista liga com a assinatura que ele já tem', async () => {
    m.sub = assinaturaFalsa('https://web.push.apple.com/a-de-sempre')
    const minha = m.sub
    m.servidor.desligadas = [idDe(minha.endpoint)]
    const estado = await avisos.ligar()
    expect(minha.unsubscribe).not.toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho').map(p => p.corpo.endpoint)).toEqual([minha.endpoint])
    expect(estado.esteLigado).toBe(true)
  })
  it('a pessoa tirou a permissão nos ajustes: não tenta assinar', async () => {
    mundo({ permissao: 'granted' })
    await avisos.ligar()
    m.sub = null
    globalThis.Notification.permission = 'denied'
    m.pedidos.length = 0
    const estado = await avisos.aoAbrir()
    expect(estado.situacao).toBe('negada')
    expect(m.pushManager.subscribe).toHaveBeenCalledTimes(1)
    expect(m.pedidos.filter(p => p.corpo)).toEqual([])
  })
  it('havia aviso não lido: o número do ícone zera e o servidor fica sabendo', async () => {
    m.servidor.naoLidos = 3
    const estado = await avisos.aoAbrir()
    expect(m.selo).toEqual([0])
    expect(postados('/api/avisos/visto').length).toBe(1)
    expect(estado.naoLidos).toBe(0)
  })
})

describe('desligar e sair', () => {
  it('desligar este aparelho desfaz a assinatura, avisa o servidor e esquece de quem era', async () => {
    await avisos.ligar()
    const sub = m.sub
    const estado = await avisos.desligar()
    expect(sub.unsubscribe).toHaveBeenCalled()
    expect(postados('/api/avisos/aparelho/desligar')[0].corpo).toEqual({ endpoint: sub.endpoint })
    expect(m.guardado.size).toBe(0)
    expect(estado.esteLigado).toBe(false)
  })
  it('desligar outro aparelho vai pelo id e não mexe na assinatura deste', async () => {
    await avisos.ligar()
    const sub = m.sub
    await avisos.desligarOutro('0123456789abcdef')
    expect(postados('/api/avisos/aparelho/desligar')[0].corpo).toEqual({ id: '0123456789abcdef' })
    expect(sub.unsubscribe).not.toHaveBeenCalled()
  })
  it('sair da conta desliga este aparelho e nunca atrapalha a saída', async () => {
    await avisos.ligar()
    const sub = m.sub
    m.falha = 'sem conexão'
    await expect(avisos.aoSair()).resolves.toBeUndefined()
    expect(sub.unsubscribe).toHaveBeenCalled()
    expect(m.guardado.size).toBe(0)
    mundo({ ua: PC, standalone: false, push: false })
    await expect(avisos.aoSair()).resolves.toBeUndefined()
  })
  it('preferências e teste passam pela ponte do app', async () => {
    await avisos.mudar({ detalhes: true })
    expect(postados('/api/avisos/preferencias')[0].corpo).toEqual({ detalhes: true })
    await avisos.ligar()
    const r = await avisos.testar()
    expect(r.enviados).toBe(1)
    expect(r.estado.esteLigado).toBe(true)
    expect(avisos.depoisDoTeste(r)).toEqual({ recado: 'Teste enviado. Ele chega em alguns segundos.', erro: '' })
  })
  it('o teste que não chegou a este aparelho é erro e diz por quê; nunca vira recado', async () => {
    await avisos.ligar()
    const frases = new Set()
    for (const teste of [{ motivo: 'recusado' }, { motivo: 'falhou' }, { motivo: 'sumiu' }]) {
      m.teste = { enviados: 0, falhas: 1, ...teste }
      const d = avisos.depoisDoTeste(await avisos.testar())
      expect(d.recado, teste.motivo).toBe('')
      expect(d.erro, teste.motivo).toMatch(/^O teste não saiu: /)
      frases.add(d.erro)
    }
    expect(frases.size).toBe(3)
    m.teste = { enviados: 0, falhas: 1 }                                          // servidor de antes, sem o motivo
    expect(avisos.depoisDoTeste(await avisos.testar()).erro).toMatch(/não conseguiu falar/)
    m.teste = { enviados: 1, falhas: 1, motivo: 'recusado' }                      // saiu para outro aparelho da pessoa, e não para este
    expect(avisos.depoisDoTeste(await avisos.testar()).erro).toMatch(/recusou/)
    m.teste = { enviados: 0, falhas: 1, motivo: 'motivo-novo' }
    expect(avisos.depoisDoTeste(await avisos.testar()).erro).toMatch(/^O teste não saiu: /)
  })
  it('a assinatura morta é desfeita: "Ligar avisos" cria outra, em vez de religar a morta', async () => {
    await avisos.ligar()
    const morta = m.sub
    m.teste = { enviados: 0, falhas: 1, motivo: 'sumiu' }                         // quem sumiu foi outro: este continua na lista do servidor
    expect((await avisos.testar()).estado.esteLigado).toBe(true)
    expect(morta.unsubscribe).not.toHaveBeenCalled()
    m.servidor.aparelhos = []
    m.teste = { enviados: 0, falhas: 1, motivo: 'recusado' }
    await avisos.testar()
    expect(morta.unsubscribe).not.toHaveBeenCalled()                              // só a que o serviço diz que não existe mais
    m.teste = { enviados: 0, falhas: 1, motivo: 'sumiu' }
    expect((await avisos.testar()).estado.esteLigado).toBe(false)
    expect(morta.unsubscribe).toHaveBeenCalledTimes(1)
    await avisos.aoAbrir()
    expect(m.sub).toBe(null)                                                      // e nada religa sozinho
    expect((await avisos.ligar()).esteLigado).toBe(true)
    expect(m.sub.endpoint).not.toBe(morta.endpoint)
  })
})

describe('o toque no aviso', () => {
  it('só leva a caminho do próprio app', () => {
    for (const bom of ['/', '/#/extrato', '/#/missoes?mes=2026-03']) expect(avisos.caminhoSeguro(bom)).toBe(bom)
    for (const ruim of ['https://exemplo.com', '//exemplo.com/x', '/\\exemplo.com', 'javascript:alert(1)', 'extrato', '', null, 7, '/a b', '/' + 'a'.repeat(300)]) expect(avisos.caminhoSeguro(ruim)).toBe('/')
  })
  it('com o app aberto, o service worker manda o caminho e a tela vai até lá', () => {
    const fui = []
    avisos.ouvirToque(c => fui.push(c))
    for (const data of [{ tipo: 'zay-aviso', caminho: '/#/missoes' }, { tipo: 'zay-aviso', caminho: 'https://exemplo.com/roubo' }, { tipo: 'outra-coisa', caminho: '/#/x' }, null]) m.ouvintes[0]({ data })
    expect(fui).toEqual(['/#/missoes', '/'])
  })
})

// ------------------------------------------------------------------ o pedaço do service worker ---

const FONTE = readFileSync(new URL('../src/avisos/sw-avisos.js', import.meta.url), 'utf8')

function sw({ janelas = [], avisosDoApp = { nome: 'Zay Teste', icone: '/assets/icone.png', cabecalhos: { 'X-Zay-Painel': '1' } } } = {}) {
  const s = { ouvintes: {}, mostrados: [], selo: [], abertas: [], pedidos: [], ZAY_AVISOS: avisosDoApp, location: { origin: 'https://zay.exemplo.ts.net' },
    addEventListener: (nome, f) => { s.ouvintes[nome] = f },
    registration: { showNotification: vi.fn(async (titulo, opcoes) => { s.mostrados.push({ titulo, ...opcoes }) }),
      pushManager: { subscribe: vi.fn(async () => ({ toJSON: () => ({ endpoint: 'https://web.push.apple.com/nova', keys: { p256dh: 'P', auth: 'A' } }) })) } },
    navigator: { setAppBadge: vi.fn(async n => { s.selo.push(n) }), clearAppBadge: vi.fn(async () => { s.selo.push(0) }) },
    clients: { matchAll: vi.fn(async () => janelas), openWindow: vi.fn(async c => { s.abertas.push(c) }) },
    fetch: vi.fn(async (rota, o) => { s.pedidos.push({ rota, ...o }); return { ok: true } }) }
  new Function('self', FONTE)(s)      // eslint-disable-line no-new-func
  s.disparar = async (nome, ev) => { let espera; s.ouvintes[nome]({ ...ev, waitUntil: p => { espera = p } }); await espera }
  return s
}
const pacote = d => ({ data: { json: () => d } })

describe('o service worker dos avisos', () => {
  it('é um pedaço de script comum, sem cache e com um pedido só', () => {
    expect(FONTE).not.toMatch(/^\s*(import|export)\s/m)
    expect(FONTE).not.toMatch(/caches\.|importScripts|eval\(/)
    expect(FONTE.match(/fetch\(/g).length).toBe(1)
    expect(FONTE).toContain("sw.fetch('/api/avisos/aparelho'")
  })
  it('mostra o aviso com o texto do servidor, o caminho e o número do ícone', async () => {
    const s = sw()
    await s.disparar('push', pacote({ v: 1, titulo: 'Conta a vencer', texto: 'Uma conta vence amanhã.', caminho: '/#/missoes', tag: 'abc', naoLidos: 3 }))
    expect(s.mostrados).toEqual([{ titulo: 'Conta a vencer', body: 'Uma conta vence amanhã.', tag: 'abc', data: { caminho: '/#/missoes' }, icon: '/assets/icone.png', badge: '/assets/icone.png' }])
    expect(s.selo).toEqual([3])
  })
  it('TODO push mostra um aviso, mesmo vazio, torto ou com tipos errados', async () => {
    const s = sw()
    const tortos = [{}, { data: null }, { data: { json: () => { throw new Error('não é JSON') } } }, pacote(null), pacote('texto'), pacote([1, 2]),
      pacote({ titulo: 7, texto: { a: 1 }, caminho: 9, tag: [], naoLidos: 'muitos' }), pacote({ titulo: '   ', texto: '' })]
    for (const ev of tortos) await s.disparar('push', ev)
    expect(s.mostrados.length).toBe(tortos.length)
    for (const n of s.mostrados) expect(n).toMatchObject({ titulo: 'Zay Teste', body: 'Há um aviso novo.', tag: 'aviso', data: { caminho: '/' } })
    expect(s.selo.every(n => n === 0)).toBe(true)
  })
  it('caminho de fora no pacote vira a entrada do app, e o número do ícone tem teto', async () => {
    const s = sw()
    for (const caminho of ['https://exemplo.com/roubo', '//exemplo.com', 'javascript:alert(1)', '/\\exemplo.com']) await s.disparar('push', pacote({ titulo: 'x', texto: 'y', caminho, naoLidos: 500 }))
    expect(s.mostrados.map(n => n.data.caminho)).toEqual(['/', '/', '/', '/'])
    expect(s.selo).toEqual([99, 99, 99, 99])
  })
  it('sem os dados do app ainda mostra, com um título padrão e sem ícone', async () => {
    const s = sw({ avisosDoApp: null })
    await s.disparar('push', {})
    expect(s.mostrados).toEqual([{ titulo: 'Aviso', body: 'Há um aviso novo.', tag: 'aviso', data: { caminho: '/' } }])
  })
  it('o toque traz o app aberto para a frente e manda o caminho; sem janela, abre uma', async () => {
    const janela = { url: 'https://zay.exemplo.ts.net/#/extrato', focus: vi.fn(async () => {}), postMessage: vi.fn() }
    const deFora = { url: 'https://exemplo.com/', focus: vi.fn(), postMessage: vi.fn() }
    const aviso = caminho => ({ notification: { data: { caminho }, close: vi.fn() } })
    let s = sw({ janelas: [deFora, janela] })
    const ev = aviso('/#/missoes')
    await s.disparar('notificationclick', ev)
    expect(ev.notification.close).toHaveBeenCalled()
    expect(janela.focus).toHaveBeenCalled()
    expect(janela.postMessage).toHaveBeenCalledWith({ tipo: 'zay-aviso', caminho: '/#/missoes' })
    expect(deFora.postMessage).not.toHaveBeenCalled()
    expect(s.abertas).toEqual([])
    s = sw()
    await s.disparar('notificationclick', aviso('/#/assistente'))
    await s.disparar('notificationclick', aviso('https://exemplo.com/roubo'))
    await s.disparar('notificationclick', { notification: { close: vi.fn() } })
    expect(s.abertas).toEqual(['/#/assistente', '/', '/'])
  })
  it('o navegador trocou a assinatura: o servidor recebe a nova e a antiga, com os cabeçalhos do app, e uma falha não derruba nada', async () => {
    const s = sw()
    const antiga = { endpoint: 'https://web.push.apple.com/antiga', options: { userVisibleOnly: true } }
    await s.disparar('pushsubscriptionchange', { oldSubscription: antiga })
    expect(s.pedidos.length).toBe(1)
    expect(s.pedidos[0]).toMatchObject({ rota: '/api/avisos/aparelho', method: 'POST', credentials: 'same-origin', cache: 'no-store' })
    expect(s.pedidos[0].headers).toEqual({ 'Content-Type': 'application/json', 'X-Zay-Painel': '1' })
    expect(JSON.parse(s.pedidos[0].body)).toEqual({ endpoint: 'https://web.push.apple.com/nova', chaves: { p256dh: 'P', auth: 'A' }, troca: 'https://web.push.apple.com/antiga' })
    const nova = { toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'P', auth: 'A' } }) }
    await s.disparar('pushsubscriptionchange', { oldSubscription: antiga, newSubscription: nova })
    expect(JSON.parse(s.pedidos[1].body)).toEqual({ endpoint: 'https://web.push.apple.com/x', chaves: { p256dh: 'P', auth: 'A' }, troca: 'https://web.push.apple.com/antiga' })
    s.fetch.mockRejectedValueOnce(new Error('sem rede'))
    await expect(s.disparar('pushsubscriptionchange', { oldSubscription: antiga, newSubscription: nova })).resolves.toBeUndefined()
    expect(s.pedidos.length).toBe(2)      // o pedido que falhou não derrubou nada
  })
  it('sem a assinatura antiga o service worker não liga nada sozinho: quem religa é o app, na próxima abertura', async () => {
    const s = sw()
    const nova = { toJSON: () => ({ endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'P', auth: 'A' } }) }
    await s.disparar('pushsubscriptionchange', { newSubscription: nova })
    await s.disparar('pushsubscriptionchange', { newSubscription: nova, oldSubscription: { options: {} } })
    await s.disparar('pushsubscriptionchange', {})
    expect(s.pedidos).toEqual([])
  })
})
