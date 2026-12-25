// CORAÇÃO: "Meu coração está descansado?". Dados inventados; o que se cobra é o que já quebrou uma vez.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { faixaDe, faixaEscrita, numero, somarDias } from '../src/interface/leituras/base.js'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

let tela = null            // o estado que `useLoja` entrega às seções
vi.mock('../src/interface/loja.js', async original => { const l = await original(); return { ...l, useLoja: () => tela || l.estado() } })

let C, R, G, M, AREA
beforeAll(async () => {
  fingirNavegador(vi)
  C = await import('../src/interface/areas/coracao/leituras.js')
  R = await import('../src/interface/areas/coracao/respostas.js')
  G = await import('../src/interface/areas/coracao/graficos.jsx')
  M = await import('../src/interface/leituras/medidas.js')
  AREA = (await import('../src/interface/areas/coracao/index.jsx')).default
}, 30000)

const HOJE = '2026-12-20'
const TELA = { estreita: false, mini: false }
const ultimoDia = campos => fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) Object.assign(o, campos) } })
const evento = (secao, dia, hora = '12:10', resumo = '') => ({ secao, inicio: `${dia} ${hora}:00 -0300`, resumo })

describe('Meu coração está descansado?', () => {
  it('conta quantas das duas medidas saíram do normal para o lado ruim', () => {
    expect(R.coracao(ultimoDia({ vfc: 56, fcRepouso: 54 }))).toMatchObject({ r: 'Sim', tom: 'bom' })
    expect(R.coracao(ultimoDia({ vfc: 25, fcRepouso: 54 }))).toMatchObject({ r: 'Em parte', tom: 'normal' })
    expect(R.coracao(ultimoDia({ vfc: 25, fcRepouso: 70 }))).toMatchObject({ r: 'Não', tom: 'ruim' })
  })
  it('HRV alta e FC baixa também são "Sim", e a frase diz os dois lados', () => {
    const x = R.coracao(ultimoDia({ vfc: 80, fcRepouso: 47 }))
    expect(x.r).toBe('Sim')
    expect(x.por).toBe('HRV acima do seu normal e FC em repouso abaixo do seu normal.')
  })
  it('só uma das duas medida: a resposta fica tímida e diz qual não chegou', () => {
    expect(R.coracao(ultimoDia({ vfc: null, fcRepouso: 54 }))).toMatchObject({ r: 'Parece que sim', tom: 'normal' })
    const x = R.coracao(ultimoDia({ vfc: null, fcRepouso: 70 }))
    expect(x).toMatchObject({ r: 'Parece que não', tom: 'ruim' })
    expect(x.por).toContain('A HRV de hoje ainda não chegou.')
    expect(R.coracao({ ...ultimoDia({ vfc: null, fcRepouso: 70 }), hoje: '2026-12-21', real: '2026-12-21' }).por).toContain('A HRV deste dia não chegou.')
    expect(x.fatos.length).toBe(1)
  })
  it('sem normal formado nunca é "Sim"', () => {
    const x = R.coracao(fazerEstado({ n: 4 }))
    expect(x).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(x.por).toContain('Com mais 4 dias')
  })
  it('sem nenhuma medida, e no dia passado a pergunta muda de tempo', () => {
    expect(R.coracao(ultimoDia({ vfc: null, fcRepouso: null }))).toMatchObject({ r: 'Ainda não sei', p: 'Meu coração está descansado?', fatos: [] })
    const e = fazerEstado({ dia: '2026-12-10', mudar: (o, d) => { if (d === '2026-12-10') Object.assign(o, { vfc: null, fcRepouso: null }) } })
    expect(R.coracao(e)).toMatchObject({ p: 'Meu coração estava descansado?', por: 'O relógio não mediu HRV nem FC em repouso neste dia.' })
  })
  it('quem nunca teve relógio não ouve que a medida de hoje "ainda não chegou": as outras respostas dizem que ela vem dele', () => {
    const semRelogio = fazerEstado({ mudar: o => { delete o.vfc; delete o.fcRepouso } })
    for (const dia of [HOJE, '2026-12-10']) {
      const x = R.coracao({ ...semRelogio, dia })
      expect(x).toMatchObject({ r: 'Ainda não sei', tom: 'sem', por: 'Esta resposta vem da HRV e da FC em repouso, que o relógio mede, e nenhuma das duas chegou ainda.' })
    }
    // basta uma ter chegado um dia para a de hoje estar só atrasada
    const parou = fazerEstado({ mudar: (o, _, __, faltam) => { delete o.vfc; if (faltam < 20) delete o.fcRepouso } })
    expect(R.coracao(parou).por).toBe('A HRV e a FC em repouso de hoje ainda não chegaram.')
  })
})

