// A LOJA DA TELA: o que cada gravação manda ao servidor, o que ela diz, o que o Desfazer manda de volta e o que aparece quando o
// servidor recusa. Mais o dia que se olha, o caminho de volta e o que acontece com a tela quando a pessoa sai e alguém entra.
// O servidor é de mentira e guarda o diário como o de verdade: dá para conferir que desfazer devolve tudo ao que era.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { criarCaminho } from '../src/interface/caminho.js'

// ninguém desenha aqui: quem "abre a tela" é o teste, com a mesma função que o React usaria para assinar
let abrirTela
vi.mock('react', async original => ({ ...await original(), useSyncExternalStore: (assinar, foto) => { abrirTela = assinar; return foto() } }))

const REAL = '2026-12-20'
const RELOGIO = new Date(2026, 11, 20, 15, 20)
const medido = { vfc: 50, fcRepouso: 55, passos: 8000 }
const DIARIO = {
  agua: [{ id: 'a1', dia: '2026-12-18', hora: '09:00', ml: 300 }],
  refeicoes: [{ id: 'r1', dia: '2026-12-18', hora: '12:30', tipo: 'almoco', descricao: 'arroz e feijão', porcao: 'normal', qualidade: 4, itens: [] }],
  alimentos: [{ id: 'c1', nome: 'Pão', kcal: 250, porcoes: [] }],
  pesos: [{ dia: '2026-12-17', kg: null }, { dia: '2026-12-18', kg: 78.4 }],
  metasAneis: [{ desde: '2026-11-01', moverMeta: 500, exercicioMeta: 30, emPeMeta: 12 }],
  metas: { aguaModo: 'peso', aguaMlKg: 35, extraTreinoMl: 500, pesoKg: 80 },
  perfil: { nascimento: '1990-05-10', sexo: 'F', alturaCm: 170 },
}

/* ------------------------------------------------ o servidor de mentira */
let dias, diario, marcas, pedidos, recusa
const copia = x => JSON.parse(JSON.stringify(x))
const guardar = (lista, x, chave) => [...lista.filter(y => y[chave] !== x[chave]), x].sort((a, b) => (a[chave] < b[chave] ? -1 : 1))
const tirar = (lista, x, chave) => lista.filter(y => y[chave] !== x[chave])
const NO_DIARIO = { agua: ['agua', 'id'], refeicao: ['refeicoes', 'id'], alimento: ['alimentos', 'id'], peso: ['pesos', 'dia'], 'metas-aneis': ['metasAneis', 'desde'] }
function agir({ acao, dados }) {
  if (acao === 'metas') { diario = { ...diario, metas: dados }; return diario }
  const apaga = acao.startsWith('apagar-')
  const [lista, chave] = NO_DIARIO[acao.replace('apagar-', '')]
  diario = { ...diario, [lista]: (apaga ? tirar : guardar)(diario[lista], dados, chave) }
  return diario
}
function marcar({ mudar }) {
  for (const quais of ['marcas', 'ignorados']) {
    for (const [d, v] of Object.entries(mudar[quais] || {})) { if (v === null) delete marcas[quais][d]; else marcas[quais][d] = v }
  }
  return marcas
}
const LEITURAS = { '/api/retrato': () => ({ dias, trechosSono: [], marca: 'r' }), '/api/marcas': () => marcas, '/api/diario': () => diario, '/api/preferencias': () => ({}), '/api/marca': () => ({ marca: 'r', diario: 'd', naFila: 0 }) }
const ESCRITAS = { '/api/diario': agir, '/api/marcas': marcar, '/api/preferencias': () => ({ ok: true }), '/api/conta/perfil': () => ({ ok: true }) }
async function responder(rota, o = {}) {
  if (!o.method) return { ok: true, status: 200, json: async () => copia(LEITURAS[rota]()) }
  const corpo = JSON.parse(o.body)
  pedidos.push({ rota, corpo })
  if (recusa) return recusa()
  return { ok: true, status: 200, json: async () => copia(ESCRITAS[rota](corpo)) }
}

