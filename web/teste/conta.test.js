// A ABA VELHA: outra pessoa entrou no mesmo navegador (o cookie agora é dela). A aba que já estava aberta precisa
// dizer de quem é em todo pedido, e largar tudo quando o servidor responder que a conta é outra. E sair esvazia a página:
// nada da pessoa de antes fica na memória, nem chega depois, com um pedido que ainda estava no ar.
import { beforeAll, describe, expect, it, vi } from 'vitest'

// ninguém desenha aqui: quem "abre a tela" é o teste, com a mesma função que o React usaria para assinar; o efeito roda na hora, e o
// que ele devolve (o que o React chamaria ao tirar a peça da tela) fica em `aoSair`. Com `espera.efeitos`, quem roda os efeitos é o teste
let abrirTela
const { aoSair, espera } = vi.hoisted(() => ({ aoSair: [], espera: { efeitos: null } }))
vi.mock('react', async original => ({ ...await original(), useSyncExternalStore: (assinar, foto) => { abrirTela = assinar; return foto() }, useEffect: f => { if (espera.efeitos) { espera.efeitos.push(f); return } const x = f(); if (x) aoSair.push(x) } }))

const pedidos = []
let trocou = false
let dona = 'da-ana'
let segurar = null                                   // { rota, soltar }: a resposta que o teste deixa no ar
function responder(rota, o = {}) {
  pedidos.push({ rota, conta: (o.headers || {})['X-Zay-Conta'], painel: (o.headers || {})['X-Zay-Painel'], metodo: o.method || 'GET' })
  if (segurar && segurar.rota === rota && o.method === 'POST') return new Promise(ok => { segurar.soltar = (corpo, status) => ok(json(corpo, status)) })
  if (rota === '/api/sessao') return json({ versao: 'x', termo: 't', logins: {}, pessoa: dona ? { etiqueta: dona, nome: 'N', email: 'e', estado: 'ativa' } : null })
  if (trocou && (o.headers || {})['X-Zay-Conta'] === 'da-ana') return json({ erro: 'outra conta', motivo: 'outra-conta' }, 409)
  return json({
    '/api/retrato': { dias: {}, trechosSono: [], marca: dona }, '/api/marcas': { marcas: { de: dona }, ignorados: {} },
    '/api/diario': { refeicoes: [], agua: [], alimentos: [], metas: {} }, '/api/preferencias': {},
    '/api/marca': { marca: dona, diario: 'd.1', naFila: 0 },
    '/api/agentes': { agentes: [{ id: 'a1', nome: `Agente ${dona}` }], naoLidos: 0, ia: { ligada: true, configurada: true } },
    '/api/agentes/conversa': { mensagens: [{ id: 'm1', papel: 'pessoa', texto: `Pergunta ${dona}`, em: '2026-12-20T12:00:00Z' }] },
    '/api/agentes/porta': { textoLivre: true },
  }[rota] || {})
}
const json = (corpo, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => corpo })
const assentar = () => new Promise(r => setTimeout(r, 20))
let ponte, sessao