describe('HRV e FC em repouso', () => {
  it('a média de 7 dias pede 3 medidas', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (faltam < 6) o.vfc = null } })
    expect(C.hrv(e).frase).toBe('Poucas medidas nos últimos 7 dias para uma média.')
    expect(C.hrv({ ...e, dia: '2026-12-19' }).frase).toBe('Poucas medidas nos 7 dias até este para uma média.')
    expect(C.hrv({ ...e, dia: '2026-12-18' }).frase).toMatch(/^A média dos 7 dias até este é 5\d ms/)
  })
  it('compara com o normal e com a semana anterior, e o maior e o menor levam a data', () => {
    const h = C.hrv(fazerEstado({ mudar: (o, _, __, faltam) => { o.vfc = faltam < 7 ? 60 : 50; if (faltam === 20) o.vfc = 71 } }))
    expect(h.frase).toBe('A média dos últimos 7 dias é 60 ms, 20% acima do seu normal e 20% acima da semana anterior.')
    expect(h.extremos[0][1]).toBe('maior 71, 30 nov')
  })
  it('a média que cabe na faixa escrita embaixo do desenho está "no seu normal", e fora dela nunca está', () => {
    const e = fazerEstado({ n: 170 })
    let [dentro, fora] = [0, 0]
    for (let k = 0; k < 120; k += 1) {
      const h = C.hrv({ ...e, dia: somarDias(HOJE, -k) })
      const media = Number(/ é (\d+) ms/.exec(h.frase)[1])
      const [lo, hi] = faixaEscrita(h.x).map(v => Number(numero(v)))
      const cabe = media >= lo && media <= hi
      expect(/no seu normal/.test(h.frase), `${h.frase} ${lo} a ${hi}`).toBe(cabe)
      if (cabe) dentro += 1
      else fora += 1
    }
    expect(dentro).toBeGreaterThan(50)
    // 52 contra 55 é mais de 5%, e ainda assim cabe em 51 a 59
    const perto = fazerEstado({ mudar: (o, _, i, faltam) => { o.vfc = faltam < 7 ? 52 : 55 + [-6, 0, 6][i % 3] } })
    expect(C.hrv(perto).frase).toMatch(/é 52 ms, no seu normal e /)
    const longe = fazerEstado({ mudar: (o, _, i, faltam) => { o.vfc = faltam < 7 ? 44 : 55 + [-3, 0, 3][i % 3] } })
    expect(C.hrv(longe).frase).toMatch(/é 44 ms, 20% abaixo do seu normal e /)
  })
  it('a legenda não põe dentro do normal o dia que o app diz estar fora, e a frase da média lê a mesma faixa', () => {
    // 52,6 ms se escreve 53, e o normal começa em 52,75: a legenda passa a dizer "54 a 57"
    const e = fazerEstado({ mudar: (o, _, i, faltam) => { o.vfc = faltam ? 55 + [-2, 0, 2][i % 3] : 52.6 } })
    const h = C.hrv(e)
    expect([h.x.lado, numero(h.x.valor), faixaDe(h.x.base).map(v => numero(v))]).toEqual(['abaixo', '53', ['53', '57']])
    expect(faixaEscrita(h.x).map(v => numero(v))).toEqual(['54', '57'])
    tela = e
    const secoes = AREA.partes.coracao(e, TELA).map(p => textoDe(renderToString(p.corpo).replace(/<!-- -->/g, ''))).join(' ')
    tela = null
    expect(secoes).toContain('o seu normal, 54 a 57 ms')
    const semana = C.hrv(fazerEstado({ mudar: (o, _, i, faltam) => { o.vfc = faltam < 7 ? 52.6 : 55 + [-2, 0, 2][i % 3] } }))
    expect(faixaEscrita(semana.x).map(v => numero(v))).toEqual(['54', '57'])
    expect(semana.frase).toMatch(/é 53 ms, 4% abaixo do seu normal e /)
  })
  it('a frase da FC em repouso não emenda "6 bpm acima" com "mais baixa": a dica é geral', () => {
    for (const fc of [54, 56, 48]) {
      const { frase } = C.repouso(ultimoDia({ fcRepouso: fc }))
      if (!/Subir assim/.test(frase)) expect(frase).toMatch(/\. Quando fica mais baixa que o costume, ela acompanha boa recuperação\.$/)
    }
  })
  it('num dia entre a última medida e hoje fala do passado, mesmo depois de o relógio virar', () => {
    const e = { ...fazerEstado(), hoje: '2026-12-17' }
    expect(C.hrv({ ...e, dia: '2026-12-17' }).frase).toContain('últimos 7 dias')
    expect(C.hrv({ ...e, dia: '2026-12-18' }).frase).toContain('7 dias até este')
    expect(C.hrv({ ...e, dia: HOJE }).frase).toContain('últimos 7 dias')
  })
  it('quem começou agora vê duas semanas, e sem nenhuma medida a tela diz isso', () => {
    expect(C.hrv(fazerEstado({ n: 4 })).pts.length).toBe(14)
    expect(C.hrv(fazerEstado({ n: 400 })).pts.length).toBe(90)
    const nada = fazerEstado({ mudar: o => { o.vfc = null; o.fcRepouso = null } })
    expect(C.hrv(nada).vazio).toBe('Sem HRV nos últimos 90 dias.')
    expect(C.repouso(nada).vazio).toBe('Sem FC em repouso nos últimos 60 dias.')
    expect(C.hrv({ ...nada, dia: '2026-12-10' }).vazio).toBe('Sem HRV nos 90 dias até este.')
  })
  it('dia de antes da primeira medida diz de quando ela é, sem data fixa no código', () => {
    const e = fazerEstado({ dia: '2026-10-30', mudar: (o, d) => { if (d < '2026-11-15') o.vfc = null } })
    expect(C.hrv(e).vazio).toContain('a primeira medida que chegou é de 15 nov.')
  })
  it('diferença que some no arredondamento não vira "0 bpm acima"', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { o.fcRepouso = faltam ? 54 : 54.3 } })
    expect(C.repouso(e).frase).toMatch(/^Igual ao seu normal\./)
    expect(C.repouso(ultimoDia({ fcRepouso: 70 })).frase).toMatch(/^\d+ bpm acima do seu normal\. Subir assim/)
  })
  it('a diferença dita é a dos números escritos: 95 contra 96 é 1, mesmo que por dentro seja 1,6', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { o.spo2 = faltam ? 96.4 : 94.8; o.fcRepouso = faltam ? 52.6 : 51.4 } })
    expect(C.contraONormal(M.medida(e, 'spo2'))).toBe('1 abaixo do seu normal (96)')
    expect(C.repouso(e).frase).toMatch(/^2 bpm abaixo do seu normal\. /)
    expect(R.coracao(e).fatos[1]).toEqual(['FC em repouso', '51 bpm, normal 53'])
  })
})