/* ------------------------------------------------ o navegador de mentira: a pilha de voltar e os avisos dela */
function navegador() {
  const ouvem = { popstate: [], hashchange: [] }
  const avisar = nome => (ouvem[nome] || []).forEach(f => f())
  const pilha = { lista: [{ hash: '#/', state: null }], i: 0 }
  const history = {
    get state() { return pilha.lista[pilha.i].state },
    pushState(state, _, hash) { pilha.lista = [...pilha.lista.slice(0, pilha.i + 1), { hash, state }]; pilha.i += 1 },
    replaceState(state, _, hash) { pilha.lista[pilha.i] = { hash, state } },
    go(n) { setTimeout(() => { if (!pilha.lista[pilha.i + n]) return; pilha.i += n; avisar('popstate') }, 1) },
  }
  return {
    pilha, history, location: { get hash() { return pilha.lista[pilha.i].hash } }, removeEventListener() {},
    addEventListener: (nome, f) => { (ouvem[nome] = ouvem[nome] || []).push(f) },
    digitar(hash) { history.pushState(null, '', hash); avisar('popstate'); avisar('hashchange') },
    entradas: () => pilha.lista.map(x => [x.hash, (x.state || {}).janelas || 0]),
  }
}
const janela = navegador()
const { pilha } = janela
const esperar = (ms = 15) => new Promise(r => setTimeout(r, ms))
const voltar = async () => { janela.history.go(-1); await esperar() }

let loja, ponte, sessao, fechar
const ultimo = () => pedidos.at(-1).corpo
const e = () => loja.estado()
const recado = () => e().recado
const desfazer = () => recado().desfazer()

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: RELOGIO })
  vi.stubGlobal('window', janela)
  vi.stubGlobal('document', { hidden: false, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('setInterval', () => 0)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} })
  vi.stubGlobal('fetch', responder)
  ponte = await import('../src/nucleo/ponte.js')
  sessao = await import('../src/nucleo/sessao.js')
  loja = await import('../src/interface/loja.js')
})
beforeEach(async () => {
  pilha.lista = [{ hash: '#/', state: null }]
  pilha.i = 0
  dias = { '2026-12-17': medido, '2026-12-18': medido, '2026-12-20': medido }
  diario = copia(DIARIO)
  marcas = { marcas: { '2026-12-10': 'mal', '2026-12-11': 'bem' }, ignorados: {} }
  pedidos = []
  recusa = null
  ponte.esquecerTudo()
  await ponte.carregar()
  sessao.mudarPessoa({ nome: 'Ana' })
  loja.useLoja()
  fechar = abrirTela(() => {})
})
afterEach(() => fechar())

