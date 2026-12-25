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
