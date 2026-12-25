// Agentes: o texto de "quando", a próxima vez e a conferência do formulário (src/nucleo/agentes.js).
import { describe, expect, it } from 'vitest'
import {
  agenteDoRascunho, alternarConsulta, camposComErro, catalogoDe, conferir, mensagensDe, paraGravar, recadosImportantes, diaEmTexto, escolherCondicao, naoLidos, proximaVez, quandoEmTexto, quandoLimpo, rascunhoDe, rascunhoVazio,
  resumoDoRascunho, tokensEmTexto,
} from '../src/nucleo/agentes.js'
import { AGENTES, CATALOGO, CONVERSA } from '../src/previa/agentes-exemplo.js'

const QUINTA = new Date(2026, 11, 17, 15, 20)              // quinta-feira, 17/12/2026, 15:20

describe('quando, em português', () => {
  it('escreve cada tipo', () => {
    expect(quandoEmTexto({ tipo: 'manual' })).toBe('Só quando você pedir')
    expect(quandoEmTexto({ tipo: 'diario', hora: '16:00' })).toBe('Todo dia às 16:00')
    expect(quandoEmTexto({ tipo: 'mensal', dia: 5, hora: '01:30' })).toBe('Todo dia 5 do mês à 01:30')
    expect(quandoEmTexto({ tipo: 'semanal', dias: [4], hora: '19:00' })).toBe('Toda quinta às 19:00')
    expect(quandoEmTexto({ tipo: 'semanal', dias: [0], hora: '20:00' })).toBe('Todo domingo às 20:00')
    expect(quandoEmTexto({ tipo: 'semanal', dias: [6], hora: '09:00' })).toBe('Todo sábado às 09:00')
    expect(quandoEmTexto({ tipo: 'semanal', dias: [5, 1, 3], hora: '07:00' })).toBe('seg, qua e sex às 07:00')
    expect(quandoEmTexto({ tipo: 'semanal', dias: [0, 1, 2, 3, 4, 5, 6], hora: '07:00' })).toBe('Todo dia às 07:00')
    expect(quandoEmTexto({ tipo: 'mensal', dia: 31, hora: '09:00' })).toBe('Todo dia 31 do mês às 09:00')
  })
})

describe('a próxima vez', () => {
  const em = q => { const d = proximaVez(q, QUINTA); return d && diaEmTexto(d, QUINTA) }
  it('hoje se ainda não passou, amanhã se passou', () => {
    expect(em({ tipo: 'diario', hora: '16:00' })).toBe('hoje, 16:00')
    expect(em({ tipo: 'diario', hora: '07:30' })).toBe('amanhã, 07:30')
    expect(em({ tipo: 'manual' })).toBe(null)
  })
  it('na semana: 0 é domingo, como no motor', () => {
    expect(em({ tipo: 'semanal', dias: [4], hora: '19:00' })).toBe('hoje, 19:00')
    expect(em({ tipo: 'semanal', dias: [4], hora: '09:00' })).toBe('24/12, 09:00')
    expect(em({ tipo: 'semanal', dias: [0], hora: '20:00' })).toBe('domingo, 20:00')
  })
  it('mês curto usa o último dia', () => {
    expect(em({ tipo: 'mensal', dia: 31, hora: '09:00' })).toBe('31/12, 09:00')
    const fev = proximaVez({ tipo: 'mensal', dia: 31, hora: '09:00' }, new Date(2027, 1, 1, 10, 0))
    expect([fev.getMonth(), fev.getDate()]).toEqual([1, 28])
  })
  it('ontem e tokens', () => {
    expect(diaEmTexto(new Date(2026, 11, 16, 16, 0), QUINTA)).toBe('ontem, 16:00')
    expect([tokensEmTexto(0), tokensEmTexto(640), tokensEmTexto(8421), tokensEmTexto(12600)]).toEqual(['0', '640', '8,4 mil', '13 mil'])
  })
})

