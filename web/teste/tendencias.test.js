// TENDÊNCIAS: "O que mudou em mim?", a história de cada medida e o que não se pode afirmar com pouco dado.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, ruido } from './apoio.js'
import { somarDias } from '../src/nucleo/consultas.js'

let L, R, M
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/tendencias/leituras.js')
  R = await import('../src/interface/areas/tendencias/respostas.js')
  M = await import('../src/interface/leituras/medidas.js')
}, 30000)

const HOJE = '2026-12-20'
const ha = n => somarDias(HOJE, -n)
const soHoje = campos => (o, _, __, faltam) => { if (!faltam) Object.assign(o, campos) }
/** Só estes campos nos dias: o resto some, como num relógio que mede pouco. */
const so = ler => (o, dia, i, faltam) => { for (const c of Object.keys(o)) delete o[c]; Object.assign(o, ler(dia, i, faltam)) }

describe('"O que mudou em mim?"', () => {
  it('diz quantas medidas saíram do normal, da mais longe para a mais perto', () => {
    const e = fazerEstado({ mudar: soHoje({ vfc: 20, fcRepouso: 57.5 }) })
    const r = R.mudou(e)
    expect(r.r).toMatch(/^\d+ medidas$/)
    const z = r.fora.map(x => Math.abs(x.z))
    expect(z).toEqual([...z].sort((a, b) => b - a))
    expect(r.fora.map(x => x.id)).toEqual(expect.arrayContaining(['vfc', 'fcRepouso']))
  })
  it('uma só vai no singular', () => {
    const e = fazerEstado({ mudar: (o, _, i, faltam) => so(() => ({ vfc: faltam ? 55 + ruido(i) : 20 }))(o, _, i, faltam), sono: () => null })
    expect(R.mudou(e)).toMatchObject({ r: '1 medida', por: 'Saiu do seu normal: HRV.' })
  })
  it('com poucos dias, "Ainda não sei" e nunca "Nada"', () => {
    expect(R.mudou(fazerEstado({ n: 4 }))).toMatchObject({ r: 'Ainda não sei', tom: 'sem', fatos: [] })
    expect(R.mudou(fazerEstado({ n: 0 })).r).toBe('Ainda não sei')
  })
  it('tudo no normal é "Nada", e avisa quando nem toda medida tem normal ainda', () => {
    const iguais = fazerEstado({ mudar: so(() => ({ vfc: 55, fcRepouso: 54 })), sono: () => null })
    expect(R.mudou(iguais)).toMatchObject({ r: 'Nada', tom: 'normal' })
    const uma = fazerEstado({ mudar: so((_, __, faltam) => ({ vfc: 55, ...(faltam < 3 ? { fcRepouso: 54 } : {}) })), sono: () => null })
    expect(R.mudou(uma).por).toContain('já')
  })
  it('passos de um dia em curso não contam como mudança', () => {
    const e = fazerEstado({ mudar: soHoje({ passos: 900 }) })
    expect(L.fora(e).map(x => x.id)).not.toContain('passos')
  })
  it('o que só se compara no fim do dia não conta como "no seu normal"', () => {
    const e = fazerEstado({ mudar: so((_, __, faltam) => (faltam ? { passos: 8000, vfc: 55 } : { passos: 900 })), sono: () => null })
    expect(L.cobertura(e)).toEqual({ com: 0, sem: 0, abertas: 1 })
    expect(R.mudou(e)).toMatchObject({ r: 'Ainda não sei', por: 'O dia ainda não acabou: as medidas que chegaram até agora só se comparam no fim dele.' })
    const comHRV = fazerEstado({ mudar: so((_, __, faltam) => ({ vfc: 55, passos: faltam ? 8000 : 900 })), sono: () => null })
    expect(R.mudou(comHRV)).toMatchObject({ r: 'Nada', por: 'O que já dá para comparar ficou no seu normal.' })
    // o mesmo dia, depois de acabado, volta a se comparar
    expect(R.mudou({ ...e, real: '2026-12-21', agoraMin: null })).toMatchObject({ r: '1 medida', por: 'Saiu do seu normal: passos.' })
  })
  it('a hora de acordar entra na frase como coisa, e não como pedaço de frase', () => {
    const e = fazerEstado({ mudar: so((_, __, faltam) => ({ passos: faltam ? 8000 : 8100 })), sono: (_, __, faltam) => ({ deitou: faltam ? -45 : -45 - 87, horas: 7.4 }) })
    const r = R.mudou(e)
    expect(r.por).toBe('Saíram do seu normal: hora de dormir e hora de acordar.')
    expect(r.fora.map(x => x.quanto)).toEqual(['1h27 mais cedo', '1h27 mais cedo'])
  })
  it('dia sem medida: hoje ela "ainda não chegou"; num dia que já acabou, não chegou', () => {
    const vazio = fazerEstado({ hoje: ha(3), mudar: so((_, __, faltam) => (faltam > 2 ? { vfc: 55 } : { vo2max: 40 })), sono: () => null })
    expect(R.mudou({ ...vazio, dia: HOJE }).por).toBe('Ainda não chegou medida neste dia para comparar.')
    expect(R.mudou({ ...vazio, dia: ha(1) }).por).toBe('Não chegou medida neste dia para comparar.')
  })
  it('hoje sem a noite responde só pelo que hoje mediu', () => {
    const e = fazerEstado({ hoje: ha(1), sono: (_, __, faltam) => (faltam ? {} : null), mudar: soHoje({ vfc: undefined, fcRepouso: undefined, ruido: 90 }) })
    const r = R.mudou(e)
    expect(r.fora.map(x => x.id)).toContain('ruido')
    for (const id of ['vfc', 'fcRepouso', 'prontidao']) expect(r.fora.map(x => x.id)).not.toContain(id)
    expect(r.por).not.toMatch(/NaN|undefined|null/)
  })
})