beforeAll(async () => {
  vi.stubGlobal('window', { location: { hash: '' }, history: { state: null, pushState() {}, replaceState() {}, go() {} }, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('setInterval', () => 0)
  vi.stubGlobal('fetch', responder)
  ponte = await import('../src/nucleo/ponte.js')
  sessao = await import('../src/nucleo/sessao.js')
  await sessao.conferirSessao()
  await assentar()
})

it('todo pedido de dado leva a etiqueta da conta', () => {
  expect(ponte._estado().marcas.marcas.de).toBe('da-ana')
  const dados = pedidos.filter(p => p.rota !== '/api/sessao')
  expect(dados.length).toBeGreaterThan(3)
  expect(dados.every(p => p.conta === 'da-ana')).toBe(true)
})

it('outra conta entrou: a gravação é recusada e a aba recomeça como a conta nova', async () => {
  trocou = true
  dona = 'da-bia'
  await expect(ponte.postar('/api/marcas', { marcas: { de: 'da-ana' } })).rejects.toThrow('outra conta')
  await assentar()
  expect(ponte._estado().marcas.marcas.de).toBe('da-bia')
  expect(pedidos.at(-1).conta).toBe('da-bia')
})

describe('todo pedido passa pela ponte, com os dois cabeçalhos', () => {
  it('ler, baixar, gravar, mudar e apagar dizem que vêm do painel e de quem é a aba', async () => {
    const antes = pedidos.length
    await ponte.pegar('/api/marcas')
    await ponte.pegarArquivo('/api/exportar').catch(() => {})
    await ponte.postar('/api/diario', { acao: 'agua', dados: {} })
    await ponte.mandar('PUT', '/api/agentes/a1', { nome: 'x' })
    await ponte.mandar('DELETE', '/api/agentes/a1')
    const novos = pedidos.slice(antes)
    expect(novos.map(p => p.metodo)).toEqual(['GET', 'GET', 'POST', 'PUT', 'DELETE'])
    for (const p of novos) expect(p, `${p.metodo} ${p.rota}`).toMatchObject({ painel: '1', conta: 'da-bia' })
  })
})

describe('sair esvazia a página', () => {
  let loja, agentes, explicacoes, fechar
  const VAZIO = { sub: {}, janelas: [], recado: null, dias: [], dia: null, conversa: [], agentes: null, naoLidos: 0 }
  const chave = 'da-bia|alerta|2026-12-20'
  beforeAll(async () => {
    loja = await import('../src/interface/loja.js')
    agentes = await import('../src/nucleo/agentes-loja.js')
    explicacoes = await import('../src/nucleo/explicacoes.js')
  })
  /** A tela de quem está dentro, com um pouco de tudo. */
  async function encher() {
    loja.useLoja()
    fechar = abrirTela(() => {})
    await agentes.lerAgentes()
    loja.acoes.sub('conta', { lido: { email: 'bia@exemplo.com' } })
    loja.acoes.abrir('peso', { kg: 80 })
    loja.avisar('Peso registrado.')
    explicacoes.porExplicacao(chave, { indo: true })
    explicacoes.porExplicacao(chave, { texto: 'O seu HRV caiu.' })
  }

  it('tela, janelas, recado, conversa, explicações e medidas: não sobra nada, nem com a tela ainda montada', async () => {
    await encher()
    expect(loja.estado().conversa.map(m => m.texto)).toEqual(['Pergunta da-bia'])
    expect(loja.estado()).toMatchObject({ sub: { conta: { lido: { email: 'bia@exemplo.com' } } }, janelas: [{ tipo: 'peso' }], recado: { texto: 'Peso registrado.' }, marcas: { marcas: { de: 'da-bia' } } })
    expect(explicacoes.explicacaoDe(chave).texto).toBe('O seu HRV caiu.')

    ponte.esquecerTudo()
    expect(agentes.fotoAgentes()).toEqual({ de: '', estado: null, erro: '', painel: null })
    expect(explicacoes.explicacaoDe(chave).texto).toBe('')
    expect(ponte._estado()).toMatchObject({ base: null, dias: [], marcas: { marcas: {} }, diario: { refeicoes: [], agua: [], perfil: null }, recepcao: { ultimoEnvio: null }, atualizando: false })
    fechar()
    expect(loja.estado()).toMatchObject(VAZIO)
    await sessao.conferirSessao()                    // entra de novo para o próximo caso
    await assentar()
  })

  it('o que chega depois de a conta mudar não entra na tela de quem está aqui agora', async () => {
    await encher()
    segurar = { rota: '/api/diario' }
    const gravando = loja.acoes.peso('2026-12-20', 81)
    explicacoes.porExplicacao(chave, { indo: true })
    const { soltar } = segurar
    segurar = null
    ponte.esquecerTudo()
    fechar()
    dona = 'da-carla'
    await sessao.conferirSessao()
    await assentar()
    loja.useLoja()
    fechar = abrirTela(() => {})
    soltar({ refeicoes: [], agua: [], alimentos: [], metas: {}, pesos: [{ dia: '2026-12-20', kg: 81 }] })
    expect(await gravando).toBe(null)
    expect(ponte._estado().diario.pesos).toBeUndefined()
    expect(loja.estado().recado).toBe(null)
    explicacoes.porExplicacao(chave, { texto: 'O seu HRV caiu.' })
    expect(explicacoes.explicacaoDe(chave).texto).toBe('')
  })

  it('sair com a leitura dos agentes e da IA no ar: a resposta velha não vira estado nem erro de ninguém', async () => {
    const IA = await import('../src/nucleo/ia-loja.js')
    const presas = []
    const antes = globalThis.fetch
    vi.stubGlobal('fetch', (rota, o) => (/^\/api\/(agentes|ia)$/.test(rota) ? new Promise(ok => presas.push(() => ok(antes(rota, o)))) : antes(rota, o)))
    agentes.useAgentes()
    IA.useEstadoIA()
    expect([agentes.fotoAgentes().de, IA.fotoIA().de]).toEqual(['da-carla', 'da-carla'])
    vi.stubGlobal('fetch', antes)
    expect(presas).toHaveLength(2)
    ponte.esquecerTudo()
    presas.forEach(soltar => soltar())
    await assentar()
    expect(agentes.fotoAgentes()).toEqual({ de: '', estado: null, erro: '', painel: null })
    expect(IA.fotoIA()).toEqual({ de: '', estado: null })
    await sessao.conferirSessao()
    await assentar()
  })

  it('a marca recusada porque a sessão acabou não devolve as marcas da pessoa que saiu', async () => {
    segurar = { rota: '/api/marcas' }
    const marcando = ponte.gravarMarcas({ marcas: { '2026-12-20': 'mal' } })
    expect(ponte._estado().marcas.marcas).toEqual({ de: 'da-carla', '2026-12-20': 'mal' })
    const { soltar } = segurar
    segurar = null
    const cor = () => ponte.lerPonte().pref.fusaoTema
    segurar = { rota: '/api/preferencias' }
    const pintando = ponte.setPref({ fusaoTema: 'chama' })
    const { soltar: soltarCor } = segurar
    segurar = null
    dona = ''
    soltar({ erro: 'entre na sua conta', motivo: 'sem-sessao' }, 401)
    await expect(marcando).rejects.toThrow('entre na sua conta')
    soltarCor({ erro: 'entre na sua conta', motivo: 'sem-sessao' }, 401)
    await expect(pintando).rejects.toThrow()
    expect(cor()).toBeUndefined()                    // nem a cor de quem saiu volta para o aparelho
    await assentar()
    expect(sessao.fotoSessao()).toMatchObject({ fase: 'entrar', pessoa: null })
    expect(ponte._estado().marcas.marcas).toEqual({})
    dona = 'da-ana'
    trocou = false
    await sessao.conferirSessao()
    await assentar()
  })

  it('a leitura dos agentes de quem saiu não ocupa o lugar da de quem entrou', async () => {
    const antes = globalThis.fetch
    const presas = []
    vi.stubGlobal('fetch', (rota, o) => (rota === '/api/agentes' ? new Promise(ok => presas.push(() => ok(antes(rota, o)))) : antes(rota, o)))
    agentes.useAgentes()
    ponte.esquecerTudo()
    dona = 'da-bia'
    await sessao.conferirSessao()
    agentes.useAgentes()
    expect(presas).toHaveLength(2)
    vi.stubGlobal('fetch', antes)
    presas[1]()
    await assentar()
    expect(agentes.fotoAgentes()).toMatchObject({ de: 'da-bia', estado: { agentes: [{ nome: 'Agente da-bia' }] } })
    presas[0]()
    await assentar()
    expect(agentes.fotoAgentes().estado.agentes[0].nome).toBe('Agente da-bia')
  })

  it('o agente que uma conta estava salvando não segura o mesmo agente na outra, e ninguém lê sobre um pedido que não fez', async () => {
    const G = await import('../src/interface/areas/conversa/gravacoes.js')
    const r = { nome: 'Resumo', icone: 'sono', instrucao: 'x', consultas: [], quando: { tipo: 'manual' }, condicao: null, avisar: 'sempre' }
    loja.useLoja()
    fechar = abrirTela(() => {})
    segurar = { rota: '/api/agentes' }
    const daBia = G.salvar(r, {})
    const { soltar } = segurar
    segurar = null
    ponte.esquecerTudo()
    fechar()
    dona = 'da-carla'
    await sessao.conferirSessao()
    await assentar()
    loja.useLoja()
    fechar = abrirTela(() => {})
    await agentes.lerAgentes('da-carla')
    agentes.useAgentes()
    const daCarla = await Promise.race([G.salvar(r, {}), assentar().then(() => 'esperando a de outra conta')])
    expect(daCarla).toHaveProperty('salvo')
    loja.acoes.limparRecado()
    soltar({ id: 'a9' })
    const { erro } = await daBia
    loja.avisar(erro, { erro: true })                // o que o formulário faz com a recusa quando já não está na tela
    expect(loja.estado().recado).toBe(null)
    loja.avisar('O disco está cheio.', { erro: true })
    expect(loja.estado().recado).toMatchObject({ texto: 'O disco está cheio.', erro: true })
  })

  it('a rede que cai no pedido de quem já saiu não fala com quem entrou, e o Desfazer de uma conta não grava em outra', async () => {
    fechar()
    loja.useLoja()
    fechar = abrirTela(() => {})
    await loja.acoes.agua(250)
    const volta = loja.estado().recado.desfazer
    const antes = globalThis.fetch
    let cair
    vi.stubGlobal('fetch', (rota, o) => (rota === '/api/diario' && o.method === 'POST' ? new Promise((_, nao) => { cair = () => nao(new TypeError('Failed to fetch')) }) : antes(rota, o)))
    const gravando = ponte.gravarDiario('agua', {})
    vi.stubGlobal('fetch', antes)
    const quem = dona
    ponte.esquecerTudo()
    fechar()
    dona = 'da-ana'
    await sessao.conferirSessao()
    await assentar()
    loja.useLoja()
    fechar = abrirTela(() => {})
    const quantos = pedidos.length
    cair()
    await expect(gravando).rejects.toMatchObject({ motivo: ponte.CONTA_MUDOU })
    await volta()
    await assentar()
    expect(quem).not.toBe('da-ana')
    expect(pedidos.slice(quantos)).toEqual([])
    expect((loja.estado().recado || {}).erro).toBeFalsy()
  })

  it('recusado com o formulário já fechado: a recusa vai no recado, em vez de sumir com ele', async () => {
    const { useAcao } = await import('../src/interface/acao.js')
    const { renderToString } = await import('react-dom/server')
    const { createElement } = await import('react')
    const usar = () => { let x; renderToString(createElement(() => { x = useAcao(); return null })); return x[1] }
    loja.acoes.limparRecado()
    const recusar = async () => { throw new Error('esse código já venceu') }
    await usar()(recusar)
    expect(loja.estado().recado).toBe(null)          // na tela, ela aparece no próprio formulário
    aoSair.length = 0
    const rodar = usar()
    aoSair.forEach(f => f())
    await rodar(recusar)
    expect(loja.estado().recado).toMatchObject({ texto: 'Esse código já venceu.', erro: true })
    loja.acoes.limparRecado()
    await rodar(recusar, { junto: true })            // uma leitura que falhou não é assunto de quem já saiu dali
    expect(loja.estado().recado).toBe(null)
  })

  it('a lista de aparelhos que não chega por falta de rede faz a ponte conferir na hora: "O que chegou", ao lado, não diz que o servidor está no ar', async () => {
    const { Aparelhos } = await import('../src/interface/areas/iphone/aparelhos.jsx')
    const { renderToString } = await import('react-dom/server')
    const { createElement } = await import('react')
    const conferidas = async () => {
      const n = pedidos.filter(p => p.rota === '/api/marca').length
      espera.efeitos = []
      renderToString(createElement(Aparelhos))
      const { efeitos } = espera
      espera.efeitos = null
      efeitos.forEach(f => f())
      await assentar()
      return pedidos.filter(p => p.rota === '/api/marca').length - n
    }
    expect(await conferidas()).toBe(0)
    const antes = globalThis.fetch
    vi.stubGlobal('fetch', async (rota, o) => { if (rota === '/api/conta') throw new TypeError('Failed to fetch'); return antes(rota, o) })
    expect(await conferidas()).toBe(1)
    vi.stubGlobal('fetch', antes)
    fechar()
  })
})