describe('dormindo', () => {
  it('cada medida diz o normal com número, dentro, fora ou sem valor', () => {
    const e = ultimoDia({ spo2: 96, respiracao: 17, tempPulso: null })
    expect(C.contraONormal(M.medida(e, 'spo2'))).toMatch(/^no seu normal \(9\d\)$/)
    expect(C.contraONormal(M.medida(e, 'respiracao'))).toMatch(/^2,\d acima do seu normal \(14,\d\)$/)
    expect(C.contraONormal(M.medida(e, 'tempPulso'))).toMatch(/^sem medida neste dia, normal 35,\d\d$/)
    expect(C.contraONormal(M.medida(e, 'tempPulso'), true)).toMatch(/^ainda não chegou, normal 35,\d\d$/)
    expect(C.contraONormal(M.medida(e, 'disturbiosResp'))).toBe('sem medida')
    expect(C.contraONormal(M.medida(fazerEstado({ n: 4 }), 'spo2'))).toBe('faltam 4 dias para o seu normal')
  })
  it('os distúrbios respiratórios aparecem quando o relógio manda', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { o.disturbiosResp = faltam ? 2 : 9 } })
    expect(M.medida(e, 'disturbiosResp')).toMatchObject({ lado: 'acima', tom: 'ruim' })
    expect(C.contraONormal(M.medida(e, 'disturbiosResp'))).toBe('7,0 acima do seu normal (2,0)')
  })
})