describe('a história de uma medida', () => {
  it('menos de 14 dias medidos não tem rumo, nem média móvel', () => {
    const t = L.tendencia(fazerEstado({ n: 13 }), 'vfc', 90)
    expect(t).toMatchObject({ estado: 'pouco', mov: null, dias: 13 })
    expect(t.frase).toBe('Poucos dias com medida neste período: não dá para dizer para onde vai.')
    expect(L.tendencia(fazerEstado({ n: 14 }), 'vfc', 90).estado).toBe('ok')
  })
  it('subir de verdade é dito com o lado certo: bom na HRV, a observar na FC em repouso', () => {
    const e = fazerEstado({ n: 90, mudar: (o, _, i) => { o.vfc = 40 + i * 0.4; o.fcRepouso = 50 + i * 0.2 } })
    expect(L.tendencia(e, 'vfc', 90).frase).toMatch(/^Subiu de .* bom sinal\.$/)
    expect(L.tendencia(e, 'fcRepouso', 90).frase).toMatch(/^Subiu de .* vale observar\.$/)
  })
  it('o limite é meio desvio cru do normal, também nas quatro medidas que a nota julga mais cedo', () => {
    for (const [id, ruim] of [['vfc', -1], ['fcRepouso', 1]]) {
      /** Sobe ou desce `parte` do desvio, com o vaivém de sempre. */
      const passo = parte => {
        const chao = fazerEstado({ n: 90, mudar: (o, _, i) => { o[id] = 60 + 4 * ruido(i) } })
        const { base, m } = M.medida(chao, id)
        const cru = base.desvio / m.corte
        return L.tendencia(fazerEstado({ n: 90, mudar: (o, _, i) => { o[id] = 60 + 4 * ruido(i % 30) + (i >= 60 ? ruim * parte * cru : 0) } }), id, 90).frase
      }
      expect(passo(0.42), id).toMatch(/^Ficou estável/)
      expect(passo(0.9), id).toMatch(/vale observar\.$/)
    }
  })
  it('dois números escritos iguais são "estável", por mais que a conta crua ande', () => {
    const e = fazerEstado({ n: 90, mudar: (o, _, i) => { o.spo2 = i < 45 ? 96.4 : 95.6 } })
    expect(L.tendencia(e, 'spo2', 90).frase).toBe('Ficou estável, por volta de 96%.')
    const t = fazerEstado({ n: 90 })
    for (const m of M.MEDIDAS.filter(x => !x.avulsa)) {
      for (const p of L.PERIODOS) {
        const doRumo = /de (.+) para (.+) do começo/.exec(L.tendencia(t, m.id, p.id).frase)
        if (doRumo) expect(doRumo[1], `${m.id} ${p.id}`).not.toBe(doRumo[2])
      }
    }
  })
  it('respiração e temperatura caindo não são "bom sinal": abaixo do normal também pede atenção', () => {
    const e = passo => fazerEstado({ n: 90, mudar: (o, _, i) => { o.respiracao = 15 + passo * i; o.tempPulso = 35.6 + passo * i / 4 } })
    for (const id of ['respiracao', 'tempPulso']) {
      expect(L.tendencia(e(-0.02), id, 90).frase, id).toMatch(/^Caiu de .* do começo ao fim do período\.$/)
      expect(L.tendencia(e(0.02), id, 90).frase, id).toMatch(/^Subiu de .*: vale observar\.$/)
    }
  })
  it('hora de dormir não sobe nem cai: foi de uma para a outra', () => {
    const e = fazerEstado({ n: 90, sono: (_, i) => ({ deitou: -60 + i, horas: 7.4 }) })
    expect(L.tendencia(e, 'deitou', 90).frase).toMatch(/^Foi de 23:\d\d para 00:\d\d do começo ao fim do período\.$/)
    expect(L.fatosDe(L.tendencia(e, 'deitou', 90), HOJE).map(f => f.nome)).toEqual(['Média', 'Mais cedo', 'Mais tarde', 'Dias medidos'])
  })
  it('hora parada é "por volta das 23:15", e à 1 da manhã, "da 01:09"', () => {
    const frase = deitou => L.tendencia(fazerEstado({ n: 90, sono: () => ({ deitou, horas: 7.4 }) }), 'deitou', 90).frase
    expect([frase(-45), frase(69)]).toEqual(['Ficou estável, por volta das 23:15.', 'Ficou estável, por volta da 01:09.'])
  })
  it('a nota da faixa fala do dia aberto: não escreve dentro dela a medida que ele diz estar fora', () => {
    const nota = v => L.notasDe(L.tendencia(fazerEstado({ n: 90, mudar: (o, _, i, faltam) => { o.vfc = faltam ? 55 + [-2, 0, 2][i % 3] : v } }), 'vfc', 90), HOJE).find(x => /^A faixa/.test(x))
    expect(nota(55)).toBe('A faixa é o seu normal: de 53 a 57\u00a0ms, feito dos 28\u00a0dias anteriores.')
    expect(nota(52.6)).toBe('A faixa é o seu normal: de 54 a 57\u00a0ms, feito dos 28\u00a0dias anteriores.')
  })
  it('vaivém sem rumo é "Ficou estável"', () => {
    expect(L.tendencia(fazerEstado({ n: 90 }), 'vfc', 90).frase).toMatch(/^Ficou estável/)
  })
  it('o período começa no primeiro dia com a medida, e a nota diz isso', () => {
    const e = fazerEstado({ n: 200, mudar: (o, _, __, faltam) => { if (faltam > 39) o.tempPulso = undefined } })
    const t = L.tendencia(e, 'tempPulso', 182)
    expect(t).toMatchObject({ de: 40, dias: 40, desde: ha(39), cortado: true })
    expect(L.notasDe(t, HOJE)[0]).toBe('O desenho começa em 11 nov, o primeiro dia com esta medida.')
  })
  it('o dia em curso fica fora da conta de passos, e a tela avisa', () => {
    const t = L.tendencia(fazerEstado({ n: 60, mudar: soHoje({ passos: 900 }) }), 'passos', 30)
    expect(t.pts[29].v).toBeNull()
    expect(t.menor.v).toBeGreaterThan(900)
    expect(L.notasDe(t, HOJE)).toContain('O dia de hoje ainda não acabou e fica fora da conta.')
  })
  it('dia sem medida fica vazio no desenho, nunca zero', () => {
    const t = L.tendencia(fazerEstado({ n: 60, mudar: (o, _, __, faltam) => { if (faltam === 5) o.vfc = null } }), 'vfc', 30)
    expect(t.pts[24].v).toBeNull()
    expect(t.dias).toBe(29)
  })
  it('um ano vira média de semanas; mais que isso, de trinta dias; o último ponto termina no dia que se olha', () => {
    const e = fazerEstado({ n: 500 })
    const [ano, tudo] = [L.tendencia(e, 'vfc', 365), L.tendencia(e, 'vfc', 0)]
    expect([ano.passo, tudo.passo]).toEqual([7, 30])
    expect(ano.pts).toHaveLength(53)
    expect(ano.pts[52]).toMatchObject({ dia: ha(6), n: 7, abre: HOJE })
    expect(L.lerPonto(ano, ano.pts[52])[1]).toBe('semana de 14 dez 2026, média de 7 dias')
    expect(L.lerPonto(ano, ano.pts[0])[1]).toContain('média de 1 dia')
  })
  it('medida que nunca chegou diz isso; a que parou diz quando foi a última', () => {
    const e = fazerEstado({ n: 120, mudar: (o, _, __, faltam) => { if (faltam < 60) o.spo2 = null } })
    expect(L.tendencia(e, 'potenciaCorrida', 90)).toMatchObject({ estado: 'vazio', frase: 'Esta medida ainda não chegou nenhuma vez.' })
    expect(L.tendencia(e, 'spo2', 30).frase).toBe('Sem medida neste período. A última foi em 21 out.')
  })
  it('a nota do dia não tem faixa de normal: ela já é feita dele', () => {
    const t = L.tendencia(fazerEstado({ n: 90 }), 'nota', 90)
    expect(t.faixa).toBeFalsy()
    expect(L.notasDe(t, HOJE).join(' ')).not.toContain('normal')
    expect(L.eixoDe(t.m)).toMatchObject({ min: 0, max: 100 })
  })
  it('o eixo de pé cabe na margem: horário em horas, milhares em mil, e zero nunca é -0', () => {
    expect(L.eixoDe(M.medidaDe('deitou')).rotulo(-1)).toBe('23:00')
    const passos = L.eixoDe(M.medidaDe('passos'), 14000)
    expect([0, 5000, 10000].map(passos.rotulo)).toEqual(['0', '5 mil', '10 mil'])
    expect(L.eixoDe(M.medidaDe('vfc'), 60).rotulo(-0)).toBe('0')
  })
})

