// A ÁREA DO IPHONE: o que a aba escreve (datas, recepção, o que chegou), a chave que aparece uma vez só, o envio do histórico e
// os primeiros passos. A aba de avisos tem o seu arquivo (avisos-health.test.js).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const PASTA = join(import.meta.dirname, '..', 'src', 'interface', 'areas', 'iphone')
const ler = f => readFileSync(join(PASTA, f), 'utf8')
const segundos = iso => Math.floor(new Date(iso).getTime() / 1000)
const VINCULO = {
  url: 'https://zay.exemplo.ts.net/hae', token: 'zh_inventada_1234567890',
  automacoes: [
    { titulo: 'Métricas de saúde', descricao: 'Tenta a cada 5 min.', recomendada: true, link: 'com.HealthExport://automation?name=Zay&token=zh_inventada' },
    { titulo: 'ECG', descricao: 'Cada eletrocardiograma.', recomendada: false, link: 'com.HealthExport://automation?name=ECG' },
  ],
}
const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }
const PC = { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', platform: 'Win32', maxTouchPoints: 0 }

let L, vinculo, envio, chave, primeiros, sessao, area, noIphone, acao
beforeAll(async () => {
  fingirNavegador(vi)
  sessao = { fase: 'dentro', pessoa: { etiqueta: 'ana', nome: 'Ana' }, ouvintes: new Set() }
  vi.doMock('../src/nucleo/sessao.js', async original => ({
    ...(await original()), fotoSessao: () => sessao, assinarSessao: f => { sessao.ouvintes.add(f); return () => sessao.ouvintes.delete(f) },
  }))
  const postar = vi.fn(async () => structuredClone(VINCULO))
  vi.doMock('../src/nucleo/ponte.js', async original => ({ ...(await original()), postar, conferir: vi.fn() }))
  L = await import('../src/interface/areas/iphone/leituras.js')
  acao = await import('../src/interface/acao.js')
  vinculo = await import('../src/interface/areas/iphone/vinculo.js')
  envio = await import('../src/interface/areas/iphone/envio.js')
  chave = await import('../src/interface/areas/iphone/chave.jsx')
  primeiros = await import('../src/interface/areas/iphone/primeiros.jsx')
  area = (await import('../src/interface/areas/iphone/index.jsx')).default
  ;({ noIphone } = await import('../src/interface/areas/iphone/aparelho.js'))
})
const trocarSessao = novo => { Object.assign(sessao, novo); sessao.ouvintes.forEach(f => f()) }

describe('quando foi', () => {
  it('hoje, ontem, a data, e o ano só quando é outro', () => {
    expect(L.diaPerto('2026-12-20', '2026-12-20')).toBe('hoje')
    expect(L.diaPerto('2026-12-19', '2026-12-20')).toBe('ontem')
    expect(L.diaPerto('2026-12-18', '2026-12-20')).toBe('18 dez')
    expect(L.diaPerto('2025-11-16', '2026-12-20')).toBe('16 nov 2025')
    expect(L.em('18 dez')).toBe('em 18 dez')
    expect(L.em('hoje')).toBe('hoje')
  })
  it('a hora do último envio é a do servidor, sem converter; vazia, não inventa', () => {
    expect(L.quandoDoServidor('2026-12-20T16:32:10', '2026-12-20')).toBe('hoje\u00a0às\u00a016:32')
    expect(L.quandoDoServidor(null, '2026-12-20')).toBe(null)
    expect(L.quandoSegundos(null, '2026-12-20')).toBe(null)
    expect(L.quandoIso('nada', '2026-12-20')).toBe(null)
  })
  it('um aparelho: o último envio só onde ele não estiver escrito ao lado; quem nunca enviou diz isso, com a hora em que foi ligado', () => {
    const a = { nome: 'iPhone', criado_em: segundos('2026-05-20T10:00:00'), usado_em: segundos('2026-12-20T16:32:00') }
    const nota = (...x) => L.notaDoAparelho(...x).replace(/\u00a0/g, ' ')
    expect(nota(a, '2026-12-20', true)).toBe('ligado em 20 mai, último envio hoje às 16:32')
    expect(nota(a, '2026-12-20', false)).toBe('ligado em 20 mai')
    expect(nota({ ...a, usado_em: null }, '2026-12-20', false)).toBe('ligado em 20 mai às 10:00, ainda não enviou nada')
  })
})

describe('o que chegou', () => {
  const linhas = e => L.oQueChegou(e).map(x => `${x.nome}: ${x.nota}`.replace(/\u00a0/g, ' '))
  it('por tipo, com a data do mais novo', () => {
    const treinos = [{ inicio: '2026-12-17 07:00:00 -0300', nome: 'Corrida' }, { inicio: '2026-12-10 07:00:00 -0300', nome: 'Corrida' }]
    const e = fazerEstado({ n: 10, treinos })
    expect(linhas(e).slice(0, 3)).toEqual(['10 dias de medidas: desde 11 dez, o mais recente hoje', '10 noites: todas com as fases do sono, a última hoje', '2 treinos: o último em 17 dez'])
  })
  it('o último dia é o da lista que se contou, mesmo quando só chegaram os passos dele e a nota ainda é a de ontem', () => {
    const semNoite = (o, _, __, faltam) => { if (!faltam) { delete o.vfc; delete o.fcRepouso } }
    const e = { ...fazerEstado({ n: 10, mudar: semNoite, sono: (d, i, faltam) => (faltam ? {} : null) }), hoje: '2026-12-19' }
    expect(linhas(e)[0]).toBe('10 dias de medidas: desde 11 dez, o mais recente hoje')
  })
  it('noite que só tem a hora na cama não conta como noite com fases', () => {
    const e = fazerEstado({ n: 4, sono: (d, i) => ({ soNaCama: i < 3 }) })
    expect(linhas(e)[1]).toBe('4 noites: 1 com as fases do sono, a última hoje')
    expect(linhas(fazerEstado({ n: 3, sono: () => ({ soNaCama: true }) }))[1]).toBe('3 noites: só com a hora na cama, a última hoje')
  })
  it('o que não chegou é dito, sem virar zero', () => {
    const e = fazerEstado({ n: 1, sono: () => null })
    expect(linhas(e)).toEqual(['1 dia de medidas: hoje', 'Nenhuma noite ainda: aparece depois de dormir com o relógio', 'Nenhum treino ainda: chegam pela automação Treinos',
      'Nenhum evento do relógio: alerta de batimentos, ECG, som alto e atenção plena'])
  })
  it('sintomas, remédios, ciclo e estado de espírito não aparecem, nem contados', () => {
    const de = secao => ({ secao, inicio: '2026-12-20 09:00:00 -0300', resumo: '' })
    const nunca = ['symptoms', 'medications', 'cycle_tracking', 'state_of_mind'].map(de)
    expect(linhas(fazerEstado({ n: 2, eventos: nunca }))[3]).toMatch(/^Nenhum evento do relógio/)
    expect(linhas(fazerEstado({ n: 2, eventos: [...nunca, de('ecg'), de('ecg')] }))[3]).toBe('2 eventos do relógio: o último hoje')
  })
  it('a recepção: no ar, lendo, sem conexão, e a fila', () => {
    const r = { ultimoEnvio: '2026-12-20T16:32:10', naFila: 0, foraDoAr: false }
    const ver = (x = {}, atualizando = false) => { const s = L.recepcao({ recepcao: { ...r, ...x }, atualizando, real: '2026-12-20' }); return [s.tom, s.titulo, s.nota.replace(/\u00a0/g, ' ')] }
    expect(ver()).toEqual(['bom', 'Servidor no ar', 'Último envio do iPhone hoje às 16:32.'])
    expect(ver({ naFila: 2 }, true)).toEqual(['normal', 'Lendo o envio novo…', 'Último envio do iPhone hoje às 16:32. 2 envios na fila de tradução.'])
    expect(ver({ foraDoAr: true })[1]).toBe('Sem conexão com o servidor')
    expect(ver({ ultimoEnvio: null })[2]).toBe('Nenhum envio do iPhone ainda.')
    expect(L.recepcao({ recepcao: null, atualizando: false, real: '2026-12-20' }).titulo).toBe('Servidor no ar')
  })
})

describe('a chave de um iPhone novo', () => {
  beforeEach(() => { trocarSessao({ fase: 'dentro' }); vinculo.largarVinculo() })
  afterEach(() => { vi.unstubAllGlobals(); fingirNavegador(vi) })
  const abrir = () => area.janelas.vinculo()

  it('a janela é presa (Esc e o fundo não fecham) e só existe enquanto houver chave', async () => {
    expect(abrir()).toBe(null)
    await vinculo.criarVinculo()
    expect(abrir()).toMatchObject({ presa: true, titulo: 'A chave do iPhone' })
    vinculo.largarVinculo()
    expect(abrir()).toBe(null)
  })
  it('o voltar do telefone também não fecha: quem abre a janela diz que ela é presa', () => {
    const abre = ['aparelhos.jsx', 'iphone.jsx'].flatMap(f => ler(f).split('\n').filter(l => l.includes("acoes.abrir('vinculo'")))
    expect(abre).toHaveLength(3)
    for (const l of abre) expect(l).toContain('presa: true')
  })
  it('no computador: os três campos, cada um com o seu copiar', async () => {
    vi.stubGlobal('navigator', PC)
    await vinculo.criarVinculo()
    const html = renderToString(abrir().corpo)
    for (const t of [VINCULO.url, 'X-Zay-Token', VINCULO.token, 'Esta chave aparece só agora']) expect(textoDe(html)).toContain(t)
    expect([...html.matchAll(/aria-label="(Copiar [^"]+)"/g)].map(m => m[1])).toEqual(['Copiar a URL', 'Copiar o cabeçalho', 'Copiar o valor'])
  })
  it('no iPhone: um link para o Health Auto Export por automação, e o que já foi aberto fica marcado', async () => {
    vi.stubGlobal('navigator', IPHONE)
    await vinculo.criarVinculo()
    vinculo.marcarAberta('Métricas de saúde')
    const html = renderToString(abrir().corpo)
    const links = [...html.matchAll(/<a class="([^"]+)" href="([^"]+)" aria-label="([^"]+)"/g)].map(m => [m[2].replace(/&amp;/g, '&'), m[3]])
    expect(links).toEqual([[VINCULO.automacoes[0].link, 'Criar de novo: Métricas de saúde'], [VINCULO.automacoes[1].link, 'Criar: ECG']])
    expect(textoDe(html)).toContain('ECG opcional')
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*Configurar à mão/)
    expect(textoDe(html)).not.toContain('X-Zay-Token')                            // os campos à mão ficam fechados, sem <details>
  })
  it('sair da conta apaga a chave da memória', async () => {
    await vinculo.criarVinculo()
    trocarSessao({ fase: 'entrar' })
    expect(vinculo.vinculoAtual()).toBe(null)
  })
  it('iPhone, iPad que se diz Mac, e computador', () => {
    expect(noIphone(IPHONE)).toBe(true)
    expect(noIphone({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
    expect(noIphone({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
    expect(noIphone(PC)).toBe(false)
  })
})

describe('o histórico subindo', () => {
  class Pedido {
    constructor() { Pedido.ultimo = this; this.upload = {}; this.cab = {}; this.abortado = false }
    open(...a) { this.aberto = a }
    setRequestHeader(n, v) { this.cab[n] = v }
    send(x) { this.corpo = x }
    abort() { this.abortado = true }
    responder(status, corpo) { this.status = status; this.responseText = corpo; this.onload() }
  }
  const mandar = () => { envio.enviarHistorico({ size: 1000 }, Pedido); return Pedido.ultimo }
  beforeEach(() => { trocarSessao({ fase: 'entrar' }); trocarSessao({ fase: 'dentro' }) })

  it('vai com os cabeçalhos do app e a etiqueta de quem está na conta', () => {
    const x = mandar()
    expect(x.aberto).toEqual(['POST', '/api/importar'])
    expect(x.cab).toEqual({ 'X-Zay-Painel': '1', 'X-Zay-Conta': 'ana', 'Content-Type': 'application/zip' })
  })
  it('progresso, conferência e resultado', () => {
    const x = mandar()
    x.upload.onprogress({ lengthComputable: true, loaded: 333, total: 1000 })
    expect([envio.envioAtual().fase, L.porCento(envio.envioAtual())]).toEqual(['enviando', 33])
    x.upload.onprogress({ lengthComputable: true, loaded: 1000, total: 1000 })
    expect(envio.envioAtual().fase).toBe('guardando')
    x.responder(200, '{"ok":true,"recebimento":7}')
    expect(envio.envioAtual()).toMatchObject({ fase: 'feito', texto: expect.stringMatching(/^Recebido\./) })
    mandar().responder(200, '{"ok":true,"duplicado":true}')
    expect(envio.envioAtual().texto).toBe('Este arquivo já tinha sido importado.')
  })
  it('a recusa do servidor aparece com as palavras dele; a queda diz que pode repetir', () => {
    mandar().responder(400, '{"erro":"não é o export.zip do app Saúde"}')
    expect(envio.envioAtual()).toMatchObject({ fase: 'erro', texto: 'não é o export.zip do app Saúde' })
    mandar().responder(502, '<html>')
    expect(acao.comoFrase(envio.envioAtual().texto)).toBe('O servidor não respondeu (erro 502); tente de novo daqui a pouco.')
    mandar().onerror()
    expect(envio.envioAtual().texto).toMatch(/^A conexão caiu/)
  })
  it('um envio por vez; cancelar interrompe, e o que o cancelado ainda disser é ignorado', () => {
    const x = mandar()
    envio.enviarHistorico({ size: 5 }, Pedido)
    expect(Pedido.ultimo).toBe(x)
    envio.cancelarEnvio()
    expect([x.abortado, envio.envioAtual().fase]).toEqual([true, 'cancelado'])
    x.upload.onprogress({ lengthComputable: true, loaded: 10, total: 1000 })
    x.onerror()
    expect(envio.envioAtual().fase).toBe('cancelado')
  })
  it('sair da conta interrompe o envio e não deixa rastro para quem entrar depois', () => {
    const x = mandar()
    trocarSessao({ fase: 'entrar' })
    expect([x.abortado, envio.envioAtual().fase]).toEqual([true, 'parado'])
  })
  it('os tamanhos em palavras', () => {
    expect(L.tamanho(734003200)).toBe('700 MB')
    expect(L.tamanho(1503238553)).toBe('1,4 GB')
    expect(L.tamanho(2097152)).toBe('2,0 MB')
  })
})

describe('os primeiros passos', () => {
  const por = x => primeiros.situacao({ nome: 'Ana', ...x })
  it('falta ligar, falta enviar, lendo e sem conexão', () => {
    expect(por({ recepcao: { naFila: 0 } })).toMatchObject({ tom: 'sem', r: 'Ainda não sei', por: expect.stringMatching(/^Ana, falta ligar o seu iPhone\./) })
    expect(por({ recepcao: { naFila: 0 }, ligado: true }).por).toMatch(/^Ana, falta o iPhone mandar as primeiras medidas\./)
    expect(primeiros.situacao({ nome: '', recepcao: null }).por).toMatch(/^Falta ligar o seu iPhone\./)
    expect(por({ recepcao: { naFila: 1 } })).toMatchObject({ r: 'Quase lá', por: 'Chegou um envio e ele está sendo lido. Esta tela se abre sozinha.' })
    expect(por({ recepcao: { naFila: 1, foraDoAr: true } }).r).toBe('Sem conexão')
  })
})

describe('os primeiros passos em monitor grande', () => {
  it('a altura mínima desconta o zoom da própria caixa: sem isso a página rola quase uma tela vazia', () => {
    expect(ler('estilo.css')).toMatch(/\.primeiros \{\s+box-sizing: border-box; min-height: calc\(100dvh \/ var\(--z, 1\)\)/)
    expect(ler('primeiros.jsx')).toContain("style={{ '--z': t.z, zoom:")
  })
})

describe('as regras da casa', () => {
  const fontes = readdirSync(PASTA).filter(f => /\.jsx?$/.test(f)).map(f => [f, ler(f).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')])
  it('nada fica no navegador, nada sai solto, nenhum controle nativo, nenhum travessão', () => {
    for (const [f, t] of fontes) {
      expect(t, f).not.toMatch(/localStorage|sessionStorage|console\.|dangerouslySetInnerHTML|\bfetch\(|<select|<details|type="(date|time|checkbox)"|window\.confirm|—/)
    }
  })
  it('as recusas do servidor começam a frase com maiúscula; sem rede, diz o que conferir', () => {
    expect(acao.mensagemDe(new Error('dez aparelhos é o limite'))).toBe('Dez aparelhos é o limite.')
    expect(acao.mensagemDe(new TypeError('Failed to fetch'))).toMatch(/^Sem conexão com o servidor/)
  })
  it('a área entrega as duas abas e a janela da chave', () => {
    expect(Object.keys(area.abas)).toEqual(['iphone', 'avisos'])
    expect(Object.keys(area.janelas)).toEqual(['vinculo'])
    expect(React.isValidElement(React.createElement(area.abas.iphone))).toBe(true)
  })
})
