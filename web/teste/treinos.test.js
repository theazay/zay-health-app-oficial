// Treinos. Primeiro o motor (1.5): zonas, evolução entre treinos comparáveis, carga e idade biológica. Depois a tela:
// o que as perguntas "Posso treinar pesado?" e "Estou evoluindo nos treinos?" dizem, e o treino aberto.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import * as M from '../src/nucleo/consultas.js'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const dia = n => M.somarDias('2026-12-15', -n)
let id = 0
const treino = (n, mais = {}) => ({
  id: `t${id++}`, nome: 'Indoor Walk', tipoCodigo: '52', local: 'Indoor', inicio: `${dia(n)} 12:00:00 -0300`,
  duracaoS: 1200, distancia: 1.3, distanciaUnid: 'km', fcMedia: 145, fcMax: 160, esforco: 7, queda1min: 15, ...mais,
})
const CHAVE = '52|Indoor'
const base = (treinos, dias = {}) => ({ treinos, dias })

describe('evolução', () => {
  const doze = f => Array.from({ length: 12 }, (_, i) => treino(33 - i * 3, f(i)))
  it('mais metros por batida = evoluindo; menos = caindo', () => {
    expect(M.evolucaoDe(base(doze(i => ({ distancia: 1.3 + i * 0.03 }))), dia(0), CHAVE).estado).toBe('evoluindo')
    expect(M.evolucaoDe(base(doze(i => ({ distancia: 1.7 - i * 0.03 }))), dia(0), CHAVE).estado).toBe('caindo')
  })
  it('iguais = estável, e o ruído de 1% não vira veredito', () => {
    expect(M.evolucaoDe(base(doze(i => ({ distancia: 1.3 + (i % 2) * 0.013 }))), dia(0), CHAVE).estado).toBe('estavel')
  })
  it('aguentar muito mais tempo com o mesmo fôlego é evoluir', () => {
    const e = M.evolucaoDe(base(doze(i => ({ duracaoS: 1200 + i * 60, distancia: 1.3 * (1 + i * 0.05) }))), dia(0), CHAVE)
    expect(e.medidas.find(m => m.id === 'eficiencia').sinal).toBe(0)
    expect(e.estado).toBe('evoluindo')
  })
  it('treino mais leve porque encolheu não conta como mérito', () => {
    const e = M.evolucaoDe(base(doze(i => ({ duracaoS: 1800 - i * 90, distancia: 1.95 * (1 - i * 0.05), esforco: 9 - i * 0.4 }))), dia(0), CHAVE)
    expect(e.estado).not.toBe('evoluindo')
  })
  it('poucos treinos = cedo, e diz quantos faltam', () => {
    expect(M.evolucaoDe(base([treino(1), treino(3)]), dia(0), CHAVE)).toMatchObject({ estado: 'cedo', faltam: 4 })
    expect(M.evolucaoDe(base([]), dia(0), CHAVE).estado).toBe('cedo')
  })
  it('a pausa separa as fases: compara dentro da atual e, à parte, com a de antes', () => {
    const antes = [100, 98, 96, 94].map(n => treino(n, { distancia: 1.9 }))
    const agora = [18, 15, 12, 9, 6, 3].map(n => treino(n))
    const e = M.evolucaoDe(base([...antes, ...agora]), dia(0), CHAVE)
    expect(e.sessoes).toHaveLength(6)
    expect(e.estado).toBe('estavel')
    expect(e.retorno.medidas.find(m => m.id === 'eficiencia').sinal).toBe(-1)
  })
  it('rua não entra na conta da esteira, nem o futuro do dia olhado', () => {
    const e = M.evolucaoDe(base([...doze(() => ({})), treino(2, { local: 'Outdoor', distancia: 9 }), treino(-3, { distancia: 9 })]), dia(0), CHAVE)
    expect(e.sessoes).toHaveLength(12)
  })
  it('parado há mais de 45 dias', () => {
    expect(M.evolucaoDe(base([80, 78, 76, 74, 72, 70].map(n => treino(n))), dia(0), CHAVE).estado).toBe('parado')
  })
})

describe('zonas, carga e parciais', () => {
  const dias = Object.fromEntries(Array.from({ length: 28 }, (_, i) => [dia(i), { fcRepouso: 60 }]))
  it('zonas pela reserva de FC, com a máxima da idade', () => {
    const z = M.zonasDe(base([treino(1)], dias), dia(0), '1996-12-15')
    expect(z.fcMax).toBe(187)                         // 208 − 0,7 × 30
    expect(z.zonas.map(k => k.ate)).toEqual([136, 149, 162, 174, null])
  })
  it('sem nascimento usa a maior FC vista; sem nada, não inventa zona', () => {
    expect(M.zonasDe(base([treino(1, { fcMax: 180 })], dias), dia(0))).toMatchObject({ fcMax: 180, origem: 'vista' })
    expect(M.zonasDe(base([], dias), dia(0))).toBeNull()
    expect(M.zonasDe(base([treino(1)]), dia(0))).toBeNull()
  })
  it('a FC máxima só fica abaixo da fórmula com prova: três treinos aeróbicos no limite que não chegaram nela', () => {
    const nasc = '1996-12-15'                                                        // fórmula: 187
    const max = ts => M.fcMaximaDe(base(ts), dia(0), nasc)
    const noLimite = (n, mais = {}) => treino(n, { tipoCodigo: '37', esforco: 9, fcMax: 172, ...mais })
    const tres = mais => [1, 5, 9].map(n => noLimite(n, mais))
    const FORMULA = { bpm: 187, origem: 'idade' }
    expect(max(tres())).toEqual({ bpm: 172, origem: 'treinos', formula: 187, vista: 172, noLimite: 3 })
    expect(max(tres({ esforco: 10 }))).toMatchObject({ bpm: 172, origem: 'treinos' })
    expect(max([noLimite(1), noLimite(5)])).toEqual(FORMULA)                                          // dois não provam
    // nota 8 é treino forte, não é limite: três corridas de nota 8 com pico de 168 não baixam a FC de quem nunca foi ao limite
    expect(max(tres({ esforco: 8, fcMax: 168 }))).toEqual(FORMULA)
    expect(max([noLimite(1), noLimite(5), noLimite(9, { esforco: 8 })])).toEqual(FORMULA)
    // vale a maior vista em qualquer treino do ano, não só nos que foram ao limite
    expect(max([...tres(), treino(3, { fcMax: 181 })])).toMatchObject({ bpm: 181, origem: 'treinos', noLimite: 3 })
    // só a nota dada pela pessoa prova: a estimada pelo relógio sai da própria FC
    expect(max(tres({ esforco: undefined, esforcoEstimado: 10 }))).toEqual(FORMULA)
    expect(max(tres({ esforco: 5, esforcoEstimado: 9 }))).toEqual(FORMULA)
    expect(max(tres({ esforco: 9, esforcoEstimado: 4 }))).toMatchObject({ bpm: 172, origem: 'treinos' })
    // musculação, natação, caminhada, trilha e treino cruzado não provam: neles o limite não é o do coração
    for (const tipoCodigo of ['50', '20', '46', '52', '24', '11', '57']) expect(max(tres({ tipoCodigo }))).toEqual(FORMULA)
    for (const tipoCodigo of ['37', '13', '16', '35', '63', 37]) expect(max(tres({ tipoCodigo }))).toMatchObject({ bpm: 172, origem: 'treinos' })
    expect(max(tres({ tipoCodigo: null }))).toEqual(FORMULA)                                          // treino sem tipo não prova
    // 10 minutos ou mais, e dentro do último ano (365 dias, contando o de hoje)
    expect(max(tres({ duracaoS: 599 }))).toEqual(FORMULA)
    expect(max(tres({ duracaoS: 600 }))).toMatchObject({ bpm: 172, origem: 'treinos' })
    expect(max([noLimite(0), noLimite(5), noLimite(365)])).toMatchObject({ bpm: 172, origem: 'treinos', noLimite: 3 })
    expect(max([noLimite(0), noLimite(5), noLimite(366)])).toEqual(FORMULA)
    expect(max([noLimite(1), noLimite(5), noLimite(-1)])).toEqual(FORMULA)                             // treino depois do dia não conta
  })
  it('a FC máxima baixa no máximo 20 abaixo da fórmula, e acima dela continua valendo a maior vista', () => {
    const nasc = '1996-12-15'
    const noLimite = fcMax => [1, 5, 9].map(n => treino(n, { tipoCodigo: '37', esforco: 9, fcMax }))
    expect(M.fcMaximaDe(base(noLimite(150)), dia(0), nasc)).toEqual({ bpm: 167, origem: 'treinos', formula: 187, vista: 150, noLimite: 3 })
    expect(M.fcMaximaDe(base(noLimite(167)), dia(0), nasc)).toMatchObject({ bpm: 167, vista: 167 })
    expect(M.fcMaximaDe(base(noLimite(168)), dia(0), nasc)).toMatchObject({ bpm: 168, vista: 168 })
    expect(M.fcMaximaDe(base(noLimite(186)), dia(0), nasc)).toMatchObject({ bpm: 186, origem: 'treinos' })
    expect(M.fcMaximaDe(base(noLimite(187)), dia(0), nasc)).toEqual({ bpm: 187, origem: 'idade' })
    expect(M.fcMaximaDe(base(noLimite(188)), dia(0), nasc)).toEqual({ bpm: 188, origem: 'vista' })
    expect(M.FC_MAX).toEqual({ limite: 9, treinos: 3, folga: 20 })
    const dias28 = Object.fromEntries(Array.from({ length: 28 }, (_, i) => [dia(i), { fcRepouso: 60 }]))
    expect(M.zonasDe(base(noLimite(172), dias28), dia(0), nasc)).toMatchObject({ fcMax: 172, origem: 'treinos', formula: 187, vista: 172, noLimite: 3 })
    // quem nunca foi ao limite fica com a fórmula, e a mesma corrida não vai parar na zona 5
    const forte = [1, 5, 9].map(n => treino(n, { tipoCodigo: '37', esforco: 8, fcMax: 168 }))
    expect(M.zonasDe(base(forte, dias28), dia(0), nasc)).toMatchObject({ fcMax: 187, origem: 'idade' })
  })
  it('o tempo nas zonas soma a duração', () => {
    const z = M.zonasDe(base([treino(1)], dias), dia(0), '1996-12-15')
    const t = treino(0, { duracaoS: 240, serieFc: [[0, 90, 100, 110], [60, 130, 140, 150], [120, 150, 155, 160], [180, 170, 180, 190]] })
    expect(M.tempoPorZona(t, z).map(k => k.seg)).toEqual([60, 60, 60, 0, 60])
  })
  it('carga: sem 3 semanas de histórico não compara', () => {
    expect(M.cargaDeTreino(base([treino(1), treino(9)]), dia(0)).nivel).toBe('formando')
    const c = M.cargaDeTreino(base([30, 24, 17, 10, 1].map(n => treino(n))), dia(0))
    expect(c.razao).toBeCloseTo(1, 5)
    expect(c.nivel).toBe('estavel')
  })
  it('recordes: o melhor de cada, com o dia', () => {
    const r = M.recordesDe(base([treino(5, { duracaoS: 2400 }), treino(2)]), dia(0), CHAVE)
    expect(r.find(x => x.nome === 'Mais longo')).toMatchObject({ valor: 40, dia: dia(5) })
  })
})

