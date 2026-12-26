// CONVERSA E AGENTES (src/interface/areas/conversa): para onde um recado leva, o que cada situação da IA diz, a pergunta que
// não se perde, o que se grava nos agentes, e a tela inteira em HTML. O servidor é o de mentira da prévia, com dados inventados.
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AGENTES, AGORA, CATALOGO } from '../src/previa/agentes-exemplo.js'
import { criarServidor } from '../src/previa/servidor-conversa.js'
import { fingirNavegador, textoDe } from './apoio.js'

// o desenho em HTML, sem navegador, só tira a foto do momento: ninguém assina nada (`assinar` fica aqui para o teste que precisa da tela aberta)
let assinar
vi.mock('react', async original => ({ ...await original(), useSyncExternalStore: (a, foto) => { assinar = a; return foto() }, useLayoutEffect() {} }))
// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
const { desenhados } = vi.hoisted(() => ({ desenhados: [] }))
let conta = { termo: '2026-12-25.2' }
vi.mock('../src/nucleo/sessao.js', async original => ({ ...await original(), useSessao: () => ({ pessoa: conta }) }))
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})

let L, G, V, R, loja, agentesLoja, tela, Perguntar, servidor
beforeAll(async () => {
  fingirNavegador(vi)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
  vi.stubGlobal('fetch', (...a) => servidor.fetch(...a))
  L = await import('../src/interface/areas/conversa/leituras.js')
  G = await import('../src/interface/areas/conversa/gravacoes.js')
  V = await import('../src/interface/areas/conversa/envio.js')
  R = await import('../src/nucleo/rascunho.js')
  loja = await import('../src/interface/loja.js')
  agentesLoja = await import('../src/nucleo/agentes-loja.js')
  tela = (await import('../src/interface/areas/conversa/index.jsx')).default
  Perguntar = (await import('../src/interface/areas/conversa/perguntar.jsx')).default
})
async function reler() {
  await agentesLoja.lerAgentes()
  loja.acoes.limparRecado()                                 // sem tela ligada, a loja só refaz a foto quando algo dela muda
}
async function ligar(opcoes) {
  servidor = criarServidor(opcoes)
  R.limparRascunhos()
  await reler()
}
beforeEach(() => ligar())

const est = () => agentesLoja.fotoAgentes().estado
const recado = () => loja.estado().recado
const gravados = () => servidor.pedidos.filter(p => p.metodo !== 'GET')
const html = no => renderToStaticMarkup(no)
const janela = (tipo, j) => tela.janelas[tipo]({ tipo, n: 1, ...j }, loja.estado())
const textoDaJanela = (tipo, j) => { const x = janela(tipo, j); return `${x.titulo} ${textoDe(html(x.corpo))}` }

describe('para onde um recado leva', () => {
  const rotas = (telas, consultas) => L.destinosDe(telas, consultas, CATALOGO).map(d => d.rota)
  it('a tela da interface antiga vira a pergunta certa', () => {
    expect(rotas(['sono', 'coracao', 'treinos', 'alimentacao', 'habitos', 'tendencias'])).toEqual(['dormi', 'coracao', 'treinar', 'comi', 'falta', 'mudou'])
    expect(L.destinosDe(['alimentacao'], null, CATALOGO)[0].nome).toBe('Bebi e comi bem?')
  })
  it('peso mora em Sobre mim; passos, em "O que falta hoje?"', () => {
    const c = { ...CATALOGO, consultas: { ...CATALOGO.consultas, peso: { tela: 'habitos' }, atividade: { tela: 'treinos' }, treinos: { tela: 'treinos' } } }
    expect(L.destinosDe(['habitos'], ['peso'], c).map(d => d.rota)).toEqual(['perfil'])
    expect(L.destinosDe(['treinos'], ['atividade', 'treinos'], c).map(d => d.rota)).toEqual(['falta', 'treinar'])
  })
  it('a consulta um a um leva à mesma pergunta que o resumo do assunto dela', () => {
    const tela = { peso: 'habitos', pesagens: 'habitos', atividade: 'treinos', movimento_dia_a_dia: 'treinos', treinos: 'treinos', treino_a_treino: 'treinos', sono: 'sono', noite_a_noite: 'sono',
      recuperacao: 'coracao', coracao_dia_a_dia: 'coracao', agua: 'alimentacao', agua_dia_a_dia: 'alimentacao' }
    const c = { ...CATALOGO, consultas: Object.fromEntries(Object.entries(tela).map(([id, t]) => [id, { tela: t }])) }
    const leva = id => L.destinosDe([tela[id]], [id], c)
    for (const [resumo, umAUm] of [['peso', 'pesagens'], ['atividade', 'movimento_dia_a_dia'], ['treinos', 'treino_a_treino'], ['sono', 'noite_a_noite'], ['recuperacao', 'coracao_dia_a_dia'], ['agua', 'agua_dia_a_dia']]) {
      expect(leva(umAUm), umAUm).toEqual(leva(resumo))
      const fonte = readFileSync(new URL('../../servidor/zay/agentes_app.py', import.meta.url), 'utf8')
      expect(fonte).toMatch(new RegExp(`"${umAUm}": \\{[^}]*?\\}[^}]*?"tela": "${tela[umAUm]}"`, 's'))
    }
    expect(leva('pesagens')[0].rota).toBe('perfil')
    expect(leva('movimento_dia_a_dia')[0].rota).toBe('falta')
  })
  it('tela desconhecida leva ao começo, sem repetir e sem quebrar', () => {
    expect(rotas(['central', 'constructor', 'sono', 'sono'])).toEqual(['hoje', 'dormi'])
    expect(rotas(undefined)).toEqual([])
  })
})

