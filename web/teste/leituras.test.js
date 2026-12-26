// AS LEITURAS QUE TODA PERGUNTA USA: a medida contra o seu normal, a nota em linhas, a noite do dia, os avisos do relógio.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

let M, P, N, E, B, G, I, central, janelas, e0
vi.mock('../src/interface/loja.js', async original => ({ ...(await original()), useLoja: () => e0 }))
beforeAll(async () => {
  fingirNavegador(vi)
  M = await import('../src/interface/leituras/medidas.js')
  P = await import('../src/interface/leituras/prontidao.js')
  N = await import('../src/interface/leituras/noite.js')
  E = await import('../src/interface/leituras/eventos.js')
  B = await import('../src/interface/leituras/base.js')
  G = await import('../src/interface/guia.js')
  I = await import('../src/interface/leituras/idade.js')
  central = await import('../src/interface/areas/central/respostas.js')
  janelas = (await import('../src/interface/areas/central/janelas.jsx')).default
}, 30000)

describe('uma medida do dia', () => {
  it('muito acima do seu normal é bom na HRV e ruim na FC em repouso', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) { o.vfc = 90; o.fcRepouso = 75 } } })
    expect(M.medida(e, 'vfc')).toMatchObject({ lado: 'acima', tom: 'bom' })
    expect(M.medida(e, 'fcRepouso')).toMatchObject({ lado: 'acima', tom: 'ruim' })
  })
  it('sem sete dias antes não há normal: diz quantos faltam e nunca é bom nem ruim', () => {
    const e = fazerEstado({ n: 4 })
    const x = M.medida(e, 'vfc')
    expect(x).toMatchObject({ lado: 'sem', tom: 'normal', base: null, faltam: 4 })
    expect(x.leitura).toBe('faltam 4 dias para o seu normal')
  })
  it('sem medida não vira zero', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) o.vfc = null } })
    expect(M.medida(e, 'vfc')).toMatchObject({ valor: null, tom: 'sem', leitura: 'sem medida' })
    expect(M.formatar(M.medidaDe('vfc'), null)).toBe('—')
  })
  it('passos baixos de um dia que ainda não acabou não são ruins; no dia passado, são', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (faltam < 2) o.passos = 900 } })
    expect(M.medida(e, 'passos')).toMatchObject({ lado: 'parcial', tom: 'normal', leitura: 'o dia ainda não acabou' })
    expect(M.medida(e, 'passos', '2026-12-19')).toMatchObject({ lado: 'abaixo', tom: 'ruim' })
  })
  it('toda medida que o servidor manda tem nome, grupo e um formato que aceita o próprio valor', () => {
    const e = fazerEstado()
    for (const m of M.MEDIDAS) {
      expect(m.nome.length, m.id).toBeGreaterThan(2)
      expect(() => M.medida(e, m.id), m.id).not.toThrow()
    }
  })
})