describe('idade biológica', () => {
  const perfil = { nascimento: '1990-12-15', sexo: 'M', alturaCm: 180 }
  const noites = h => Object.fromEntries(Array.from({ length: 32 }, (_, i) => [dia(i), {
    inicio: `${dia(i)} 0${i % 2 ? h : 0}:00:00 -0300`, fim: `${dia(i)} 0${7 + (i % 2 ? h : 0)}:00:00 -0300`, dormidoH: 7, cochilos: [],
  }]))
  /** A HRV chega por hora: aqui, a mesma em todas as horas da madrugada (0 h às 6 h), que é quando as noites de teste dormem. */
  const horasDe = dias => Object.fromEntries(Object.entries(dias).map(([d, o]) => [d, Array.from({ length: 24 }, (_, h) => (h < 6 && Number.isFinite(o.vfc) ? { vfc: o.vfc } : {}))]))
  const comHoras = d => ({ ...d, horas: horasDe(d.dias) })
  const TIPICA = M.vfcEsperada(36, 'M')
  const dados = (m = {}) => comHoras(base([1, 4, 7].map(n => treino(n, { queda1min: 22 })),
    Object.fromEntries(Array.from({ length: 40 }, (_, i) => [dia(i), { fcRepouso: 65, vfc: TIPICA, passos: 6000, exercicioMin: 16, vo2max: M.vo2Esperado(36, 'M'), pesoKg: 78, ...m }]))))
  const bio = (m, p = perfil, n = noites(0)) => M.idadeBiologica(dados(m), n, dia(0), p)

  it('pessoa típica fica perto da idade do calendário', () => {
    const r = bio()
    expect(r.estado).toBe('pronto')
    expect(r.idade).toBeCloseTo(36, 1)
    expect(Math.abs(r.dif)).toBeLessThan(2)
    expect(r.fatores).toHaveLength(9)
  })
  it('cada fator puxa para o lado certo', () => {
    const b = bio().bio
    expect(bio({ vo2max: 55 }).bio).toBeLessThan(b)
    expect(bio({ vo2max: 28 }).bio).toBeGreaterThan(b)
    expect(bio({ fcRepouso: 50 }).bio).toBeLessThan(b)
    expect(bio({ passos: 2500 }).bio).toBeGreaterThan(b)
    expect(bio({ pesoKg: 110 }).bio).toBeGreaterThan(b)
  })
  it('nem o pior caso passa de 15 anos, e nenhum fator passa do teto', () => {
    const r = bio({ vo2max: 12, fcRepouso: 110, vfc: 5, passos: 500, exercicioMin: 0, pesoKg: 220 })
    expect(r.dif).toBe(15)
    for (const f of r.fatores) expect(Math.abs(f.anos)).toBeLessThanOrEqual(f.teto)
  })
  it('sem perfil, menor de idade ou sem dados: não chuta', () => {
    expect(bio({}, null).estado).toBe('sem-perfil')
    expect(bio({}, { nascimento: '2015-01-01', sexo: 'M' }).estado).toBe('sem-perfil')
    const r = M.idadeBiologica(base([], {}), {}, dia(0), perfil)
    expect(r.estado).toBe('sem-dados')
    expect(r.faltam).toHaveLength(9)
  })
  it('peso velho pesa metade e aumenta a margem', () => {
    const d = dados({ pesoKg: undefined })
    const novo = M.idadeBiologica(d, noites(0), dia(0), perfil, { valor: 110, dia: dia(0), ha: 0 })
    const velho = M.idadeBiologica(d, noites(0), dia(0), perfil, { valor: 110, dia: dia(400), ha: 400 })
    const imc = r => r.fatores.find(f => f.id === 'imc').anos
    expect(imc(velho)).toBeCloseTo(imc(novo) / 2, 5)
    expect(velho.margem).toBeGreaterThan(novo.margem)
  })
  it('regularidade: mesmo horário = 100; 2 h de vaivém derruba', () => {
    expect(M.regularidade(noites(0), dia(0)).valor).toBe(100)
    expect(M.regularidade(noites(2), dia(0)).valor).toBeCloseTo(200 / 3, 5)     // 4 h diferentes em 24 → 5/6 iguais
    expect(M.regularidade({}, dia(0))).toBeNull()
  })

  /* ---- o VO₂ máx de quando ele é: a medida rara não vale para sempre ---- */
  /** Tudo medido todo dia, menos o VO₂ máx: só nos dias pedidos, { 'há quantos dias': valor }. */
  const comVo2 = medidas => {
    const d = dados({ vo2max: undefined })
    for (const [ha, v] of Object.entries(medidas)) d.dias[dia(Number(ha))] = { ...d.dias[dia(Number(ha))], vo2max: v }
    return d
  }
  /** As mesmas medidas, vistas `depois` dias mais tarde sem nenhuma nova: tudo o mais continua medido todo dia. */
  const maisTarde = (medidas, depois) => M.idadeBiologica(comVo2(Object.fromEntries(Object.entries(medidas).map(([ha, v]) => [Number(ha) + depois, v]))), noites(0), dia(0), perfil)
  const vo2Ha = (ha, v = 20) => M.idadeBiologica(comVo2({ [ha]: v }), noites(0), dia(0), perfil)
  const fator = (r, qual = 'vo2max') => r.fatores.find(f => f.id === qual)

  it('VO₂ máx: vale inteiro até 30 dias, perde força até os 89 e sai aos 90', () => {
    const cheio = fator(vo2Ha(0)).anos
    expect(cheio).toBeGreaterThan(1)
    expect(fator(vo2Ha(30)).anos).toBeCloseTo(cheio, 9)
    expect(fator(vo2Ha(31)).anos).toBeCloseTo((cheio * 59) / 60, 9)
    expect(fator(vo2Ha(60)).anos).toBeCloseTo(cheio / 2, 9)
    expect(fator(vo2Ha(89)).anos).toBeCloseTo(cheio / 60, 9)
    expect(fator(vo2Ha(90))).toBeUndefined()
    expect(vo2Ha(90).faltam.map(f => f.id)).toContain('vo2max')
    expect(fator(vo2Ha(60))).toMatchObject({ medidoEm: dia(60), ha: 60, forca: 0.5 })
  })
  it('VO₂ máx: avisa a partir de 14 dias sem medida nova', () => {
    expect(fator(vo2Ha(13)).avisar).toBe(false)
    expect(fator(vo2Ha(14)).avisar).toBe(true)
  })
  it('sem VO₂ máx recente a estimativa sai, mas parcial', () => {
    expect(vo2Ha(89)).toMatchObject({ estado: 'pronto', parcial: false })
    expect(vo2Ha(90)).toMatchObject({ estado: 'pronto', parcial: true })
  })
  it('com uma medida só, a idade nunca pula de um dia para o outro', () => {
    const bios = Array.from({ length: 200 }, (_, k) => vo2Ha(k).bio)
    for (let k = 1; k < bios.length; k++) expect(Math.abs(bios[k] - bios[k - 1])).toBeLessThan(0.2)
  })
  it('a margem cresce com a idade da medida', () => {
    const [nova, meia, fora] = [0, 60, 90].map(ha => vo2Ha(ha).margem)
    expect(meia).toBeGreaterThan(nova)
    expect(fora).toBeGreaterThan(meia)
  })
  it('no mês vale a mediana: uma medida fora da curva não muda a idade', () => {
    const tipico = M.idadeBiologica(comVo2({ 2: 36, 9: 36, 16: 36, 23: 36 }), noites(0), dia(0), perfil)
    const comPico = M.idadeBiologica(comVo2({ 2: 52, 9: 36, 16: 36, 23: 36 }), noites(0), dia(0), perfil)
    expect(Math.abs(comPico.bio - tipico.bio)).toBeLessThan(0.5)
    expect(fator(comPico)).toMatchObject({ valor: 36, medidas: 4, medidoEm: dia(2) })
  })
  it('a mediana é a do mês que termina na última medida: sem medida nova o valor não muda, só a força cai', () => {
    // 36, 36, 36 e a última 52, uma por semana; depois nada. Antes, as velhas saíam da janela e sobrava a fora da curva
    const medidas = { 0: 52, 7: 36, 14: 36, 21: 36 }
    for (const depois of [0, 10, 17, 24, 30]) expect(fator(maisTarde(medidas, depois))).toMatchObject({ valor: 36, medidas: 4, forca: 1, ha: depois })
    expect(fator(maisTarde(medidas, 60))).toMatchObject({ valor: 36, medidas: 4, forca: 0.5 })
    expect(fator(maisTarde(medidas, 89))).toMatchObject({ valor: 36, medidas: 4 })
    expect(fator(maisTarde(medidas, 90))).toBeUndefined()
    const bios = Array.from({ length: 95 }, (_, k) => maisTarde(medidas, k).bio)
    for (let k = 1; k < bios.length; k++) expect(Math.abs(bios[k] - bios[k - 1])).toBeLessThan(0.2)
  })
  it('a janela da mediana é de 30 dias: a medida de 45 dias atrás não entra com a de 5', () => {
    expect(fator(M.idadeBiologica(comVo2({ 5: 30, 45: 50 }), noites(0), dia(0), perfil))).toMatchObject({ valor: 30, medidas: 1, medidoEm: dia(5) })
    expect(fator(M.idadeBiologica(comVo2({ 5: 30, 35: 50 }), noites(0), dia(0), perfil))).toMatchObject({ valor: 40, medidas: 2 })
    expect(fator(M.idadeBiologica(comVo2({ 5: 30, 36: 50 }), noites(0), dia(0), perfil))).toMatchObject({ valor: 30, medidas: 1 })
  })
  it('a régua do VO₂ máx é a mediana do estudo da Apple, medida com o relógio, por idade e sexo', () => {
    expect([18, 80].map(i => M.vo2Esperado(i, 'M'))).toEqual([39.9, 25.2])
    expect([18, 80].map(i => M.vo2Esperado(i, 'F'))).toEqual([29.9, 23.6])
    expect(M.vo2Esperado(30, 'F')).toBeCloseTo(28.7, 1)          // o exemplo da Apple: mulher de 30 anos, 38 é 9,3 acima
    expect(M.vo2Esperado(36, 'M')).toBeCloseTo(35.6, 1)
    expect(M.vo2Esperado(95, 'M')).toBe(25.2)
    expect(fator(bio({ vo2max: M.vo2Esperado(36, 'M') })).anos).toBeCloseTo(0, 2)
  })
  it('VO₂ máx pesa 0,7 e para em 5 anos', () => {
    const ref = M.vo2Esperado(36, 'M')
    expect(fator(bio({ vo2max: ref + 13 })).anos).toBeCloseTo(-4.16, 1)
    expect(fator(bio({ vo2max: ref - 13 })).anos).toBeCloseTo(4.16, 1)
    expect(fator(bio({ vo2max: ref - 30 })).anos).toBe(5)
    expect(fator(bio({ vo2max: ref + 30 })).anos).toBe(-5)
  })
  it('o mês a mês não repete uma medida velha de VO₂ máx', () => {
    const dias = Object.fromEntries(Array.from({ length: 220 }, (_, i) => [dia(i), { fcRepouso: 65, vfc: 38, passos: 6000, exercicioMin: 16, pesoKg: 78 }]))
    dias[dia(170)].vo2max = 30
    const toda = Object.fromEntries(Object.keys(dias).map(d => [d, { inicio: `${d} 00:00:00 -0300`, fim: `${d} 07:00:00 -0300`, dormidoH: 7, cochilos: [] }]))
    const h = M.historicoDaIdade(comHoras(base([], dias)), toda, dia(0), perfil, () => null, 7)
    const comVo2NoPonto = Object.fromEntries(h.map(p => [p.dia, !p.parcial]))
    expect(comVo2NoPonto).toEqual({ [dia(180)]: false, [dia(150)]: true, [dia(120)]: true, [dia(90)]: true, [dia(60)]: false, [dia(30)]: false, [dia(0)]: false })
  })
  /* ---- a HRV: a da noite, contra a mediana da noite ---- */
  it('a régua da HRV é a mediana da noite do estudo da Apple, por idade e sexo', () => {
    expect([18.1, 33.2, 58.8, 79.6].map(i => M.vfcEsperada(i, 'M'))).toEqual([51.2, 40.8, 28.9, 28.2])
    expect([18.1, 26.8, 60.8, 71.1, 79.6].map(i => M.vfcEsperada(i, 'F'))).toEqual([43.6, 40.6, 27.3, 25, 24.1])
    expect(M.vfcEsperada(36, 'M')).toBeCloseTo(39.5, 1)
    expect([M.vfcEsperada(18, 'M'), M.vfcEsperada(95, 'F')]).toEqual([51.2, 24.1])
    expect(fator(bio(), 'vfc')).toMatchObject({ n: 30, unN: 'noites', fonte: 'hillebrand', fonteRef: 'ahms' })
    expect(fator(bio(), 'vfc').valor).toBeCloseTo(TIPICA, 9)
    expect(fator(bio(), 'vfc').ref).toBeCloseTo(TIPICA, 2)
    expect(fator(bio(), 'vfc').anos).toBeCloseTo(0, 2)
    expect(fator(bio({ vfc: TIPICA * 1.5 }), 'vfc').anos).toBeCloseTo(-0.1 / 0.087, 2)          // 50% acima: um quinto disso em risco
    expect(fator(bio({ vfc: 5 }), 'vfc').anos).toBe(1.5)
  })
  it('a HRV da noite é a média das horas cheias dormidas, e as leituras acordado ficam de fora', () => {
    const d = dia(0)
    const horas = { [d]: Array.from({ length: 24 }, (_, h) => ({ vfc: h < 8 ? 60 : 20 })), [dia(1)]: Array.from({ length: 24 }, () => ({ vfc: 90 })) }
    const sono = (inicio, fim) => ({ [d]: { inicio, fim, dormidoH: 7, cochilos: [] } })
    expect(M.vfcDaNoite({ horas }, sono(`${d} 00:00:00 -0300`, `${d} 07:00:00 -0300`), d)).toBe(60)
    // deitou às 23h20 da véspera e acordou às 6h40: entram das 0 h às 6 h de hoje (a hora das 23 h não é inteira de sono)
    expect(M.vfcDaNoite({ horas }, sono(`${dia(1)} 23:20:00 -0300`, `${d} 06:40:00 -0300`), d)).toBe(60)
    // deitou às 22 h: a hora cheia das 23 h da véspera entra
    expect(M.vfcDaNoite({ horas }, sono(`${dia(1)} 22:00:00 -0300`, `${d} 01:00:00 -0300`), d)).toBe(80)
    expect(M.vfcDaNoite({ horas }, sono(`${d} 06:00:00 -0300`, `${d} 10:00:00 -0300`), d)).toBe(40)       // 6 h e 7 h a 60, 8 h e 9 h a 20
    expect(M.vfcDaNoite({ horas }, sono(`${d} 02:10:00 -0300`, `${d} 02:50:00 -0300`), d)).toBeNull()    // nenhuma hora cheia
    expect(M.vfcDaNoite({ horas }, {}, d)).toBeNull()
    expect(M.vfcDaNoite({ horas }, { [d]: { inicio: `${d} 00:00:00 -0300`, fim: `${d} 07:00:00 -0300`, soNaCama: true } }, d)).toBeNull()
    expect(M.vfcDaNoite({}, sono(`${d} 00:00:00 -0300`, `${d} 07:00:00 -0300`), d)).toBeNull()
  })
  it('a hora em que a pessoa ficou acordada 10 minutos ou mais não entra na HRV da noite', () => {
    const d = dia(0)
    // dormiu das 0 h às 7 h; a leitura das 3 h é a de quem levantou (80); as outras, 40
    const horas = { [d]: Array.from({ length: 24 }, (_, h) => ({ vfc: h === 3 ? 80 : 40 })) }
    const noite = fonte => ({ [d]: { inicio: `${d} 00:00:00 -0300`, fim: `${d} 07:00:00 -0300`, dormidoH: 6.5, cochilos: [], fonte } })
    const acordado = (de, ate, fonte = 'Relógio') => ({ inicio: `${d} ${de}:00 -0300`, fim: `${d} ${ate}:00 -0300`, estagio: 'Awake', fonte })
    const com = (trechosSono, fonte = 'Relógio') => M.vfcDaNoite({ horas, trechosSono }, noite(fonte), d)
    expect(com([])).toBeCloseTo((6 * 40 + 80) / 7, 9)                                  // sem despertar, as sete horas entram
    expect(com([acordado('03:10', '03:30')])).toBe(40)                                 // 20 min acordado às 3 h: a hora sai
    expect(com([acordado('03:10', '03:20')])).toBe(40)                                 // 10 min já tiram
    expect(com([acordado('03:10', '03:19')])).toBeCloseTo((6 * 40 + 80) / 7, 9)        // 9 min, não
    expect(com([acordado('03:10', '03:15'), acordado('03:40', '03:45')])).toBe(40)     // dois despertares somam
    expect(com([acordado('02:55', '03:05')])).toBeCloseTo((6 * 40 + 80) / 7, 9)        // 5 min em cada hora: nenhuma sai
    expect(com([acordado('02:50', '03:10')])).toBe(40)                                 // 10 min em cada uma: saem as duas
    expect(com([{ ...acordado('03:10', '03:30'), estagio: 'Core' }])).toBeCloseTo((6 * 40 + 80) / 7, 9)   // dormindo não tira
    expect(com([acordado('03:10', '03:30', 'Outro app')])).toBeCloseTo((6 * 40 + 80) / 7, 9)             // só a fonte da noite vale
    expect(com([acordado('00:00', '07:00')])).toBeNull()                               // acordado a noite toda: sem HRV da noite
    // o relógio nem sempre escreve o despertar: o buraco sem trecho no meio do sono conta como acordado
    const dormindo = (de, ate, fonte) => ({ ...acordado(de, ate, fonte), estagio: 'Core' })
    for (const volta of ['03:10', '03:40', '04:09']) expect(com([dormindo('04:10', '07:00'), dormindo('00:00', '03:00')].map(t => (t.inicio.includes('04:10') ? dormindo(volta, '07:00') : t)))).toBe(40)
    expect(com([dormindo('00:00', '03:00'), dormindo('03:09', '07:00')])).toBeCloseTo((6 * 40 + 80) / 7, 9)       // 9 min, não
    expect(com([dormindo('00:00', '03:30'), dormindo('01:00', '02:00'), dormindo('03:30', '07:00')])).toBeCloseTo((6 * 40 + 80) / 7, 9)   // trecho dentro de outro não abre buraco
    expect(com([dormindo('00:00', '03:00'), dormindo('03:00', '03:40', 'Outro app'), dormindo('03:40', '07:00')])).toBe(40)               // o outro app não tapa o buraco
    expect(com([dormindo('00:00', '07:00'), { ...acordado('03:10', '03:12', 'iPhone'), estagio: 'In Bed' }, { ...acordado('05:00', '05:30', 'iPhone'), estagio: 'In Bed' }], 'iPhone')).toBeCloseTo((6 * 40 + 80) / 7, 9)   // na cama não é sono nem despertar
    expect(M.ACORDADO_MIN).toBe(10)
  })
  it('a HRV do dia todo não entra: sem leitura dormindo, ou com menos de 7 noites, o fator falta', () => {
    const d = dados()
    const soDeDia = { ...d, horas: Object.fromEntries(Object.keys(d.dias).map(k => [k, Array.from({ length: 24 }, (_, h) => (h >= 9 ? { vfc: 80 } : {}))])) }
    expect(M.idadeBiologica(soDeDia, noites(0), dia(0), perfil).faltam.map(f => f.id)).toContain('vfc')
    const noitesDe = n => Object.fromEntries(Object.entries(noites(0)).filter(([k]) => k > dia(n)))
    expect(fator(M.idadeBiologica(d, noitesDe(7), dia(0), perfil), 'vfc')).toMatchObject({ n: 7 })
    expect(M.idadeBiologica(d, noitesDe(6), dia(0), perfil).faltam.map(f => f.id)).toContain('vfc')
    // de dia baixa, de noite alta: vale a da noite
    const mista = { ...d, horas: Object.fromEntries(Object.keys(d.dias).map(k => [k, Array.from({ length: 24 }, (_, h) => ({ vfc: h < 7 ? 60 : 25 }))])) }
    expect(fator(M.idadeBiologica(mista, noites(0), dia(0), perfil), 'vfc').valor).toBe(60)
    // uma noite fora da curva não puxa o número: vale a mediana das noites, não a média
    const comPico = { ...d, horas: Object.fromEntries(Object.keys(d.dias).map(k => [k, Array.from({ length: 24 }, () => ({ vfc: k === dia(3) ? 300 : 40 }))])) }
    expect(fator(M.idadeBiologica(comPico, noites(0), dia(0), perfil), 'vfc')).toMatchObject({ valor: 40, n: 30 })
  })
  it('dormir demais custa mais que dormir de menos, como no estudo', () => {
    const dormindo = horas => Object.fromEntries(Object.entries(noites(0)).map(([d, n]) => [d, { ...n, dormidoH: horas }]))
    const sono = horas => fator(bio({}, perfil, dormindo(horas)), 'sono').anos
    expect(sono(6)).toBeCloseTo(Math.log(1.06) / 0.087, 5)
    expect(sono(9)).toBeCloseTo(Math.log(1.13) / 0.087, 5)
    expect(sono(7.5)).toBe(0)
  })
  it('peso das metas, sem data: pesa metade, aumenta a margem e sai marcado', () => {
    const d = dados({ pesoKg: undefined })
    const novo = M.idadeBiologica(d, noites(0), dia(0), perfil, { valor: 110, dia: dia(0), ha: 0 })
    const fixo = M.idadeBiologica(d, noites(0), dia(0), perfil, { valor: 110, dia: null, ha: null, fixo: true })
    expect(fator(fixo, 'imc').anos).toBeCloseTo(fator(novo, 'imc').anos / 2, 5)
    expect(fixo.margem).toBeGreaterThan(novo.margem)
    expect(fator(fixo, 'imc')).toMatchObject({ fixo: true, velho: false, medidoEm: null })
    expect(fator(novo, 'imc')).toMatchObject({ fixo: false, velho: false })
  })
})