describe('hora a hora', () => {
  /** Troca as horas de um dia (ou de todos) sem mexer no resto. */
  const comHoras = (e, horas) => ({ ...e, dados: { ...e.dados, horas } })
  const dia = fc => Array.from({ length: 24 }, (_, h) => ({ fc: fc(h) }))
  it('com 7 dias antes há normal por hora; com menos, a tela não diz que foi no costume', () => {
    expect(C.horaAHora(fazerEstado()).temNormal).toBe(true)
    const novo = C.horaAHora(fazerEstado({ n: 5 }))
    expect(novo.temNormal).toBe(false)
    expect(novo.frase).toContain('Ainda não há 7 dias anteriores')
    expect(novo.frase).not.toContain('costume')
  })
  it('diz a hora que mais passou do costume, com números inteiros', () => {
    const e = fazerEstado()
    const x = C.horaAHora(comHoras(e, { ...e.dados.horas, [HOJE]: dia(h => (h === 15 ? [78.2, 96.4, 131.5] : [50 + h, 58 + h, 70 + h])) }))
    expect(x.frase).toBe('Das 15h às 16h o coração andou 23 bpm acima do costume do horário, com média de 96. O pico foi 132 bpm, às 15h.')
  })
  it('a primeira hora da madrugada é "da 01h às 02h" e "à 01h"', () => {
    const e = fazerEstado()
    const x = C.horaAHora(comHoras(e, { ...e.dados.horas, [HOJE]: dia(h => (h === 1 ? [78, 96, 131] : [50, 58, 70])) }))
    expect(x.frase).toMatch(/^Da 01h às 02h o coração andou \d+ bpm acima/)
    expect(x.frase).toMatch(/O pico foi 131 bpm, à 01h\.$/)
  })
  it('hoje ainda não acabou: não diz "o dia todo"', () => {
    expect(C.horaAHora(fazerEstado()).frase).toContain('até agora')
    expect(C.horaAHora(fazerEstado({ dia: '2026-12-10' })).frase).toContain('o dia todo')
  })
  it('dia sem batimentos: antes do relógio diz desde quando, depois diz que não registrou', () => {
    const e = fazerEstado()
    const so = Object.fromEntries(Object.entries(e.dados.horas).filter(([d]) => d >= '2026-12-01' && d !== '2026-12-10'))
    expect(C.horaAHora({ ...comHoras(e, so), dia: '2026-11-20' }).vazio).toContain('começam em 1 dez')
    expect(C.horaAHora({ ...comHoras(e, so), dia: '2026-12-10' }).vazio).toBe('O relógio não registrou batimentos por hora neste dia.')
    // quem nunca teve relógio não ouve que os de hoje "ainda não chegaram"
    expect(C.horaAHora(comHoras(e, undefined)).vazio).toBe('Os batimentos por hora vêm do relógio, e nenhum chegou ainda.')
    expect(C.horaAHora(comHoras(e, { ...so, [HOJE]: [] })).vazio).toBe('Os batimentos por hora de hoje ainda não chegaram.')
  })
  it('a sombra do sono vai de 0h até acordar, e o sono de tarde fica no lugar dele', () => {
    expect(C.horaAHora(fazerEstado()).sono).toMatchObject({ de: 0, nome: 'dormindo' })
    const tarde = fazerEstado({ sono: (_, __, faltam) => (faltam ? {} : { deitou: 17 * 60, horas: 6 }) })
    expect(C.horaAHora(tarde).sono).toMatchObject({ de: 17 })
    expect(Math.round(C.horaAHora(tarde).sono.ate)).toBe(23)
    const cama = fazerEstado({ sono: (_, __, faltam) => (faltam ? {} : { deitou: -40, horas: 7.5, soNaCama: true }) })
    expect(C.horaAHora(cama).sono.nome).toBe('na cama')
  })
})