/* ------------------------------------------------ */
describe('cada gravação: o que vai, o que diz, e o Desfazer', () => {
  /** Grava, confere o pedido e o recado, desfaz, confere o pedido do Desfazer e que o diário voltou a ser o que era. */
  async function ida(fazer, corpo, texto, volta) {
    const antes = copia({ diario, marcas })
    expect(await fazer()).not.toBe(null)
    const foi = ultimo()
    expect(foi).toEqual(corpo)
    expect(recado()).toMatchObject({ texto, erro: false })
    if (!volta) { expect(recado().desfazer).toBe(null); return }
    await desfazer()
    expect(ultimo()).toEqual(typeof volta === 'function' ? volta(foi) : volta)
    expect(recado().texto).toBe('Desfeito.')
    expect({ diario, marcas }).toEqual(antes)
  }
  const ID = expect.stringMatching(/^[0-9a-f]{16}$/)
  const deId = acao => foi => ({ acao, dados: { id: foi.dados.id } })

  it('água de agora: a hora do relógio, e desfazer apaga o copo que entrou', async () => {
    await ida(() => loja.acoes.agua(250.4), { acao: 'agua', dados: { id: ID, dia: REAL, hora: '15:20', ml: 250 } }, 'Água: +250\u00a0ml.', deId('apagar-agua'))
    await ida(() => loja.acoes.agua(500, '08:15'), { acao: 'agua', dados: { id: ID, dia: REAL, hora: '08:15', ml: 500 } }, 'Água: +500\u00a0ml às 08:15.', deId('apagar-agua'))
  })
  it('água num dia que já passou: o recado diz em que dia e a que hora entrou', async () => {
    loja.acoes.irDia('2026-12-18')
    await ida(() => loja.acoes.agua(250), { acao: 'agua', dados: { id: ID, dia: '2026-12-18', hora: '12:00', ml: 250 } }, 'Água: +250\u00a0ml em 18 dez, às 12:00.', deId('apagar-agua'))
  })
  it('sem medida nova, a tela mostra ontem, mas a água é do dia de hoje', async () => {
    dias = { '2026-12-18': medido }
    await ponte.carregar()
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })
    await ida(() => loja.acoes.agua(250), { acao: 'agua', dados: { id: ID, dia: REAL, hora: '15:20', ml: 250 } }, 'Água: +250\u00a0ml.', deId('apagar-agua'))
  })
  it('no primeiro minuto do dia, o dia e a hora do copo saem do mesmo relógio', async () => {
    expect(e().real).toBe(REAL)
    vi.setSystemTime(new Date(2026, 11, 21, 0, 0, 5))        // o relógio da tela ainda não bateu
    await loja.acoes.agua(250)
    vi.setSystemTime(RELOGIO)
    expect(ultimo().dados).toMatchObject({ dia: '2026-12-21', hora: '00:00' })
  })
  it('apagar água: desfazer devolve o mesmo copo', () => ida(() => loja.acoes.apagarAgua('a1'), { acao: 'apagar-agua', dados: { id: 'a1' } }, 'Registro de água apagado.', { acao: 'agua', dados: DIARIO.agua[0] }))

  it('refeição nova, mudada e apagada', async () => {
    const nova = { hora: '19:40', tipo: 'jantar', descricao: 'sopa', porcao: 'leve', qualidade: null, itens: [] }
    await ida(() => loja.acoes.refeicao(nova), { acao: 'refeicao', dados: { ...nova, id: ID, dia: REAL } }, 'Refeição registrada.', deId('apagar-refeicao'))
    const antes = DIARIO.refeicoes[0]
    await ida(() => loja.acoes.refeicao({ ...antes, descricao: 'arroz' }), { acao: 'refeicao', dados: { ...antes, descricao: 'arroz' } }, 'Refeição atualizada.', { acao: 'refeicao', dados: antes })
    await ida(() => loja.acoes.apagarRefeicao('r1'), { acao: 'apagar-refeicao', dados: { id: 'r1' } }, 'Refeição apagada.', { acao: 'refeicao', dados: antes })
  })
  it('alimento novo, mudado e apagado', async () => {
    await ida(() => loja.acoes.alimento({ nome: 'Ovo', kcal: 150 }), { acao: 'alimento', dados: { id: ID, nome: 'Ovo', kcal: 150 } }, '“Ovo” entrou nos seus alimentos.', deId('apagar-alimento'))
    const antes = DIARIO.alimentos[0]
    await ida(() => loja.acoes.alimento({ ...antes, kcal: 260 }), { acao: 'alimento', dados: { ...antes, kcal: 260 } }, '“Pão” atualizado.', { acao: 'alimento', dados: antes })
    await ida(() => loja.acoes.apagarAlimento('c1'), { acao: 'apagar-alimento', dados: { id: 'c1' } }, 'Alimento apagado. As refeições que já o usaram não mudam.', { acao: 'alimento', dados: antes })
  })
  it('metas: vai o objeto inteiro, senão o servidor perderia o que a tela não mostrou', async () => {
    await ida(() => loja.acoes.metasDiario({ aguaMlKg: 40 }), { acao: 'metas', dados: { ...DIARIO.metas, aguaMlKg: 40 } }, 'Metas salvas.', { acao: 'metas', dados: DIARIO.metas })
    diario = { ...diario, metas: {} }
    await ponte.carregar()
    await ida(() => loja.acoes.metasDiario({ aguaModo: 'fixa' }), { acao: 'metas', dados: { aguaModo: 'fixa' } }, 'Metas salvas.', null)
  })
  it('metas dos anéis: nova, trocada na mesma data e removida', async () => {
    const m = { desde: REAL, moverMeta: 620, exercicioMeta: 45, emPeMeta: 12 }
    const antes = DIARIO.metasAneis[0]
    await ida(() => loja.acoes.metaAneis(m), { acao: 'metas-aneis', dados: m }, 'Metas dos anéis salvas.', { acao: 'apagar-metas-aneis', dados: { desde: REAL } })
    await ida(() => loja.acoes.metaAneis({ ...m, desde: antes.desde }), { acao: 'metas-aneis', dados: { ...m, desde: antes.desde } }, 'Metas dos anéis salvas.', { acao: 'metas-aneis', dados: antes })
    await ida(() => loja.acoes.apagarMetaAneis(antes.desde), { acao: 'apagar-metas-aneis', dados: { desde: antes.desde } }, 'Meta removida.', { acao: 'metas-aneis', dados: antes })
  })
  it('peso: novo, trocado, ignorado e removido', async () => {
    const [de17, de18] = DIARIO.pesos
    await ida(() => loja.acoes.peso(REAL, 80.2), { acao: 'peso', dados: { dia: REAL, kg: 80.2 } }, 'Peso registrado.', { acao: 'apagar-peso', dados: { dia: REAL } })
    await ida(() => loja.acoes.peso(de18.dia, 79), { acao: 'peso', dados: { dia: de18.dia, kg: 79 } }, 'Peso registrado.', { acao: 'peso', dados: de18 })
    await ida(() => loja.acoes.peso(de18.dia, null), { acao: 'peso', dados: { dia: de18.dia, kg: null } }, 'Peso ignorado neste dia.', { acao: 'peso', dados: de18 })
    await ida(() => loja.acoes.apagarPeso(de18.dia), { acao: 'apagar-peso', dados: { dia: de18.dia } }, 'Registro removido.', { acao: 'peso', dados: de18 })
    await ida(() => loja.acoes.apagarPeso(de17.dia), { acao: 'apagar-peso', dados: { dia: de17.dia } }, 'O peso do app Saúde voltou a valer.', { acao: 'peso', dados: de17 })
  })
  it('marca do alerta: vai só o dia que mudou, e tocar de novo na mesma tira', async () => {
    const so = (quais, dia, v) => ({ mudar: { [quais]: { [dia]: v } } })
    await ida(() => loja.acoes.marcar(REAL, 'mal'), so('marcas', REAL, 'mal'), 'Marcado: ficando mal. O alerta se ajusta com isso.', so('marcas', REAL, null))
    await ida(() => loja.acoes.marcar('2026-12-10', 'bem'), so('marcas', '2026-12-10', 'bem'), 'Marcado em 10 dez: bem. O alerta se ajusta com isso.', so('marcas', '2026-12-10', 'mal'))
    await ida(() => loja.acoes.marcar('2026-12-10', 'mal'), so('marcas', '2026-12-10', null), 'Marca retirada.', so('marcas', '2026-12-10', 'mal'))
    await ida(() => loja.acoes.naoLembro('2026-12-09'), so('ignorados', '2026-12-09', true), 'Certo, não pergunto mais deste.', so('ignorados', '2026-12-09', null))
  })
  it('perfil: vai o que foi preenchido, e o nome muda na tela', async () => {
    const f = { nome: 'Ana Lima', nascimento: '1991-01-02', sexo: 'F', alturaCm: 171 }
    await ida(() => loja.acoes.perfil(f), f, 'Perfil salvo.', null)
    expect(pedidos.at(-1).rota).toBe('/api/conta/perfil')
    expect(e().pessoa.nome).toBe('Ana Lima')
  })
})

