// O TERMO QUE MUDOU: quem já tem conta vê o que mudou desde o que ELA aceitou, aceita ou segue sem aceitar. "Agora não" vale para
// aquela pessoa e aquela versão, e nada é carregado nem aceito por ela enquanto não responde.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fingirNavegador, textoDe } from './apoio.js'

const { desenhados, casca, acao, assina } = vi.hoisted(() => ({ desenhados: [], casca: { raiz: null }, acao: { erro: '' }, assina: { loja: null } }))
vi.mock('react', async original => ({ ...await original(), useSyncExternalStore: (f, foto) => { assina.loja = f; return foto() }, useLayoutEffect() {} }))
// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('react-dom/client', () => ({ createRoot: () => ({ render: el => { casca.raiz = el } }) }))
vi.mock('../src/interface/acao.js', async original => {
  const a = await original()
  return { ...a, useAcao: () => [{ indo: false, erro: acao.erro }, fazer => fazer(), () => {}] }
})
const json = (corpo, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => corpo })
const assentar = () => new Promise(r => setTimeout(r, 20))
const AGORA = '2026-12-25.2'
let pedidos = []
let pessoa, recusa, guardado, trocada, segurar
let sessao, ponte, termo, Interface, Termo, TermoNovo, areaIA, loja
const responder = (rota, o = {}) => {
  pedidos.push([rota, o.body ? JSON.parse(o.body) : null])
  if (rota === '/api/sessao') { const r = json({ versao: 'x', termo: AGORA, logins: {}, pessoa }); return segurar ? segurar.then(() => r) : r }
  if (trocada) return json({ erro: 'outra conta entrou neste navegador', motivo: 'outra-conta' }, 409)
  if (rota === '/api/conta/termo') return recusa ? json(...recusa) : json({ ok: true, termo: AGORA })
  return json({ '/api/retrato': { dias: {}, trechosSono: [], marca: 'm' }, '/api/marcas': { marcas: {}, ignorados: {} }, '/api/diario': { refeicoes: [], agua: [], alimentos: [], metas: {} } }[rota] || {})
}
beforeAll(async () => {
  fingirNavegador(vi)
  vi.stubGlobal('setInterval', () => 0)
  vi.stubGlobal('fetch', responder)
  vi.stubGlobal('localStorage', { getItem: k => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v) }, removeItem: k => { delete guardado[k] } })
  document.getElementById = () => ({})
  sessao = await import('../src/nucleo/sessao.js')
  ponte = await import('../src/nucleo/ponte.js')
  loja = await import('../src/interface/loja.js')
  termo = await import('../src/interface/termo.jsx')
  Termo = termo.default;
  ({ TermoNovo } = await import('../src/interface/areas/entrada/index.jsx'))
  areaIA = (await import('../src/interface/areas/ia/index.jsx')).default
  Interface = (await import('../src/interface/index.jsx')).default
  await import('../src/main.jsx')
  loja.useLoja()
  assina.loja(() => {})                                  // a interface na tela: é o que liga o histórico das janelas
})
beforeEach(() => {
  pedidos = []; recusa = null; guardado = {}; trocada = false; segurar = null; acao.erro = ''; desenhados.length = 0
  pessoa = { etiqueta: 'da-ana', nome: 'Ana', email: 'ana@exemplo.com', estado: 'ativa', termo: '2026-12-25.1' }
})
const abrir = async () => { await sessao.conferirSessao(); await assentar(); return sessao.fotoSessao().fase }
const leu = () => pedidos.some(([r]) => r === '/api/retrato')
const aceites = () => pedidos.filter(([r]) => r === '/api/conta/termo').map(([, corpo]) => corpo)
const desenhar = el => { desenhados.length = 0; return textoDe(renderToString(el)) }
const comum = x => x.replace(/\s+/g, ' ')                         // textoDe junta os espaços, e o que não quebra vira espaço
/** O botão que a tela desenhou com este nome: devolve o que ele chama. */
const tocar = nome => desenhados.filter(([, p]) => p && p.children === nome && p.onClick).pop()[1].onClick()

