// AS REGRAS DE SEGURANÇA E PRIVACIDADE QUE SE LEEM NO CÓDIGO (CLAUDE.md e docs/seguranca.md): texto de fora nunca vira HTML,
// nada de saúde vai para o disco do navegador nem para o console, e todo pedido passa pela ponte, que leva os cabeçalhos da
// conta. Cada lista é fechada: arquivo novo nela é decisão de quem lê esta linha, e não um descuido.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fingirNavegador } from './apoio.js'

const SRC = join(import.meta.dirname, '..', 'src')
/** Um comentário pode citar o que é proibido. Linha a linha: um `/*` dentro de um texto ("image/*") não pode esconder o que vem depois. */
const semComentario = t => t.replace(/\/\*.*?\*\//g, '').replace(/^\s*(\/\/|\/?\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '')
const ARQUIVOS = readdirSync(SRC, { recursive: true }).map(f => String(f).replace(/\\/g, '/'))
  .filter(f => /\.jsx?$/.test(f) && !f.startsWith('previa/'))
  .map(f => [f, semComentario(readFileSync(join(SRC, f), 'utf8'))])
const quemUsa = regra => ARQUIVOS.filter(([, t]) => regra.test(t)).map(([f]) => f).sort()

describe('o que não existe em arquivo nenhum', () => {
  it('são muitos arquivos: a leitura não está vazia', () => expect(ARQUIVOS.length).toBeGreaterThan(80))
  it.each([
    ['texto que vira HTML', /dangerouslySetInnerHTML|\b(inner|outer)HTML\b|insertAdjacentHTML|document\.write|createContextualFragment|DOMParser/],
    ['código montado em texto', /\beval\s*\(|new Function\b/],
    ['registro no console', /\bconsole\s*[.[]/],
    ['disco do navegador além do combinado', /\bsessionStorage\b|\bindexedDB\b|document\.cookie|showSaveFilePicker/],
    ['pedido por outro caminho', /\bsendBeacon\b|\bWebSocket\b|\bEventSource\b|\baxios\b/],
  ])('%s', (_, regra) => expect(quemUsa(regra)).toEqual([]))
})

describe('o que só existe onde se combinou', () => {
  it('localStorage: o rascunho das preferências de tela, a ligação entre fala e agente, de quem é a assinatura dos avisos, e quem deixou o termo para depois', () => {
    expect(quemUsa(/\blocalStorage\b/)).toEqual(['avisos/avisos.js', 'nucleo/agentes-loja.js', 'nucleo/ponte.js', 'nucleo/sessao.js'])
  })
  // as três frases que reconhecem a rede caída citam a palavra dentro de uma expressão: 'failed to fetch', 'fetch|'
  it('fetch: a ponte, a sessão (antes de haver conta) e a casca que fica no aparelho', () => {
    expect(quemUsa(/(?<!to )\bfetch\b(?!\|)/)).toEqual(['avisos/sw-avisos.js', 'nucleo/ponte.js', 'nucleo/sessao.js', 'sw.js'])
  })
  it('XMLHttpRequest: só o envio do histórico, que mostra o progresso', () => {
    expect(quemUsa(/\bXMLHttpRequest\b/)).toEqual(['interface/areas/iphone/envio.js'])
  })
  it('o cache do navegador: só a casca, que não tem dado de ninguém', () => expect(quemUsa(/\bcaches\b/)).toEqual(['sw.js']))
})

describe('a explicação da IA (explicar-ia.jsx)', () => {
  const ATAQUE = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
  const IA = { ligada: true, configurada: true, provedorRotulo: 'Empresa', modelo: 'modelo-1' }
  let desenhar, porExplicacao
  beforeAll(async () => {
    fingirNavegador(vi)
    vi.doMock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => ({ dia: '2026-12-20', pessoa: { etiqueta: 'ana' } }) }))
    vi.doMock('../src/nucleo/ia-loja.js', () => ({ useEstadoIA: () => IA }))
    porExplicacao = (await import('../src/nucleo/explicacoes.js')).porExplicacao
    const ExplicarIA = (await import('../src/interface/explicar-ia.jsx')).default
    desenhar = () => renderToStaticMarkup(React.createElement(ExplicarIA, { tipo: 'alerta', montar: () => ({}), rotulos: ['Explicar com IA', 'Explicar de novo'] }))
  })
  it.each([['a resposta', 'texto'], ['a recusa', 'erro']])('%s entra como texto puro, também quando traz marcas de HTML', (_, campo) => {
    porExplicacao('ana|alerta|2026-12-20', { indo: true })
    porExplicacao('ana|alerta|2026-12-20', { [campo]: ATAQUE })
    expect(desenhar()).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&lt;script&gt;')
    expect(desenhar()).not.toMatch(/<img|<script/)
  })
})