describe('o servidor recusou', () => {
  const GRAVACOES = {
    'água': () => loja.acoes.agua(250), 'refeição': () => loja.acoes.refeicao({ hora: '12:00', tipo: 'almoco', descricao: 'sopa' }), alimento: () => loja.acoes.alimento({ nome: 'Ovo' }),
    metas: () => loja.acoes.metasDiario({ aguaMlKg: 40 }), 'metas dos anéis': () => loja.acoes.metaAneis({ desde: REAL, moverMeta: 600, exercicioMeta: 30, emPeMeta: 12 }),
    peso: () => loja.acoes.peso(REAL, 80), marca: () => loja.acoes.marcar(REAL, 'mal'), perfil: () => loja.acoes.perfil({ nome: 'Outra' }),
  }
  const http = (status, corpo) => async () => ({ ok: false, status, json: async () => { if (corpo) return corpo; throw new SyntaxError('<html>') } })
  const SEM_REDE = 'Sem conexão com o servidor. Confira se gravou antes de repetir.'
  it('toda gravação devolve null, diz o motivo como frase, sem Desfazer, e a tela continua como estava', async () => {
    for (const [nome, gravar] of Object.entries(GRAVACOES)) {
      const antes = copia([e().diario, e().marcas, e().pessoa])
      recusa = http(429, { erro: 'muitas tentativas; espere alguns minutos' })
      expect(await gravar(), nome).toBe(null)
      expect(recado(), nome).toMatchObject({ erro: true, texto: 'Muitas tentativas; espere alguns minutos.', desfazer: null })
      recusa = async () => { throw new TypeError('Failed to fetch') }
      expect(await gravar(), nome).toBe(null)
      expect(recado(), nome).toMatchObject({ erro: true, texto: SEM_REDE })
      expect([e().diario, e().marcas, e().pessoa], nome).toEqual(antes)
    }
  })
  it('sem explicação do servidor, a frase ainda é para uma pessoa', async () => {
    recusa = http(502)
    await loja.acoes.agua(250)
    expect(recado().texto).toBe('O servidor não respondeu (erro 502); tente de novo daqui a pouco.')
  })
  it('o Desfazer que falha também avisa', async () => {
    await loja.acoes.apagarRefeicao('r1')
    recusa = http(507, { erro: 'o disco está cheio' })
    await desfazer()
    expect(recado()).toMatchObject({ erro: true, texto: 'O disco está cheio.' })
    expect(e().diario.refeicoes).toEqual([])
    recusa = async () => { throw new TypeError('Failed to fetch') }
    await desfazer()                                     // o botão continua no recado: a refeição apagada só volta por ele
    expect(recado()).toMatchObject({ erro: true, texto: SEM_REDE })
    recusa = null
    await desfazer()
    expect(recado()).toMatchObject({ texto: 'Desfeito.', erro: false, desfazer: null })
    expect(e().diario.refeicoes).toEqual(DIARIO.refeicoes)
  })
  it('o erro comum some sozinho; o do Desfazer espera pela pessoa, porque a refeição apagada só volta por ele', async () => {
    const relogios = vi.spyOn(globalThis, 'setTimeout')
    const passarOTempo = () => relogios.mock.calls.splice(0).forEach(([f]) => f())
    recusa = http(507, { erro: 'o disco está cheio' })
    await loja.acoes.agua(250)
    passarOTempo()
    expect(recado()).toBe(null)
    recusa = null
    await loja.acoes.apagarRefeicao('r1')
    recusa = http(507, { erro: 'o disco está cheio' })
    await desfazer()
    passarOTempo()
    relogios.mockRestore()
    expect(recado()).toMatchObject({ texto: 'O disco está cheio.', desfazer: expect.any(Function) })
  })
  it('Desfazer tocado duas vezes desfaz uma', async () => {
    await loja.acoes.apagarRefeicao('r1')
    const { desfazer: volta } = recado()
    const antes = pedidos.length
    await Promise.all([volta(), volta()])
    expect(pedidos.slice(antes).map(p => p.corpo.acao)).toEqual(['refeicao'])
  })
  it('a cor que não foi para a conta volta ao que era, e o recado diz por quê', async () => {
    const antes = e().tema.id
    const indo = loja.acoes.tema('carmesim')
    expect(e().tema.id).toBe('carmesim')                 // aparece na hora
    expect(await indo).not.toBe(null)
    expect(recado()).toBe(null)
    recusa = async () => { throw new TypeError('Failed to fetch') }
    const outra = loja.acoes.tema('chama')
    expect(e().tema.id).toBe('chama')
    expect(await outra).toBe(null)
    expect([e().tema.id, recado().texto]).toEqual(['carmesim', SEM_REDE])
    recusa = null
    await loja.acoes.tema(antes)
  })
  it('200 sem JSON não é "gravou", nem garante que não: a janela não fecha, nada muda na tela e o recado manda conferir antes de repetir', async () => {
    recusa = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('<html>') } })
    expect(await loja.acoes.refeicao({ hora: '12:00', tipo: 'almoco', descricao: 'sopa' })).toBe(null)
    expect(recado()).toMatchObject({ erro: true, texto: 'A resposta do servidor não chegou inteira. Pode ter dado certo: confira antes de repetir.' })
    expect(e().diario.refeicoes).toEqual(DIARIO.refeicoes)
  })
})