describe('a IA desta conta, em palavras', () => {
  const com = (ia, mais = {}) => ({ ...est(), ia, ...mais })
  const LIGADA = { ligada: true, configurada: true }
  it('ligada e configurada: nada trava', () => {
    expect(L.podeEscrever(com(LIGADA))).toBe(true)
    expect(L.travaDaConversa(com(LIGADA))).toBe(null)
    expect(L.notaDoCampo(com(LIGADA))).toBe('Vai para a IA que você escolheu. Não é diagnóstico.')
  })
  it('desligada, sem chave e com o texto fechado são três motivos diferentes', () => {
    expect(L.travaDaConversa(com({ ligada: false, configurada: true }))).toMatchObject({ titulo: 'A IA está desligada', irParaIA: true })
    expect(L.travaDaConversa(com({ ligada: false, configurada: false }))).toMatchObject({ titulo: 'Falta configurar a IA', irParaIA: true })
    expect(L.travaDaConversa(com(LIGADA, { textoLivre: false }))).toMatchObject({ irParaIA: false })
    expect(L.podeEscrever(com(LIGADA, { textoLivre: false }))).toBe(false)
  })
  it('um agente com condição avisa sem IA; sem condição, só quando a pessoa pede', () => {
    const [agua, semana, falhou] = AGENTES
    const semIA = com({ ligada: false, configurada: false })
    expect(L.linhaDoAgente(agua, semIA, AGORA).texto).toBe('Próxima: hoje, 16:00')
    expect(L.linhaDoAgente(semana, semIA, AGORA).texto).toBe('Por enquanto, só quando você pedir')
    expect(L.linhaDoAgente(semana, com(LIGADA, { ajustes: { sozinhos: true, tetos: {} } }), AGORA).texto).toBe('Próxima: domingo, 20:00')
    expect(L.linhaDoAgente(falhou, semIA, AGORA)).toEqual({ texto: 'Pausado: falhou 3 vezes seguidas', ruim: true })
    expect(L.linhaDoAgente({ ...agua, ativo: false }, semIA, AGORA).texto).toBe('Pausado')
  })
  it('mais de nove é "9+"', () => { expect([1, 9, 10, 200].map(L.contagem)).toEqual(['1', '9', '9+', '9+']) })
  it('a frase do servidor vira frase, e o lugar que ele chama de Sistema é Ajustes; a do agente não é tocada', () => {
    expect(L.fraseDoErro(new Error('a IA recusou a chave: confira em Sistema > IA'))).toBe('A IA recusou a chave: confira em Ajustes > IA.')
    expect(L.fraseDoErro(new TypeError('Failed to fetch'))).toBe('Sem conexão com o servidor. Tente de novo.')
    expect(L.fraseDoErro('Load failed')).toBe('Sem conexão com o servidor. Tente de novo.')
    expect(L.textoDaVez({ situacao: 'ok', texto: 'veja em Sistema > IA' })).toBe('veja em Sistema > IA')
  })
  it('editar um agente semanal traz também a hora e o dia dos outros tipos', () => {
    expect(L.paraEditar({ id: 'x', quando: { tipo: 'manual', hora: null } }).quando).toMatchObject({ tipo: 'manual', dias: expect.any(Array), hora: expect.any(String), dia: expect.any(Number) })
  })
})

describe('a pergunta não se perde', () => {
  it('enviada: sai do campo e a resposta entra na conversa', async () => {
    V.escrever('  e o sono profundo?  ')
    const indo = V.enviar()
    expect(R.lerRascunho('conversa')).toBe(undefined)
    await indo
    expect(gravados()).toEqual([{ metodo: 'POST', url: '/api/agentes/conversa', corpo: { texto: 'e o sono profundo?' } }])
    expect(est().conversa.slice(-2).map(m => m.de)).toEqual(['pessoa', 'sistema'])
  })
  it('recusada: o texto volta para o campo, com o que a pessoa já tinha começado a escrever depois', async () => {
    servidor.recusar('/api/agentes/conversa', 502, 'a IA não respondeu')
    V.escrever('primeira')
    const indo = V.enviar()
    V.escrever('segunda')
    await indo
    expect(R.lerRascunho('conversa')).toBe('primeira\nsegunda')
    expect(recado()).toMatchObject({ erro: true, texto: 'A pergunta não foi enviada. A IA não respondeu.' })
  })
  it('vazia, ou com outra a caminho, não vai', async () => {
    V.escrever('   ')
    await V.enviar()
    expect(gravados()).toEqual([])
    V.escrever('uma')
    const indo = V.enviar()
    V.escrever('outra')
    await V.enviar()
    await indo
    expect(gravados().map(p => p.corpo.texto)).toEqual(['uma'])
    expect(R.lerRascunho('conversa')).toBe('outra')
  })
})