describe('uma medida com uma leitura só', () => {
  const DA_NOTA = { vfc: 'vfc', fcRepouso: 'fcRepouso', sono: 'dormidoH', reparador: 'reparadorH', respiracao: 'respiracao', tempPulso: 'tempPulso' }
  it('em 120 dias, a capa e a conta da nota dizem o mesmo, no texto e na cor', () => {
    const e = fazerEstado({ n: 160, sono: i => ({ deitou: -45, horas: 6.9 + 1.4 * Math.sin(Number(i.slice(8)) * 1.7) }) })
    let fora = 0
    for (let k = 0; k < 120; k += 1) {
      const dia = B.somarDias('2026-12-20', -k)
      for (const c of P.prontidao(e, dia).dentro) {
        if (!DA_NOTA[c.id]) continue
        const x = M.medida(e, DA_NOTA[c.id], dia)
        const onde = `${c.id} ${dia}: ${c.leitura} | ${x.leitura}`
        expect(x.leitura === 'no seu normal', onde).toBe(c.leitura === 'no seu normal')
        if (x.tom === 'bom') expect(c.pontos, onde).toBeGreaterThanOrEqual(0)
        if (x.tom === 'ruim') expect(c.pontos, onde).toBeLessThanOrEqual(0)
        if (x.lado !== 'dentro') fora += 1
        // e a faixa desenhada é a mesma que decide: fora dela só quem se diz fora
        const [de, ate] = B.faixaDe(x.base)
        expect(x.valor < de - 1e-9 || x.valor > ate + 1e-9, onde).toBe(x.lado !== 'dentro')
      }
    }
    expect(fora).toBeGreaterThan(100)
  })
  it('noite de menos de 6 horas diz isso na capa, como a conta diz, mesmo para quem sempre dorme pouco', () => {
    const e = horas => fazerEstado({ sono: (_, __, faltam) => ({ deitou: 0, horas: faltam ? 5.5 : horas }) })
    expect(M.medida(e(5.5), 'dormidoH')).toMatchObject({ lado: 'dentro', tom: 'ruim', leitura: 'menos de 6 horas, no seu normal' })
    expect(M.medida(e(4), 'dormidoH')).toMatchObject({ lado: 'abaixo', tom: 'ruim', leitura: 'menos de 6 horas, abaixo do seu normal' })
    expect(M.medida(e(7.5), 'dormidoH')).toMatchObject({ lado: 'acima', tom: 'bom', leitura: 'acima do seu normal' })
  })
  it('respiração e temperatura fora do normal não são boas para lado nenhum: a nota tira pontos dos dois', () => {
    const e = v => fazerEstado({ mudar: (o, _, __, faltam) => { o.respiracao = faltam ? 14.6 : v } })
    expect(M.medida(e(16), 'respiracao')).toMatchObject({ lado: 'acima', tom: 'ruim' })
    expect(M.medida(e(13.2), 'respiracao')).toMatchObject({ lado: 'abaixo', tom: 'ruim' })
  })
  it('onde a nota já tira pontos, a conta não escreve "no seu normal" nem "dia comum"', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { o.respiracao = faltam ? 14.6 : 15.1; o.energiaAtiva = faltam === 1 ? 555 : 500 } })
    const linha = id => P.prontidao(e).linhas.find(l => l.id === id)
    expect(linha('respiracao')).toMatchObject({ leitura: 'um pouco acima do seu normal', pontosTxt: '−1,0' })
    expect(linha('carga').leitura).toBe('ontem foi um pouco mais puxado que o costume')
    expect(linha('carga').pontos).toBeLessThan(0)
  })
  it('a diferença é a dos números escritos, e número e unidade não se separam', () => {
    expect([B.difEscrita(94.8, 96.4), B.difEscrita(54.3, 54), B.difEscrita(35.514, 35.676, 2)]).toEqual([-1, 0, -0.17])
    expect(B.colado('+4 bpm, −2 pontos e 2 h antes de 14 dias')).toBe('+4\u00a0bpm, −2\u00a0pontos e 2\u00a0h antes de 14\u00a0dias')
    expect(B.colado('em 1 mês e nos últimos 14 meses')).toBe('em 1\u00a0mês e nos últimos 14\u00a0meses')
  })
})

describe('a faixa do seu normal, por escrito', () => {
  const lido = t => Number(t.replace(/%$/, '').replace(/\./g, '').replace(',', '.'))
  it('o limite anda um passo quando o número de fora se escreve igual a ele, nas casas da medida', () => {
    const x = (id, valor, lado, mediana, desvio) => { const m = M.medidaDe(id); return B.faixaEscrita({ m, valor, lado, base: { mediana, desvio } }).map(v => M.formatar(m, v)) }
    expect(x('vfc', 51.9, 'abaixo', 55.2, 3)).toEqual(['53', '58'])
    expect(x('vfc', 58.4, 'acima', 55.2, 3)).toEqual(['52', '57'])
    expect(x('tempPulso', 35.804, 'acima', 35.6, 0.2)).toEqual(['35,40', '35,79'])
    expect(x('eficiencia', 0.896, 'abaixo', 0.92, 0.021)).toEqual(['91%', '94%'])
    expect(x('dormidoH', 6.995, 'abaixo', 7.5, 0.5)).toEqual(['7h01', '8h00'])
    // dentro dela, ou longe o bastante para se ver, fica como é
    expect(x('vfc', 52.3, 'dentro', 55.2, 3)).toEqual(['52', '58'])
    expect(x('vfc', 45, 'abaixo', 55.2, 3)).toEqual(['52', '58'])
    // e não passa do próprio normal: "de 97 a 97%" com o normal em 96 não seria faixa
    expect(x('spo2', 95.5, 'abaixo', 96.4, 0.8)).toEqual(['96', '97'])
    expect(x('spo2', 97.4, 'acima', 96.6, 0.7)).toEqual(['96', '97'])
  })
  it('em 200 dias, quem está fora do normal nunca se escreve dentro da faixa, nem quem está dentro, fora', () => {
    const e = fazerEstado({ n: 240 })
    let [fora, andou] = [0, 0]
    for (let k = 0; k < 200; k += 1) {
      for (const m of M.MEDIDAS.filter(z => !z.avulsa && !z.horario && z.fmt !== B.duracaoH)) {
        const x = M.medida(e, m.id, B.somarDias('2026-12-20', -k))
        if (!x.base || !['dentro', 'acima', 'abaixo'].includes(x.lado)) continue
        const [v, de, ate] = [x.valor, ...B.faixaEscrita(x)].map(q => lido(M.formatar(m, q)))
        expect(v >= de && v <= ate, `${m.id} ${k}: ${v} em ${de} a ${ate}`).toBe(x.lado === 'dentro')
        if (x.lado === 'dentro') continue
        fora += 1
        if (M.formatar(m, B.faixaDe(x.base)[x.lado === 'acima' ? 1 : 0]) === M.formatar(m, x.valor)) andou += 1
      }
    }
    expect(fora).toBeGreaterThan(400)
    expect(andou).toBeGreaterThan(20)
  })
})