describe('os avisos do relógio', () => {
  it('só entram as seções conhecidas: sintoma, remédio, ciclo e meta de sono nunca aparecem', () => {
    const intimas = ['sleep_duration_goal', 'handwashing_event', 'symptoms', 'medications', 'cycle_tracking', 'state_of_mind'].map(s => evento(s, '2026-12-05', '10:00', 'segredo'))
    const a = C.avisos(fazerEstado({ eventos: [...intimas, evento('high_heart_rate_event', '2026-12-03')] }))
    expect(a.lista.length).toBe(1)
    expect(JSON.stringify(a)).not.toMatch(/segredo|handwashing|goal|symptoms/)
    expect(C.avisos(fazerEstado({ eventos: intimas }))).toMatchObject({ vazio: true })
  })
  it('FC alta, FC baixa e ritmo irregular têm nome em português e contam como aviso de coração', () => {
    const a = C.avisos(fazerEstado({ eventos: [evento('low_heart_rate_event', '2026-12-01'), evento('irregular_heart_rhythm_event', '2026-12-02'), evento('high_heart_rate_event', '2026-12-03')] }))
    expect(a.lista.map(x => x.nome)).toEqual(['Alerta de FC alta', 'Ritmo irregular', 'Alerta de FC baixa'])
    expect(a.frase).toContain('3 dias com aviso de coração')
    expect(a.frase).toContain('O último foi em 3 dez, há 17 dias: alerta de FC alta.')
  })
  it('o valor que veio com o aviso aparece em português', () => {
    const alerta = tipo => C.avisos(fazerEstado({ eventos: [evento('heartRateNotifications', '2026-12-03', '15:20', `heartNotification: ${tipo}_heart_rate_notification · threshold: ${tipo === 'low' ? 40 : 120}`)] })).lista[0].diz
    expect(alerta('high')).toContain('acima do limite de 120 bpm')
    expect(alerta('low')).toContain('abaixo do limite de 40 bpm')
    const ecg = C.avisos(fazerEstado({ eventos: [evento('ecg', '2026-12-03', '09:15', 'classification: Sinus Rhythm · averageHeartRate: 64')] })).lista[0]
    expect(ecg.diz).toBe('classificação do relógio: ritmo sinusal, média de 64 bpm')
  })
  it('avisos iguais no mesmo dia são um só, com a contagem e o intervalo', () => {
    const a = C.avisos(fazerEstado({ eventos: ['12:10', '15:40', '13:00'].map(h => evento('high_heart_rate_event', '2026-12-03', h)) }))
    expect(a.lista).toHaveLength(1)
    expect(a.lista[0]).toMatchObject({ n: 3, quando: '12:10 a 15:40' })
  })
  it('evento sem data não derruba a tela, e ECG sozinho não é aviso de coração', () => {
    const e = fazerEstado({ eventos: [{ secao: 'high_heart_rate_event', inicio: null, resumo: null }, evento('ecg', '2026-12-03')] })
    expect(C.avisos(e).frase).toBe('Nenhum aviso de coração no último mês.')
    expect(AREA.partes.coracao(e, TELA).length).toBe(5)
  })
  it('olhando um dia passado, a linha vai até hoje', () => {
    const a = C.avisos(fazerEstado({ dia: '2026-11-01', eventos: [evento('ecg', '2026-10-25'), evento('high_heart_rate_event', '2026-12-10')] }))
    expect(a).toMatchObject({ de: '2026-10-01', ate: HOJE })
    expect(a.lista.length).toBe(2)
  })
  it('a lista aberta e o filtro moram na loja: montar a tela de novo, ao girar o iPad, não a fecha', () => {
    const eventos = Array.from({ length: 30 }, (_, k) => evento(k % 2 ? 'ecg' : 'audio_exposure_event', somarDias(HOJE, -k)))
    const linhas = coracao => {
      tela = fazerEstado({ eventos, sub: { coracao } })
      const { corpo } = AREA.partes.coracao(tela, TELA).find(x => x.id === 'eventos')
      const html = renderToString(corpo)
      tela = null
      return (html.slice(html.indexOf('<ul class="z-lista"')).match(/<li/g) || []).length
    }
    expect([linhas(undefined), linhas({ quantos: 45 }), linhas({ quantos: 45, filtro: 'ecg' }), linhas({ quantos: 45, filtro: 'saiu' })]).toEqual([5, 30, 15, 30])
  })
  it('o eixo dos meses não encavala e diz o ano quando ele muda', () => {
    const eixo = (de, ate, W) => { const a = Date.parse(de); const b = Date.parse(ate); const X = d => ((Date.parse(d) - a) / (b - a)) * W; return [G.mesesDoEixo(de, ate, X), X] }
    for (const W of [260, 400, 960]) {
      const [m, X] = eixo('2025-11-01', HOJE, W)
      expect(m[0].texto).toBe('nov 2025')
      expect(m[1].texto).toMatch(/ 2026$/)
      for (let i = 1; i < m.length; i += 1) expect(X(m[i].m) - X(m[i - 1].m)).toBeGreaterThan(85)
    }
    expect(eixo('2026-07-01', HOJE, 900)[0].map(x => x.texto)).toEqual(['jul', 'ago', 'set', 'out', 'nov', 'dez'])
  })
})