describe('o que se grava', () => {
  const agente = id => est().agentes.find(a => a.id === id)
  it('ligar e pausar têm volta, e um formulário pela metade continua valendo', async () => {
    R.guardarRascunho('agente:a1', { ...L.paraEditar(agente('a1')), nome: 'Mudando' })
    await G.alternar('a1', false)
    expect(agente('a1').ativo).toBe(false)
    expect(recado().texto).toBe('“Água abaixo da meta” pausado.')
    expect(R.lerRascunho('agente:a1')).toMatchObject({ nome: 'Mudando', ativo: false, revisao: agente('a1').revisao })
    await recado().desfazer()
    expect(agente('a1').ativo).toBe(true)
  })
  it('agente novo nasce pausado, e a fala que o montou passa a levar a ele', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    R.guardarRascunho('agente:fala:m9', r)
    const { salvo } = await G.salvar(r, { chave: 'agente:fala:m9', mensagem: 'm9' })
    expect(agente(salvo.id).ativo).toBe(false)
    expect(gravados()[0].corpo.ativo).toBe(false)
    expect(R.lerRascunho('agente:fala:m9')).toBe(undefined)
    expect(est().rascunhosSalvos.m9).toBe(salvo.id)
  })
  it('o que se escreveu enquanto gravava fica no rascunho, e a resposta diz que ficou', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    const indo = G.salvar(r, { chave: 'agente:novo' })
    R.guardarRascunho('agente:novo', { ...r, nome: 'Outro nome' })
    const x = await indo
    expect(x).toMatchObject({ mudou: true, salvo: { nome: r.nome } })
    expect(R.lerRascunho(x.chave).nome).toBe('Outro nome')
    R.guardarRascunho('agente:novo', { ...r })
    expect((await G.salvar(r, { chave: 'agente:novo' })).mudou).toBe(false)
    expect(R.lerRascunho('agente:novo')).toBe(undefined)
  })
  it('fechou o formulário com mais coisa escrita: ela é do agente que nasceu, e criar outro começa em branco', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    const indo = G.salvar(r, { chave: 'agente:novo' })
    R.guardarRascunho('agente:novo', { ...r, nome: 'Com mais coisa' })
    const { salvo } = await indo
    const [quantos, dele] = [est().agentes.length, `agente:${salvo.id}`]
    expect(R.lerRascunho(dele)).toMatchObject({ id: salvo.id, revisao: salvo.revisao, ativo: false })
    expect(R.lerRascunho('agente:novo')).toBe(undefined)
    expect((await G.salvar(R.lerRascunho(dele), { chave: dele })).salvo).toMatchObject({ id: salvo.id, nome: 'Com mais coisa' })
    expect(est().agentes).toHaveLength(quantos)
    expect(R.lerRascunho(dele)).toBe(undefined)
  })
  it('a resposta se perdeu depois de o servidor criar: a tela acha o agente que nasceu, na hora ou ao salvar de novo, e não cria outro', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    const antes = est().agentes.length
    const verdade = servidor.fetch
    let semRede = false
    const cortar = () => { servidor.fetch = async (url, o = {}) => {
      if (semRede) throw new TypeError('Failed to fetch')
      const x = await verdade(url, o)
      if (url === '/api/agentes' && o.method === 'POST') { semRede = 'depois' in cortar; throw new TypeError('Failed to fetch') }
      return x
    } }
    cortar()
    expect(await G.salvar(r, { chave: 'agente:novo' })).toMatchObject({ mudou: false, salvo: { nome: r.nome } })
    expect(est().agentes).toHaveLength(antes + 1)
    cortar.depois = true                                       // agora a rede não volta logo: nem a lista dá para ler
    R.guardarRascunho('agente:novo', r)
    expect(await G.salvar(r, { chave: 'agente:novo' })).toMatchObject({ erro: 'Sem conexão com o servidor. Tente de novo.' })
    expect(await G.salvar(r, { chave: 'agente:novo' })).toMatchObject({ erro: 'Sem conexão com o servidor. Tente de novo.' })
    expect(R.lerRascunho('agente:novo')).toBe(r)
    semRede = false
    servidor.fetch = verdade
    const { salvo } = await G.salvar({ ...r, nome: 'Com outro nome' }, { chave: 'agente:novo' })
    expect(est().agentes).toHaveLength(antes + 2)
    expect(agente(salvo.id).nome).toBe('Com outro nome')
  })
  it('salvar duas vezes com a gravação no ar cria um agente só; depois dela, outro igual pode nascer', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    const [um, dois] = await Promise.all([G.salvar(r, {}), G.salvar(structuredClone(r), {})])
    expect(gravados()).toHaveLength(1)
    expect(dois.salvo.id).toBe(um.salvo.id)
    expect((await G.salvar(r, {})).salvo.id).not.toBe(um.salvo.id)
  })
  it('recusado, não fica preso: salvar de novo vai ao servidor', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    servidor.recusar('/api/agentes', 500, 'o disco está cheio')
    expect(await G.salvar(r, {})).toMatchObject({ erro: 'O disco está cheio.' })
    expect((await G.salvar(r, {})).salvo).toBeTruthy()
  })
  it('outra tela mudou o agente: conta, guarda o que foi digitado e devolve a revisão nova', async () => {
    const r = L.paraEditar(agente('a1'))
    servidor.estado.agentes[0].revisao = 7
    R.guardarRascunho('agente:a1', r)
    const x = await G.salvar(r, { chave: 'agente:a1' })
    expect(x).toMatchObject({ revisao: 7, erro: expect.stringContaining('mudou em outra tela') })
    expect(R.lerRascunho('agente:a1')).toBe(r)
    expect((await G.salvar({ ...r, revisao: x.revisao }, { chave: 'agente:a1' })).salvo.revisao).toBe(8)
  })
  it('apagar não oferece Desfazer: o servidor não tem volta', async () => {
    await G.apagar('a1')
    expect(agente('a1')).toBe(undefined)
    expect(recado()).toMatchObject({ texto: 'Agente apagado.', desfazer: null })
  })
  it('recusa do servidor aparece e nada muda na tela', async () => {
    servidor.recusar('/api/agentes/conversa/limpar', 500, 'o disco está cheio')
    await G.limpar()
    expect(recado()).toMatchObject({ texto: 'O disco está cheio.', erro: true })
    expect(est().conversa.length).toBeGreaterThan(0)
  })
})