/* ================================================ a tela */
let L, R, C, W, Sub, naTela
vi.mock('../src/interface/loja.js', async original => ({ ...(await original()), useLoja: () => naTela }))
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/treinos/leituras.js')
  R = await import('../src/interface/areas/treinos/respostas.js')
  C = await import('../src/interface/areas/treinos/curvas.js')
  W = await import('../src/interface/areas/treinos/nomes.js')
  Sub = await import('../src/interface/areas/treinos/index.jsx')
}, 30000)

const HOJE = '2026-12-20'
const ha = n => M.somarDias(HOJE, -n)
let k = 0
const corrida = (n, mais = {}) => ({
  id: `c${k++}`, nome: 'Outdoor Run', tipoCodigo: '37', local: 'Outdoor', inicio: `${ha(n)} 07:00:00 -0300`, fim: `${ha(n)} 07:40:00 -0300`,
  duracaoS: 2400, distancia: 6.5, distanciaUnid: 'km', energiaKcal: 407.4, fcMedia: 152, fcMax: 171, esforco: 6, queda1min: 18, ...mais,
})
const comTreinos = (treinos, mais = {}) => fazerEstado({ treinos, ...mais })
const desenhar = (estado, corpo) => { naTela = estado; return textoDe(renderToStaticMarkup(corpo)) }
/** Uma seção, ou a pergunta inteira, em texto. */
const secao = (estado, pergunta, id) => desenhar(estado, React.createElement(React.Fragment, null,
  ...Sub.default.partes[pergunta](estado, {}).filter(p => !id || p.id === id).map(p => React.createElement('section', { key: p.id }, p.corpo))))