describe('o dia que se olha', () => {
  beforeEach(async () => { dias = { ...dias, [REAL]: { passos: 3000 } }; await ponte.carregar() })
  it('abre no último dia com a noite medida, e a seta chega ao dia de hoje, que já tem passos', () => {
    expect(e()).toMatchObject({ hoje: '2026-12-18', dia: '2026-12-18' })
    expect(loja.acoes.temVizinho(1)).toBe(true)
    loja.acoes.andar(1)
    expect(e()).toMatchObject({ dia: REAL, diaD: REAL, hoje: '2026-12-18' })
    expect(loja.acoes.temVizinho(1)).toBe(false)
    loja.acoes.andar(1)
    expect(e().dia).toBe(REAL)
    loja.acoes.andar(-1)                                 // e volta pulando o dia 19, que não tem medida nenhuma
    expect(e().dia).toBe('2026-12-18')
  })
  it('quem abre o dia de hoje e volta para ontem fica no diário de ontem; "Hoje" devolve o de hoje', async () => {
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })             // o app abriu aqui sozinho: o copo é de hoje
    loja.acoes.andar(1)
    loja.acoes.andar(-1)
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: '2026-12-18', agoraMin: null })
    await loja.acoes.agua(250)
    expect(ultimo().dados).toMatchObject({ dia: '2026-12-18', hora: '12:00' })
    loja.acoes.irDia('2026-12-17')
    loja.acoes.irHoje()
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })
  })
  it('quem só espiou um dia antigo e voltou não escolheu ontem: a água continua sendo de hoje', async () => {
    loja.acoes.andar(-1)
    loja.acoes.andar(1)
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })
    loja.acoes.irDia('2026-12-17')
    loja.acoes.irDia('2026-12-18')                       // pelo calendário também
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })
  })
  it('a noite de hoje chega enquanto a pessoa está em ontem por escolha: ela e o diário ficam em ontem', async () => {
    loja.acoes.andar(1)
    loja.acoes.andar(-1)
    dias = { ...dias, [REAL]: medido }
    await ponte.carregar()
    expect(e()).toMatchObject({ hoje: REAL, dia: '2026-12-18', diaD: '2026-12-18' })
  })
  it('sem escolha, a noite que chega leva a tela para hoje', async () => {
    dias = { ...dias, [REAL]: medido }
    await ponte.carregar()
    expect(e()).toMatchObject({ hoje: REAL, dia: REAL, diaD: REAL })
  })
  it('o relógio vira com a tela no dia de hoje: de manhã o copo é do dia novo, como se o app abrisse agora', async () => {
    loja.acoes.andar(1)
    expect(e()).toMatchObject({ dia: REAL, diaD: REAL })
    vi.setSystemTime(new Date(2026, 11, 21, 7, 30))
    await loja.acoes.agua(250)
    expect(ultimo().dados).toMatchObject({ dia: '2026-12-21', hora: '07:30' })
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: '2026-12-21' })
    vi.setSystemTime(RELOGIO)
  })
  it('o relógio vira com a tela em ontem por escolha: a escolha era do dia que acabou', async () => {
    loja.acoes.andar(1)
    loja.acoes.andar(-1)
    vi.setSystemTime(new Date(2026, 11, 21, 7, 30))
    await loja.acoes.agua(250)
    expect(ultimo().dados).toMatchObject({ dia: '2026-12-21', hora: '07:30' })
    vi.setSystemTime(RELOGIO)
  })
  it('o relógio vira com a tela num dia antigo: a pessoa continua nele', async () => {
    loja.acoes.irDia('2026-12-17')
    vi.setSystemTime(new Date(2026, 11, 21, 7, 30))
    await loja.acoes.agua(250)
    vi.setSystemTime(RELOGIO)
    expect(e().dia).toBe('2026-12-17')
    expect(ultimo().dados).toMatchObject({ dia: '2026-12-17', hora: '12:00' })
  })
  it('sem nenhuma medida de hoje não há outro caminho para o diário de hoje: ele segue em ontem', async () => {
    dias = { '2026-12-17': medido, '2026-12-18': medido }
    await ponte.carregar()
    loja.acoes.andar(-1)
    loja.acoes.andar(1)
    expect(e()).toMatchObject({ dia: '2026-12-18', diaD: REAL })
  })
  it('na outra ponta a seta para no primeiro dia', () => {
    loja.acoes.irDia('2026-12-17')
    expect(loja.acoes.temVizinho(-1)).toBe(false)
    loja.acoes.andar(-1)
    expect(e().dia).toBe('2026-12-17')
  })
  it('escolher um dia: abre o que tem medida, inclusive hoje; o futuro leva ao último; o buraco é dito', () => {
    loja.acoes.irDia(REAL)
    expect(e().dia).toBe(REAL)
    loja.acoes.irDia('2026-12-17')
    loja.acoes.irDia('2026-12-31')
    expect(e().dia).toBe(REAL)
    loja.acoes.irDia('2026-12-19')
    expect(e().dia).toBe(REAL)
    expect(recado().texto).toBe('O relógio não mediu nada nesse dia.')
  })
})

