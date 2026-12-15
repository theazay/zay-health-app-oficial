// A ABA VELHA: outra pessoa entrou no mesmo navegador (o cookie agora é dela). A aba que já estava aberta precisa
// dizer de quem é em todo pedido, e largar tudo quando o servidor responder que a conta é outra.
import { beforeAll, expect, it, vi } from 'vitest'

const pedidos = []
let trocou = false
let dona = 'da-ana'
function responder(rota, o = {}) {
  pedidos.push({ rota, conta: (o.headers || {})['X-Zay-Conta'], metodo: o.method || 'GET' })
  if (rota === '/api/sessao') return json({ versao: 'x', termo: 't', logins: {}, pessoa: { etiqueta: dona, nome: 'N', email: 'e', estado: 'ativa' } })
  if (trocou && (o.headers || {})['X-Zay-Conta'] === 'da-ana') return json({ erro: 'outra conta', motivo: 'outra-conta' }, 409)
  return json({
    '/api/retrato': { dias: {}, trechosSono: [], marca: dona }, '/api/marcas': { marcas: { de: dona }, ignorados: {} },
    '/api/diario': { refeicoes: [], agua: [], alimentos: [], metas: {} }, '/api/preferencias': {},
    '/api/marca': { marca: dona, diario: 'd.1', naFila: 0 },
  }[rota])
}
const json = (corpo, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => corpo })
const assentar = () => new Promise(r => setTimeout(r, 20))
let ponte, sessao

beforeAll(async () => {
  vi.stubGlobal('window', { location: { hash: '' }, history: { replaceState() {} }, addEventListener() {} })
  vi.stubGlobal('document', { hidden: false, addEventListener() {} })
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