describe('a pergunta ao abrir', () => {
  it('com o termo antigo, o app pergunta antes de abrir; aceitar manda a versão do texto mostrado e abre', async () => {
    expect(await abrir()).toBe('termo')
    expect(leu()).toBe(false)
    desenhar(React.createElement(TermoNovo))
    expect(desenhados.find(([T]) => T.name === 'Porta')[1].foco).toBe(true)      // a tela entrou no lugar de outra sem a pessoa pedir: começa no alto, com o foco no título
    await tocar('Li e aceito o termo')
    await assentar()
    expect(aceites()).toEqual([{ termoLido: termo.VERSAO_DO_TERMO }])
    expect([sessao.fotoSessao().fase, sessao.faltaAceitar(sessao.fotoSessao()), leu()]).toEqual(['dentro', false, true])
  })
  it('recusado pelo servidor, nada muda: continua na pergunta, com a recusa à vista', async () => {
    await abrir()
    recusa = [{ erro: 'recusado' }, 400]
    await expect(sessao.aceitarTermo('velha')).rejects.toThrow('recusado')
    expect([sessao.fotoSessao().fase, sessao.faltaAceitar(sessao.fotoSessao())]).toEqual(['termo', true])
    acao.erro = 'Recarregue a página.'
    expect(renderToString(React.createElement(TermoNovo))).toContain('role="alert">Recarregue a página.<')
  })
  it('"Agora não" abre o app sem aceitar e não pergunta de novo a ela; cada pessoa responde por si', async () => {
    await abrir()
    desenhar(React.createElement(TermoNovo))
    tocar('Agora não')
    await assentar()
    expect([sessao.fotoSessao().fase, sessao.faltaAceitar(sessao.fotoSessao()), leu(), aceites()]).toEqual(['dentro', true, true, []])
    expect(await abrir()).toBe('dentro')
    const ana = pessoa
    pessoa = { ...pessoa, etiqueta: 'da-bia' }
    expect(await abrir()).toBe('termo')
    sessao.adiarTermo()
    pessoa = ana
    expect(await abrir()).toBe('dentro')
    expect(guardado).toEqual({ 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA, 'da-bia': AGORA }) })      // só de quem e qual versão
  })
  it('o que ficou guardado estragado, ou do jeito antigo, só faz perguntar de novo', async () => {
    for (const x of ['da-ana 2026-12-25.2', 'null', '{']) {
      guardado = { 'zay-termo-depois': x }
      expect(await abrir(), x).toBe('termo')
    }
  })
  it('com o termo de agora, ou num cadastro novo, não há o que perguntar', async () => {
    pessoa.termo = AGORA
    expect(await abrir()).toBe('dentro')
    pessoa = { ...pessoa, estado: 'nova', termo: null }
    expect(await abrir()).toBe('cadastro')
  })
  it('a casca do app desenha a pergunta nessa fase, e a interface só depois', async () => {
    const telas = () => { desenhar(casca.raiz); return [TermoNovo, Interface].map(T => desenhados.some(([t]) => t === T)) }
    await abrir()
    expect(telas()).toEqual([true, false])
    sessao.adiarTermo()
    await assentar()
    expect(telas()[0]).toBe(false)
  })
})

