// ENTRAR e CADASTRO (interface/areas/entrada): o que se confere antes de mandar, a recusa como frase, as formas de entrar
// que o servidor oferece e o termo, que não pode mudar uma vírgula sem mudar a versão dele no servidor.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fingirNavegador, textoDe } from './apoio.js'
import { CADASTRO_VAZIO, diaLocal, faltaNoCadastro, paraEnviar } from '../src/interface/areas/entrada/textos.js'
import { emailInteiro, soDigitos } from '../src/interface/leituras/texto.js'

const sessao = { logins: {}, aviso: '', pessoa: null, termo: '2026-12-25.2' }
const { desenhados, pedidos } = vi.hoisted(() => ({ desenhados: [], pedidos: { codigo: null, casa: null } }))
vi.mock('../src/nucleo/sessao.js', async original => ({ ...await original(), useSessao: () => sessao, pedirCodigo: x => pedidos.codigo(x), entrarCom: x => pedidos.casa(x) }))
// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('../src/interface/tela.js', async original => ({ ...await original(), useMedidas: () => ({ z: 1 }) }))
vi.mock('../src/interface/fora.jsx', () => ({ FundoDeFora: ({ children }) => children }))

let Entrar, Cadastro, Codigo, TERMO, ACEITE, VERSAO_DO_TERMO, mensagemDe, SEM_REDE
beforeAll(async () => {
  fingirNavegador(vi);
  ({ Entrar, Cadastro } = await import('../src/interface/areas/entrada/index.jsx'));
  ({ default: Codigo } = await import('../src/interface/areas/entrada/codigo.jsx'));
  ({ TERMO, ACEITE, VERSAO_DO_TERMO } = await import('../src/interface/termo.jsx'));
  ({ mensagemDe, SEM_REDE } = await import('../src/interface/acao.js'))
})
beforeEach(() => Object.assign(sessao, { logins: { email: true, google: true, apple: true }, aviso: '', pessoa: null }))
const desenhar = (T, p) => renderToString(React.createElement(T, p))

describe('antes de mandar', () => {
  it('o e-mail precisa ser inteiro', () => {
    for (const bom of ['ana@exemplo.com', ' ana@exemplo.com ', 'a.b+c@d.co']) expect(emailInteiro(bom), bom).toBe(true)
    for (const torto of ['', 'ana', 'ana@', '@exemplo.com', 'ana@exemplo', 'a na@exemplo.com', 'a@b@c.com', null]) expect(emailInteiro(torto), String(torto)).toBe(false)
  })
  it('código e altura só aceitam número', () => {
    expect(soDigitos('12 34-567', 6)).toBe('123456')
    expect(soDigitos('1a70', 3)).toBe('170')
    expect(soDigitos(null, 3)).toBe('')
  })
  it('o dia de hoje é o do relógio de quem olha', () => { expect(diaLocal(new Date(2026, 0, 5, 23, 50))).toBe('2026-01-05') })
  it('o cadastro aponta o primeiro que falta, na ordem da tela', () => {
    const cheio = { nome: 'Ana', nascimento: '1990-05-10', sexo: 'F', alturaCm: '' }
    expect(faltaNoCadastro(CADASTRO_VAZIO, false).campo).toBe('nome')
    expect(faltaNoCadastro({ ...cheio, nome: '   ' }, true).campo).toBe('nome')
    expect(faltaNoCadastro({ ...cheio, nascimento: '' }, true).campo).toBe('nascimento')
    expect(faltaNoCadastro({ ...cheio, sexo: '' }, true).campo).toBe('sexo')
    expect(faltaNoCadastro(cheio, false).campo).toBe('aceite')
    expect(faltaNoCadastro(cheio, true)).toBe(null)
  })
  it('altura em branco vai como nula, não como zero', () => {
    expect(paraEnviar({ nome: ' Ana ', nascimento: 'x', sexo: 'F', alturaCm: '' })).toEqual({ nome: 'Ana', nascimento: 'x', sexo: 'F', alturaCm: null })
    expect(paraEnviar({ ...CADASTRO_VAZIO, alturaCm: '170' }).alturaCm).toBe(170)
  })
})