describe('voltar', () => {
  const janelas = () => e().janelas.map(j => j.tipo)
  const agora = () => ({ hash: janela.location.hash, na: pilha.i, janelas: (janela.history.state || {}).janelas || 0 })
  it('página recarregada com uma janela aberta: o voltar seguinte fecha a que se abriu, e o outro muda de tela', async () => {
    fechar()
    pilha.lista = [{ hash: '#/', state: null }, { hash: '#/comi', state: { fundo: 1, janelas: 0 } }, { hash: '#/comi', state: { fundo: 1, janelas: 1 } }]
    pilha.i = 2
    fechar = abrirTela(() => {})
    await esperar()
    expect(agora()).toEqual({ hash: '#/comi', na: 1, janelas: 0 })
    loja.acoes.abrir('agua')
    await voltar()
    expect(janelas()).toEqual([])
    expect(e().rota).toBe('comi')
    await voltar()
    expect(e().rota).toBe('')
  })
  it('a janela presa não sai com o voltar: a chave só aparece uma vez', async () => {
    loja.acoes.ir('conta')
    loja.acoes.abrir('chaveUnica', { chave: 'x', presa: true })
    await voltar()
    expect(janelas()).toEqual(['chaveUnica'])
    expect(agora()).toMatchObject({ janelas: 1 })
    await voltar()                                       // e outra vez
    expect(janelas()).toEqual(['chaveUnica'])
    loja.acoes.fechar(); await esperar()                 // "Já guardei" fecha
    expect(janelas()).toEqual([])
    await voltar()
    expect(e().rota).toBe('')
  })
  it('a janela presa não segura quem vai para outro endereço', () => {
    loja.acoes.ir('conta')
    loja.acoes.abrir('chaveUnica', { chave: 'x', presa: true })
    janela.digitar('#/dormi')
    expect(e()).toMatchObject({ rota: 'dormi', janelas: [] })
  })
  it('o aviso tocado abre a conversa por cima da chave que só aparece uma vez, e fechar volta a ela; de outra janela, toma o lugar', async () => {
    const { acoesDosAgentes } = await import('../src/nucleo/agentes-loja.js')
    loja.acoes.ir('conta')
    loja.acoes.abrir('chaveUnica', { chave: 'x', presa: true })
    acoesDosAgentes.abrir('agentes')
    expect(janelas()).toEqual(['chaveUnica', 'conversa'])
    expect(e().janela.aba).toBe('agentes')
    await voltar()
    expect(e().janela).toMatchObject({ tipo: 'chaveUnica', chave: 'x' })
    acoesDosAgentes.abrir()
    loja.acoes.fechar(); await esperar()
    expect(janelas()).toEqual(['chaveUnica'])
    loja.acoes.fechar(); await esperar()
    loja.acoes.abrir('agua')
    acoesDosAgentes.abrir()
    expect(janelas()).toEqual(['conversa'])
    loja.acoes.fechar(); await esperar()
  })
  it('outro endereço digitado com uma janela aberta: cada voltar muda de tela', async () => {
    loja.acoes.ir('comi')
    loja.acoes.abrir('agua')
    janela.digitar('#/dormi')
    expect(e()).toMatchObject({ rota: 'dormi', janelas: [] })
    await voltar(); await esperar()
    expect(agora()).toEqual({ hash: '#/comi', na: 1, janelas: 0 })
    expect(janelas()).toEqual([])
    await voltar()
    expect(e().rota).toBe('')
  })
  it('avançar para uma janela que já fechou não deixa um passo sem efeito', async () => {
    loja.acoes.ir('comi')
    loja.acoes.abrir('agua')
    await voltar()
    janela.history.go(1); await esperar(); await esperar()
    expect(agora()).toEqual({ hash: '#/comi', na: 1, janelas: 0 })
  })
  it('sem para onde voltar, a entrada de agora passa a dizer a verdade', async () => {
    fechar()
    pilha.lista = [{ hash: '#/comi', state: { fundo: 1, janelas: 1 } }]
    pilha.i = 0
    fechar = abrirTela(() => {})
    await esperar(500)
    expect(agora()).toEqual({ hash: '#/comi', na: 0, janelas: 0 })
    expect(janela.history.state.fundo).toBe(1)
  })
  it('o que se pede enquanto uma volta está no ar espera por ela, e pela outra que alguém pedir no meio', async () => {
    const outra = navegador()
    const c = criarCaminho({ janela: outra, aoMudar() {} })
    c.ir('#/comi', false); c.abriu(); c.abriu()
    c.fechou()                                           // uma volta
    c.ir('#/dormi', false)                               // outra, para tirar a janela que sobrou
    c.abriu()                                            // só depois das duas
    await esperar(60)
    expect(outra.entradas()).toEqual([['#/', 0], ['#/comi', 0], ['#/dormi', 0], ['#/dormi', 1]])
    expect(outra.pilha.i).toBe(3)
  })
})