describe('as medidas tiradas de vez em quando', () => {
  const pesos = [{ id: 1, dia: ha(30), kg: 80 }, { id: 2, dia: ha(10), kg: 78.5 }]
  it('são pontos soltos, com a diferença do primeiro ao último', () => {
    const e = fazerEstado({ n: 60, diario: { pesos } })
    const pts = L.soltas(e, 'pesoKg')
    expect(pts).toEqual([{ dia: ha(30), v: 80 }, { dia: ha(10), v: 78.5 }])
    expect(L.fraseDasSoltas(e, M.medidaDe('pesoKg'), pts)).toMatch(/^De 20 nov até 10 dez: .1,5 kg\.$/)
  })
  it('a diferença é a dos números escritos: porcentagem em pontos, e sem diferença é "o mesmo valor"', () => {
    const e = fazerEstado({ n: 60 })
    const dita = (id, a, b) => L.fraseDasSoltas(e, M.medidaDe(id), [{ dia: ha(30), v: a }, { dia: ha(10), v: b }])
    expect(dita('pesoKg', 80.04, 78.46)).toBe('De 20 nov até 10 dez: −1,5 kg.')
    expect(dita('gorduraPct', 21.04, 20.06)).toBe('De 20 nov até 10 dez: −0,9 ponto.')
    expect(dita('pesoKg', 80.04, 79.96)).toBe('De 20 nov até 10 dez: o mesmo valor.')
  })
  it('num dia passado, o que veio depois dele não aparece', () => {
    expect(L.soltas(fazerEstado({ n: 60, dia: ha(15), diario: { pesos } }), 'pesoKg')).toHaveLength(1)
  })
})