describe('a conta que mudou no meio', () => {
  it('outra pessoa entrou neste navegador: nada é aceito por ela, e a tela diz de quem é agora', async () => {
    await abrir()
    expect(desenhar(React.createElement(TermoNovo))).toContain('Você entrou como ana@exemplo.com')
    recusa = [{ erro: 'outra conta entrou neste navegador', motivo: 'outra-conta' }, 409]
    pessoa = { ...pessoa, etiqueta: 'da-bia', email: 'bia@exemplo.com' }
    await expect(sessao.aceitarTermo(AGORA)).rejects.toThrow()
    await assentar()
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'termo', pessoa: { etiqueta: 'da-bia', termo: '2026-12-25.1' } })
    const t = desenhar(React.createElement(TermoNovo))
    expect(t).toContain('Você entrou como bia@exemplo.com')
    expect(t).toContain('Outra conta entrou neste navegador. Confira de quem é antes de aceitar.')
  })
  const OUTRA = 'Outra conta entrou neste navegador. Confira de quem é antes de aceitar.'
  const recusado = [{ erro: 'outra conta entrou neste navegador', motivo: 'outra-conta' }, 409]
  it('também com o app aberto, ao aceitar pela janela: a pergunta que volta é de outra pessoa, e diz isso', async () => {
    guardado = { 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA }) }
    expect(await abrir()).toBe('dentro')
    recusa = recusado
    pessoa = { ...pessoa, etiqueta: 'da-bia', email: 'bia@exemplo.com' }
    await expect(sessao.aceitarTermo(AGORA)).rejects.toThrow()
    await assentar()
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'termo', aviso: OUTRA, pessoa: { etiqueta: 'da-bia' } })
    recusa = null
    await sessao.aceitarTermo(AGORA)                       // leu de quem é e aceitou: o recado acaba ali
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'dentro', aviso: '' })
  })
  it('e no "Agora não", quando a conta trocada só aparece na primeira leitura', async () => {
    await abrir()
    trocada = true
    pessoa = { ...pessoa, etiqueta: 'da-bia', email: 'bia@exemplo.com' }
    sessao.adiarTermo()
    await assentar()
    trocada = false
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'termo', aviso: OUTRA, pessoa: { etiqueta: 'da-bia' } })
  })
  it('se a outra conta não tem o que responder, ou já saiu, o recado não aparece', async () => {
    for (const [outra, fase] of [[{ termo: AGORA }, 'dentro'], [{ estado: 'nova', termo: null }, 'cadastro'], [null, 'entrar']]) {
      pessoa = { etiqueta: 'da-ana', email: 'ana@exemplo.com', estado: 'ativa', termo: '2026-12-25.1' }
      recusa = null
      await abrir()
      recusa = recusado
      pessoa = outra && { ...pessoa, etiqueta: 'da-bia', ...outra }
      await expect(sessao.aceitarTermo(AGORA)).rejects.toThrow()
      await assentar()
      expect(sessao.fotoSessao(), fase).toMatchObject({ fase, aviso: '' })
    }
  })
  it('a sessão venceu: vai para a tela de entrar', async () => {
    await abrir()
    recusa = [{ erro: 'entre na sua conta', motivo: 'sem-sessao' }, 401]
    pessoa = null
    await expect(sessao.aceitarTermo(AGORA)).rejects.toThrow()
    await assentar()
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'entrar', aviso: 'A sua sessão terminou. Entre de novo.' })
    pessoa = { etiqueta: 'da-ana', email: 'ana@exemplo.com', estado: 'ativa', termo: '2026-12-25.1' }
    expect([await abrir(), sessao.fotoSessao().aviso]).toEqual(['termo', ''])                              // entrou: o recado não fica
  })
})

describe('por Ajustes > IA', () => {
  const janela = () => areaIA.janelas.termo({ n: 7 })
  it('abre numa janela, com as mesmas respostas: "Agora não" só fecha, e aceitar não recarrega o app', async () => {
    guardado = { 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA }) }
    expect(await abrir()).toBe('dentro')
    pedidos = []
    loja.acoes.abrir('termo')
    const n = loja.estado().janela.n
    const t = desenhar(areaIA.janelas.termo({ n }).corpo)
    expect(janela().titulo).toBe('O termo mudou')
    for (const x of [termo.SEGUE, termo.SEM_ACEITAR, 'O que acontece com os seus dados']) expect(t).toContain(comum(x))
    tocar('Agora não')
    expect([loja.estado().janela, aceites()]).toEqual([null, []])
    loja.acoes.abrir('termo')
    desenhar(areaIA.janelas.termo({ n: loja.estado().janela.n }).corpo)
    await tocar('Li e aceito o termo')
    await assentar()
    expect([aceites(), leu(), loja.estado().janela, sessao.faltaAceitar(sessao.fotoSessao())]).toEqual([[{ termoLido: AGORA }], false, null, false])
    expect(loja.estado().recado.texto).toBe('Termo aceito.')
  })
  it('quem aceitou em outro aparelho vê isso ao abrir a tela, sem recarregar; quem já aceitou aqui não pergunta', async () => {
    guardado = { 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA }) }
    await abrir()
    pessoa = { ...pessoa, termo: AGORA }
    pedidos = []
    await sessao.relerTermo()
    expect([sessao.faltaAceitar(sessao.fotoSessao()), pedidos.map(p => p[0])]).toEqual([false, ['/api/sessao']])
    await sessao.relerTermo()
    expect(pedidos).toHaveLength(1)
  })
  it('a resposta que saiu antes do aceite e chega depois não desfaz o que a tela diz', async () => {
    guardado = { 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA }) }
    await abrir()
    let soltar
    segurar = new Promise(r => { soltar = r })
    const lendo = sessao.relerTermo()
    await sessao.aceitarTermo(AGORA)
    soltar()
    await lendo
    expect(sessao.faltaAceitar(sessao.fotoSessao())).toBe(false)
  })
  it('a resposta que chega depois de outra pessoa entrar não muda o termo dela', async () => {
    guardado = { 'zay-termo-depois': JSON.stringify({ 'da-ana': AGORA }) }
    await abrir()
    pessoa = { ...pessoa, etiqueta: 'da-bia', termo: AGORA }
    await sessao.relerTermo()
    expect(sessao.fotoSessao().pessoa).toMatchObject({ etiqueta: 'da-ana', termo: '2026-12-25.1' })
    expect(ponte).toBeTruthy()
  })
})