describe('a diferença contra o normal', () => {
  /** `antes` em todos os dias menos o último, que tem `hoje`. */
  const com = (campo, antes, hoje) => fazerEstado({ mudar: (o, _, __, faltam) => { o[campo] = faltam ? antes : hoje } })
  const dita = (campo, antes, hoje) => { const x = M.medida(com(campo, antes, hoje), campo); return [x.quanto, M.comUnidade(x.m, x.valor), x.normalTxt] }
  it('é a conta dos dois números que a tela escreve, e porcentagem se diz em pontos', () => {
    expect(dita('fcMed', 64.6, 72.4)).toEqual(['+7 bpm', '72 bpm', '65'])
    expect(dita('passadaCm', 70.6, 73.4)).toEqual(['+2 cm', '73 cm', '71'])
    expect(dita('spo2', 96.4, 94.8)).toEqual(['−1 ponto', '95%', '96'])
    expect(dita('apoioDuplo', 26, 28.5)).toEqual(['+2,5 pontos', '28,5%', '26,0'])
  })
  it('fora do normal por menos do que se escreve é "um pouco", nunca "+0", e a leitura diz o mesmo', () => {
    const x = M.medida(com('spo2', 96.4, 95.6), 'spo2')
    expect(x).toMatchObject({ lado: 'abaixo', dif: 0, quanto: 'um pouco abaixo', leitura: 'um pouco abaixo do seu normal' })
    expect(dita('fcMed', 65, 65.2)[0]).toBe('igual ao seu normal')
  })
  it('horas se subtraem pelos minutos escritos, e a eficiência, em pontos', () => {
    const e = fazerEstado()
    const [ontem, hoje] = ['2026-12-19', '2026-12-20'].map(d => e.noites[d])
    const noites = Object.fromEntries(Object.keys(e.noites).map(d => [d, d === '2026-12-20' ? { ...hoje, dormidoH: 8 + 1.6 / 60, eficiencia: 0.894 } : { ...ontem, dia: d, dormidoH: 7 + 2.4 / 60, eficiencia: 0.916 }]))
    expect(M.medida({ ...e, noites }, 'dormidoH')).toMatchObject({ quanto: '+1h00', normalTxt: '7h02' })
    expect(M.medida({ ...e, noites }, 'eficiencia')).toMatchObject({ dif: -3, quanto: '−3 pontos', normalTxt: '92%' })
  })
  it('a partir de uma hora o horário se diz em horas, e o nome cabe no meio de uma frase', () => {
    const e = deitou => fazerEstado({ sono: (_, __, faltam) => ({ deitou: faltam ? -45 : deitou, horas: 7.4 }) })
    expect(M.medida(e(-45 + 87), 'deitou')).toMatchObject({ quanto: '1h27 mais tarde', leitura: '1h27 mais tarde' })
    expect(M.medida(e(-45 - 50), 'deitou').quanto).toBe('50 min mais cedo')
    expect(['deitou', 'acordou'].map(id => M.medidaDe(id).nome)).toEqual(['Hora de dormir', 'Hora de acordar'])
  })
  it('em 60 dias, toda medida bate com o valor e o normal que ela mesma escreve', () => {
    const e = fazerEstado({ n: 100 })
    const lido = t => (/h\d\d$/.test(t) ? t.split('h').reduce((h, m) => Number(h) * 60 + Number(m)) : / min$/.test(t) ? parseInt(t, 10) : Number(t.replace(/%$/, '').replace(/\./g, '').replace(',', '.')))
    let vistas = 0
    for (let k = 0; k < 60; k += 1) {
      for (const m of M.MEDIDAS.filter(x => !x.avulsa && !x.horario)) {
        const x = M.medida(e, m.id, B.somarDias('2026-12-20', -k))
        if (x.dif === null) continue
        const escrita = m.un === 'h' && m.fmt ? x.dif * 60 : x.dif
        expect(escrita, `${m.id} ${k}`).toBeCloseTo(lido(M.formatar(m, x.valor)) - lido(x.normalTxt), 6)
        vistas += 1
      }
    }
    expect(vistas).toBeGreaterThan(1000)
  })
  it('a hora 1 é "à", "da" e "até a"; as outras, "às", "das" e "até as"', () => {
    expect([B.asHoras('1h'), B.asHoras('01h'), B.asHoras('01:15'), B.asHoras('17h'), B.asHoras('13:00'), B.asHoras('0h')]).toEqual(['à 1h', 'à 01h', 'à 01:15', 'às 17h', 'às 13:00', 'às 0h'])
    expect([B.dasHoras('0h', '1h'), B.dasHoras('1h', '2h'), B.dasHoras('10h', '11h')]).toEqual(['das 0h à 1h', 'da 1h às 2h', 'das 10h às 11h'])
    expect([B.ateAs('01:09'), B.ateAs('1h'), B.ateAs('20:29'), B.ateAs('10:00')]).toEqual(['até a 01:09', 'até a 1h', 'até as 20:29', 'até as 10:00'])
    expect([B.daHora('01:09'), B.daHora('23:40')]).toEqual(['da 01:09', 'das 23:40'])
  })
})

