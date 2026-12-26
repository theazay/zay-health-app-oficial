// O GANCHO da tela Avisos (src/avisos/useAvisos.js), rodando de verdade com a ponte de mentira: o teste que não saiu é ERRO na tela, nunca
// um recado, que sai em verde e com um certo do lado. ESTE TESTE VAI JUNTO com a pasta src/avisos para os outros apps, sem alterar.
import { beforeEach, expect, it, vi } from 'vitest'

// sem tela: cada useState guarda o que recebeu, na ordem em que o gancho os cria (estado, erro, recado, ocupado)
const { gavetas } = vi.hoisted(() => ({ gavetas: [] }))
vi.mock('react', async original => ({ ...await original(), useCallback: f => f, useEffect: () => {}, useRef: v => ({ current: v }),
  useState: inicial => { const g = { v: inicial }; gavetas.push(g); return [g.v, v => { g.v = v }] } }))

const { configurarAvisos } = await import('../src/avisos/avisos.js')
const { useAvisos } = await import('../src/avisos/useAvisos.js')
let resposta
beforeEach(() => {
  gavetas.length = 0
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', platform: 'Win32', maxTouchPoints: 0 })
  configurarAvisos({ etiqueta: () => 'conta-ana', pegar: async () => ({}), postar: async () => { if (resposta instanceof Error) throw resposta; return { estado: { aparelhos: [], tipos: [] }, ...resposta } } })
})
const testar = async r => { resposta = r; await useAvisos('Zay Exemplo').testar(); const [, erro, recado, ocupado] = gavetas.map(g => g.v); gavetas.length = 0; return { erro, recado, ocupado } }

it('teste que saiu: recado, e nenhum erro', async () => {
  expect(await testar({ enviados: 1, falhas: 0, motivo: '' })).toEqual({ erro: '', recado: 'Teste enviado. Ele chega em alguns segundos.', ocupado: '' })
})
it('teste que não saiu, por qualquer motivo: erro, e nenhum recado', async () => {
  for (const motivo of ['recusado', 'falhou', 'sumiu', undefined]) {
    const r = await testar({ enviados: 0, falhas: 1, motivo })
    expect([r.recado, r.ocupado], String(motivo)).toEqual(['', ''])
    expect(r.erro, String(motivo)).toMatch(/^O teste não saiu: /)
  }
})
it('o servidor recusou o pedido, ou a rede caiu: erro, e nenhum recado', async () => {
  expect(await testar(new Error('nenhum aparelho está com os avisos ligados'))).toEqual({ erro: 'nenhum aparelho está com os avisos ligados', recado: '', ocupado: '' })
})
