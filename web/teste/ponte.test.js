// A PONTE E O DIÁRIO QUE MUDA POR FORA (1.4.1): em 01/12/2026 o dono anotou 750 ml de água pelo
// Zay Hub (Discord), a água entrou no banco e a janela aberta do app continuou mostrando o número
// velho — a tela lia o diário UMA vez, ao abrir, e só o atualizava quando ela mesma gravava.
// Agora o /api/marca traz a marca do diário e a conferida de 30 s o relê quando ela muda.
//
// A ponte fala com `fetch`, `window` e `document`; aqui os três são de mentira (o ambiente do
// Vitest é node) e o relógio de 30 s não roda — quem chama `conferir` é o teste.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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
    '/api/marcas': servidor.marcas || { marcas: {}, ignorados: {} },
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

describe('respostas fora de hora', () => {
  /** Segura as respostas de uma rota até o teste soltar, na ordem que ele quiser. */
  function segurar(rota, corpos) {
    const antes = globalThis.fetch
    const soltas = []
    vi.stubGlobal('fetch', async (r, o = {}) => {
      if (r !== rota || !corpos.length) return antes(r, o)
      const corpo = corpos.shift()
      await new Promise(f => soltas.push(f))
      return { ok: true, status: 200, json: async () => corpo }
    })
    return { soltar: i => soltas[i](), fim: () => vi.stubGlobal('fetch', antes) }
  }
  const copos = (...ids) => ({ refeicoes: [], alimentos: [], metas: {}, agua: ids.map(id => ({ id, dia: '2026-12-01', hora: '10:00', ml: 250 })) })
  it('dois copos seguidos, e a resposta do primeiro chega por último: o total não volta para trás', async () => {
    const s = segurar('/api/diario', [copos('c1'), copos('c1', 'c2')])
    const [um, dois] = [ponte.gravarDiario('agua', {}), ponte.gravarDiario('agua', {})]
    s.soltar(1); await dois
    s.soltar(0); await um
    s.fim()
    expect(estado().diario.agua.map(a => a.id)).toEqual(['c1', 'c2'])
  })
  it('sair com a conferida do diário no ar não trava a próxima entrada', async () => {
    ponte.definirConta('ana')
    servidor.marcaDiario = 'x.outra'
    const s = segurar('/api/diario', [copos('velho')])
    const indo = ponte.conferir()
    await new Promise(r => setTimeout(r))                 // a marca já voltou, e a leitura do diário está no ar
    ponte.esquecerTudo()
    s.soltar(0); await indo
    s.fim()
    expect(estado()).toMatchObject({ fase: 'carregando', base: null, atualizando: false, recepcao: { ultimoEnvio: null } })
    ponte.definirConta('ana')
    await ponte.carregar()
    const antes = quantos('/api/marca')
    await ponte.conferir()
    expect(quantos('/api/marca')).toBe(antes + 1)
  })
})

describe('o dia que a pessoa abriu antes de ele virar o "hoje"', () => {
  it('quando a noite dele chega, a tela volta a seguir o dia novo', async () => {
    const dia = d => ({ ...servidor.retrato.dias, ...d })
    servidor.retrato = { ...servidor.retrato, marca: 'r.3', dias: dia({ '2026-12-02': { passos: 900 } }) }
    await ponte.conferir()
    ponte.setDia('2026-12-02')
    expect(ponte.lerPonte()).toMatchObject({ hoje: '2026-12-01', dia: '2026-12-02' })
    servidor.retrato = { ...servidor.retrato, marca: 'r.4', dias: dia({ '2026-12-02': { passos: 900, vfc: 41 } }) }
    await ponte.conferir()
    expect(ponte.lerPonte()).toMatchObject({ hoje: '2026-12-02', dia: '2026-12-02' })
    servidor.retrato = { ...servidor.retrato, marca: 'r.5', dias: dia({ '2026-12-03': { vfc: 42 } }) }
    await ponte.conferir()
    expect(ponte.lerPonte()).toMatchObject({ hoje: '2026-12-03', dia: '2026-12-03' })
  })
  it('quem ficou de propósito no "hoje" das medidas continua nele, com um envio comum no meio e com a noite nova', async () => {
    ponte.setDia('2026-12-03', true)
    servidor.retrato = { ...servidor.retrato, marca: 'r.6', dias: { ...servidor.retrato.dias, '2026-12-04': { passos: 700 } } }
    await ponte.conferir()
    servidor.retrato = { ...servidor.retrato, marca: 'r.7', dias: { ...servidor.retrato.dias, '2026-12-04': { passos: 700, vfc: 43 } } }
    await ponte.conferir()
    expect(ponte.lerPonte()).toMatchObject({ hoje: '2026-12-04', dia: '2026-12-03' })
    ponte.setDia('2026-12-03')
    ponte.setDia(null)
    expect(ponte.lerPonte().dia).toBe('2026-12-04')
  })
})

