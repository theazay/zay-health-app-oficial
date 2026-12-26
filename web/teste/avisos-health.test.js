// OS AVISOS NO APARELHO, A PARTE DO HEALTH (docs/iphone.md). O motor comum é conferido em avisos.test.js; o /sw.js, em
// sw.test.js. Aqui fica o que é deste app: a tela é um assunto de Ajustes (a lista de perguntas não ganha item), não existe
// "Mostrar detalhes", "Ligar avisos" pede a permissão dentro do toque, o toque no aviso abre a conversa e sair desliga.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fingirNavegador, textoDe } from './apoio.js'
import { FRASES } from '../src/avisos/avisos.js'
import { ABAS, PERGUNTAS, lerEndereco } from '../src/interface/rotas.js'
import { acoesDosAgentes } from '../src/nucleo/agentes-loja.js'
import { CONVERSA, guardarToque, irPeloAviso } from '../src/nucleo/toque-aviso.js'

const SRC = join(import.meta.dirname, '..', 'src')
const ler = f => readFileSync(join(SRC, f), 'utf8')
const TELA = 'interface/areas/iphone/avisos.jsx'

let Conteudo, ABAS_AJUSTES, AbaAvisos
beforeAll(async () => {
  fingirNavegador(vi)
  ;({ Conteudo, default: AbaAvisos } = await import('../src/interface/areas/iphone/avisos.jsx'))
  ;({ ABAS_AJUSTES } = await import('../src/interface/areas/index.js'))
})

const ESTADO = {
  contrato: 1, chave: 'x', limite: 10, naoLidos: 0, detalhes: null, situacao: 'pronto', instalado: true, esteLigado: false,
  tipos: [{ id: 'agente', nome: 'Resultado de agente', descricao: 'Quando um agente seu termina na hora marcada e tem algo a dizer.', ligado: true }],
  silencio: { ligado: true, de: '22:00', ate: '08:00' }, aparelhos: [], mortas: [], desligadas: [],
}
const GANCHO = { erro: '', recado: '', ocupado: '', ligar() {}, desligar() {}, desligarOutro() {}, mudar() {}, testar() {} }
const desenhar = (e = {}, a = {}) => renderToString(React.createElement(Conteudo, { a: { ...GANCHO, ...a }, e: { ...ESTADO, ...e } }))
/** [o que está escrito, está parado?] de cada botão; as chaves (role="switch") são conferidas à parte. */
const botoes = html => [...html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)].filter(m => !/role="switch"/.test(m[1])).map(m => [textoDe(m[2]), /disabled=""/.test(m[1])])
// a chave só se diz desligada (aria-disabled), para o foco não cair na página
const chaves = html => [...html.matchAll(/<button([^>]*role="switch"[^>]*)>[\s\S]*?<b>([^<]*)<\/b>/g)].map(m => [m[2], /aria-checked="(true|false)"/.exec(m[1])[1], /aria-disabled="true"/.test(m[1])])
const horas = html => [...html.matchAll(/<input([^>]*)>/g)].map(m => [/value="([^"]*)"/.exec(m[1])[1], /disabled=""/.test(m[1])])