const janelaDe = (estado, id) => { naTela = estado; return desenhar(estado, Sub.default.janelas.treino({ id }, estado).corpo) }
const bemDisposta = { mudar: (o, _, __, faltam) => { if (!faltam) { o.vfc = 75; o.fcRepouso = 49 } } }
const maisCansada = { mudar: (o, _, __, faltam) => { if (faltam < 2) { o.vfc = 25; o.fcRepouso = 70; o.respiracao = 19 } } }
/** Um treino a cada `passo` dias, do mais velho ao de `ate` dias atrás. */
const rotina = (dias, passo, mais = () => ({}), ate = 1) => {
  const ns = []
  for (let n = ate; n <= dias; n += passo) ns.unshift(n)
  return ns.map((n, i) => corrida(n, mais(i, ns.length)))
}

describe('o treino como ele chega do servidor', () => {
  it('o nome vem do código, em português; sem código, vale o que veio; sem nada, "Treino"', () => {
    expect(W.nomeDoTreino({ tipoCodigo: '37', nome: 'Outdoor Run' })).toBe('Corrida')
    expect(W.nomeDoTreino({ tipoCodigo: 48, nome: 'Tennis' })).toBe('Tênis')
    expect(W.nomeDoTreino({ tipoCodigo: '9999', nome: 'Coisa nova' })).toBe('Coisa nova')
    expect(W.nomeDoTreino({})).toBe('Treino')
  })
  it('só com o começo e a duração, abre sem inventar número nenhum', () => {
    const e = comTreinos([{ id: 'x:1', tipoCodigo: '20', inicio: `${ha(3)} 18:00:00 -0300`, duracaoS: 1800, rota: [], serieFc: null }])
    const x = L.treino(e, 'x:1')
    expect(x.numeros.map(n => n.nome)).toEqual(['Duração'])
    expect(x).toMatchObject({ doHistorico: true, curvas: [], percurso: null, zonas: null, recuperacao: null, contra: null, anterior: null, proximo: null, quilometros: [] })
  })
  it('zero grau e zero metro foram medidos: aparecem', () => {
    const e = comTreinos([corrida(2, { tempC: 0, subidaM: 0 })])
    const x = L.treino(e, e.dados.treinos[0].id)
    expect(x.numeros.find(n => n.nome === 'Clima').v).toBe('0 °C')
    expect(x.numeros.find(n => n.nome === 'Subida').v).toBe('0 m')
  })
  it('na água: braçadas com SWOLF e ritmo por 100 m; na bicicleta: velocidade e ritmo por quilômetro', () => {
    const agua = corrida(3, { tipoCodigo: '46', nome: 'Pool Swim', local: 'Pool', distancia: 1, duracaoS: 1500, bracadas: 640, swolf: 41 })
    const bike = corrida(2, { tipoCodigo: '13', nome: 'Indoor Cycle', local: 'Indoor', distancia: 20, velocidadeKmh: 30 })
    const e = comTreinos([agua, bike])
    const lido = id => Object.fromEntries(L.treino(e, id).numeros.map(n => [n.nome, n]))
    expect(lido(agua.id).Braçadas).toMatchObject({ v: '640', nota: 'SWOLF 41' })
    expect(lido(agua.id)['Ritmo médio'].v).toBe('2:30 /100\u00a0m')
    expect(lido(bike.id)['Ritmo médio'].v).toBe('2:00 /km')
    expect(lido(bike.id).Velocidade.v).toBe('30,0 km/h')
  })
  it('o ritmo de um tipo se escreve de um jeito só na janela, na comparação, nos recordes e na evolução', () => {
    const tipo = { nado: { tipoCodigo: '46', local: 'Pool', distancia: 1.25 }, bike: { tipoCodigo: '13', local: 'Indoor', distancia: 16 } }
    const jeito = { nado: ['3:12 /100\u00a0m', '3:12'], bike: ['2:30 /km', '2:30'] }
    for (const qual of ['nado', 'bike']) {
      const ts = rotina(24, 3, () => tipo[qual])
      const e = comTreinos(ts)
      const chave = `${tipo[qual].tipoCodigo}|${tipo[qual].local}`
      const [inteiro, noEixo] = jeito[qual]
      const x = L.treino(e, ts[ts.length - 1].id)
      expect(x.numeros.find(n => n.nome === 'Ritmo médio').v).toBe(inteiro)
      expect(x.contra.medidas.find(m => m.id === 'ritmo')).toMatchObject({ antes: inteiro, agora: inteiro })
      expect(L.recordes(e, chave).find(r => r.nome === 'Melhor ritmo médio').valor).toBe(inteiro)
      const ev = L.evolucao(e, chave)
      expect(ev.comparar[0].medidas.find(m => m.id === 'ritmo').agora).toBe(inteiro)
      const s = ev.series.find(q => q.id === 'ritmo')
      expect([s.fmt(s.pts[0].v), s.eixo(s.pts[0].v)]).toEqual([inteiro, noEixo])
      expect(s.sobre).toBe(qual === 'nado' ? 'Tempo por 100 metros. Quanto menor, melhor.' : 'Tempo por quilômetro. Quanto menor, melhor.')
    }
  })
  it('sem a nota da pessoa, o esforço é o estimado, e isso fica escrito', () => {
    const [seu, dele] = [corrida(3), corrida(2, { esforco: undefined, esforcoEstimado: 4 })]
    const e = comTreinos([seu, dele])
    const esforco = id => L.treino(e, id).numeros.find(n => n.nome === 'Esforço')
    expect(esforco(seu.id)).toMatchObject({ v: '6 de 10', nota: 'a sua nota' })
    expect(esforco(dele.id)).toMatchObject({ v: '4 de 10', nota: 'estimado pelo relógio' })
  })
  it('as zonas dizem de onde veio a FC máxima, e mudam quando o nascimento muda', () => {
    const serieFc = Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160])
    const treinos = [corrida(1, { serieFc })]
    const e = comTreinos(treinos)
    const semIdade = { ...e, perfil: { ...e.perfil, nascimento: null } }
    expect(L.treino(e, treinos[0].id).zonasFc.origem).toBe('idade')
    expect(L.treino(semIdade, treinos[0].id).zonasFc.origem).not.toBe('idade')
    const z = L.treino(e, treinos[0].id).zonas
    expect(z.map(k => k.n)).toEqual([5, 4, 3, 2, 1])
    expect(z.filter(k => k.tempo)).toHaveLength(1)
  })
  it('as zonas dizem que a conta é do app e sugerem o que pôr no relógio', () => {
    const serieFc = Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160])
    const treinos = [corrida(1, { serieFc })]
    const e = comTreinos(treinos)
    const x = L.treino(e, treinos[0].id)
    const hoje = M.zonasDe(e.dados, e.hoje, e.perfil.nascimento).zonas
    expect(x.zonasTxt.origem).toContain('Zonas calculadas pelo app; as do relógio não entram.')
    expect(x.zonasTxt.origem).toContain('pela sua idade')
    expect(x.zonasTxt.relogio).toContain('app Watch > Exercício > Zonas de Batimentos Cardíacos > Manual')
    expect(x.zonasTxt.relogio).toContain(`zona 2 de ${hoje[1].de} a ${hoje[1].ate - 1}, zona 3 de ${hoje[2].de} a ${hoje[2].ate - 1} e zona 4 de ${hoje[3].de} a ${hoje[3].ate - 1}.`)
    const tela = janelaDe(e, treinos[0].id)
    expect(tela).toContain('as do relógio não entram')
    expect(tela).toContain('Para o relógio usar as zonas do app')
    expect(tela).toContain('Com os dados de hoje: zona 2 de')
  })
  it('a sugestão para o relógio é a de hoje, mesmo num treino antigo; sem nascimento, pede a data', () => {
    const serieFc = Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160])
    const treinos = [corrida(40, { serieFc }), corrida(1, { serieFc })]
    const e = comTreinos(treinos, { mudar: (o, _, __, faltam) => { if (faltam < 28) o.fcRepouso = 70 } })
    const [velho, novo] = treinos.map(t => L.treino(e, t.id))
    expect(velho.zonasFc.zonas[1].de).not.toBe(novo.zonasFc.zonas[1].de)
    expect(velho.zonasTxt.relogio).toBe(novo.zonasTxt.relogio)
    expect(novo.zonasTxt.relogio).toContain(`zona 2 de ${novo.zonasFc.zonas[1].de} a`)
    const semIdade = L.treino({ ...e, perfil: { ...e.perfil, nascimento: null } }, treinos[1].id)
    expect(semIdade.zonasTxt.origem).toContain('FC máxima 171, a maior vista em treino no ano até o dia deste treino. Repouso 70.')
    expect(semIdade.zonasTxt.origem).toContain('Com a data de nascimento em Sobre mim, as zonas ficam mais certas.')
  })
  it('com treinos aeróbicos no limite que não chegaram na fórmula, a FC máxima baixa e a frase diz a prova', () => {
    const serieFc = Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160])
    const noLimite = (fcMax, quando = [9, 5, 0]) => quando.map(n => corrida(n, { esforco: 9, fcMax, serieFc }))
    const [vistos, baixos] = [noLimite(171), noLimite(150)]
    const x = L.treino(comTreinos(vistos), vistos[2].id)
    expect(x.zonasFc).toMatchObject({ fcMax: 171, origem: 'treinos', formula: 182, noLimite: 3 })
    expect(x.zonasTxt.origem).toContain('FC máxima 171, a maior vista em treino no último ano. Pela idade seria 182, mas você marcou esforço 9 ou 10 em 3 treinos aeróbicos e o coração não chegou lá. Repouso')
    // muito abaixo da fórmula, baixa só 20, e a frase diz até onde o coração foi
    expect(L.treino(comTreinos(baixos), baixos[2].id).zonasTxt.origem)
      .toContain('FC máxima 162. Pela idade seria 182, mas você marcou esforço 9 ou 10 em 3 treinos aeróbicos no último ano e o coração não passou de 150. O app baixa no máximo 20 bpm. Repouso')
    // o primeiro dos três ainda não tinha a prova: as zonas dele são as da idade
    expect(L.treino(comTreinos(vistos), vistos[0].id).zonasFc).toMatchObject({ fcMax: 182, origem: 'idade' })
    expect(janelaDe(comTreinos(vistos), vistos[2].id)).toContain('você marcou esforço 9 ou 10 em 3 treinos aeróbicos e o coração não chegou lá')
    // num treino que não é o de agora, o ano da FC máxima é contado até ele, e a frase diz isso
    const antigos = noLimite(171, [30, 25, 20])
    expect(L.treino(comTreinos(antigos), antigos[2].id).zonasTxt.origem)
      .toContain('FC máxima 171, a maior vista em treino no ano até o dia deste treino. Pela idade seria 182, mas você marcou esforço 9 ou 10 em 3 treinos aeróbicos e o coração não chegou lá.')
    const antigosBaixos = noLimite(150, [30, 25, 20])
    expect(L.treino(comTreinos(antigosBaixos), antigosBaixos[2].id).zonasTxt.origem)
      .toContain('mas você marcou esforço 9 ou 10 em 3 treinos aeróbicos no ano até o dia deste treino e o coração não passou de 150.')
    // o último dado é o dia do treino, mas ele já ficou para trás: o ano da frase é o do treino, e não o de hoje
    expect(L.treino({ ...comTreinos(vistos), real: '2027-02-18' }, vistos[2].id).zonasTxt.origem).toContain('a maior vista em treino no ano até o dia deste treino.')
    expect(L.treino({ ...comTreinos(vistos), real: '2026-12-22' }, vistos[2].id).zonasTxt.origem).toContain('a maior vista em treino no último ano.')
    // nota 8 não prova: a FC máxima fica a da idade, e a frase não inventa prova
    const fortes = [9, 5, 0].map(n => corrida(n, { esforco: 8, fcMax: 171, serieFc }))
    expect(L.treino(comTreinos(fortes), fortes[2].id).zonasTxt.origem).toContain('FC máxima 182, pela sua idade. Repouso')
  })
  it('a sugestão para o relógio usa o dia do último treino quando ele é mais novo que as medidas de repouso', () => {
    // hoje (20 dez) já tem treino, com FC máxima acima da fórmula, mas ainda não tem HRV nem FC em repouso: o "hoje" do app é 19 dez
    const t = corrida(0, { fcMax: 198, serieFc: Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160]) })
    const e = comTreinos([t], { hoje: ha(1), sono: (d, _, faltam) => (faltam ? {} : null), mudar: (o, _, __, faltam) => { if (!faltam) o.vfc = o.fcRepouso = undefined } })
    expect(L.diaDasZonas(e)).toBe(HOJE)
    const x = L.treino(e, t.id)
    expect(x.zonasFc).toMatchObject({ fcMax: 198, origem: 'vista' })
    expect(x.zonasTxt.relogio).toContain(`Com os dados de hoje: zona 2 de ${x.zonasFc.zonas[1].de} a ${x.zonasFc.zonas[1].ate - 1},`)
  })
  it('a sugestão diz de quando são os dados se não são de hoje, e não segue o dia que se olha', () => {
    const serieFc = Array.from({ length: 40 }, (_, i) => [i * 60, 140, 150, 160])
    const t = corrida(1, { serieFc })
    const parado = comTreinos([t], { real: '2026-12-30' })                             // as medidas pararam em 20 dez; hoje é 30 dez
    expect(L.diaDasZonas(parado)).toBe(HOJE)
    expect(L.treino(parado, t.id).zonasTxt.relogio).toContain('Com os dados até 20 dez: zona 2 de')
    // olhando um dia antigo, em que o repouso era outro, a sugestão continua a de agora
    const dois = [corrida(40, { serieFc }), corrida(1, { serieFc })]
    const e = comTreinos(dois, { mudar: (o, _, __, faltam) => { if (faltam < 28) o.fcRepouso = 70 } })
    const agora = L.treino(e, dois[1].id).zonasTxt.relogio
    expect(agora).toContain('Com os dados de hoje: zona 2 de')
    expect(L.treino({ ...e, dia: ha(35) }, dois[0].id).zonasTxt.relogio).toBe(agora)
    expect(L.diaDasZonas({ ...e, dia: ha(35) })).toBe(HOJE)
  })
  it('queda pequena depois do treino vem com o aviso que evita a conclusão errada', () => {
    const e = comTreinos([corrida(1, { queda1min: 8 })])
    expect(L.treino(e, e.dados.treinos[0].id).recuperacao.nota).toContain('seguiu andando')
  })
  it('contra os anteriores só com três ou mais para comparar', () => {
    const contra = n => { const ts = rotina(n * 3, 3); return L.treino(comTreinos(ts), ts[ts.length - 1].id).contra }
    expect(contra(3)).toBeNull()
    expect(contra(4)).toMatchObject({ n: 3 })
  })
  it('uma linha da lista só diz o que existe, e o número não se separa da unidade', () => {
    expect(L.linhaDoTreino(L.arrumar(corrida(1))).replaceAll('\u00a0', ' ')).toBe('40 min · 6,5 km · 152 bpm · 407 kcal')
    expect(L.linhaDoTreino(L.arrumar(corrida(1, { distancia: null, fcMedia: undefined })))).toBe('40\u00a0min · 407\u00a0kcal')
  })
  it('o motor recebe o treino original, nunca o arrumado', () => {
    const t = corrida(1)
    expect(L.arrumar(t).cru).toBe(t)
  })
  it('anterior e próximo andam no tempo, por todos os tipos', () => {
    const [a, b, c] = [corrida(9), corrida(5, { tipoCodigo: '20' }), corrida(1)]
    const x = L.treino(comTreinos([c, a, b]), b.id)
    expect(x).toMatchObject({ anterior: a.id, proximo: c.id })
  })
  it('treino que não existe mais: a leitura devolve null e a janela não abre', () => {
    const e = comTreinos([corrida(1)])
    expect(L.treino(e, 'sumiu')).toBeNull()
    expect(Sub.default.janelas.treino({ id: 'sumiu' }, e)).toBeNull()
  })
  it('o melhor quilômetro é só entre os inteiros', () => {
    const q = L.quilometros([{ n: 1, ritmoS: 330, seg: 330 }, { n: 2, ritmoS: 320, seg: 320 }, { n: 3, km: 0.42, ritmoS: 280, seg: 118, parcial: true }])
    expect(q.map(p => p.melhor)).toEqual([false, true, false])
    expect(q[2]).toMatchObject({ rotulo: '0,42 km', tempo: '1:58' })
  })
})