describe('todas as medidas têm lugar', () => {
  it('cada medida está num grupo só, e nenhuma fica de fora', () => {
    const e = fazerEstado()
    const vistas = L.porGrupo(e).flatMap(g => L.dasDoGrupo(g.grupo).map(m => m.id))
    expect([...vistas].sort()).toEqual(M.MEDIDAS.map(m => m.id).sort())
    for (const g of L.porGrupo(e)) expect(g.com.length + g.sem.length).toBe(L.dasDoGrupo(g.grupo).length)
  })
  it('as que faltavam na proposta podem ser abertas uma a uma, em qualquer período', () => {
    const faltavam = ['nota', 'energiaBasal', 'estabilidade', 'caminhada6min', 'escadaSubindo', 'escadaDescendo', 'velocidadeCorrida', 'potenciaCorrida', 'passadaCorrida', 'contatoSolo', 'oscilacaoVertical', 'gorduraPct', 'massaMagraKg']
    const ids = new Set(M.MEDIDAS.map(m => m.id))
    const e = fazerEstado()
    expect(ids.size).toBeGreaterThanOrEqual(45)
    for (const m of M.MEDIDAS.filter(x => !x.avulsa)) for (const p of L.PERIODOS) expect(typeof L.tendencia(e, m.id, p.id).frase, m.id).toBe('string')
    expect(faltavam.filter(id => !ids.has(id))).toEqual([])
  })
  it('trocar de grupo abre a primeira medida que tem dado', () => {
    const e = fazerEstado({ mudar: (o) => { o.vfc = undefined } })
    expect(L.primeiraDoGrupo(e, 'Coração')).toBe('fcRepouso')
  })
})
