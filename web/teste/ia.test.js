// AJUSTES > IA: o que se diz sobre o que sai daqui, o que cada controle deixa fazer e quando, e a chave que nunca volta.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fingirNavegador, textoDe } from './apoio.js'

let ia = null              // o que o servidor disse sobre a IA (null: ainda não respondeu)
let tela = { agentes: null, conversaErro: '' }
vi.mock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => tela }))
let sessao = { pessoa: null, termo: '' }
vi.mock('../src/nucleo/sessao.js', async original => ({ ...await original(), useSessao: () => sessao }))
const { desenhados } = vi.hoisted(() => ({ desenhados: [] }))
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('../src/nucleo/ia-loja.js', () => ({ useEstadoIA: () => ia, lerIA() {}, guardarIA() {} }))

let L, Aba, agentesLoja, loja
const queixas = []
beforeAll(async () => {
  fingirNavegador(vi)
  vi.spyOn(console, 'error').mockImplementation(m => { if (!/useLayoutEffect does nothing on the server/.test(String(m))) queixas.push(String(m)) })
  L = await import('../src/interface/areas/ia/leituras.js')
  Aba = (await import('../src/interface/areas/ia/index.jsx')).default.abas.ia
  agentesLoja = await import('../src/nucleo/agentes-loja.js')
  loja = await import('../src/interface/loja.js')
})
afterAll(() => expect(queixas).toEqual([]))

const perfil = (id, rotulo, mais = {}) => ({ id, rotulo, modeloPadrao: `${id}-padrao`, modelo: `${id}-padrao`, modelos: [`${id}-padrao`, `${id}-outro`], final: '', ativo: false, ...mais })
const PERFIS = (mais = {}) => [perfil('anthropic', 'Anthropic (Claude)', mais.anthropic), perfil('openai', 'OpenAI'), perfil('gemini', 'Google Gemini'), perfil('deepseek', 'DeepSeek'),
  perfil('openrouter', 'OpenRouter', { modeloPadrao: '', modelo: '', modelos: [], ...mais.openrouter })]
const estado = (mais = {}) => ({ ligada: false, configurada: false, ativo: null, modelo: '', provedorRotulo: '', perfis: PERFIS(), ...mais })
const COM_CHAVE = { configurada: true, ativo: 'anthropic', modelo: 'anthropic-padrao', perfis: PERFIS({ anthropic: { final: 'WXYZ', ativo: true } }) }
const AGENTES = (mais = {}) => ({ agentes: [{ id: 1 }, { id: 2 }], uso: { hoje: 4, tokensMes: 8400 }, ajustes: { sozinhos: false, tetos: { agentes: 20, porDia: 30, tokensMes: 300000 },
  limites: { agentes: 20, porDia: 30, tokensMesMin: 10000, tokensMesMax: 2000000 }, ...mais } })