describe('as curvas e o percurso', () => {
  it('o último balde é mais curto que um minuto e não parece uma freada', () => {
    const s = C.porMinuto([[0, 0.2], [60, 0.2], [120, 0.1]], 150)
    expect(s.map(p => Number(p[1].toFixed(3)))).toEqual([0.2, 0.2, 0.2])
    expect(C.porMinuto([[0, 0.2], [60, 0.05]], 70)).toHaveLength(1)
  })
  it('a pé são passos por minuto, na bicicleta são voltas do pedal', () => {
    const serie = v => Array.from({ length: 6 }, (_, i) => [i * 60, v])
    expect(C.curvasDe({ duracaoS: 360, seriePassos: serie(160) }).find(c => c.id === 'cad').un).toBe('passos/min')
    expect(C.curvasDe({ duracaoS: 360, serieCadencia: serie(85) }).find(c => c.id === 'cad').un).toBe('rpm')
  })
  it('três pontos não são uma curva', () => {
    expect(C.curvasDe({ duracaoS: 180, serieFc: [[0, 100, 110, 120], [60, 100, 110, 120], [120, 100, 110, 120]] })).toEqual([])
  })
  it('onde o relógio parou de medir, o traço abre um buraco', () => {
    const pts = [0, 60, 120, 900, 960].map(s => ({ s, v: 1 }))
    expect(C.comBuracos(pts).map(p => p && p.s)).toEqual([0, 60, 120, null, 900, 960])
  })
  it('o percurso vai de graus para metros sem achatar, com o norte para cima', () => {
    const r = C.rotaEmMetros([[-23.5, -46.6], [-23.49, -46.6], [-23.49, -46.59]])
    expect(r.altura).toBeCloseTo(1105, 0)
    expect(r.largura).toBeCloseTo(1021, 0)
    expect(r.pts[0][1]).toBeLessThan(r.pts[1][1])
    expect(C.rotaEmMetros([])).toBeNull()
    expect(C.rotaEmMetros(undefined)).toBeNull()
  })
})