describe('o guia das medidas', () => {
  const guia = (campo, e, regra) => { e0 = e; return textoDe(renderToStaticMarkup(janelas.guia({ campo, regra }).corpo)).replace(/ (?=[,.:])/g, '').replace(/\u00a0/g, ' ') }
  it('nenhuma explicação tem travessão nem manda a um lugar que não existe mais', () => {
    for (const [id, g] of Object.entries(G.GUIA)) expect([g.oque, ...g.ler, g.exemplo || ''].join(' '), id).not.toMatch(/—|Log do Sistema/)
  })
  it('a régua da temperatura não chama de "seu normal" o que a medida diz estar fora dele', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { o.tempPulso = faltam ? 35.6 : 35.8 } })
    const x = M.medida(e, 'tempPulso')
    expect(x.lado).toBe('acima')
    expect(G.zonaDe(G.reguaDe('tempPulso', x.base), x.valor).nome).toBe('mais quente')
    expect(guia('tempPulso', e)).toContain('Hoje: 35,80 °C, acima do seu normal.')
  })
  it('a faixa sai do número escrito: 94,6% aparece como 95%, e 95% é "normal"', () => {
    const hoje = (campo, antes, v) => guia(campo, fazerEstado({ mudar: (o, _, __, faltam) => { o[campo] = faltam ? antes : v } }))
    expect(hoje('spo2', 96.4, 94.6)).toContain('Hoje: 95%, normal.')
    expect(hoje('spo2', 96.4, 94.4)).toContain('Hoje: 94%, atenção.')
    // o limite que o texto do guia põe na faixa de baixo ("até 70 dB é seguro") fica nela
    expect(hoje('ruido', 60, 70.3)).toContain('Hoje: 70 dB, seguro.')
    expect(hoje('ruido', 60, 70.6)).toContain('Hoje: 71 dB, atenção.')
    expect(hoje('respiracao', 14.6, 20.04)).toContain('Hoje: 20,0 rpm, comum.')
    const zona = (id, v) => G.zonaDe(G.reguaDe(id, null), v, M.medidaDe(id).conta).nome
    expect([4.9, 5, 15, 15.1].map(v => zona('disturbiosResp', v))).toEqual(['comum', 'atenção', 'atenção', 'alto'])
  })
  it('a régua do seu normal escreve os limites como a legenda do gráfico', () => {
    const e = fazerEstado({ mudar: (o, _, i, faltam) => { o.vfc = faltam ? 55 + [-2, 0, 2][i % 3] : 52.6 } })
    const x = M.medida(e, 'vfc')
    const [de, ate] = B.faixaDe(x.base)
    expect([x.lado, M.formatar(x.m, x.valor), M.formatar(x.m, de), M.formatar(x.m, ate)]).toEqual(['abaixo', '53', '53', '57'])
    expect(guia('vfc', e)).toMatch(/abaixo do seu normal ?até 54.*seu normal ?até 57/)
    expect(guia('vfc', { ...e, dia: '2026-12-19' })).toMatch(/abaixo do seu normal ?até 53/)
  })
  it('a temperatura não promete quantos décimos cabem no normal: isso é de cada um', () => {
    expect(G.GUIA.tempPulso.ler.join(' ')).not.toMatch(/décimos/)
  })
  it('em 120 dias, a régua feita do seu normal e a medida dizem o mesmo', () => {
    const e = fazerEstado({ n: 160 })
    let fora = 0
    for (let k = 0; k < 120; k += 1) {
      const dia = B.somarDias('2026-12-20', -k)
      for (const id of ['vfc', 'tempPulso']) {
        const x = M.medida(e, id, dia)
        const regua = G.reguaDe(id, x.base)
        expect(G.zonaDe(regua, x.valor).nome === 'seu normal', `${id} ${dia}`).toBe(x.lado === 'dentro')
        for (let i = 1; i < regua.zonas.length; i += 1) expect(regua.zonas[i].ate).toBeGreaterThan(regua.zonas[i - 1].ate)
        expect(regua.dominio[0]).toBeLessThan(regua.zonas[0].ate)
        expect(regua.dominio[1]).toBeGreaterThan(regua.zonas[regua.zonas.length - 2].ate)
        fora += x.lado === 'dentro' ? 0 : 1
      }
    }
    expect(fora).toBeGreaterThan(20)
  })
  it('onde a régua é geral, a faixa vem com o lado do seu normal que a tela mostrou', () => {
    const resp = v => fazerEstado({ mudar: (o, _, __, faltam) => { o.respiracao = faltam ? 14.6 : v } })
    expect(guia('respiracao', resp(17))).toContain('Hoje: 17,0 rpm, comum. Acima do seu normal.')
    expect(guia('respiracao', resp(14.6))).toContain('Hoje: 14,6 rpm, comum.')
    expect(guia('respiracao', resp(14.6))).not.toContain('Acima do seu normal')
  })
  it('medida tirada outro dia leva a data dela, no texto e na régua', () => {
    const vo2 = (dia, ultimo) => fazerEstado({ n: 60, dia, mudar: (o, d) => { o.vo2max = d === ultimo ? 42.7 : null } })
    const velha = guia('vo2max', vo2('2026-12-20', '2026-12-10'))
    expect(velha).toContain('Em 10 dez: 42,7 ml/kg·min, bem acima do típico.')
    expect(velha).toContain('10 dez 42,7')
    expect(velha).not.toMatch(/hoje/i)
    expect(velha).not.toContain('do seu normal')
    expect(guia('vo2max', vo2('2026-12-20', '2026-12-20'))).toContain('Hoje: 42,7 ml/kg·min, bem acima do típico.')
    expect(guia('vo2max', vo2('2026-12-10', '2026-12-10'))).toContain('Neste dia: 42,7 ml/kg·min, bem acima do típico.')
  })
  it('o VO₂ máx se lê contra o típico da idade e do sexo, a mesma régua da idade biológica', () => {
    const com = (v, perfil = {}) => fazerEstado({ n: 60, perfil, mudar: (o, _, __, faltam) => { o.vo2max = faltam ? null : v } })
    const lido = (v, perfil) => guia('vo2max', com(v, perfil)).match(/Hoje: [^.]+\./)[0]
    expect(lido(23)).toBe('Hoje: 23,0 ml/kg·min, abaixo do típico.')
    expect(lido(27)).toBe('Hoje: 27,0 ml/kg·min, típico da sua idade.')
    expect(lido(33)).toBe('Hoje: 33,0 ml/kg·min, acima do típico.')
    expect(lido(38)).toBe('Hoje: 38,0 ml/kg·min, bem acima do típico.')
    expect(lido(38, { sexo: 'M' })).toBe('Hoje: 38,0 ml/kg·min, típico da sua idade.')
    const e = com(38)
    const tipico = B.vo2Esperado(B.idadeEm(e.perfil.nascimento, e.dia), e.perfil.sexo)
    expect(I.idadeCrua(e).fatores.find(f => f.id === 'vo2max').ref).toBeCloseTo(tipico, 6)
    expect(G.reguaDe('vo2max', null, tipico).zonas.map(z => z.ate)).toEqual([tipico - 3.5, tipico + 3.5, tipico + 7, Infinity])
    const tela = guia('vo2max', e)
    expect(tela).toContain('mediana da sua idade e sexo num estudo da Apple, entre participantes que usam o relógio')
    expect(tela).toContain('as mesmas da idade biológica')
    expect(tela).not.toContain('28 é baixo')
    expect(tela).not.toContain('referência geral para adultos')
  })
  it('sem a data de nascimento, o VO₂ máx fica com a régua geral e diz como ganhar a da idade', () => {
    const e = fazerEstado({ n: 60, perfil: { nascimento: null }, mudar: (o, _, __, faltam) => { o.vo2max = faltam ? null : 42.7 } })
    const tela = guia('vo2max', e)
    expect(tela).toContain('Hoje: 42,7 ml/kg·min, bom.')
    expect(tela).toContain('Ex.: 28 é baixo; 38 é médio; 48 é bom.')
    expect(tela).toContain('Faixas: referência geral para adultos. Com a data de nascimento em Sobre mim, passam a ser as da sua idade.')
    expect(G.reguaDe('vo2max', null).zonas.map(z => z.ate)).toEqual([30, 40, 50, Infinity])
  })
  it('o que ainda soma não ganha faixa antes de o dia acabar; a última faixa já é certa', () => {
    const passos = (v, extra) => fazerEstado({ mudar: (o, _, __, faltam) => { o.passos = faltam ? 8000 : v }, ...extra })
    expect(guia('passos', passos(900))).toContain('Hoje: 900, o dia ainda não acabou.')
    expect(guia('passos', passos(8100))).toContain('Hoje: 8.100, o dia ainda não acabou.')
    expect(guia('passos', passos(12000))).toContain('Hoje: 12.000, muito ativo.')
    expect(guia('passos', passos(900, { real: '2026-12-21' }))).toContain('Neste dia: 900, sedentário.')
  })
  it('aberto pelo anel, usa o número do anel', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) o.exercicioMin = 34 } })
    expect(guia('exercicioMin', e, { janela: 28, minimo: 7, valor: 12 })).toContain('Hoje: 12 min, o dia ainda não acabou.')
    expect(guia('exercicioMin', { ...e, real: '2026-12-21' }, { janela: 28, minimo: 7, valor: 12 })).toContain('Neste dia: 12 min, alguma coisa.')
    expect(guia('exercicioMin', e)).toContain('34 min')
  })
})

