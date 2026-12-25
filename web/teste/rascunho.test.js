// O QUE FOI DIGITADO NÃO SE PERDE AO VOLTAR (iPhone: gesto da borda no meio de um formulário), e não passa de uma
// pessoa para a outra: sair da conta apaga todos os rascunhos.
import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { guardarRascunho, largarRascunho, lerRascunho, limparRascunhos, useRascunho } from '../src/nucleo/rascunho.js'

const SRC = join(import.meta.dirname, '..', 'src')

function Campo({ chave, inicial }) {
  const [v] = useRascunho(chave, inicial)
  return React.createElement('i', null, JSON.stringify(v))
}
const ver = (chave, inicial) => renderToString(React.createElement(Campo, { chave, inicial })).replace(/<\/?i>/g, '').replace(/&quot;/g, '"')

describe('rascunho dos formulários', () => {
  it('sem nada guardado vale o valor inicial (valor ou função)', () => {
    limparRascunhos()
    expect(ver('a', { kg: '' })).toBe('{"kg":""}')
    expect(ver('a', () => 7)).toBe('7')
    expect(lerRascunho('a')).toBeUndefined()            // abrir o formulário não guarda nada: só digitar guarda
  })

  it('voltar para a tela encontra o que foi digitado, e cada formulário tem o seu', () => {
    guardarRascunho('peso', { kg: '82,5' })
    expect(ver('peso', { kg: '' })).toBe('{"kg":"82,5"}')
    expect(ver('perfil', { nome: 'Ana' })).toBe('{"nome":"Ana"}')
    guardarRascunho('aberto', false)                      // um "fechado" guardado continua valendo como fechado
    expect(ver('aberto', true)).toBe('false')
  })

  it('salvar ou cancelar larga o rascunho', () => {
    guardarRascunho('peso', { kg: '82,5' })
    largarRascunho('peso')
    expect(ver('peso', { kg: '' })).toBe('{"kg":""}')
  })

  it('sair da conta apaga tudo: a próxima pessoa não vê o que a anterior digitou', async () => {
    vi.stubGlobal('window', { location: { hash: '' }, addEventListener() {} })
    vi.stubGlobal('document', { hidden: false, addEventListener() {} })
    const { esquecerTudo } = await import('../src/nucleo/ponte.js')
    guardarRascunho('ali-ref:nova:2026-12-20', { descricao: 'arroz e feijão' })
    guardarRascunho('perfil', { nome: 'Ana' })
    esquecerTudo()
    expect(lerRascunho('ali-ref:nova:2026-12-20')).toBeUndefined()
    expect(lerRascunho('perfil')).toBeUndefined()
  })

  it('os formulários de digitar usam o rascunho', () => {
    // [arquivo, a chave de cada rascunho]: a chave é a memória da pessoa; trocar o nome dela perde o que estava digitado
    const usam = [
      ['alimentacao/metas.jsx', "'ali-metas'"], ['alimentacao/refeicao.jsx', 'chave'], ['habitos/janelas.jsx', "'hab-metas'"],
      ['habitos/janelas.jsx', "'hab-metas-aberto'"], ['perfil/peso.jsx', "'peso'"], ['perfil/quem.jsx', "'perfil'"],
      ['ajustes/janelas.jsx', "'trocar-email'"], ['conversa/formulario.jsx', 'chave'],
    ]
    const ler = arq => readFileSync(join(SRC, 'interface', 'areas', arq), 'utf8')
    for (const [arq, chave] of usam) expect(ler(arq), arq).toContain(`= useRascunho(${chave},`)
    // a busca e o cadastro de alimento moram no rascunho da refeição: numa memória à parte apareceriam dentro de outra
    expect(ler('alimentacao/refeicao.jsx')).toContain('<Detalhe f={f} mudar={escrever}')
    expect(ler('alimentacao/alimentos.jsx')).not.toMatch(/useState|Rascunho\(/)
    // a refeição: um rascunho por registro e por dia, para uma não aparecer dentro da outra
    expect(ler('alimentacao/refeicao.jsx')).toMatch(/`ali-ref:\$\{/)
    expect(ler('conversa/envio.js')).toMatch(/CHAVE = 'conversa'/)
    // o rascunho mora só na memória da página: nada de disco
    expect(readFileSync(join(SRC, 'nucleo', 'rascunho.js'), 'utf8')).not.toMatch(/localStorage|sessionStorage|indexedDB/)
  })
})