describe('o eixo dos números', () => {
  it('com poucos dias, cada linha da grade tem um número diferente e inteiro', () => {
    const pts = [52.1, 52.4, 52.9, 52.3].map((v, k) => ({ dia: `2026-12-${17 + k}`, v }))
    for (const extremos of [[], [[2, 'maior 53'], [0, 'menor 52']]]) {
      const html = renderToString(React.createElement(G.SerieDiaria, { pts, extremos, altura: 200, un: 'ms', nome: 'HRV', real: HOJE, abrir() {} }))
      const eixo = [...html.matchAll(/text-anchor="end" class="g-t">([^<]+)</g)].map(x => x[1]).filter(t => /^\d+$/.test(t))
      expect(eixo.length).toBeGreaterThan(2)
      expect(new Set(eixo).size).toBe(eixo.length)
    }
  })
})

describe('o dia de hoje antes da noite', () => {
  it('os passos já chegaram, a HRV e a FC em repouso não: a tela diz "de hoje" e "ainda", nunca "neste dia"', () => {
    const e = { ...ultimoDia({ vfc: undefined, fcRepouso: undefined, spo2: undefined }), hoje: '2026-12-19' }
    const x = R.coracao(e)
    expect(x).toMatchObject({ p: 'Meu coração está descansado?', r: 'Ainda não sei', por: 'A HRV e a FC em repouso de hoje ainda não chegaram.', fatos: [] })
    expect(C.repouso(e).frase).toMatch(/^A de hoje ainda não chegou\. O seu normal é 5\d bpm\.$/)
    expect(C.hrv(e).frase).toMatch(/^A média dos últimos 7 dias é 5\d ms/)
    expect(C.horaAHora({ ...e, dados: { ...e.dados, horas: { '2026-12-01': e.dados.horas['2026-12-01'] } } }).vazio).toBe('Os batimentos por hora de hoje ainda não chegaram.')
    const frases = AREA.partes.coracao(e, TELA).map(p => p.frase).filter(Boolean).join(' ')
    expect(frases + x.por).not.toMatch(/neste dia|deste dia|até este|NaN|undefined/)
  })
})

describe('contas nos extremos', () => {
  it('sem nenhum dia a pergunta responde "Ainda não sei" e as seções montam', () => {
    const e = fazerEstado({ n: 0 })
    expect(AREA.respostas.coracao(e)).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(() => AREA.partes.coracao(e, TELA)).not.toThrow()
  })
  it('nenhuma frase tem travessão nem número quebrado', () => {
    for (const e of [fazerEstado(), fazerEstado({ n: 5 }), fazerEstado({ n: 400 }), ultimoDia({ vfc: 25.37, fcRepouso: 70.8 })]) {
      const x = R.coracao(e)
      const frases = AREA.partes.coracao(e, TELA).map(p => p.frase).filter(Boolean)
      for (const t of [x.r, x.por, ...x.fatos.flat(), ...frases]) expect(t).not.toMatch(/—|NaN|undefined|null|\d\.\d/)
    }
  })
})