describe('o formulário, com o servidor devagar', () => {
  /** Abre o formulário numa janela de verdade e toca em Salvar; `antes`: o que a pessoa faz enquanto o servidor não responde. */
  const salvarE = async antes => {
    loja.useLoja()
    const largar = assinar(() => {})
    loja.acoes.sub('conversa', { aba: null, aberto: null })
    loja.acoes.abrir('conversa')
    loja.acoes.abrir('agente', { empilha: true, chave: 'agente:novo', dados: { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined } })
    desenhados.length = 0
    const j = loja.estado().janela
    html(tela.janelas.agente(j, loja.estado()).corpo)
    const salvar = desenhados.findLast(([, p]) => p.children === 'Salvar' && p.onClick)[1]
    const indo = salvar.onClick()
    antes()
    await indo
    const e = loja.estado()
    const fim = { janelas: e.janelas.map(x => x.tipo), aba: e.sub.conversa.aba }
    while (loja.estado().janelas.length) loja.acoes.fechar()
    largar()
    return fim
  }
  it('fecha o formulário e mostra o agente criado', async () => {
    expect(await salvarE(() => {})).toEqual({ janelas: ['conversa'], aba: 'agentes' })
  })
  it('quem já fechou o formulário fica onde está: a conversa não fecha nem muda de aba', async () => {
    expect(await salvarE(() => loja.acoes.fechar())).toEqual({ janelas: ['conversa'], aba: null })
  })
  it('a refeição que a pessoa abriu nesse meio-tempo também fica', async () => {
    expect(await salvarE(() => { loja.acoes.fechar(); loja.acoes.fechar(); loja.acoes.abrir('refeicao') })).toEqual({ janelas: ['refeicao'], aba: null })
  })
  it('com o agente novo ainda no ar, o formulário dele não abre: o que se escrevesse ali podia parar em outro agente', async () => {
    const r = { ...L.paraEditar(CATALOGO.modelos[0]), id: undefined }
    const largar = (loja.useLoja(), assinar(() => {}))
    const indo = G.salvar(r, { chave: 'agente:novo' })
    G.abrirFormulario(r, 'agente:novo')
    expect([loja.estado().janelas.length, recado().texto]).toEqual([0, 'O agente ainda está sendo salvo. Espere um instante.'])
    G.abrirFormulario(L.paraEditar(est().agentes[0]), `agente:${est().agentes[0].id}`)          // os outros abrem
    expect(loja.estado().janela).toMatchObject({ tipo: 'agente', chave: `agente:${est().agentes[0].id}` })
    loja.acoes.fechar()
    await indo
    G.abrirFormulario(r, 'agente:novo', { daIA: true })
    expect(loja.estado().janela).toMatchObject({ chave: 'agente:novo', daIA: true })
    loja.acoes.fechar()
    largar()
  })
  describe('a resposta se perdeu e a rede ficou fora', () => {
    const novo = m => ({ ...L.paraEditar(CATALOGO.modelos[0]), id: undefined, ...m })
    const nomes = () => est().agentes.map(a => a.nome)
    let [verdade, largar] = []
    /** Salva `r` em 'agente:novo': o servidor cria, a resposta cai, e nem a lista dá para ler. A rede volta em seguida. */
    const perder = async (r, onde = {}) => {
      let fora = false
      verdade = servidor.fetch
      servidor.fetch = async (url, o = {}) => {
        if (fora) throw new TypeError('Failed to fetch')
        await verdade(url, o)
        fora = true
        throw new TypeError('Failed to fetch')
      }
      R.guardarRascunho('agente:novo', r)
      expect((await G.salvar(r, { chave: 'agente:novo', ...onde })).erro).toMatch('Sem conexão')
      servidor.fetch = verdade
    }
    const reler = () => import('../src/nucleo/agentes-loja.js').then(m => m.relerAgentes())
    const ultimo = nome => est().agentes.findLast(a => a.nome === nome)
    /** Muda pela lista, ou em outro aparelho, o agente que nasceu. */
    const mudarLa = (a, m) => G.salvar({ ...L.paraEditar(a), ...m }, { chave: `agente:${a.id}` })
    beforeEach(() => { loja.useLoja(); largar = assinar(() => {}) })
    afterEach(() => { while (loja.estado().janelas.length) loja.acoes.fechar(); largar() })

    it('cancelou: o próximo agente é outro, e não passa por cima do que nasceu', async () => {
      const quantos = nomes().length
      await perder(novo({ nome: 'Zebra' }))
      R.largarRascunho('agente:novo')
      G.desistir('agente:novo')
      const { salvo } = await G.salvar(novo({ nome: 'Girafa' }), { chave: 'agente:novo' })     // o mesmo pedido, com outro nome
      expect(nomes()).toHaveLength(quantos + 2)
      expect([nomes().includes('Zebra'), salvo.nome]).toEqual([true, 'Girafa'])
    })
    it('cancelou antes de a resposta se perder: também', async () => {
      const r = novo({ nome: 'Zebra' })
      verdade = servidor.fetch
      servidor.fetch = async (url, o = {}) => { const x = await verdade(url, o); if (o.method === 'POST') { G.desistir('agente:novo'); throw new TypeError('Failed to fetch') } return x }
      await G.salvar(r, { chave: 'agente:novo' })
      servidor.fetch = verdade
      await G.salvar(novo({ nome: 'Girafa' }), { chave: 'agente:novo' })
      expect(nomes()).toEqual(expect.arrayContaining(['Zebra', 'Girafa']))
    })
    it('a lista já o mostra: criar outro abre em branco, e o que se escreveu a mais espera na edição dele', async () => {
      const r = novo({ nome: 'Zebra' })
      for (const mais of [false, true]) {
        await perder(r)
        if (mais) R.guardarRascunho('agente:novo', { ...r, avisar: 'so_se_importante' })
        await reler()
        const zebra = ultimo('Zebra')
        expect((recado() || {}).texto === '“Zebra” já foi criado. O que você escreveu depois está na edição dele.').toBe(mais)
        G.abrirFormulario(novo({ nome: '' }), 'agente:novo')
        expect(loja.estado().janela).toMatchObject({ tipo: 'agente', chave: 'agente:novo' })
        expect(R.lerRascunho('agente:novo')).toBe(undefined)
        if (mais) expect(R.lerRascunho(`agente:${zebra.id}`)).toMatchObject({ id: zebra.id, revisao: zebra.revisao, avisar: 'so_se_importante' })
        else expect(R.lerRascunho(`agente:${zebra.id}`)).toBe(undefined)
        loja.acoes.fechar()
        await G.salvar(novo({ nome: 'Girafa' }), { chave: 'agente:novo' })
        expect(est().agentes.find(a => a.id === zebra.id).nome).toBe('Zebra')
      }
      expect(recado().texto).toBe('Agente criado, pausado.')
    })
    it('montado pela conversa: a fala passa a levar a ele, em vez de abrir outro igual', async () => {
      const r = novo({ nome: 'Zebra' })
      await perder(r, { mensagem: 'm77' })
      await reler()
      expect(est().rascunhosSalvos.m77).toBe(ultimo('Zebra').id)   // assim que a lista chega: ninguém precisa tocar em nada
      // com o formulário ainda aberto quando a lista chega, é o toque seguinte que descobre
      await perder({ ...r, nome: 'Girafa' }, { mensagem: 'm78' })
      loja.acoes.abrir('agente', { chave: 'agente:novo', mensagem: 'm78' })
      await reler()
      expect(est().rascunhosSalvos.m78).toBe(undefined)
      loja.acoes.fechar()
      G.abrirFormulario(r, 'agente:novo', { daIA: true, mensagem: 'm78' })
      expect([loja.estado().janelas.length, recado().texto]).toEqual([0, '“Girafa” já foi criado.'])
      expect(est().rascunhosSalvos.m78).toBe(ultimo('Girafa').id)
    })
    it('mudou depois de nascer, com o formulário ainda aberto: salvar de novo avisa antes de passar por cima', async () => {
      const r = novo({ nome: 'Zebra' })
      await perder(r)
      loja.acoes.abrir('agente', { chave: 'agente:novo' })
      await reler()
      const { id } = ultimo('Zebra')
      await mudarLa(ultimo('Zebra'), { nome: 'Zebra de lá', quando: { ...r.quando, hora: '06:15' } })
      expect((await G.salvar(r, { chave: 'agente:novo' })).erro).toMatch('mudou em outra tela')
      expect(est().agentes.find(a => a.id === id)).toMatchObject({ nome: 'Zebra de lá', quando: { hora: '06:15' } })
      const quantos = nomes().length
      expect((await G.salvar(r, { chave: 'agente:novo' })).salvo).toMatchObject({ id, nome: 'Zebra' })
      expect(nomes()).toHaveLength(quantos)
    })
    it('mudou pela lista depois de nascer: criar outro abre em branco, sem dizer que há texto e sem mexer nele', async () => {
      await perder(novo({ nome: 'Zebra' }))
      await reler()
      const zebra = ultimo('Zebra')
      await mudarLa(zebra, { instrucao: 'Outro pedido.' })
      loja.acoes.avisar('nada')
      G.abrirFormulario(novo({ nome: '' }), 'agente:novo')
      expect([R.lerRascunho('agente:novo'), R.lerRascunho(`agente:${zebra.id}`), recado().texto]).toEqual([undefined, undefined, 'nada'])
    })
    it('outro agente com o mesmo nome e o mesmo pedido não é ele: nem o desta tela, igual ou não, nem o de outro aparelho', async () => {
      const [A, B] = ['agente:rascunho:mA', 'agente:rascunho:mB']
      const semRede = async r => {
        const deFato = servidor.fetch
        servidor.fetch = async () => { throw new TypeError('Failed to fetch') }
        await G.salvar(r, { chave: A, mensagem: 'mA' })
        servidor.fetch = deFato
      }
      for (const hora of ['07:00', '09:00']) {               // B com outra hora; e B igual a A em tudo
        const a = novo({ nome: `Da IA ${hora}`, quando: { ...novo().quando, tipo: 'diario', hora: '09:00' } })
        await semRede(a)
        R.guardarRascunho(A, { ...a, quando: { ...a.quando, hora: '06:15' } })
        const { salvo } = await G.salvar({ ...a, quando: { ...a.quando, hora } }, { chave: B, mensagem: 'mB' })
        expect([est().rascunhosSalvos.mA, est().rascunhosSalvos.mB]).toEqual([undefined, salvo.id])
        await reler()
        expect(R.lerRascunho(A).quando.hora).toBe('06:15')
        expect(R.lerRascunho(`agente:${salvo.id}`)).toBe(undefined)
        expect((await G.salvar(R.lerRascunho(A), { chave: A })).salvo.id).not.toBe(salvo.id)
      }
      const m = novo({ nome: 'De modelo', quando: { ...novo().quando, tipo: 'diario', hora: '06:15' } })
      await semRede(m)
      const deLa = await agentesLoja.acoesDosAgentes.salvar({ ...m, quando: { ...m.quando, hora: '21:45' } })
      const { salvo } = await G.salvar(m, { chave: A })
      expect(salvo.id).not.toBe(deLa.id)
      expect(est().agentes.find(x => x.id === deLa.id).quando.hora).toBe('21:45')
    })
    it('só um parâmetro da condição ou da consulta muda: é outro agente; e o que o servidor completa não conta', async () => {
      const r = novo({ nome: 'Pouca água', condicao: { id: 'agua_abaixo', params: { porcento: 50, dias: null } }, consultas: [{ id: 'sono', params: {} }] })
      loja.acoes.abrir('agente', { chave: 'agente:novo' })   // com o formulário aberto: é salvar de novo que procura
      const deFato = servidor.fetch
      servidor.fetch = async () => { throw new TypeError('Failed to fetch') }
      await G.salvar(r, { chave: 'agente:novo' })
      servidor.fetch = deFato
      const deLa = await agentesLoja.acoesDosAgentes.salvar({ ...r, condicao: { ...r.condicao, params: { porcento: 90, dias: 7 } } })
      const { salvo } = await G.salvar(r, { chave: 'agente:novo' })
      expect(salvo.id).not.toBe(deLa.id)
      const quantos = nomes().length
      servidor.fetch = async (url, o = {}) => {              // chega, e o servidor completa com o padrão o que faltava
        if (o.method !== 'POST') return deFato(url, o)
        const d = JSON.parse(o.body)
        await deFato(url, { ...o, body: JSON.stringify({ ...d, condicao: { ...d.condicao, params: { ...d.condicao.params, dias: 7 } }, consultas: [{ id: 'sono', params: { dias: 14 } }] }) })
        throw new TypeError('Failed to fetch')
      }
      const outro = await G.salvar({ ...r, nome: 'Pouca água 2' }, { chave: 'agente:novo' })
      servidor.fetch = deFato
      expect([outro.salvo.nome, nomes().length]).toEqual(['Pouca água 2', quantos + 1])
      loja.acoes.fechar()
    })
    it('outra criação no ar não segura o que já nasceu: criar outro abre em branco, e não por cima dele', async () => {
      const r = novo({ nome: 'Zebra' })
      await perder(r)
      const deFato = servidor.fetch
      let soltar
      servidor.fetch = (url, o = {}) => (o.method === 'POST' ? new Promise(ok => { soltar = () => ok(deFato(url, o)) }) : deFato(url, o))
      const modelo = G.salvar(novo({ nome: 'Girafa' }), { chave: 'agente:modelo:x' })
      await reler()
      expect(R.lerRascunho('agente:novo')).toBe(undefined)
      G.abrirFormulario(novo({ nome: '' }), 'agente:novo')
      loja.acoes.fechar()
      soltar()
      expect((await modelo).salvo.nome).toBe('Girafa')
      servidor.fetch = deFato
    })
    it('a fala da conversa, cancelada com o pedido no ar e a resposta perdida: o Salvar do cartão não cria outro igual', async () => {
      const onde = { chave: 'agente:fala:m9', mensagem: 'm9' }
      const deFato = servidor.fetch
      for (const semRede of [false, true]) {                 // a releitura logo depois consegue, ou também cai
        const r = novo({ nome: `Da IA ${semRede}` })
        const quantos = nomes().length
        let caiu = false
        servidor.fetch = async (url, o = {}) => {
          if (caiu && semRede) throw new TypeError('Failed to fetch')
          const x = await deFato(url, o)
          if (o.method !== 'POST') return x
          G.desistir(onde.chave)
          caiu = true
          throw new TypeError('Failed to fetch')
        }
        const um = await G.salvar(r, { ...onde })
        servidor.fetch = deFato
        expect(!!um.erro).toBe(semRede)
        if (semRede) expect((await G.salvar(r, { ...onde })).salvo.nome).toBe(r.nome)
        expect(nomes()).toHaveLength(quantos + 1)
        expect(est().rascunhosSalvos.m9).toBe(ultimo(r.nome).id)
      }
    })
    it('cancelou o formulário da fala com outro nome no ar: o Salvar do cartão espera, e a fala tem um agente só', async () => {
      const onde = { chave: 'agente:fala:m8', mensagem: 'm8' }
      const deFato = servidor.fetch
      for (const cai of [false, true]) {
        const [daIA, mudado] = [novo({ nome: `Da IA ${cai} m8` }), novo({ nome: `Zebra ${cai} m8` })]
        const quantos = nomes().length
        let soltar
        servidor.fetch = (url, o = {}) => (o.method === 'POST'
          ? new Promise((ok, falha) => { soltar = async () => { const x = await deFato(url, o); if (cai) falha(new TypeError('Failed to fetch')); else ok(x) } }) : deFato(url, o))
        const um = G.salvar(mudado, { ...onde })
        G.desistir(onde.chave)
        expect(await G.salvar(daIA, { ...onde })).toEqual({ erro: 'O agente ainda está sendo salvo. Espere um instante.' })
        soltar()
        expect((await um).salvo.nome).toBe(mudado.nome)
        expect(nomes()).toHaveLength(quantos + 1)
        expect(est().rascunhosSalvos.m8).toBe(ultimo(mudado.nome).id)
        servidor.fetch = deFato
      }
    })
    it('mudou em outro aparelho antes de a lista chegar: a edição com o texto a mais avisa antes de passar por cima', async () => {
      const r = novo({ nome: 'Zebra' })
      await perder(r)
      R.guardarRascunho('agente:novo', { ...r, instrucao: 'Texto a mais.' })
      const { agentes } = await (await servidor.fetch('/api/agentes', { headers: {} })).json()
      const a = agentes.findLast(x => x.nome === 'Zebra')
      await agentesLoja.acoesDosAgentes.salvar({ ...L.paraEditar(a), quando: { ...L.paraEditar(a).quando, tipo: 'diario', hora: '21:45' } })
      const dele = `agente:${a.id}`
      expect(R.lerRascunho(dele).instrucao).toBe('Texto a mais.')
      const um = await G.salvar(R.lerRascunho(dele), { chave: dele })
      expect(um.erro).toMatch('mudou em outra tela')
      expect(ultimo('Zebra').quando.hora).toBe('21:45')
      expect((await G.salvar({ ...R.lerRascunho(dele), revisao: um.revisao }, { chave: dele })).salvo.instrucao).toBe('Texto a mais.')
    })
    it('Salvar no cartão logo depois de cancelar o formulário: vale o segundo pedido', async () => {
      const deFato = servidor.fetch
      servidor.fetch = async () => { throw new TypeError('Failed to fetch') }
      const r = novo({ nome: 'Zebra' })
      await G.salvar(r, { chave: 'agente:novo' })
      servidor.fetch = deFato
      const quantos = nomes().length
      const cancelada = G.salvar(r, { chave: 'agente:novo' })
      G.desistir('agente:novo')
      const doCartao = G.salvar(r, { chave: 'agente:novo' })
      expect(await cancelada).toEqual({ largou: true })
      expect((await doCartao).salvo.nome).toBe('Zebra')
      expect(nomes()).toHaveLength(quantos + 1)
    })
    it('a edição dele já tem outra coisa escrita: nenhuma das duas some', async () => {
      const r = novo({ nome: 'Zebra' })
      await perder(r)
      loja.acoes.abrir('agente', { chave: 'agente:novo' })
      R.guardarRascunho('agente:novo', { ...r, instrucao: 'Texto a mais.' })
      await reler()
      loja.acoes.fechar()
      const dele = `agente:${ultimo('Zebra').id}`
      R.guardarRascunho(dele, { ...L.paraEditar(ultimo('Zebra')), nome: 'Zebra 2' })
      G.abrirFormulario(novo({ nome: '' }), 'agente:novo')
      expect([R.lerRascunho('agente:novo').instrucao, R.lerRascunho(dele).nome]).toEqual(['Texto a mais.', 'Zebra 2'])
    })
    it('nome colado de uma planilha, com tabulação: o servidor a troca por espaço, e ele é reconhecido assim mesmo', async () => {
      const r = novo({ nome: 'Sono\tsemana', instrucao: '  Um pedido.\u0007 ' })
      const deFato = servidor.fetch
      servidor.fetch = (url, o = {}) => deFato(url, o.method === 'POST'
        ? { ...o, body: JSON.stringify({ ...JSON.parse(o.body), nome: 'Sono semana', instrucao: 'Um pedido.' }) } : o)
      await perder(r)
      servidor.fetch = deFato
      loja.acoes.abrir('agente', { chave: 'agente:novo' })
      const quantos = nomes().length + 1
      expect((await G.salvar(r, { chave: 'agente:novo' })).salvo.id).toBe(ultimo('Sono\tsemana').id)
      expect(nomes()).toHaveLength(quantos)
    })
    it('cancelou enquanto a segunda tentativa procurava o que nasceu: nada é criado', async () => {
      verdade = servidor.fetch
      servidor.fetch = async () => { throw new TypeError('Failed to fetch') }
      const r = novo({ nome: 'Zebra' })
      await G.salvar(r, { chave: 'agente:novo' })
      const quantos = nomes().length
      let postou = 0
      servidor.fetch = async (url, o = {}) => { if (o.method === 'POST') postou++; else { await null; G.desistir('agente:novo') } return verdade(url, o) }
      expect(await G.salvar(r, { chave: 'agente:novo' })).toEqual({ largou: true })
      servidor.fetch = verdade
      expect([postou, nomes().length]).toEqual([0, quantos])
    })
    it('a segunda tentativa também cai: a terceira ainda acha o que nasceu, tenha a segunda gravado ou não', async () => {
      for (const gravou of [false, true]) {
        const nome = `Zebra ${gravou}`
        loja.acoes.abrir('agente', { chave: 'agente:novo' })
        await perder(novo({ nome }))
        const quantos = nomes().length + 1
        servidor.fetch = async (url, o = {}) => { if (o.method !== 'PUT') return verdade(url, o); if (gravou) await verdade(url, o); throw new TypeError('Failed to fetch') }
        const dois = novo({ nome: `${nome} com outro nome` })
        expect((await G.salvar(dois, { chave: 'agente:novo' })).erro).toMatch('Sem conexão')
        servidor.fetch = verdade
        expect((await G.salvar(dois, { chave: 'agente:novo' })).salvo.nome).toBe(dois.nome)
        expect(nomes()).toHaveLength(quantos)
        loja.acoes.fechar()
      }
    })
  })
})