const html = () => renderToString(React.createElement(Aba))
const texto = () => textoDe(html())
/** O HTML do controle com este nome (chave, botão). */
const controle = nome => (html().match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${nome}.*?</button>`)) || [''])[0]
const travado = nome => { const c = controle(nome); if (!c) throw new Error(`não achei "${nome}"`); return / (?:disabled=""|aria-disabled="true")/.test(c.slice(0, c.indexOf('>') + 1)) }
beforeEach(() => { sessao = { pessoa: { termo: '2026-12-25.2' }, termo: '2026-12-25.2' }; ia = estado(); tela = { agentes: AGENTES(), conversaErro: '' } })

describe('o que se diz sobre o que sai daqui', () => {
  const VAI = 'Quando você toca em “Explicar com IA”, o servidor manda à empresa escolhida abaixo um resumo do dia em números arredondados: os sinais do corpo e a chance dos 7 dias anteriores; ou água, horários e porções das refeições, sono e metas.'
  const NUNCA = 'Nunca vão o seu nome, o seu e-\u2060mail, o lugar dos treinos, o que você escreveu que comeu, nem a medição minuto a minuto.'
  it('os textos de obrigação aparecem inteiros, com a IA desligada ou ligada', () => {
    for (const x of [estado(), estado(COM_CHAVE), estado({ ...COM_CHAVE, ligada: true })]) {
      ia = x
      for (const t of [VAI, NUNCA, 'Opcional. Explica em texto o alerta do corpo e o seu dia de alimentação e água.', 'A chave é sua: fica cifrada na sua conta e só o servidor a usa.',
        `O que você escreve na conversa ou num agente também vai a essa empresa. ${NUNCA} O recado fica dentro do app: não vai para o Discord.`]) {
        if (t.startsWith('A chave é sua') && !x.ativo) continue           // sem empresa escolhida não há campo de chave
        expect(texto()).toContain(t)
      }
    }
  })
  it('diz se o um a um vai junto, conforme o termo que a pessoa aceitou', () => {
    expect(texto()).toContain(L.TEXTOS.conversaManda)
    expect(texto()).not.toContain('Ler o termo novo')
    sessao = { pessoa: { termo: '2026-12-25.1' }, termo: '2026-12-25.2' }
    expect(L.TEXTOS.soResumo).toBe('A conversa e os agentes mandam só o resumo: totais, médias, a noite mais curta, as medidas mais recentes, a água e a meta dela, e o primeiro e o último peso do período. Para a IA ver cada treino, cada noite e cada dia, aceite o termo novo.')
    expect(texto()).toContain(L.TEXTOS.soResumo)
    expect(texto()).not.toContain(L.TEXTOS.conversaManda)
    expect(travado('Ler o termo novo')).toBe(false)
    desenhados.length = 0
    html()
    const { acoes } = loja
    const abrir = vi.spyOn(acoes, 'abrir').mockImplementation(() => {})
    desenhados.find(([, p]) => p && p.children === 'Ler o termo novo')[1].onClick()
    expect(abrir).toHaveBeenCalledWith('termo')
    abrir.mockRestore()
    // um termo novo sobre outro assunto não tira o um a um de quem já o aceitou
    sessao = { pessoa: { termo: '2026-12-25.2' }, termo: '2027-01-02.1' }
    expect(texto()).toContain(L.TEXTOS.conversaManda)
    expect(travado('Ler o termo novo')).toBe(false)
  })
  it('"e-mail" e "7 dias" não se partem no fim da linha', () => {
    for (const t of Object.values(L.TEXTOS)) expect(t).not.toMatch(/e-mail|\d (dias|minutos|horas)/)
    expect(L.TEXTOS.vai).toContain('7\u00a0dias')
  })
  it('sem empresa e sem chave, diz o que fazer', () => {
    expect(texto()).toContain('Escolha a empresa e guarde a sua chave abaixo. Depois ligue aqui.')
    expect(texto()).toContain('Escolha a empresa primeiro')
  })
  it('diz o que ainda falta para a IA responder', () => {
    expect(L.oQueFalta(estado(COM_CHAVE))).toBe(null)
    expect(L.oQueFalta(estado({ ligada: true, ativo: 'openai' }))).toMatch(/Falta a chave/)
    expect(L.oQueFalta(estado({ ativo: 'openrouter', perfis: PERFIS({ openrouter: { final: '7777' } }) }))).toMatch(/Falta dizer o modelo/)
  })
})

describe('o que cada controle deixa fazer', () => {
  it('ligar a IA pede chave; desligar, nunca', () => {
    expect(travado('Usar IA')).toBe(true)
    ia = estado(COM_CHAVE); expect(travado('Usar IA')).toBe(false)
    ia = estado({ ligada: true, ativo: 'openai' }); expect(travado('Usar IA')).toBe(false)
  })
  it('agentes sozinhos pedem a IA ligada e com chave; desligar, nunca', () => {
    const nome = 'Agentes podem trabalhar sozinhos'
    ia = estado(COM_CHAVE); expect(travado(nome)).toBe(true)
    expect(texto()).toContain('Para ligar, a IA precisa estar ligada e com chave. Sem ela, só os agentes com condição avisam, com um texto fixo do app.')
    ia = estado({ ...COM_CHAVE, ligada: true }); expect(travado(nome)).toBe(false)
    expect(texto()).toContain('Ligado, cada agente roda no horário dele, mesmo com o app fechado, e manda à empresa de IA escolhida acima o pedido que você escreveu nele e os números das consultas que você marcou. Desligado, só o “Testar agora” chama a IA.')
    ia = estado(); tela = { agentes: AGENTES({ sozinhos: true }), conversaErro: '' }; expect(travado(nome)).toBe(false)
  })
  it('tudo se configura com a IA desligada: empresa, chave, modelo e limites', () => {
    ia = estado(COM_CHAVE)
    for (const p of PERFIS()) expect(texto()).toContain(p.rotulo)
    expect(html()).toMatch(/type="password"/)
    expect(html()).toMatch(/role="combobox"/)
    for (const t of ['Quantos agentes posso ter', 'Execuções por dia, no máximo', 'Tokens por mês, no máximo']) expect(texto()).toContain(t)
    expect(travado('Ver os agentes')).toBe(false)
  })
  it('testar e apagar só com chave guardada; testar, só com modelo', () => {
    ia = estado({ ativo: 'openai' }); expect(texto()).not.toMatch(/Testar a chave|Apagar a chave/)
    ia = estado(COM_CHAVE); expect(travado('Testar a chave')).toBe(false)
    ia = estado({ ativo: 'openrouter', perfis: PERFIS({ openrouter: { final: '7777' } }) })
    expect(travado('Testar a chave')).toBe(true)
    expect(texto()).toContain('Para testar, diga o modelo.')
  })
})

describe('a chave', () => {
  it('só os quatro últimos caracteres aparecem, e o campo nasce vazio', () => {
    ia = estado(COM_CHAVE)
    expect(texto()).toContain('chave final WXYZ')
    expect(html()).toMatch(/<input[^>]*type="password"[^>]*value=""/)
  })
  it('nenhum arquivo da área guarda nada no aparelho, nem pede fora da ponte, nem usa controle do navegador', () => {
    const pasta = new URL('../src/interface/areas/ia/', import.meta.url)
    const fonte = readdirSync(pasta).map(f => readFileSync(new URL(f, pasta), 'utf8')).join('\n')
    expect(fonte).not.toMatch(/localStorage|sessionStorage|useRascunho|rascunho\.js|console\.|\bfetch\(|<select|<datalist|<details|window\.confirm/)
  })
})

describe('os limites dos agentes', () => {
  const lista = () => L.limites(AGENTES())
  const [AG, DIA, TOK] = [0, 1, 2]
  it('mostram o que já se usou, com o mês em palavras curtas', () => {
    expect(lista().map(l => l.uso)).toEqual(['2 criados até agora.', '4 execuções hoje.', '8,4 mil neste mês, entre agentes e conversa.'])
    expect(L.limites({ ...AGENTES(), agentes: [], uso: { hoje: 0, tokensMes: 0 } }).map(l => l.uso)).toEqual(['Nenhum criado ainda.', 'Nenhuma execução hoje.', 'Nada gasto neste mês.'])
  })
  it('aceitam número com ponto de milhar, inteiro e dentro da faixa do servidor', () => {
    expect(['20', '300.000', '1,5', '', 'x'].map(L.lerLimite)).toEqual([20, 300000, null, null, null])
    const l = lista()
    expect([L.erroDoLimite(l[AG], '1'), L.erroDoLimite(l[AG], '20'), L.erroDoLimite(l[TOK], '10.000'), L.erroDoLimite(l[TOK], '123.456')]).toEqual([null, null, null, null])
    expect([L.erroDoLimite(l[AG], '21'), L.erroDoLimite(l[DIA], '0'), L.erroDoLimite(l[TOK], '9.999')]).toEqual(['Vai de 1 a 20.', 'Vai de 1 a 30.', 'Vai de 10.000 a 2.000.000.'])
  })
  it('as setas andam um passo sem sair da faixa', () => {
    const l = lista()
    expect([L.andarLimite(l[AG], '20', 1), L.andarLimite(l[DIA], '1', -1), L.andarLimite(l[TOK], '300.000', 1), L.andarLimite(l[DIA], '', -1)]).toEqual(['20', '1', '310.000', '29'])
  })
  it('manda só o que mudou, e só se tudo servir', () => {
    expect(L.mudancaDosLimites(lista(), {})).toEqual({ mudou: false, valido: true, tetos: {} })
    expect(L.mudancaDosLimites(lista(), { porDia: '12', agentes: '20' })).toEqual({ mudou: true, valido: true, tetos: { porDia: 12 } })
    expect(L.mudancaDosLimites(lista(), { porDia: '12', agentes: '99' }).valido).toBe(false)
  })
  it('os agentes ainda não chegaram, ou a leitura falhou', () => {
    tela = { agentes: null, conversaErro: '' }; expect(texto()).toContain('Lendo os agentes…')
    tela = { agentes: null, conversaErro: 'Failed to fetch' }; expect(texto()).toContain('Sem conexão com o servidor. Tentar de novo')
  })
})

describe('o desenho em janela média', () => {
  const css = readFileSync(new URL('../src/interface/areas/ia/estilo.css', import.meta.url), 'utf8')
  it('uma coluna onde não cabem duas de 380 px, e nunca três: 40% de piso só deixa passar duas', () => {
    expect(css).toContain('.p-perguntas .z-sis-ia { grid-template-columns: repeat(auto-fit, minmax(min(100%, max(380px, 40%)), 1fr)); }')
    expect(css).not.toMatch(/grid-template-columns: 1fr 1fr/)
  })
  it('o campo do modelo tem um piso: sem lugar para o nome inteiro, é o botão que desce', () => {
    expect(Number(/\.ia-modelo \{ position: relative; flex: 1 1 (\d+)px/.exec(css)[1])).toBeGreaterThanOrEqual(210)
  })
})

describe('erros e estados', () => {
  it('ler, falhar ao ler', () => {
    ia = null; expect(texto()).toMatch(/Lendo…/)
    ia = { erro: 'Failed to fetch' }; expect(texto()).toMatch(/Sem conexão com o servidor\. Tentar de novo/)
    ia = { erro: 'muitas tentativas' }; expect(texto()).toMatch(/Não deu para ler: muitas tentativas\. Tentar de novo/)
  })
  it('o recado do servidor não manda procurar uma tela que já não existe', () => {
    expect(L.erroEmTexto(new Error('a IA recusou a chave: confira em Sistema > IA'))).toBe('A IA recusou a chave: confira aqui.')
    expect(L.erroEmTexto(new TypeError('Failed to fetch'))).toBe('Sem conexão com o servidor. Nada foi gravado.')
  })
  it('"Ver os agentes" pede o painel na lista de agentes (a loja abre a janela da conversa a partir dele)', () => {
    agentesLoja.acoesDosAgentes.abrir('agentes')
    expect(agentesLoja.fotoAgentes().painel).toEqual({ aba: 'agentes' })
  })
  it('subtítulos e dicas são frases, como nas outras abas: maiúscula no começo e ponto no fim', () => {
    for (const x of [estado(), estado(COM_CHAVE), estado({ ativo: 'openrouter' })]) {
      ia = x
      const frases = [...html().matchAll(/<\/h2><p>([^<]+)<\/p>|<small id="[^"]*">([^<]+)<\/small>/g)].map(m => m[1] || m[2])
      expect(frases.length).toBeGreaterThan(5)
      for (const f of frases) expect(f).toMatch(/^[A-ZÀ-Ú\d].*\.$/)
    }
  })
  it('regras da casa: sem travessão, todo botão é type="button", e nada vaza nome interno', () => {
    for (const x of [estado(), estado({ ...COM_CHAVE, ligada: true }), estado({ ativo: 'openrouter' })]) {
      ia = x
      expect(texto()).not.toMatch(/—|clique|undefined|NaN|\bnull\b/)
      expect((html().match(/<button/g) || []).length).toBe((html().match(/<button type="button"/g) || []).length)
    }
  })
})