describe('o rascunho', () => {
  it('vazio não passa, e diz o que falta', () => {
    expect(Object.keys(conferir(rascunhoVazio(), CATALOGO)).sort()).toEqual(['consultas', 'instrucao', 'nome'])
  })
  it('todo modelo pronto vira um rascunho que passa, pausado e sem id', () => {
    for (const m of CATALOGO.modelos) {
      const r = rascunhoDe(m)
      expect(conferir(r, CATALOGO)).toEqual({})
      expect([r.id, r.ativo, r.modelo]).toEqual([null, false, m.id])
    }
  })
  it('duplicar não leva o id nem mexe no original', () => {
    const r = rascunhoDe(AGENTES[0], { copia: true })
    r.consultas[0].params.dias = 3
    expect([r.id, r.nome, AGENTES[0].consultas[0].params.dias]).toEqual([null, 'Água abaixo da meta (cópia)', 7])
  })
  it('recusa o que o servidor também recusa', () => {
    const bom = rascunhoDe(CATALOGO.modelos[1])
    const erro = muda => Object.keys(conferir({ ...bom, ...muda }, CATALOGO))
    expect(erro({ instrucao: 'x'.repeat(1001) })).toEqual(['instrucao'])
    expect(erro({ icone: 'foguete' })).toEqual(['icone'])
    expect(erro({ consultas: [{ id: 'sql', params: {} }] })).toEqual(['consultas'])
    expect(erro({ consultas: [{ id: 'agua', params: { dias: 99 } }] })).toEqual(['consulta.agua.dias'])
    expect(erro({ consultas: [{ id: 'agua', params: { dias: 2.5 } }] })).toEqual(['consulta.agua.dias'])
    expect(erro({ quando: { tipo: 'semanal', dias: [], hora: '25:00' } })).toEqual(['hora', 'dias'])
    expect(erro({ quando: { tipo: 'mensal', dia: 32, hora: '09:00' } })).toEqual(['dia'])
    expect(erro({ condicao: { id: 'agua_abaixo', params: { percentual: 5 } } })).toEqual(['condicao.percentual'])
    expect(erro({ condicao: { id: 'tudo', params: {} } })).toEqual(['condicao'])
    expect(erro({ avisar: 'discord' })).toEqual(['avisar'])
  })
  it('consulta e condição entram com os parâmetros padrão', () => {
    let r = alternarConsulta(rascunhoVazio(), 'peso', CATALOGO)
    expect(r.consultas).toEqual([{ id: 'peso', params: { dias: 30 } }])
    expect(alternarConsulta(r, 'peso', CATALOGO).consultas).toEqual([])
    r = escolherCondicao({ ...r, avisar: 'so_se_importante' }, 'sono_curto', CATALOGO)
    expect(r.condicao).toEqual({ id: 'sono_curto', params: { noites: 3, minutos: 390 } })
    expect(escolherCondicao(r, '', CATALOGO)).toMatchObject({ condicao: null, avisar: 'sempre' })
  })
  it('manda só os campos do tipo escolhido', () => {
    const q = { tipo: 'semanal', dias: [4, 0], dia: 9, hora: '08:00' }
    expect(quandoLimpo(q)).toEqual({ tipo: 'semanal', dias: [0, 4], hora: '08:00' })
    expect(quandoLimpo({ ...q, tipo: 'mensal' })).toEqual({ tipo: 'mensal', dia: 9, hora: '08:00' })
    expect(quandoLimpo({ ...q, tipo: 'diario' })).toEqual({ tipo: 'diario', hora: '08:00' })
    expect(quandoLimpo({ ...q, tipo: 'manual' })).toEqual({ tipo: 'manual' })
  })
  it('conta os recados de agente não lidos', () => {
    expect(naoLidos(CONVERSA)).toBe(1)
    expect(naoLidos([{ de: 'pessoa', texto: 'oi' }])).toBe(0)
  })
  it('o cartão resume cada campo numa frase e aponta o campo com erro', () => {
    const r = rascunhoDe(CATALOGO.modelos[0])
    expect(resumoDoRascunho(r, CATALOGO)).toMatchObject({ nome: 'Resumo da semana', consultas: 'Sono, Treinos e Recuperação', quando: 'Todo domingo às 20:00',
      condicao: 'sempre (sem condição)', avisar: 'Sempre' })
    expect(resumoDoRascunho(rascunhoVazio(), CATALOGO)).toMatchObject({ nome: 'sem nome', instrucao: 'sem pedido', consultas: 'nenhuma' })
    const erros = conferir({ ...r, nome: '', consultas: [{ id: 'sono', params: { dias: 99 } }], quando: { tipo: 'semanal', dias: [], hora: 'x' } }, CATALOGO)
    expect(Object.keys(camposComErro(erros)).sort()).toEqual(['consultas', 'nome', 'quando'])
  })
  it('o catálogo de exemplo tem a forma do motor: sem Discord, dias de 0 a 6', () => {
    for (const m of [...CATALOGO.modelos, ...AGENTES]) {
      expect('discord' in m).toBe(false)
      for (const d of m.quando.dias || []) expect(d >= 0 && d <= 6).toBe(true)
      for (const c of m.consultas) expect(Object.keys(c).sort()).toEqual(['id', 'params'])
    }
  })
  it('com o texto fechado, o pedido não é da pessoa: vale o do modelo, ou a condição', () => {
    const doModelo = rascunhoDe(CATALOGO.modelos[0])
    expect(conferir({ ...doModelo, instrucao: '' }, CATALOGO, { textoLivre: false })).toEqual({})
    const proprio = { ...rascunhoVazio(), nome: 'Meu', consultas: [{ id: 'sono', params: { dias: 7 } }] }
    expect(conferir(proprio, CATALOGO, { textoLivre: false })).toEqual({ condicao: 'sem modelo pronto, o agente precisa de uma condição' })
    expect(conferir(escolherCondicao(proprio, 'sono_curto', CATALOGO), CATALOGO, { textoLivre: false })).toEqual({})
    expect(conferir(proprio, CATALOGO).instrucao).toBe('escreva o pedido')
  })
})