describe('os ícones de um agente', () => {
  it('cada um tem o seu desenho: "Movimento" e "Batimentos" eram o mesmo', async () => {
    const { default: Icone } = await import('../src/interface/icones.jsx')
    const desenhos = CATALOGO.icones.map(n => html(React.createElement(Icone, { n })))
    expect(new Set(desenhos).size).toBe(CATALOGO.icones.length)
    expect(new Set(CATALOGO.icones.map(n => L.NOME_DO_ICONE[n])).size).toBe(CATALOGO.icones.length)
  })
})

describe('a tela', () => {
  it('quem não vê a cor nem o lado ouve de quem é cada fala; o recado de um agente já traz o nome', async () => {
    V.escrever('e o sono profundo?')
    await V.enviar()
    const falas = [...html(janela('conversa').corpo).matchAll(/<li class="z-fala (eu|sistema|agente)[^"]*">(.*?)<\/li>/gs)]
    const de = quem => falas.filter(f => f[1] === quem).map(f => f[2])
    expect(de('eu').length * de('sistema').length * de('agente').length).toBeGreaterThan(0)
    for (const f of de('eu')) expect(f).toMatch(/^<span class="so-leitor">Você: <\/span><p>/)
    for (const f of de('sistema')) expect(f).toMatch(/^<span class="so-leitor">Resposta: <\/span>/)
    for (const f of de('agente')) expect(f).not.toContain('so-leitor')
    // fora da tela e presa à fala: solta, ela esticaria a rolagem da conversa
    expect(readFileSync(new URL('../src/interface/areas/conversa/estilo.css', import.meta.url), 'utf8')).toMatch(/\.z-fala \{\s+position: relative;/)
  })
  it('a conversa mostra quem falou, para onde leva e a frase de privacidade', () => {
    const t = textoDaJanela('conversa')
    expect(t).toMatch(/^Conversa/)
    for (const x of ['Água abaixo da meta', 'novo', 'Faltam 1.600 ml de água', 'Bebi e comi bem?', 'A IA recusou a chave: confira em Ajustes > IA.', 'Do app vão só os números de que a pergunta precisa. Não é diagnóstico.']) expect(t).toContain(x)
  })
  it('com a IA desligada, recados e agentes continuam à vista', async () => {
    await ligar({ ia: false })
    expect(textoDaJanela('conversa')).toContain('Faltam 1.600 ml de água')
    expect(textoDaJanela('conversa')).toContain('Abrir as opções de IA')
    const t = textoDaJanela('conversa', { painel: 'agentes' })
    for (const x of ['Falta configurar a IA', 'Os seus', '3 de 20', 'Pausado: falhou 3 vezes seguidas', 'Modelos prontos']) expect(t).toContain(x)
  })
  it('sem nada ainda, diz o que dá para fazer', async () => {
    await ligar({ vazio: true })
    expect(textoDaJanela('conversa')).toContain('Pergunte sobre os seus números')
    expect(textoDaJanela('conversa', { painel: 'agentes' })).toContain('Nenhum ainda. Comece por um modelo pronto ou crie o seu.')
  })
  it('no limite de agentes não dá para criar outro, e a tela diz por quê', async () => {
    servidor.estado.tetoDeAgentes = 3
    await reler()
    expect(textoDaJanela('conversa', { painel: 'agentes' })).toContain('Você chegou ao limite: apague um para criar outro.')
  })
  it('o formulário: título certo, privacidade ao lado do campo, e o que a pessoa já digitou', () => {
    const dados = L.paraEditar(est().agentes[0])
    R.guardarRascunho('agente:a1', { ...dados, nome: 'Pela metade' })
    const x = janela('agente', { dados, chave: 'agente:a1' })
    expect(x.titulo).toBe('Editar agente')
    expect(html(x.corpo)).toContain('value="Pela metade"')
    expect(textoDe(html(x.corpo))).toContain('Continuando de onde você parou.')
    expect(textoDe(html(x.corpo))).toContain('O que você escreve aqui vai para a IA que você escolheu.')
    expect(janela('agente', { dados: L.paraEditar({}), chave: 'agente:novo' }).titulo).toBe('Novo agente')
  })
  it('quem não aceitou o termo novo vê quais consultas dependem dele, e o que elas mandam até lá', () => {
    const corpo = () => html(janela('agente', { dados: L.paraEditar({}), chave: 'agente:novo' }).corpo)
    // a lista da tela é a do servidor
    const fonte = readFileSync(new URL('../../servidor/zay/agentes_app.py', import.meta.url), 'utf8')
    const consultas = fonte.slice(fonte.indexOf('\nCONSULTAS = {')).split(/\n {4}"(\w+)": \{/).slice(1)
    const doServidor = consultas.filter((_, i) => i % 2 === 0).filter((_, i) => /"detalhe": True/.test(consultas[i * 2 + 1]))
    expect(doServidor).toEqual(L.UM_A_UM)
    expect(textoDe(corpo())).not.toMatch(/termo novo/i)
    try {
      conta = { termo: '2026-12-25.1' }
      const marcadas = [...corpo().matchAll(/<button type="button" role="checkbox"[^>]*>.*?<b>([^<]*)<\/b>(.*?)<\/button>/gs)].filter(m => m[2].includes('Precisa do termo novo')).map(m => m[1])
      expect(marcadas).toEqual(L.UM_A_UM.map(id => CATALOGO.consultas[id].nome))
      expect(textoDe(corpo())).toContain(L.FRASES.semDetalhe)
      desenhados.length = 0
      corpo()
      const abrir = vi.spyOn(loja.acoes, 'abrir').mockImplementation(() => {})
      desenhados.find(([, p]) => p && p.children === 'Ler o termo novo')[1].onClick()
      expect(abrir).toHaveBeenCalledWith('termo', { empilha: true })          // por cima: o formulário continua embaixo
      // salvando, não: o formulário não se fecharia, e salvar de novo criaria outro agente igual
      const [Consultas, props] = desenhados.find(([T]) => T.name === 'Consultas')
      const botao = indo => { desenhados.length = 0; html(React.createElement(Consultas, { ...props, indo })); return desenhados.find(([, p]) => p && p.children === 'Ler o termo novo')[1].disabled }
      expect([props.indo, botao(false), botao(true)]).toEqual([false, false, true])
      abrir.mockRestore()
    } finally { conta = { termo: '2026-12-25.2' } }
  })
  it('com o texto fechado para a IA, o pedido do modelo é só leitura', async () => {
    await ligar({ textoLivre: false })
    const h = html(janela('agente', { dados: L.paraEditar(est().agentes[0]), chave: 'agente:a1' }).corpo)
    expect(h).not.toContain('<textarea')
    expect(textoDe(h)).toContain('Este agente usa o pedido do modelo pronto')
  })
  it('o que a IA e os agentes escrevem entra como texto puro', async () => {
    servidor.estado.mensagens[0].texto = '<img src=x onerror=alert(1)>'
    await reler()
    expect(html(janela('conversa').corpo)).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
  /** Um texto que viraria imagem e rodaria código se entrasse como HTML; o número diz de que campo ele é. */
  const veneno = n => `<img src=x onerror=alert(${n})>`
  const inteiro = (h, ...ns) => {
    for (const n of ns) expect(h, `campo ${n}`).toContain(`&lt;img src=x onerror=alert(${n})&gt;`)
    expect(h).not.toContain('<img')
  }
  it('texto puro em cada papel da conversa: a pessoa, a IA, o agente e o rascunho que a IA montou', async () => {
    V.escrever('me avise sempre que eu dormir pouco')
    await V.enviar()
    const de = papel => servidor.estado.mensagens.findLast(m => m.papel === papel)
    de('pessoa').texto = veneno(1)
    de('assistente').texto = veneno(2)
    Object.assign(de('agente'), { situacao: 'ok', nome: veneno(3), titulo: veneno(4), texto: veneno(5) })
    Object.assign(de('rascunho'), { texto: veneno(6), avisos: [veneno(7)] })
    Object.assign(de('rascunho').rascunho, { nome: veneno(8), instrucao: veneno(9) })
    await reler()
    const h = html(janela('conversa').corpo)
    inteiro(h, 1, 2, 3, 4, 5, 6, 8, 9)
    expect(h).toContain(`&lt;img src=x onerror=alert(7)&gt;.</li>`)
  })
  it('texto puro na lista de agentes, no agente aberto e no formulário', async () => {
    Object.assign(servidor.estado.agentes[0], { nome: veneno(1), instrucao: veneno(2) })
    await reler()
    const { id } = est().agentes[0]
    loja.acoes.sub('conversa', { n: 1, aba: 'agentes', aberto: id, novas: [], porta: null })
    inteiro(html(janela('conversa').corpo), 1, 2)
    loja.acoes.sub('conversa', { n: null })
    inteiro(html(janela('agente', { dados: L.paraEditar(est().agentes[0]), chave: 'agente:a1' }).corpo), 1, 2)
  })
  it('a explicação da IA, fora da conversa, também entra como texto puro', async () => {
    const { default: ExplicarIA } = await import('../src/interface/explicar-ia.jsx')
    const { porExplicacao } = await import('../src/nucleo/explicacoes.js')
    const { guardarIA } = await import('../src/nucleo/ia-loja.js')
    guardarIA({ ligada: true, configurada: true, provedorRotulo: 'Empresa', modelo: 'modelo' })
    const chave = `${loja.estado().pessoa.etiqueta || ''}|diario|2026-12-20`
    porExplicacao(chave, { indo: true })                    // só entra resposta de um pedido feito
    porExplicacao(chave, { texto: veneno(1) })
    inteiro(html(React.createElement(ExplicarIA, { tipo: 'diario', dia: '2026-12-20', rotulos: ['Comentar', 'Comentar de novo'], montar: () => ({}) })), 1)
    guardarIA(null)
  })
  it('a caixa anuncia a fala nova e a lista continua lista, com um item por fala', () => {
    const h = html(janela('conversa').corpo)
    const caixa = h.slice(h.indexOf('role="log"'))
    expect(caixa).toMatch(/^role="log" aria-label="Mensagens" tabindex="0"><ol role="list"><li/)
    const [itens] = /<ol role="list">.*<\/ol>/s.exec(caixa)
    expect(itens.match(/<li class="z-fala/g)).toHaveLength(est().conversa.length)
    expect(itens).not.toMatch(/<li[^>]* role=/)
  })
  it('os títulos descem um degrau por vez: a janela é h2, as partes h3, e dentro do agente h4', () => {
    const degraus = h => [2, ...[...h.matchAll(/<h([1-6])/g)].map(m => Number(m[1]))]
    const semSalto = ns => ns.every((n, i) => !i || n <= ns[i - 1] + 1)
    loja.acoes.sub('conversa', { n: 1, aba: 'agentes', aberto: est().agentes[0].id, novas: [], porta: null })
    const agentes = degraus(html(janela('conversa').corpo))
    loja.acoes.sub('conversa', { n: null })
    expect(agentes).toEqual([2, 3, 4, 3])
    expect(semSalto(degraus(html(janela('conversa').corpo)))).toBe(true)
  })
  it('a frase sob o campo da tela inicial cabe em uma linha do telefone de 320 px', () => {
    const casos = [{ ia: { ligada: true, configurada: true } }, { ia: { ligada: false, configurada: true } }, { ia: { ligada: false, configurada: false } }, { textoLivre: false }]
    for (const m of casos) expect(L.notaDoCampo({ ...est(), ...m }).length).toBeLessThanOrEqual(51)       // 284 px, medidos no aparelho
  })
  it('o campo da tela inicial diz quantos recados há, e "Enviar" quando há texto', () => {
    expect(html(React.createElement(Perguntar))).toContain('aria-label="Conversa e agentes: 1 recado novo"')
    V.escrever('oi')
    expect(html(React.createElement(Perguntar))).toContain('aria-label="Enviar"')
  })
})