describe('"Posso treinar pesado?"', () => {
  const semana = e => R.treinar(e).fatos[0][1]
  it('os últimos 7 dias são sete dias de verdade, contando hoje, e não a semana do calendário', () => {
    expect(semana(comTreinos([corrida(0), corrida(6), corrida(7)]))).toBe('2 treinos, 80 min')
    expect(semana(comTreinos([corrida(6)]))).toBe('1 treino, 40 min')
    expect(semana(comTreinos([corrida(7)]))).toBe('nenhum treino')
  })
  it('recuperação alta e carga conhecida: "Pode"; no passado, "Dava"', () => {
    const ts = rotina(56, 2)
    expect(R.treinar(comTreinos(ts, bemDisposta))).toMatchObject({ r: 'Pode', tom: 'bom', p: 'Posso treinar pesado?' })
    const ontem = comTreinos(ts, { dia: ha(1), mudar: (o, _, __, faltam) => { if (faltam === 1) { o.vfc = 75; o.fcRepouso = 49 } } })
    expect(R.treinar(ontem)).toMatchObject({ r: 'Dava', p: 'Dava para treinar pesado?' })
  })
  it('recuperação alta sem semanas de treino para comparar nunca vira "Pode"', () => {
    const r = R.treinar(comTreinos([corrida(2)], bemDisposta))
    expect(r).toMatchObject({ r: 'Treino normal', tom: 'normal' })
    expect(r.por).toContain('faltam semanas')
  })
  it('recuperação alta com a semana disparada: segura', () => {
    const r = R.treinar(comTreinos([...rotina(42, 6, undefined, 8), corrida(0), corrida(1), corrida(2), corrida(3), corrida(4)], bemDisposta))
    expect(r.r).toBe('Treino normal')
    expect(r.por).toContain('já subiu')
  })
  it('recuperação baixa: "Melhor não", com qualquer carga; sem nota: "Ainda não sei"', () => {
    expect(R.treinar(comTreinos(rotina(56, 2), maisCansada))).toMatchObject({ r: 'Melhor não', tom: 'ruim' })
    expect(R.treinar(comTreinos([corrida(1)], { n: 3 }))).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
  })
  it('sem nada na conta, responde sem quebrar', () => {
    const e = fazerEstado({ n: 0 })
    expect(R.treinar(e).r).toBe('Ainda não sei')
    expect(R.evoluindo(e).r).toBe('Ainda não sei')
  })
})

