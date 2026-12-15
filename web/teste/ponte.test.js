// A PONTE E O DIÁRIO QUE MUDA POR FORA (1.4.1): em 01/12/2026 o dono anotou 750 ml de água pelo
// Zay Hub (Discord), a água entrou no banco e a janela aberta do app continuou mostrando o número
// velho — a tela lia o diário UMA vez, ao abrir, e só o atualizava quando ela mesma gravava.
// Agora o /api/marca traz a marca do diário e a conferida de 30 s o relê quando ela muda.
//
// A ponte fala com `fetch`, `window` e `document`; aqui os três são de mentira (o ambiente do
// Vitest é node) e o relógio de 30 s não roda — quem chama `conferir` é o teste.
import { beforeAll, describe, expect, it, vi } from 'vitest'

const servidor = {
  retrato: { dias: { '2026-12-01': { vfc: 40 } }, trechosSono: [], marca: 'r.1' },
  diario: { refeicoes: [], agua: [], alimentos: [], metas: {} },
  marcaDiario: 'x.0',            // undefined = receptor antigo, sem o campo
  pedidos: [],
}

function responder(rota) {
  servidor.pedidos.push(rota)
  const corpo = {
    '/api/retrato': servidor.retrato,
    '/api/marcas': { marcas: {}, ignorados: {} },
    '/api/preferencias': {},
    '/api/diario': servidor.diario,
    '/api/marca': { marca: servidor.retrato.marca, ultimoEnvio: null, naFila: 0, diario: servidor.marcaDiario, versao: servidor.versao },
    '/api/vivo': { vivo: true },
  }[rota]
  return Promise.resolve({ ok: corpo !== undefined, status: corpo === undefined ? 404 : 200, json: async () => corpo })
}

const quantos = rota => servidor.pedidos.filter(r => r === rota).length
let ponte

beforeAll(async () => {
  vi.stubGlobal('window', { close() {} })
  vi.stubGlobal('document', { hidden: false, addEventListener() {} })
  vi.stubGlobal('setInterval', () => 0)            // a conferida de 30 s e o vigia: o teste chama na mão
  vi.stubGlobal('fetch', responder)
  ponte = await import('../src/nucleo/ponte.js')
  await ponte.carregar()
  await ponte.conferir()                            // a primeira só ADOTA a marca do diário
})

const estado = () => ponte._estado()

describe('o diário que muda por fora da tela', () => {
  it('abre com o diário lido uma vez, e a primeira conferida não o relê', () => {
    expect(estado().fase).toBe('pronto')
    expect(estado().diario.agua).toEqual([])
    expect(quantos('/api/diario')).toBe(1)
  })

  it('sem gravação nenhuma, conferir não relê o diário', async () => {
    await ponte.conferir()
    await ponte.conferir()
    expect(quantos('/api/diario')).toBe(1)
  })

  it('a água anotada pelo Hub aparece na conferida seguinte, sem refazer o retrato', async () => {
    servidor.diario = { ...servidor.diario, agua: [{ id: 'a1', dia: '2026-12-01', hora: '13:38', ml: 500 }] }
    servidor.marcaDiario = 'x.1'
    await ponte.conferir()
    expect(estado().diario.agua.map(a => a.ml)).toEqual([500])
    expect(quantos('/api/diario')).toBe(2)
    expect(quantos('/api/retrato')).toBe(1)        // o retrato tem a marca dele, e ela não mudou

    servidor.diario = { ...servidor.diario, agua: [...servidor.diario.agua, { id: 'a2', dia: '2026-12-01', hora: '14:48', ml: 250 }] }
    servidor.marcaDiario = 'x.2'
    await ponte.conferir()
    expect(estado().diario.agua.reduce((s, a) => s + a.ml, 0)).toBe(750)
  })

  it('e depois dela volta a não reler', async () => {
    const antes = quantos('/api/diario')
    await ponte.conferir()
    expect(quantos('/api/diario')).toBe(antes)
  })

  it('leitura que falha não perde a mudança: tenta de novo na próxima', async () => {
    const bom = servidor.diario
    servidor.diario = undefined                     // o GET /api/diario devolve 404 desta vez
    servidor.marcaDiario = 'x.3'
    await ponte.conferir()
    expect(estado().diario.agua).toHaveLength(2)    // ficou com o que tinha
    servidor.diario = { ...bom, agua: [] }           // o Desfazer do Hub tirou os dois copos
    await ponte.conferir()
    expect(estado().diario.agua).toEqual([])
  })

  it('receptor antigo (sem a marca do diário) não quebra nem fica relendo', async () => {
    servidor.marcaDiario = undefined
    const antes = quantos('/api/diario')
    await ponte.conferir()
    await ponte.conferir()
    expect(quantos('/api/diario')).toBe(antes)
    expect(estado().fase).toBe('pronto')
  })

  it('o retrato continua sendo relido quando a marca DELE muda', async () => {
    servidor.retrato = { ...servidor.retrato, marca: 'r.2' }
    await ponte.conferir()
    expect(quantos('/api/retrato')).toBe(2)
  })
})

describe('o app e o site abertos ao mesmo tempo', () => {
  it('marcar um dia manda só aquele dia, e o que a outra tela marcou aparece', async () => {
    const enviados = []
    const antes = globalThis.fetch
    vi.stubGlobal('fetch', async (rota, o = {}) => {
      if (o.method !== 'POST') return antes(rota)
      enviados.push([rota, JSON.parse(o.body)])
      return { ok: true, status: 200, json: async () => ({ marcas: { '2026-11-30': 'bem', '2026-12-01': 'mal' }, ignorados: {} }) }
    })
    await ponte._gravarMarcas({ marcas: { '2026-12-01': 'mal' } })
    vi.stubGlobal('fetch', antes)
    expect(enviados).toEqual([['/api/marcas', { mudar: { marcas: { '2026-12-01': 'mal' } } }]])
    expect(estado().marcas.marcas).toEqual({ '2026-11-30': 'bem', '2026-12-01': 'mal' })
  })

  it('a página aberta antes de uma atualização se descobre velha, e a da mesma versão não', async () => {
    const { ZAY_HEALTH_VERSAO } = await import('../src/nucleo/versao.js')
    servidor.versao = ZAY_HEALTH_VERSAO
    await ponte.conferir()
    expect(estado().velha).toBe(false)
    servidor.versao = '99.0.0'
    await ponte.conferir()
    expect(estado().velha).toBe(true)
  })
})