describe('sair no meio de uma gravação', () => {
  it('a foto tirada depois de sair não é a da próxima entrada', async () => {
    fechar()
    ponte.esquecerTudo()
    expect(e()).toMatchObject({ dia: null, vazio: true })              // o formulário que ainda esperava a resposta olha a loja
    await ponte.carregar()                                             // a pessoa entrou de novo, sem recarregar a página
    expect(e()).toMatchObject({ dia: REAL, vazio: false })             // antes de alguém assinar: é o primeiro desenho
    expect(e()).toBe(e())                                              // sem mudança, sempre o mesmo objeto: o React exige
    fechar = abrirTela(() => {})
  })
  it('o recado da gravação que não deu certo não espera pela próxima pessoa', async () => {
    fechar()
    loja.avisar('Entre na sua conta.', { erro: true })
    expect(recado()).toBe(null)
    fechar = abrirTela(() => {})
    expect(recado()).toBe(null)
    loja.avisar('Pronto.')
    expect(recado().texto).toBe('Pronto.')
  })
  it('as contas guardadas de quem saiu se perdem com ele', async () => {
    const { guardar } = await import('../src/interface/leituras/base.js')
    const foto = e()
    expect([guardar(foto, 'x', () => 'dela'), guardar(foto, 'x', () => 'outra')]).toEqual(['dela', 'dela'])
    fechar()
    expect(guardar(foto, 'x', () => 'outra')).toBe('outra')
    fechar = abrirTela(() => {})
  })
})