describe('o que se diz', () => {
  const nomes = aceito => termo.novidadesDesde(aceito).map(n => n[1])
  it('só o que entrou desde a versão que a pessoa aceitou, e a última é a de agora', () => {
    const TODAS = ['Quem pode ver', 'IA', 'Zay Hub', 'Conversa e agentes', 'Avisos no aparelho', 'Os seus números, um a um']
    expect(nomes('2026-12-15')).toEqual(TODAS)
    expect(nomes(null)).toEqual(TODAS)
    expect(nomes('2026-12-15.4')).toEqual(TODAS.slice(3))
    expect(nomes('2026-12-24.2')).toEqual(TODAS.slice(4))
    expect(nomes('2026-12-25.1')).toEqual(TODAS.slice(5))
    expect(nomes(AGORA)).toEqual([])
    expect(termo.novidadesDesde(null).pop()[0]).toBe(termo.VERSAO_DO_TERMO)
  })
  it('as frases, palavra por palavra: é com elas que a pessoa decide', () => {
    expect(termo.novidadesDesde('2026-12-25.1')[0][2]).toBe('com a IA ligada, a conversa e os agentes passam a poder mandar a ela cada treino, cada noite, cada dia e cada pesagem, e as calorias e os nutrientes do que você comeu em cada dia.')
    expect(termo.SEGUE).toBe('Continuam sem sair: o seu nome, o seu e-\u2060mail, o lugar dos treinos, o texto das refeições e a medição minuto a minuto.')
    expect(termo.SEM_ACEITAR).toBe('Sem aceitar, o app funciona igual, e a conversa e os agentes mandam só o resumo: totais, médias, a noite mais curta, as medidas mais recentes, a água e a meta dela, e o primeiro e o último peso do período. Dá para aceitar depois, em Ajustes\u00a0>\u00a0IA.')
  })
  it('a tela traz o que mudou para esta pessoa, o que não sai, o que acontece sem aceitar e o termo inteiro', async () => {
    pessoa.termo = '2026-12-24.2'
    await abrir()
    const t = desenhar(React.createElement(TermoNovo))
    for (const [, oque, texto] of termo.novidadesDesde('2026-12-24.2')) expect(t).toContain(`${oque} : ${texto}`)
    expect(t).not.toContain('Zay Hub : nasce desligado. Se você criar a chave, a sua água do dia passa pelo Discord.')
    for (const x of [termo.SEGUE, termo.SEM_ACEITAR]) expect(t).toContain(comum(x))
    for (const [oque, texto] of termo.TERMO) expect(t).toContain(`${oque} : ${texto}`)
    expect(desenhados.some(([T]) => T === Termo)).toBe(true)
  })
  it('o um a um depende do termo que o servidor cobra por ele, e não de qualquer termo novo', () => {
    expect(readFileSync(new URL('../../servidor/zay/agentes_app.py', import.meta.url), 'utf8')).toContain(`\nTERMO_DO_DETALHE = "${termo.TERMO_DO_DETALHE}"`)
    const falta = t => termo.semDetalhe({ termo: t })
    expect(['', null, '2026-12-24.3', '2026-12-25.1', '2026-12-25.2', '2026-12-25.10', '2027-01-02.1'].map(falta)).toEqual([true, true, true, true, false, false, false])
    expect([termo.semDetalhe(null), termo.semDetalhe({})]).toEqual([false, false])
  })
})