describe('a nota do dia', () => {
  it('o que ficou de fora se diz igual em qualquer dia', () => {
    e0 = fazerEstado({ dia: '2026-12-10', mudar: (o, d) => { if (d === '2026-12-10') o.tempPulso = undefined } })
    const t = textoDe(renderToStaticMarkup(janelas.nota({}).corpo))
    expect(t).toMatch(/Temperatura do pulso ?fora da nota: sem medida/)
    expect(t).not.toContain('não entra hoje')
    expect(t).toContain('esforço da véspera só tiram')
  })
  it('as linhas somam até a nota, e os sete componentes aparecem sempre', () => {
    const e = fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) { o.vfc = 45; o.tempPulso = undefined } } })
    const p = P.prontidao(e)
    expect(p.linhas.length).toBe(7)
    expect(p.linhas.find(l => l.id === 'tempPulso').fora).toBe('sem medida')
    const soma = p.dentro.reduce((s, l) => s + l.pontos, P.PARTIDA)
    expect(Math.abs(Math.max(0, Math.min(100, Math.round(soma))) - p.nota)).toBeLessThanOrEqual(1)
  })
  it('"Como estou hoje?": Pronto é bom, Pegue leve é ruim, e no passado a pergunta muda de tempo', () => {
    const bem = fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) { o.vfc = 75; o.fcRepouso = 49 } } })
    expect(central.hoje(bem)).toMatchObject({ r: 'Pronto', tom: 'bom', p: 'Como estou hoje?' })
    const mal = fazerEstado({ mudar: (o, _, __, faltam) => { if (faltam < 2) { o.vfc = 25; o.fcRepouso = 70; o.respiracao = 19 } } })
    expect(central.hoje(mal)).toMatchObject({ r: 'Pegue leve', tom: 'ruim' })
    expect(central.hoje({ ...mal, dia: '2026-12-19' })).toMatchObject({ p: 'Como eu estava?', r: 'Com cansaço', por: 'Havia sinais de cansaço neste dia.' })
  })
  it('sem nota, a resposta é "Ainda não sei" com o porquê, nunca um número', () => {
    const e = fazerEstado({ n: 3 })
    const x = central.hoje(e)
    expect(x).toMatchObject({ r: 'Ainda não sei', tom: 'sem', fatos: [] })
    expect(x.por.length).toBeGreaterThan(20)
  })
  it('hoje já tem passos e ainda não tem a noite: a conta diz que ela não chegou, e não que não houve', () => {
    const e = { ...fazerEstado({ mudar: (o, _, __, faltam) => { if (!faltam) for (const c of ['vfc', 'fcRepouso', 'respiracao', 'tempPulso', 'spo2']) delete o[c] }, sono: (_, __, faltam) => (faltam ? {} : null) }), hoje: '2026-12-19' }
    const x = central.hoje(e)
    expect(x).toMatchObject({ p: 'Como estou hoje?', r: 'Ainda não sei' })
    expect(x.por).toContain('A noite ainda não chegou do iPhone.')
    const fora = id => P.prontidao(e).linhas.find(l => l.id === id).fora
    expect([fora('sono'), fora('reparador'), fora('vfc')]).toEqual(['a noite ainda não chegou', 'a noite ainda não chegou', 'sem medida'])
    const passado = fazerEstado({ dia: '2026-12-10', sono: d => (d === '2026-12-10' ? null : {}) })
    expect(P.prontidao(passado).linhas.find(l => l.id === 'sono').fora).toBe('sem noite')
  })
})