describe('a carga', () => {
  it('com menos de três semanas de treino, mostra os pontos mesmo sem ter com que comparar', () => {
    const t = secao(comTreinos([corrida(1)]), 'treinar', 'carga')
    expect(t).toBe('240 pontos em 7 dias. Carga é minutos × esforço, de 1 a 10. Ainda faltam semanas de treino para comparar a carga: são precisas três.')
  })
  it('sem treino na semana não inventa zero ponto', () => {
    expect(secao(comTreinos([]), 'treinar', 'carga')).toBe('Ainda faltam semanas de treino para comparar a carga: são precisas três.')
  })
})

describe('"Estou evoluindo nos treinos?"', () => {
  it('a maioria dos tipos julgados melhorou: "Sim"', () => {
    const r = R.evoluindo(comTreinos(rotina(40, 3, i => ({ distancia: 6 + i * 0.15 }))))
    expect(r).toMatchObject({ r: 'Sim', tom: 'bom', por: 'Evoluindo em corrida.' })
  })
  it('poucos treinos é "Ainda não sei", com quantos faltam, e nunca "Estável"', () => {
    const r = R.evoluindo(comTreinos([corrida(9), corrida(5), corrida(1)]))
    expect(r).toMatchObject({ r: 'Ainda não sei', tom: 'sem', por: 'Com mais 3 treinos de corrida já dá para comparar.' })
  })
  it('largado há mais de 45 dias é "Parado", e nunca "Estável"', () => {
    const r = R.evoluindo(comTreinos(rotina(90, 4, undefined, 50)))
    expect(r.r).toBe('Parado')
    expect(r.por).toContain('há 50 dias')
  })
  it('esteira e rua do mesmo tipo não se misturam, e o nome diz qual é qual', () => {
    const e = comTreinos([...rotina(30, 3), ...rotina(30, 5, () => ({ local: 'Indoor' }))])
    expect(L.tipos(e).map(t => t.nome).sort()).toEqual(['Corrida dentro', 'Corrida fora'])
  })
  it('a conta de treinos do seletor inclui os de mais de um ano, como a da fase', () => {
    const e = comTreinos(rotina(400, 10), { n: 410 })
    const [t] = L.tipos(e)
    expect(t.n).toBe(40)
    expect(L.evolucao(e, t.chave).n).toBe(40)
  })
  it('quem voltou de uma pausa compara também com o que era antes dela', () => {
    const e = comTreinos([...rotina(140, 3, () => ({ distancia: 7.5 }), 110), ...rotina(30, 3)], { n: 150 })
    const x = L.evolucao(e, '37|Outdoor')
    expect(x.comparar.map(q => q.id)).toEqual(['fase', 'pausa'])
    expect(x.volta).toContain('antes da pausa')
    expect(x.comparar[1].antes).toMatch(/^Até /)
  })
  it('um tipo largado há mais de um ano sai da evolução, mas os recordes dele ficam', () => {
    const remo = n => corrida(n, { tipoCodigo: '35', nome: 'Rowing', local: 'Indoor', distancia: 8.3 })
    const e = comTreinos([remo(900), remo(890), corrida(700, { local: 'Indoor' }), corrida(880, { duracaoS: 300, tipoCodigo: '20' }), ...rotina(30, 3)], { n: 60 })
    expect(L.tipos(e).map(t => t.nome)).toEqual(['Corrida'])
    expect(L.tiposDeRecorde(e).map(t => t.nome)).toEqual(['Corrida fora', 'Corrida dentro', 'Remo dentro'])
    expect(L.recordes(e, '35|Indoor').find(r => r.nome === 'Mais distante').valor).toBe('8,30\u00a0km')
    expect(secao(e, 'evoluindo', 'recordes')).toContain('Remo dentro')
    expect(L.tiposDeRecorde({ ...e, dia: ha(800) }).map(t => t.nome)).toEqual(['Remo dentro'])
  })
  it('os recordes trazem o dia e o treino que abre', () => {
    const e = comTreinos([corrida(9), corrida(5, { duracaoS: 3600 }), corrida(1)])
    const maior = L.recordes(e, '37|Outdoor').find(r => r.nome === 'Mais longo')
    expect(maior).toMatchObject({ valor: '1h00', dia: ha(5), id: e.dados.treinos[1].id })
  })
})