describe('o que vem do motor comum', () => {
  const listagem = { icones: ['sono'], modelos: [{ id: 'm' }],
    consultas: [{ id: 'sono', nome: 'Sono', descricao: 'd', params: { dias: { tipo: 'inteiro', rotulo: 'Dias', min: 3, max: 28, padrao: 7 } }, tela: 'sono' }],
    condicoes: [{ id: 'sono_curto', nome: 'Sono curto', descricao: 'd', params: {} }] }
  it('consultas e condições viram tabela por id', () => {
    const c = catalogoDe(listagem, { sono: 'Sono' })
    expect(c.consultas.sono).toMatchObject({ nome: 'Sono', tela: 'sono' })
    expect(c.consultas.sono.params.dias.max).toBe(28)
    expect(Object.keys(c.condicoes)).toEqual(['sono_curto'])
    expect(c.telas.sono).toBe('Sono')
  })
  it('as mensagens da conversa: papel vira quem falou, e as últimas de agente são as novas', () => {
    const agente = n => ({ id: `a${n}`, papel: 'agente', agente: 'x', nome: 'Água', icone: 'gota', quando: '2026-12-24T19:00:00Z', titulo: 'T', texto: `r${n}`, telas: ['alimentacao'], situacao: 'ok', importante: n === 3 })
    const lista = mensagensDe([agente(1), { id: 'p', papel: 'pessoa', texto: 'oi' }, { id: 's', papel: 'assistente', texto: 'olá' }, agente(2), agente(3)], 2)
    expect(lista.map(m => [m.de, m.lida])).toEqual([['agente', true], ['pessoa', undefined], ['sistema', undefined], ['agente', false], ['agente', false]])
    expect(lista[4]).toMatchObject({ fim: '2026-12-24T19:00:00Z', titulo: 'T', telas: ['alimentacao'], importante: true })
    expect(naoLidos(lista)).toBe(2)
    expect(recadosImportantes(lista).map(m => m.id)).toEqual(['a3'])
    expect(mensagensDe([{ id: 'r', papel: 'rascunho', rascunho: { nome: 'x' } }])[0].rascunho).toEqual({ nome: 'x' })
  })
  it('o agente vai ao servidor só com os campos dele, a revisão e o fuso; sem Discord', () => {
    const r = { ...rascunhoDe(CATALOGO.modelos[1]), nome: '  Água  ' }
    const novo = paraGravar(r, 'America/Sao_Paulo')
    expect(Object.keys(novo).sort()).toEqual(['ativo', 'avisar', 'condicao', 'consultas', 'fuso', 'icone', 'instrucao', 'modelo', 'nome', 'quando'])
    expect(novo).toMatchObject({ nome: 'Água', ativo: false, modelo: 'agua-abaixo-da-meta', quando: { tipo: 'diario', hora: '16:00' } })
    expect(paraGravar({ ...AGENTES[0], ativo: true }, '').revisao).toBe(1)
    expect('discord' in novo || 'uso' in paraGravar(AGENTES[0], '')).toBe(false)
  })
  it('a fala de um rascunho já salvo leva ao agente, e não a criar outro igual', () => {
    const r = { nome: 'Sono da semana', icone: 'sono', instrucao: 'Resuma o sono.', consultas: [{ id: 'sono', params: { dias: 7 } }], quando: { tipo: 'diario', hora: '08:00' }, condicao: null }
    const fala = { id: 'm1', de: 'sistema', rascunho: r }
    expect(agenteDoRascunho(fala, [], {})).toBe(null)
    // salvo neste aparelho, mesmo que a pessoa tenha mudado o nome antes de salvar: vale a ligação guardada
    expect(agenteDoRascunho(fala, [{ id: 'a9', ...r, nome: 'Outro nome' }], { m1: 'a9' })).toBe('a9')
    // sem ligação (outro aparelho): o agente igual ao rascunho
    expect(agenteDoRascunho(fala, [{ id: 'a9', ...r }], {})).toBe('a9')
    expect(agenteDoRascunho(fala, [{ id: 'a9', ...r, instrucao: 'Outra coisa.' }], {})).toBe(null)
    // agente apagado: a ligação não vale mais e o rascunho volta a poder ser aberto
    expect(agenteDoRascunho(fala, [], { m1: 'a9' })).toBe(null)
  })
})