describe('a noite do dia', () => {
  it('só o iPhone na cama não é sono; a noite que não veio diz se ainda pode chegar', () => {
    const cama = fazerEstado({ sono: (_, __, faltam) => (faltam ? {} : { soNaCama: true, horas: 8 }) })
    expect(N.noiteDoDia(cama)).toMatchObject({ estado: 'na-cama', un: 'na cama' })
    expect(M.medida(cama, 'dormidoH').valor).toBe(null)
    const sem = fazerEstado({ sono: (_, __, faltam) => (faltam < 2 ? null : {}) })
    expect(N.noiteDoDia(sem).estado).toBe('nao-chegou')
    expect(N.noiteDoDia({ ...sem, dia: '2026-12-19' }).estado).toBe('sem')
  })
})

describe('os avisos do relógio', () => {
  const ev = (secao, inicio, resumo = null) => ({ secao, inicio: `${inicio}:00 -0300`, resumo })
  it('quatro alertas iguais no mesmo dia são um acontecimento; seção desconhecida não aparece', () => {
    const e = fazerEstado({ eventos: [ev('high_heart_rate_event', '2026-12-19 02:10'), ev('high_heart_rate_event', '2026-12-19 04:40'), ev('state_of_mind', '2026-12-19 10:00'),
      ev('ecg', '2026-12-18 08:00', 'classification: AtrialFibrillation · 71 bpm')] })
    const x = E.eventos(e)
    expect(x.map(a => [a.secao, a.n, a.quando])).toEqual([['high_heart_rate_event', 2, '02:10 a 04:40'], ['ecg', 1, '08:00']])
    expect(x[1].detalhe).toBe('classificação do relógio: fibrilação atrial')
    expect(JSON.stringify(x)).not.toContain('state_of_mind')
    expect(E.eventos(e, { dias: 2 }).length).toBe(1)
  })
})

