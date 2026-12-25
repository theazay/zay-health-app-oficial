// "COMO ESTOU HOJE?" e as janelas de toda tela: o que a seção de avisos diz de cada dia, a conta inteira e os guias.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

let tela = null            // o estado que `useLoja` entrega às seções
vi.mock('../src/interface/loja.js', async original => ({ ...await original(), useLoja: () => tela }))

let area
beforeAll(async () => {
  fingirNavegador(vi)
  vi.spyOn(console, 'error').mockImplementation(() => {})                    // useLayoutEffect sem navegador
  area = (await import('../src/interface/areas/central/index.jsx')).default
}, 30000)

/** O HTML do servidor separa os textos vizinhos com um comentário: sem ele, a frase sai como se lê na tela. */
const texto = x => textoDe(renderToString(x).replace(/<!-- -->/g, ''))
const TELA = { estreita: false, mini: false }
const aviso = (dia, hora = '12:10') => ({ secao: 'high_heart_rate_event', inicio: `${dia} ${hora}:00 -0300`, resumo: '' })
const desenhar = e => { tela = e; return Object.fromEntries(area.partes.hoje(e, TELA).map(p => [p.id, texto(p.corpo)])) }
const janela = (tipo, j, e) => { tela = e; const x = area.janelas[tipo](j, e); return { titulo: x.titulo, texto: texto(x.corpo) } }

describe('os avisos do relógio na capa', () => {
  it('sem aviso, a frase fala do dia mostrado: "últimos sete dias" só no mais novo', () => {
    const e = fazerEstado({ eventos: [aviso('2026-12-19')] })
    expect(desenhar({ ...e, dados: { ...e.dados, eventos: [] } }).avisos).toBe('Nenhum aviso do relógio nos últimos sete dias.')
    expect(desenhar({ ...e, dia: '2026-12-18' }).avisos).toBe('Nenhum aviso do relógio nos sete dias até este.')
  })
  it('o aviso que chegou depois da última noite medida aparece na capa do dia mais novo', () => {
    const e = { ...fazerEstado({ eventos: [aviso('2026-12-20', '09:40')] }), hoje: '2026-12-19', dia: '2026-12-19' }
    expect(desenhar(e).avisos).toContain('Alerta de FC alta')
    expect(desenhar({ ...e, dia: '2026-12-18' }).avisos).toContain('Nenhum aviso')
  })
})

describe('a conta inteira e os guias', () => {
  it('explica que respiração, temperatura e esforço só tiram pontos', () => {
    expect(janela('nota', {}, fazerEstado()).texto).toContain('Respiração, temperatura e esforço de ontem só tiram, quando fogem do normal.')
  })
  it('na conta inteira número e unidade não se separam na quebra de linha', () => {
    tela = fazerEstado({ sono: (_, __, f) => ({ deitou: -45, horas: f ? 7.4 : 5.5 }) })
    const html = renderToString(area.janelas.nota({}, tela).corpo).replace(/<!-- -->/g, '')
    expect(html).toContain('menos de 6\u00a0horas')
    expect(html).toContain('dos 28\u00a0dias anteriores')
    expect(html).not.toMatch(/\d (?:dias?|horas?|h|min|ms|bpm|rpm|°C)(?![\wÀ-ú])/)
  })
  it('todo guia abre com o nome da medida', async () => {
    const { GUIA } = await import('../src/interface/guia.js')
    const e = fazerEstado()
    for (const campo of Object.keys(GUIA)) expect(janela('guia', { campo }, e).titulo, campo).not.toBe('O que é isso?')
    expect(janela('guia', { campo: 'regularidade' }, e).titulo).toBe('Regularidade')
  })
  it('o guia aberto de "O que falta hoje?" conta o normal como aquela tela: 28 dias', () => {
    const e = fazerEstado({ mudar: (o, _, __, f) => { o.apoioDuplo = f < 28 ? 26 : 30 } })
    const guia = regra => janela('guia', { campo: 'apoioDuplo', regra }, e).texto
    expect(guia({ janela: 28, minimo: 7 })).toContain('normal 26')
    expect(guia()).toContain('normal 30')
  })
  it('o calendário só oferece "Voltar para hoje" em dia passado', () => {
    const e = fazerEstado()
    expect(janela('calendario', {}, { ...e, dia: '2026-12-10' }).texto).toContain('Voltar para hoje')
    expect(janela('calendario', {}, e).texto).not.toContain('Voltar para hoje')
    expect(janela('calendario', {}, { ...e, hoje: '2026-12-19' }).texto).not.toContain('Voltar para hoje')
  })
})

describe('o dia de hoje antes da noite', () => {
  it('as respostas que saem da noite dizem de quando ela é, porque no telefone não há dica de mouse', async () => {
    const { responder } = await import('../src/interface/respostas.js')
    const e = fazerEstado()
    const rodapes = x => Object.fromEntries(responder(x).map(r => [r.id, r.rodape || '']))
    const quais = x => Object.entries(rodapes(x)).filter(([, r]) => /mais recentes/.test(r)).map(([id]) => id)
    expect(quais(e)).toEqual([])
    const ontem = { ...e, hoje: '2026-12-19', dia: '2026-12-19' }
    expect(quais(ontem)).toEqual(['hoje', 'doente', 'dormi', 'coracao', 'treinar'])
    expect(rodapes(ontem).hoje).toBe('A HRV e a FC em repouso mais recentes são de ontem. O dia de hoje já tem outras medidas: use a seta para vê-lo. Medida do app, contra os seus 28 dias anteriores. Não é diagnóstico.')
    expect(quais({ ...ontem, dia: '2026-12-18' })).toEqual([])            // um dia que a pessoa escolheu não está atrasado
  })
  it('nada fala de "neste dia" nem de noite sem relógio, e nenhum número sai quebrado', () => {
    const e = { ...fazerEstado({ mudar: (o, _, __, f) => { if (!f) for (const c of ['vfc', 'fcRepouso', 'respiracao', 'tempPulso', 'spo2']) delete o[c] }, sono: (_, __, f) => (f ? {} : null) }), hoje: '2026-12-19' }
    const partes = desenhar(e)
    expect(partes.moveu).toContain('Tempo dormido e sono profundo e REM: a noite ainda não chegou, fora da nota.')
    expect(partes.tres).toContain('a noite ainda não chegou')
    expect(Object.values(partes).join(' ')).not.toMatch(/neste dia|sem noite|NaN|undefined|null/)
  })
})