describe('o que não gravou, e o que chega fora de hora', () => {
  /** Os pedidos `POST /api/x` (ou GET) ficam no ar até o teste mandar: cada um volta com o corpo, volta cortado ou cai sem rede. */
  function prender(qual) {
    const antes = globalThis.fetch
    const presos = []
    const volta = json => ({ ok: true, status: 200, json })
    vi.stubGlobal('fetch', (rota, o = {}) => (`${o.method || 'GET'} ${rota}` !== qual ? antes(rota, o) : new Promise((ok, cair) => presos.push({
      volta: corpo => ok(volta(async () => corpo)), corta: () => ok(volta(async () => { throw new SyntaxError('Unexpected end of JSON input') })), cai: () => cair(new TypeError('Failed to fetch')),
    }))))
    return { presos, fim: () => vi.stubGlobal('fetch', antes) }
  }
  const assentar = () => new Promise(r => setTimeout(r))
  const cor = () => ponte.lerPonte().pref.fusaoTema
  const DIA = '2026-12-04'
  const marca = () => estado().marcas.marcas[DIA] || null
  beforeEach(async () => {
    ponte.esquecerTudo()
    ponte.definirConta('ana')
    await ponte.carregar()
    await ponte.conferir()
  })

  it('duas cores seguidas que não gravam: volta à da conta, e não à primeira das duas', async () => {
    const s = prender('POST /api/preferencias')
    const trocas = [ponte.setPref({ fusaoTema: 'prata' }), ponte.setPref({ fusaoTema: 'carmesim' })].map(x => x.catch(() => {}))
    expect(cor()).toBe('carmesim')
    s.presos[0].cai()
    await trocas[0]
    expect(cor()).toBe('carmesim')                        // a segunda ainda está no ar
    s.presos[1].cai()
    await trocas[1]
    expect(cor()).toBeUndefined()                         // esta conta nunca escolheu cor
    const gravou = ponte.setPref({ fusaoTema: 'prata' })
    s.presos[2].volta({ fusaoTema: 'prata' })
    await gravou
    const caiu = ponte.setPref({ fusaoTema: 'carmesim' }).catch(() => {})
    s.presos[3].cai()
    await caiu
    s.fim()
    expect(cor()).toBe('prata')
  })
  it('recusada, a cor volta à que a conta tem agora: nem à que ela já não tem, nem à de quem saiu', async () => {
    const s = prender('POST /api/preferencias')
    const trocar = async (fusaoTema, fim) => { const indo = ponte.setPref({ fusaoTema }).catch(() => {}); s.presos.pop()[fim]({ fusaoTema }); await indo }
    for (const depois of [() => ponte.carregar(), () => ponte.esquecerTudo()]) {
      await trocar('prata', 'volta')
      await depois()                                      // aqui o servidor responde {}: a conta não tem cor
      await trocar('carmesim', 'cai')
      expect(cor()).toBeUndefined()
    }
    s.fim()
  })
  it('a cor que falha tarde não tira a que a pessoa escolheu depois dela', async () => {
    const s = prender('POST /api/preferencias')
    const caiu = ponte.setPref({ fusaoTema: 'prata' }).catch(() => {})
    const gravou = ponte.setPref({ fusaoTema: 'carmesim' })
    s.presos[1].volta({ fusaoTema: 'carmesim' })
    await gravou
    s.presos[0].cai()
    await caiu
    s.fim()
    expect(cor()).toBe('carmesim')
  })
  it('a marca que falha tarde não apaga a mais nova, que está gravada; as duas caindo, fica o que o servidor tem', async () => {
    const s = prender('POST /api/marcas')
    const caiu = ponte.gravarMarcas({ marcas: { [DIA]: 'bem' } }).catch(() => {})
    const gravou = ponte.gravarMarcas({ marcas: { [DIA]: 'mal' } })
    s.presos[1].volta({ marcas: { [DIA]: 'mal' }, ignorados: {} })
    await gravou
    s.presos[0].cai()
    await caiu
    expect(marca()).toBe('mal')
    const outras = [ponte.gravarMarcas({ marcas: { [DIA]: null } }), ponte.gravarMarcas({ marcas: { [DIA]: 'bem' } })].map(x => x.catch(() => {}))
    expect(marca()).toBe('bem')
    s.presos[2].cai()
    await outras[0]
    expect(marca()).toBe('bem')                           // a segunda ainda está no ar
    s.presos[3].cai()
    await outras[1]
    s.fim()
    expect(marca()).toBe('mal')
  })
  it('a marca recusada volta à que o servidor tinha na última leitura: ao abrir e ao conferir', async () => {
    const falhar = async () => {
      const s = prender('POST /api/marcas')
      const caiu = ponte.gravarMarcas({ marcas: { [DIA]: 'bem' } }).catch(() => {})
      s.presos[0].cai()
      await caiu
      s.fim()
    }
    servidor.marcas = { marcas: { [DIA]: 'mal' }, ignorados: {} }
    await ponte.carregar()
    await falhar()
    expect(marca()).toBe('mal')
    servidor.marcas = { marcas: {}, ignorados: {} }           // outra tela tirou a marca
    servidor.marcaDiario = 'x.tirada'
    await ponte.conferir()
    await falhar()
    expect(marca()).toBe(null)
  })
  it('a marca de quem saiu, ao cair, não tira a igual que quem entrou acabou de pôr', async () => {
    const s = prender('POST /api/marcas')
    const daAna = ponte.gravarMarcas({ marcas: { [DIA]: 'mal' } }).catch(() => {})
    ponte.esquecerTudo()
    ponte.definirConta('bia')
    await ponte.carregar()
    const daBia = ponte.gravarMarcas({ marcas: { [DIA]: 'mal' } })
    s.presos[0].cai()
    await daAna
    expect(marca()).toBe('mal')
    s.presos[1].volta({ marcas: { [DIA]: 'mal' }, ignorados: {} })
    await daBia
    s.fim()
  })
  it('a resposta cortada: a gravação manda conferir antes de repetir, e a ponte já pergunta; a leitura manda tentar de novo', async () => {
    for (const [rota, gravar] of [['/api/diario', () => ponte.gravarDiario('agua', {})], ['/api/marcas', () => ponte.gravarMarcas({ marcas: { [DIA]: 'bem' } })]]) {
      const s = prender(`POST ${rota}`)
      const antes = quantos('/api/marca')
      const indo = gravar()
      s.presos[0].corta()
      await expect(indo).rejects.toThrow(/^a resposta do servidor não chegou inteira\. Pode ter dado certo: confira antes de repetir$/)
      s.fim()
      await assentar()
      expect(quantos('/api/marca'), rota).toBe(antes + 1)
    }
    for (const metodo of ['PUT', 'DELETE']) {
      const s = prender(`${metodo} /api/agentes/a1`)
      const antes = quantos('/api/marca')
      const indo = ponte.mandar(metodo, '/api/agentes/a1')
      s.presos[0].corta()
      await expect(indo).rejects.toThrow(/confira antes de repetir$/)
      s.fim()
      await assentar()
      expect(quantos('/api/marca'), metodo).toBe(antes + 1)
    }
    // explicar com a IA não grava nada: não há o que conferir
    const ia = prender('POST /api/ia/alerta')
    const explicando = ponte.postar('/api/ia/alerta', {})
    ia.presos[0].corta()
    await expect(explicando).rejects.toThrow(/inteira; tente de novo$/)
    ia.fim()
    const s = prender('GET /api/conta')
    const lendo = ponte.pegar('/api/conta')
    s.presos[0].corta()
    await expect(lendo).rejects.toThrow(/inteira; tente de novo$/)
    s.fim()
  })
  it('a rede que cai numa gravação faz a ponte perguntar na hora: o servidor pode ter gravado; numa leitura ou na IA, não', async () => {
    const casos = [['POST /api/diario', () => ponte.gravarDiario('agua', {}), 1], ['DELETE /api/agentes/a1', () => ponte.mandar('DELETE', '/api/agentes/a1'), 1],
      ['POST /api/ia/diario', () => ponte.postar('/api/ia/diario', {}), 0], ['GET /api/conta', () => ponte.pegar('/api/conta'), 0]]
    for (const [qual, pedir, vezes] of casos) {
      const s = prender(qual)
      const antes = quantos('/api/marca')
      const indo = pedir()
      s.presos[0].cai()
      await expect(indo).rejects.toThrow(TypeError)
      s.fim()
      await assentar()
      expect(quantos('/api/marca') - antes, qual).toBe(vezes)
    }
  })
  it('a resposta velha do diário não entra na tela, mas faz a ponte perguntar de novo: ela pode ter trazido o que a nova não trouxe', async () => {
    const s = prender('POST /api/diario')
    const [um, dois] = [ponte.gravarDiario('agua', {}), ponte.gravarDiario('agua', {})]
    s.presos[1].volta(servidor.diario)
    await dois
    const antes = quantos('/api/marca')
    s.presos[0].volta(servidor.diario)
    await um
    s.fim()
    await assentar()
    expect(quantos('/api/marca')).toBe(antes + 1)
  })
  it('quem saiu com a conferida no ar não deixa "sem conexão" para quem entra', async () => {
    const s = prender('GET /api/marca')
    const indo = ponte.conferir()
    ponte.esquecerTudo()
    s.presos[0].cai()
    await indo
    s.fim()
    expect(estado().recepcao.foraDoAr).toBeFalsy()
  })
  it('quem saiu com a primeira leitura no ar não leva quem entra para a tela de erro', async () => {
    const s = prender('GET /api/retrato')
    const indo = ponte.carregar()
    ponte.esquecerTudo()
    s.presos[0].cai()
    await indo
    s.fim()
    expect(estado()).toMatchObject({ fase: 'carregando', erro: '' })
  })
  it('o envio de quem saiu, que não chegou, não diz que acabou o de quem está lendo o dele', async () => {
    const s = prender('GET /api/retrato')
    servidor.retrato = { ...servidor.retrato, marca: 'r.8' }
    const daAna = ponte.conferir()
    await assentar()
    ponte.esquecerTudo()
    ponte.definirConta('bia')
    const entrando = ponte.carregar()
    s.presos[1].volta(servidor.retrato)
    await entrando
    servidor.retrato = { ...servidor.retrato, marca: 'r.9' }
    const daBia = ponte.conferir()
    await assentar()
    expect(estado().atualizando).toBe(true)
    s.presos[0].cai()
    await daAna
    expect(estado().atualizando).toBe(true)
    s.presos.slice(2).forEach(x => x.volta(servidor.retrato))
    await daBia
    s.fim()
    expect(estado().atualizando).toBe(false)
  })
})