describe('o dia que se olha', () => {
  it('quando o relógio já virou e a medida não chegou, o mais recente não se chama hoje', () => {
    const c = B.cabecalho(fazerEstado({ real: '2026-12-21' }))
    expect(c).toMatchObject({ ehHoje: true, quando: 'ontem' })
    expect(c.atrasado).toContain('ontem')
    expect(B.cabecalho(fazerEstado()).quando).toBe('hoje')
  })
  it('só fala no presente o dia de hoje e o da última medida de repouso: os do meio já acabaram', () => {
    const e = { ...fazerEstado(), hoje: '2026-12-17' }
    expect(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map(dia => B.ultimo({ ...e, dia }))).toEqual([false, true, false, false, true])
  })
  it('o atraso diz de quando é a medida e só promete o que a seta mostra', () => {
    const dias = ate => fazerEstado({ ate }).dias
    const atraso = (hoje, ultimo) => B.atraso({ ...fazerEstado(), dias: dias(ultimo), hoje, dia: hoje })
    expect(atraso('2026-12-20', '2026-12-20')).toBe(null)
    expect(atraso('2026-12-19', '2026-12-19')).toBe('As medidas mais recentes que chegaram são de ontem.')
    expect(atraso('2026-12-17', '2026-12-17')).toBe('As medidas mais recentes que chegaram são de 17 dez.')
    expect(atraso('2026-12-19', '2026-12-20')).toBe('A HRV e a FC em repouso mais recentes são de ontem. O dia de hoje já tem outras medidas: use a seta para vê-lo.')
    expect(atraso('2026-12-18', '2026-12-19')).toBe('A HRV e a FC em repouso mais recentes são de 18 dez. Sábado, 19 dez já tem outras medidas: use a seta para vê-lo.')
    expect(atraso('2026-12-17', '2026-12-20')).toBe('A HRV e a FC em repouso mais recentes são de 17 dez. Os dias seguintes já têm outras medidas: use a seta para vê-los.')
  })
  it('noite que não veio: hoje se espera; num dia que já acabou, não; e quem nunca teve nenhuma não ouve que ela vem no próximo envio', () => {
    const semNoite = fazerEstado({ sono: (_, __, f) => (f ? {} : null) })
    expect(N.noiteDoDia(semNoite)).toMatchObject({ estado: 'nao-chegou' })
    expect(N.noiteDoDia({ ...semNoite, hoje: '2026-12-18', real: '2026-12-21' })).toMatchObject({ estado: 'sem', frase: 'O relógio não registrou sono que terminasse neste dia.' })
    const nunca = N.noiteDoDia(fazerEstado({ sono: () => null }))
    expect(nunca.estado).toBe('sem')
    expect(nunca.frase).not.toMatch(/próximo envio/)
  })
  it('a noite só na cama que acaba na hora 1 se diz "à 01:20"', () => {
    const e = fazerEstado({ sono: (_, __, f) => (f ? {} : { soNaCama: true, deitou: -95, horas: 175 / 60 }) })
    expect(N.noiteDoDia(e).frase).toContain('das 22:25 à 01:20.')
  })
  it('o esforço que pesou na nota é o de ontem só quando o dia é o de hoje', () => {
    const carga = e => P.prontidao(e).linhas.find(l => l.id === 'carga')
    expect(carga(fazerEstado())).toMatchObject({ rotulo: 'Esforço de ontem', leitura: expect.stringMatching(/^ontem foi/) })
    expect(carga(fazerEstado({ dia: '2026-12-15' }))).toMatchObject({ rotulo: 'Esforço da véspera', leitura: expect.stringMatching(/^a véspera foi/) })
    expect(carga(fazerEstado({ real: '2026-12-21' })).rotulo).toBe('Esforço da véspera')
  })
  it('a véspera é "pesada" e "mais puxada", em todos os ramos; o dia de hoje segue no masculino', () => {
    const dita = (kcal, dia) => P.prontidao(fazerEstado({ dia, mudar: (o, _, __, faltam) => { o.energiaAtiva = (dia ? faltam === 6 : faltam === 1) ? kcal : 500 } })).linhas.find(l => l.id === 'carga').leitura
    const quais = [900, 555, 500, 250]
    expect(quais.map(k => dita(k))).toEqual(['ontem foi pesado, recuperação conta hoje', 'ontem foi um pouco mais puxado que o costume', 'ontem foi um dia comum', 'ontem foi leve'])
    expect(quais.map(k => dita(k, '2026-12-15'))).toEqual(['a véspera foi pesada, e a recuperação conta neste dia', 'a véspera foi um pouco mais puxada que o costume', 'a véspera foi um dia comum', 'a véspera foi leve'])
  })
  it('o calendário só deixa abrir dia que tem dado', () => {
    const e = fazerEstado({ n: 40, mudar: (o, d) => (d === '2026-12-10' ? null : undefined) })
    const c = B.calendario(e, '2026-12')
    expect(c.dias.length).toBe(31)
    expect(c.dias.find(x => x.dia === '2026-12-10').tem).toBe(false)
    expect(c.dias.find(x => x.dia === '2026-12-11').tem).toBe(true)
    expect(c.dias.find(x => x.dia === '2026-12-25').tem).toBe(false)
  })
})
