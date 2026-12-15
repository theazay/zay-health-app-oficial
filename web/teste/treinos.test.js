// Treinos (1.5): zonas, evolução entre treinos comparáveis, carga e idade biológica.
import { describe, expect, it } from 'vitest'
import * as M from '../src/nucleo/consultas.js'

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
  const dados = (m = {}) => base([1, 4, 7].map(n => treino(n, { queda1min: 22 })),
    Object.fromEntries(Array.from({ length: 40 }, (_, i) => [dia(i), { fcRepouso: 65, vfc: 38, passos: 6000, exercicioMin: 16, vo2max: M.vo2Esperado(36, 'M'), pesoKg: 78, ...m }])))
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
})