describe('o dia que se olha', () => {
  it('um treino feito depois do último dia com medidas entra na lista e na carga', () => {
    const e = comTreinos([{ ...corrida(0), inicio: '2026-12-21 08:00:00 -0300' }], { real: '2026-12-21' })
    expect(L.ateQuando(e)).toBe('2026-12-21')
    expect(R.treinar(e).fatos[0][1]).toBe('1 treino, 40 min')
    // treino com data depois de hoje (relógio do aparelho errado) não leva a lista nem as zonas para o futuro
    const doFuturo = { ...corrida(0), id: 'do-futuro', inicio: '2026-12-25 08:00:00 -0300' }
    const errado = comTreinos([doFuturo, { ...corrida(0), inicio: '2026-12-21 08:00:00 -0300' }], { real: '2026-12-22' })
    expect([L.ateQuando(errado), L.diaDasZonas(errado)]).toEqual(['2026-12-21', '2026-12-21'])
    expect([L.ateQuando(comTreinos([doFuturo], { real: '2026-12-22' })), L.diaDasZonas(comTreinos([doFuturo], { real: '2026-12-22' }))]).toEqual([HOJE, HOJE])
  })
  it('hoje sem a noite: a nota falta, os treinos contam, e nada quebra', () => {
    const ts = [corrida(0), ...rotina(56, 2)]
    const hojeSemNoite = { hoje: ha(1), sono: (d, _, faltam) => (faltam ? {} : null), mudar: (o, _, __, faltam) => { if (!faltam) o.vfc = o.fcRepouso = undefined } }
    const e = comTreinos(ts, hojeSemNoite)
    expect(R.treinar(e)).toMatchObject({ p: 'Posso treinar pesado?', r: 'Ainda não sei', tom: 'sem' })
    expect(R.treinar(e).fatos[0][1]).toBe('4 treinos, 160 min')
    expect(R.evoluindo(e).r).not.toBe('Ainda não sei')
    for (const p of ['treinar', 'evoluindo']) expect(secao(e, p)).not.toMatch(/NaN|undefined|null|Infinity/)
    // da tela de ontem, o treino de hoje oferece abrir o dia dele; num dia sem medida nenhuma, não
    expect(janelaDe({ ...e, dia: ha(1) }, ts[0].id)).toContain('Abrir o dia')
    const semDia = corrida(90)
    expect(janelaDe(comTreinos([semDia, corrida(1)], { n: 60 }), semDia.id)).not.toContain('Abrir o dia')
  })
  it('com as medidas paradas há três dias, "últimos 7 dias" são os sete até hoje, e não os sete até elas', () => {
    const e = comTreinos([corrida(0), corrida(5)], { real: '2026-12-23' })              // 20 e 15 dez, vistos em 23 dez
    expect(R.treinar(e).fatos[0][1]).toBe('1 treino, 40 min')
  })
  it('num dia passado, os treinos de depois não contam', () => {
    const e = comTreinos([corrida(1), corrida(12)], { dia: ha(10) })
    expect(R.treinar(e).fatos[0][1]).toBe('1 treino, 40 min')
  })
})