describe('a recusa como frase', () => {
  it('maiúscula e ponto; rede caída diz o que conferir', () => {
    expect(mensagemDe(new Error('código errado ou vencido'))).toBe('Código errado ou vencido.')
    expect(mensagemDe(new Error('espere um pouco.'))).toBe('Espere um pouco.')
    expect(mensagemDe(new TypeError('Failed to fetch'))).toBe(SEM_REDE)
  })
})

describe('entrar', () => {
  it('só aparecem as formas que o servidor tem', () => {
    const tem = (logins, frase) => { sessao.logins = logins; return textoDe(desenhar(Entrar)).includes(frase) }
    expect(tem({ email: true }, 'Google')).toBe(false)
    expect(tem({ email: true }, 'Apple')).toBe(false)
    expect(tem({ email: true, google: true }, 'Continuar com o Google')).toBe(true)
    expect(tem({ google: true }, 'Receber um código')).toBe(false)
    expect(tem({}, 'ainda não tem nenhuma forma de entrar ligada')).toBe(true)
  })
  it('o aviso da sessão aparece, e o e-mail chama o teclado certo', () => {
    sessao.aviso = 'A sua sessão acabou.'
    const html = desenhar(Entrar)
    expect(html).toContain('A sua sessão acabou.')
    expect(html).toMatch(/type="email"[^>]*autoComplete="email"|autoComplete="email"[^>]*type="email"/i)
  })
  it('pedir o código: um pedido por vez, e esperar pela janela do Google não impede', async () => {
    let soltar
    pedidos.casa = vi.fn(() => new Promise(() => {}))
    pedidos.codigo = vi.fn(() => new Promise(ok => { soltar = ok }))
    desenhados.length = 0
    desenhar(Entrar)
    desenhados.find(([, p]) => p.className === 'z-casa z-casa-google')[1].onClick()
    const { enviar } = desenhados.find(([, p]) => p.setEmail && p.enviar)[1]
    const indo = [enviar(), enviar()]
    soltar(true)
    await Promise.all(indo)
    expect([pedidos.casa.mock.calls.length, pedidos.codigo.mock.calls.length]).toEqual([1, 1])
  })
  it('o código se preenche sozinho no iPhone, e o e-mail aparece como texto puro', () => {
    const html = desenhar(Codigo, { email: '<b>x</b>@exemplo.com', voltar() {} })
    expect(html).toMatch(/autocomplete="one-time-code"/i)
    expect(html).toMatch(/inputmode="numeric"/i)
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;@exemplo.com')
  })
})

describe('o termo', () => {
  it('tem os dez itens, palavra por palavra (mudou aqui: mude VERSAO_DO_TERMO, TERMO em servidor/zay/web.py e este resumo)', () => {
    expect(TERMO.map(t => t[0])).toEqual(['O que guardamos', 'Para quê', 'IA', 'Agentes', 'O que a conversa e os agentes mandam', 'Avisos no aparelho', 'Zay Hub', 'Onde', 'Quem pode ver', 'Você manda'])
    expect(createHash('sha256').update(JSON.stringify(TERMO)).digest('hex')).toBe('22dae86a53acf1b3b2f17cc57a06c9e8729ccb170cc9c7cf12656fa3bf53924d')
    expect(ACEITE).toBe('Li e concordo em guardar os meus dados de saúde neste servidor, para as finalidades acima.')
  })
  it('a versão deste texto é a que o servidor pede, e o cadastro manda ela, e não a que o servidor informou', () => {
    expect(readFileSync(new URL('../../servidor/zay/web.py', import.meta.url), 'utf8')).toContain(`\nTERMO = "${VERSAO_DO_TERMO}"`)
    const fonte = readFileSync(new URL('../src/interface/areas/entrada/cadastro.jsx', import.meta.url), 'utf8')
    expect(fonte).toContain('cadastrar({ ...paraEnviar(f), termoLido: VERSAO_DO_TERMO })')
  })
  it('está inteiro na tela do cadastro, com o aceite desligado e a saída para quem não concorda', () => {
    sessao.pessoa = { nome: '', email: 'ana@exemplo.com' }
    const html = desenhar(Cadastro)
    const t = textoDe(html)
    for (const [oque, texto] of TERMO) expect(t).toContain(`${oque} : ${texto}`)
    expect(html).toMatch(/role="switch" aria-checked="false"/)
    expect(t).toContain('Não concordo: apagar esta conta')
    expect(t).toContain('Você entrou como ana@exemplo.com')
  })
})