describe('os Avisos, dentro de Ajustes', () => {
  it('são um assunto de Ajustes, entre Segurança e Aparência, e o endereço deles abre a tela', () => {
    expect(ABAS.map(a => a.id)).toEqual(['iphone', 'conta', 'seguranca', 'avisos', 'aparencia', 'ia', 'administracao', 'sobre'])
    expect(ABAS_AJUSTES.avisos).toBe(AbaAvisos)
    expect(lerEndereco('#/avisos')).toMatchObject({ tela: 'ajustes', aba: 'avisos' })       // quem abre #/avisos vê "Ajustes" aceso
  })

  it('a lista de perguntas não ganhou item: avisos não é uma pergunta', () => {
    expect(PERGUNTAS.flat().join(' ')).not.toMatch(/avisos/i)
    expect(ler('interface/index.jsx')).not.toMatch(/ir\('avisos'\)/)
  })

  it('desligado e pronto para ligar: um botão só, e nada de "Mostrar detalhes"', () => {
    const html = desenhar()
    expect(botoes(html)).toEqual([['Ligar avisos', false]])
    expect(textoDe(html)).toContain('Avisos desligados')
    expect(textoDe(html)).toMatch(/sem um aparelho ligado, nada sai do servidor/i)
    expect(textoDe(html)).toContain('O aviso diz só “Um agente terminou”')
    expect(html).not.toMatch(/Mostrar detalhes|tela bloqueada<\/h\d>/)
  })

  it('mesmo que o estado traga "detalhes", a opção não é desenhada', () => {
    for (const detalhes of [true, false]) expect(desenhar({ detalhes })).not.toMatch(/detalhes/i)
    const pasta = 'interface/areas/iphone'
    for (const f of readdirSync(join(SRC, pasta))) expect(ler(`${pasta}/${f}`).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), f).not.toMatch(/detalhes/i)
  })

  it('no Safari comum explica como instalar; bloqueado, onde religar nos Ajustes; e o botão espera', () => {
    for (const [situacao, trecho] of [['instalar', 'Adicionar à Tela de Início'], ['negada', 'Ajustes > Notificações > Zay Health'], ['sem-suporte', 'Este navegador não recebe avisos']]) {
      const html = desenhar({ situacao })
      expect(textoDe(html), situacao).toContain(trecho)
      expect(botoes(html), situacao).toEqual([['Ligar avisos', true]])
    }
    expect(FRASES.instalar.replace(/\{app\}/g, 'Zay Health')).toContain('abra o Zay Health pelo ícone novo')
  })

  it('na janela do aplicativo do PC não há o que ligar: ela diz onde', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 ZayHealthApp/1.4' })
    const html = desenhar()
    vi.unstubAllGlobals()
    fingirNavegador(vi)
    expect(textoDe(html)).toContain('A janela do aplicativo do PC não recebe avisos')
    expect(botoes(html)).toEqual([['Ligar avisos', true]])
  })

  it('ligado neste aparelho: testar e desligar; os outros aparelhos da conta têm o próprio "Desligar"', () => {
    const aparelhos = [{ id: 'a1', nome: 'site · iPhone', ligadoEm: '2026-12-24T12:00:00Z', ultimoEnvio: null, este: true },
      { id: 'a2', nome: 'site · Windows', ligadoEm: '2026-12-20T12:00:00Z', ultimoEnvio: '2026-12-23T11:00:00Z', este: false }]
    const html = desenhar({ aparelhos, esteLigado: true })
    expect(botoes(html)).toEqual([['Mandar um teste', false], ['Desligar', false], ['Desligar', false]])
    expect(html).toContain('aria-label="Desligar Windows, pelo site, ')            // dois "Desligar" na tela: cada um diz de quem é
    expect(textoDe(html)).toContain('iPhone pelo site, este aqui')                // o mesmo nome que o aparelho tem em Segurança
    expect(html).not.toContain('site ·')
    expect(textoDe(html)).toContain('Avisos ligados')
    expect(textoDe(html)).toContain('este aqui')
    expect(textoDe(html)).toContain('último aviso:')
    expect(textoDe(html)).toMatch(/até 10/i)
    const outro = desenhar({ aparelhos: aparelhos.slice(1) })
    expect(textoDe(outro)).toMatch(/ligados em outro aparelho/i)
    expect(botoes(outro)).toEqual([['Ligar avisos', false], ['Desligar', false]])
  })

  it('com o limite de aparelhos ligados, a lista mostra cinco, este sempre entre eles, e o resto atrás de "Ver todos"', () => {
    const aparelhos = Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, nome: `site · ${i}`, ligadoEm: '2026-12-20T12:00:00Z', ultimoEnvio: null, este: i === 9 }))
    const html = desenhar({ aparelhos, esteLigado: true })
    expect(html.match(/<li>/g)).toHaveLength(5)
    expect(textoDe(html)).toContain('9 pelo site, este aqui')
    expect(botoes(html).at(-1)[0]).toBe('Ver todos (10)')
  })

  it('uma chave por tipo e o silêncio das 22h às 8h; com o silêncio desligado as horas somem', () => {
    const html = desenhar()
    expect(chaves(html)).toEqual([['Resultado de agente', 'true', false], ['Não avisar nesse horário', 'true', false]])
    expect(horas(html)).toEqual([['22:00', false], ['08:00', false]])
    expect(html).not.toMatch(/type="time"/)                                       // nenhum controle do navegador
    expect(horas(desenhar({ silencio: { ligado: false, de: '22:00', ate: '08:00' } }))).toEqual([])
  })

  it('enquanto uma ação corre, nada mais é tocável; o recado e o erro aparecem para quem lê a tela', () => {
    const aparelhos = [{ id: 'a2', nome: 'site · Windows', ligadoEm: '2026-12-20T12:00:00Z', ultimoEnvio: null, este: false }]
    const html = desenhar({ aparelhos }, { ocupado: 'ligando', erro: 'Não deu para ligar os avisos agora. Tente de novo.' })
    expect(botoes(html)).toEqual([['Ligando…', true], ['Desligar', true]])
    expect([...chaves(html), ...horas(html)].every(x => x.at(-1))).toBe(true)
    expect(html).toMatch(/role="alert">Não deu para ligar os avisos agora/)
    expect(html.match(/role="alert"/g)).toHaveLength(1)
    expect(desenhar({}, { recado: 'Teste enviado. Ele chega em alguns segundos.' })).toMatch(/role="status">.*Teste enviado/)
  })

  it('a recusa aparece no bloco em que se tocou, uma vez só, e sem rede ela não fala inglês', () => {
    const blocos = (ocupado, erro) => desenhar({}, { ocupado, erro }).split('<section').slice(1).map(s => (/role="alert">([^<]*)/.exec(s) || [])[1] || '')
    expect(blocos('gravando', 'o silêncio precisa começar e acabar em horas diferentes')).toEqual(['', 'O silêncio precisa começar e acabar em horas diferentes.', ''])
    expect(blocos('desligando:a2', 'x')).toEqual(['', '', 'X.'])
    for (const p of ['', 'ligando', 'testando', 'desligando', 'lendo']) expect(blocos(p, 'x'), p).toEqual(['X.', '', ''])
    expect(blocos('gravando', 'Failed to fetch')[1]).toMatch(/^Sem conexão com o servidor\./)
  })

  it('"Ligar avisos" chama o motor direto do toque: o iPhone só mostra o pedido de permissão dentro de um gesto', () => {
    const fonte = ler(TELA)
    expect(fonte).toMatch(/onClick=\{a\.ligar\}/)
    expect(fonte).toMatch(/onClick=\{a\.testar\}/)
    expect(fonte).not.toMatch(/Notification\.|requestPermission|useEffect/)   // nada é pedido sozinho ao abrir a tela
  })

  it('este aparelho se desliga pelo navegador dele; os outros, pela lista, e só esses ficam lembrados como desligados', () => {
    // `desligar` desfaz a assinatura daqui e avisa o servidor pelo endereço; `desligarOutro(id)` vai pelo id, e é o id que o
    // servidor guarda em `desligadas` para o outro aparelho não religar sozinho ao abrir o app. Trocar um pelo outro quebra as duas regras.
    const fonte = ler(TELA)
    const [neste, outro] = [fonte.slice(fonte.indexOf('function NesteAparelho'), fonte.indexOf('function Hora')), fonte.slice(fonte.indexOf('function Outro'), fonte.indexOf('const esteAntes'))]
    expect(neste).toMatch(/onClick=\{a\.desligar\}/)
    expect(neste).not.toMatch(/desligarOutro/)
    expect(outro).toMatch(/\{!x\.este && \(\s+<Confirmar [^>]*onSim=\{\(\) => a\.desligarOutro\(x\.id\)\}/)
    expect(outro).not.toMatch(/a\.desligar\b(?!Outro)/)
  })

  it('a resposta de "Mandar um teste" rola até a vista: com o iPhone deitado ela nascia abaixo do que se vê', () => {
    const fonte = ler(TELA)
    expect(fonte).toMatch(/<Feito aVista>\{a\.recado\}<\/Feito>/)
    expect(fonte).toMatch(/<Erro aVista>\{erro\}<\/Erro>/)
    expect(ler('interface/areas/iphone/pecas.jsx')).toMatch(/if \(aVista && children\) ref\.current\.scrollIntoView\(\{ block: 'nearest' \}\)/)
    for (const peca of ['ip-feito', 'ip-erro']) {                                 // e para acima da barra do iPhone, não debaixo dela
      expect(ler('interface/areas/iphone/estilo.css'), peca).toMatch(new RegExp(`\\.${peca} \\{[^}]*scroll-margin-bottom: calc\\(20px \\+ var\\(--sab\\)\\)`))
    }
  })

  it('cabe no celular: as horas lado a lado, os botões e os assuntos com 44 px ou mais', () => {
    const estreita = /\.p-perguntas\.estreita \{[^}]*--alto: (\d+)px/.exec(ler('interface/estilo/base.css'))
    expect(Number(estreita[1])).toBeGreaterThanOrEqual(44)                        // botões e campos têm a altura de --alto
    expect(Number(/\.estreita \.ot-a button \{ min-height: (\d+)px/.exec(ler('interface/estilo/casca.css'))[1])).toBeGreaterThanOrEqual(44)
    expect(ler('interface/iphone.css')).toMatch(/\.p-perguntas \.z-b[ ,][^{]*\{ min-height: 44px; min-width: 44px; \}/)
    expect(ler('interface/areas/iphone/estilo.css')).toMatch(/\.ip-horas \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, \d+px\)\)/)
  })

  it('onde os assuntos não cabem numa linha (janela estreita, iPhone deitado) eles descem de linha: nenhum some pela direita', () => {
    expect(ler('interface/estilo/casca.css')).toMatch(/\.p-perguntas \.ot-a \{ display: flex; flex-wrap: wrap; /)
  })
})

describe('o toque num aviso', () => {
  beforeEach(() => { acoesDosAgentes.fechar() })

  it('o aviso do Health pede a conversa: com o app aberto ela abre por cima, sem tirar a pessoa da tela em que está', () => {
    const abrir = vi.spyOn(acoesDosAgentes, 'abrir')
    const janela = { location: { hash: '#/sono' } }
    irPeloAviso(`/#/${CONVERSA}`, janela)
    expect(abrir).toHaveBeenCalledWith('conversa')
    expect(janela.location.hash).toBe('#/sono')
    abrir.mockRestore()
  })

  it('outro caminho do app vira o endereço da tela; o de teste ("/") leva à entrada', () => {
    const abrir = vi.spyOn(acoesDosAgentes, 'abrir')
    const janela = { location: { hash: '#/sono' } }
    irPeloAviso('/', janela)
    expect(janela.location.hash).toBe('#/')
    irPeloAviso('/#/avisos', janela)
    expect(janela.location.hash).toBe('#/avisos')
    expect(abrir).not.toHaveBeenCalled()
    abrir.mockRestore()
  })

  it('numa tela de fora (o termo que mudou, a carga) o toque espera no endereço, e a interface o lê ao abrir', () => {
    const abrir = vi.spyOn(acoesDosAgentes, 'abrir').mockImplementation(() => {})
    const janela = { location: { hash: '#/dormi' } }
    guardarToque('/#/conversa', janela)
    expect(janela.location.hash).toBe('#/conversa')
    expect(abrir).not.toHaveBeenCalled()
    abrir.mockRestore()
    expect(ler('nucleo/toque-aviso.js')).toContain('useEffect(() => (fora ? ouvirToque(guardarToque) : undefined), [fora])')
    // ouve exatamente enquanto a casca não desenha a interface, que tem o ouvido dela
    const casca = ler('main.jsx')
    expect(casca).toContain("useToqueForaDaInterface(s.fase !== 'dentro' || e.fase !== 'pronto' || !e.dias.length)")
    expect(casca.indexOf('useToqueForaDaInterface(s.fase')).toBeLessThan(casca.indexOf("if (s.fase === 'fora-do-ar'"))
  })

  it('com o app fechado o aparelho abre /#/conversa: a interface abre a conversa e devolve o endereço à tela inicial', () => {
    const fonte = ler('nucleo/toque-aviso.js')
    expect(fonte).toMatch(/String\(rota\)\.split\('\/'\)\[0\] !== CONVERSA/)
    expect(fonte).toMatch(/replaceState\(null, '', '#\/'\)[\s\S]*dispatchEvent\(new Event\('hashchange'\)\)[\s\S]*acoesDosAgentes\.abrir\('conversa'\)/)
    const raiz = ler('interface/index.jsx')
    expect(raiz.indexOf('  useAgentes()\n')).toBeGreaterThan(0)
    expect(raiz.indexOf('useToqueNoAviso(rota)')).toBeGreaterThan(raiz.indexOf('  useAgentes()\n'))   // useAgentes fecha o painel ao trocar de conta
    expect(ler('../../servidor/zay/avisos_app.py')).toMatch(/CONVERSA = "\/#\/conversa"/)
  })
})

describe('a sessão e os avisos', () => {
  it('entrar confere de quem é a assinatura deste navegador; sair desliga antes de a sessão acabar', () => {
    const sessao = ler('nucleo/sessao.js')
    expect(sessao).toMatch(/if \(fase === 'dentro'\) comecar\(\)/)
    expect(sessao).toMatch(/function comecar\(\) \{\s+mudar\(\{ fase: 'dentro', aviso: [^}]+ \}\)\s+carregar\(\)\s+entrou\(estado\.pessoa\)\s+\}/)
    const sair = sessao.slice(sessao.indexOf('export async function sair()'))
    expect(sair.indexOf('await saindo()')).toBeGreaterThan(0)
    expect(sair.indexOf('await saindo()')).toBeLessThan(sair.indexOf("await postar('/api/sair')"))
  })

  it('a ponte dos avisos é a do app (com os cabeçalhos dele) e a etiqueta é a da conta que entrou', () => {
    const aparelho = ler('nucleo/aparelho.js')
    expect(aparelho).toMatch(/configurarAvisos\(\{ pegar, postar, etiqueta: \(\) => etiqueta \}\)/)
    expect(aparelho).toMatch(/etiqueta = \(pessoa && pessoa\.etiqueta\) \|\| ''/)
    expect(aparelho).toMatch(/!\/ZayHealthApp\\\/\/\.test\(navigator\.userAgent \|\| ''\) && !import\.meta\.env\.DEV/)
    expect(aparelho).not.toMatch(/localStorage|sessionStorage|indexedDB/)      // o que o navegador lembra é só o que o motor guarda: a etiqueta
  })

  it('o termo do cadastro diz o que o aviso manda, e a quem', () => {
    const termo = ler('interface/termo.jsx')
    expect(termo).toContain('só vai o que você ligar: a IA, o Zay Hub ou os avisos no aparelho')
    expect(termo).toContain('só um aviso fixo (“Um agente terminou”), a hora e quantos avisos você ainda não viu, cifrados. Nenhuma medida nem nome vai junto.')
    expect(ler('../../servidor/zay/web.py')).toMatch(/TERMO = "2026-12-25\.2"/)
  })
})
