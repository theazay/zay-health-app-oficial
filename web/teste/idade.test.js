// "QUE IDADE TEM O MEU CORPO?": a estimativa com a sua margem, o que falta para ela existir e de onde sai cada fator.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { somarDias } from '../src/motor/tempo.js'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const DIA = '2026-12-20'
let e, area, L, R, P, G, pesoEm
vi.mock('../src/interface/loja.js', async original => ({ ...(await original()), useLoja: () => e }))
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/idade/leituras.js')
  ;({ pesoEm } = await import('../src/interface/leituras/idade.js'))
  R = await import('../src/interface/areas/idade/respostas.js')
  P = await import('../src/interface/areas/perfil/leituras.js')
  G = await import('../src/interface/areas/idade/grafico.jsx')
  area = (await import('../src/interface/areas/idade/index.jsx')).default
}, 30000)

const PESO = { pesos: [{ dia: '2026-12-10', kg: 65 }] }
/** Um corpo completo: VO₂ máx, peso e tudo o que o apoio já põe. */
const completo = (extra = {}) => fazerEstado({ n: 120, mudar: o => { o.vo2max = 44 }, diario: PESO, ...extra })
const corpo = vo2 => completo({ mudar: o => { o.vo2max = vo2 } })
const desenhar = estado => { e = estado; return renderToStaticMarkup(React.createElement(React.Fragment, null, ...area.partes.idade(estado, {}).map(p => React.createElement('section', { key: p.id }, p.nome, p.corpo)))) }
const ids = estado => area.partes.idade(estado, {}).map(p => p.id)
const botoes = estado => { e = estado; return textoDe(renderToStaticMarkup(React.createElement(area.botoes.idade, { q: 'idade' }))) }

describe('a estimativa pronta', () => {
  it('responde em anos, com o calendário, a margem e o aviso de que não é diagnóstico', () => {
    const r = R.idade(completo())
    expect(r.r).toMatch(/^\d+ anos$/)
    expect(r.fatos.map(f => f[0])).toEqual(['Calendário', 'Margem de erro', 'VO₂ máx'])
    expect(r.fatos[1][1]).toMatch(/^\d+ anos? para mais ou para menos$/)
    expect(r.rodape).toMatch(/Não é exame nem diagnóstico\.$/)
  })
  it('só é boa ou ruim fora da margem de erro', () => {
    for (const vo2 of [20, 26, 30, 33, 36, 40, 44, 52]) {
      const i = L.idadeBio(corpo(vo2))
      const r = R.idade(corpo(vo2))
      expect(r.tom).toBe(Math.abs(i.dif) < i.margem ? 'normal' : i.dif < 0 ? 'bom' : 'ruim')
      if (i.dentro && Math.abs(i.dif) >= 0.5) expect(r.por).toContain('cabe na margem de erro')
    }
  })
  it('corpo mais condicionado nunca sai mais velho', () => {
    const v = [22, 30, 38, 46].map(x => L.idadeBio(corpo(x)).bio)
    expect([...v].sort((a, b) => b - a)).toEqual(v)
  })
  it('cada fator tem valor, referência, fonte e o lado para onde puxa', () => {
    const { fatores } = L.idadeBio(completo())
    expect(fatores.length).toBeGreaterThanOrEqual(7)
    for (const f of fatores) {
      expect(f.fonteUrl).toMatch(/^https:\/\//)
      expect(f.lado).toBe(f.anos > 0.15 ? 'velho' : f.anos < -0.15 ? 'novo' : 'neutro')
      expect(f.dicaTxt).toMatch(/^[A-ZÀ-Ú0-9].*[.!?]$/)
      expect(f.dicaTxt).not.toContain('no Perfil')
      expect(`${f.baseTxt} ${f.dicaTxt}`).not.toMatch(/\d (?:dias?|horas?|min)(?![\wÀ-ú])/)         // número e unidade juntos na quebra de linha
    }
  })
  it('"onde ganhar mais" traz até três, só o que soma mais de 0,3 ano, e some quando não há', () => {
    const { ganhar } = L.idadeBio(corpo(20))
    expect(ganhar.length).toBeGreaterThan(0)
    expect(ganhar.length).toBeLessThanOrEqual(3)
    for (const f of ganhar) expect(f.anos).toBeGreaterThan(0.3)
    const bem = corpo(55)
    expect(ids(bem).includes('ganhar')).toBe(L.idadeBio(bem).ganhar.length > 0)
  })
  it('peso velho conta pela metade e diz a data', () => {
    const velho = completo({ n: 200, diario: { pesos: [{ dia: '2026-08-01', kg: 90 }] } })
    expect(L.idadeBio(velho).fatores.find(f => f.id === 'imc').baseTxt).toBe('Medida de 1 ago: antiga, conta pela metade.')
  })
})

describe('o peso que vale', () => {
  it('o medido há pouco vence o fixo das metas; o fixo vence o velho', () => {
    const com = (dia, kg) => completo({ n: 200, diario: { pesos: dia ? [{ dia, kg }] : [], metas: { pesoKg: 70 } } })
    expect(pesoEm(com('2026-12-01', 66), DIA)).toMatchObject({ valor: 66, dia: '2026-12-01' })
    expect(pesoEm(com('2026-07-01', 66), DIA)).toMatchObject({ valor: 70, dia: null })
    expect(pesoEm(com(null), DIA)).toMatchObject({ valor: 70 })
  })
  it('sem peso nenhum o IMC fica sem dado e a conta segue', () => {
    const i = L.idadeBio(completo({ diario: {} }))
    expect(i.estado).toBe('pronto')
    expect(i.faltam.find(f => f.id === 'imc')).toMatchObject({ pede: 'falta o peso', abrir: 'peso' })
  })
  it('sem altura, leva ao perfil', () => {
    expect(L.idadeBio(completo({ perfil: { alturaCm: null } })).faltam.find(f => f.id === 'imc')).toMatchObject({ pede: 'falta a altura', abrir: 'perfil' })
  })
})

describe('de quando é a medida', () => {
  /** O VO₂ máx medido uma vez só, há `ha` dias. */
  const medidoHa = (ha, vo2 = 44) => completo({ mudar: (o, _, __, faltam) => { if (faltam === ha) o.vo2max = vo2 } })
  const vo2De = estado => L.idadeBio(estado).fatores.find(f => f.id === 'vo2max')
  const imcDe = estado => L.idadeBio(estado).fatores.find(f => f.id === 'imc')

  it('a data do VO₂ máx fica à vista sem abrir o fator, e também na resposta', () => {
    const e1 = medidoHa(5)
    expect(vo2De(e1)).toMatchObject({ quandoTxt: 'medido em 15 dez', aviso: false, baseTxt: 'Medida de 15 dez.' })
    expect(R.idade(e1).fatos[2]).toEqual(['VO₂ máx', 'medido em 15 dez'])
    expect(textoDe(desenhar(e1))).toContain('medido em 15 dez')
  })
  it('avisa a partir de 14 dias, e depois de 30 diz quanto a medida ainda conta', () => {
    expect(vo2De(medidoHa(13))).toMatchObject({ quandoTxt: 'medido em 7 dez', aviso: false })
    expect(vo2De(medidoHa(14))).toMatchObject({ quandoTxt: 'medido há 14\u00a0dias', aviso: true, baseTxt: 'Medida de 6 dez.' })
    expect(vo2De(medidoHa(45))).toMatchObject({ quandoTxt: 'medido há 45\u00a0dias, conta 75%', aviso: true })
    expect(vo2De(medidoHa(45)).baseTxt).toBe('Medida de 5 nov: antiga, conta 75%. Aos 90\u00a0dias sai da conta.')
    expect(R.idade(medidoHa(45)).fatos[2]).toEqual(['VO₂ máx', 'medido há 45\u00a0dias, conta 75%'])
  })
  it('várias medidas no mês: vale a mediana, e a linha fechada diz que é mediana, com a data da última', () => {
    const com = dias => completo({ mudar: (o, _, __, faltam) => { if (dias.includes(faltam)) o.vo2max = 40 + faltam } })
    expect(vo2De(com([3, 10, 17]))).toMatchObject({ valor: 50, quandoTxt: 'mediana de 3 medidas, a última em 17 dez', aviso: false })
    expect(vo2De(com([3, 10, 17])).baseTxt).toBe('Mediana de 3 medidas em 30\u00a0dias, a última em 17 dez.')
    expect(vo2De(com([16, 20]))).toMatchObject({ valor: 58, quandoTxt: 'mediana de 2 medidas, a última há 16\u00a0dias', aviso: true })
    const velhas = vo2De(com([45, 50]))
    expect(velhas).toMatchObject({ valor: 87.5, quandoTxt: 'mediana de 2 medidas, a última há 45\u00a0dias, conta 75%', aviso: true })
    expect(velhas.baseTxt).toBe('Mediana de 2 medidas em 30\u00a0dias, a última em 5 nov: antiga, conta 75%. Aos 90\u00a0dias sai da conta.')
  })
  it('a mediana é a do mês que termina na última medida: sem medida nova o valor não muda, só a força', () => {
    // quatro medidas, uma por semana, e a última fora da curva; depois, nada. O dia que se olha anda e o valor fica
    const e1 = completo({ n: 200, mudar: (o, _, __, faltam) => { if ([81, 74, 67].includes(faltam)) o.vo2max = 36; if (faltam === 60) o.vo2max = 52 } })
    const em = dia => L.idadeBio({ ...e1, dia }).fatores.find(f => f.id === 'vo2max')
    for (const dia of ['2026-10-21', '2026-11-07', '2026-11-14', '2026-11-20']) expect(em(dia)).toMatchObject({ valor: 36, medidas: 4, forca: 1 })
    expect(em('2026-12-20')).toMatchObject({ valor: 36, medidas: 4, forca: 0.5 })
  })
  it('o VO₂ máx que chegou hoje já conta, mesmo sem a noite de hoje', () => {
    // hoje (20 dez) só trouxe o VO₂ máx: sem HRV nem FC em repouso, o "hoje" do app ainda é 19 dez. A medida anterior tem 45 dias
    const e1 = completo({
      hoje: '2026-12-19', dia: '2026-12-19', sono: (_, __, faltam) => (faltam ? {} : null),
      mudar: (o, _, __, faltam) => { if (faltam === 0 || faltam === 45) o.vo2max = 44; if (!faltam) o.vfc = o.fcRepouso = undefined },
    })
    expect(vo2De(e1)).toMatchObject({ quandoTxt: 'medido em 20 dez', aviso: false, forca: 1 })
    expect(P.numeros(e1).find(x => x.nome === 'Idade biológica').nota).toBe('estimativa')
  })
  it('semanas sem enviar: os fatores de todo dia ficam onde estavam, e só as medidas raras envelhecem', () => {
    // o último dado é de 20 dez, com VO₂ máx nesse dia e peso de 10 dez. O calendário anda e nada mais chega
    const base = completo({ mudar: (o, _, __, faltam) => { if (!faltam) o.vo2max = 44 } })
    const em = dias => L.idadeBio({ ...base, real: somarDias(DIA, dias) })
    const deTodoDia = i => i.fatores.filter(f => !['vo2max', 'imc'].includes(f.id)).map(f => [f.id, f.valor, f.n]).sort()
    const antes = em(0)
    for (const dias of [1, 19, 22, 24, 30, 60, 100]) {
      const i = em(dias)
      expect(i.estado).toBe('pronto')                                    // nunca vira "Ainda não sei" por falta de envio
      expect(deTodoDia(i)).toEqual(deTodoDia(antes))                     // as janelas terminam no último dia com dado
    }
    // até 30 dias o VO₂ máx conta inteiro: a idade só anda o que o calendário andou (o típico da idade muda um nada)
    for (const dias of [19, 22, 24, 30]) expect(Math.abs(em(dias).dif - antes.dif)).toBeLessThan(0.02)
    expect(em(24).idade - antes.idade).toBeCloseTo(24 / 365.2425, 6)
    expect(em(24).fatores.find(f => f.id === 'vo2max')).toMatchObject({ quandoTxt: 'medido há 24\u00a0dias', aviso: true, forca: 1 })
    // daí em diante ele envelhece de verdade, até sair aos 90
    expect(em(60).fatores.find(f => f.id === 'vo2max')).toMatchObject({ quandoTxt: 'medido há 60\u00a0dias, conta 50%', forca: 0.5 })
    expect(em(100)).toMatchObject({ parcial: true, vo2Txt: 'sem medida em 90 dias' })
    // o peso também: 110 dias depois de medido, conta pela metade
    expect(em(60).fatores.find(f => f.id === 'imc')).toMatchObject({ velho: false, forca: 1 })
    expect(em(100).fatores.find(f => f.id === 'imc')).toMatchObject({ velho: true, forca: 0.5 })
    // o último ponto do mês a mês é a mesma conta da resposta, e Sobre mim também
    for (const dias of [0, 24, 60]) {
      const e1 = { ...base, real: somarDias(DIA, dias) }
      expect(L.historico(e1).at(-1)).toMatchObject({ dia: DIA, bio: em(dias).bio })
      expect(P.numeros(e1).find(x => x.nome === 'Idade biológica').v).toBe(`${em(dias).bioTxt} anos`)
    }
    // o peso registrado depois do último dia com dado já vale, na resposta e no último ponto do mês a mês
    const pesou = { ...completo({ mudar: (o, _, __, faltam) => { if (!faltam) o.vo2max = 44 }, diario: { pesos: [...PESO.pesos, { dia: somarDias(DIA, 2), kg: 95 }] } }), real: somarDias(DIA, 3) }
    expect(L.idadeBio(pesou).fatores.find(f => f.id === 'imc')).toMatchObject({ medidoEm: somarDias(DIA, 2), ha: 1 })
    expect(L.idadeBio(pesou).bio).toBeGreaterThan(em(3).bio + 1)                       // 65 kg → 95 kg: o IMC passa a pesar
    expect(L.historico(pesou).at(-1)).toMatchObject({ dia: DIA, bio: L.idadeBio(pesou).bio })
  })
  it('relógio parado e iPhone mandando passos: abrir qualquer dia depois do último com HRV dá a mesma conta', () => {
    // último dia com HRV em 20 dez, com três treinos no mês; daí em diante só passos do iPhone, todo dia, até o de hoje
    const treinos = [3, 9, 15].map(n => ({ id: `t${n}`, tipoCodigo: 37, inicio: `${somarDias(DIA, -n)} 07:00:00 -0300`, fim: `${somarDias(DIA, -n)} 07:40:00 -0300`, duracaoS: 2400, esforco: 6, queda1min: 25 }))
    const base = completo({ mudar: (o, _, __, faltam) => { if (!faltam) o.vo2max = 44 }, treinos })
    const comPassos = n => {
      const extras = Object.fromEntries(Array.from({ length: n }, (_, i) => [somarDias(DIA, i + 1), { passos: 2000, distanciaKm: 1.4, andares: 2 }]))
      const dias = { ...base.dados.dias, ...extras }
      return { ...base, dados: { ...base.dados, dias }, dias: Object.keys(dias).sort(), real: somarDias(DIA, n) }
    }
    const deTodoDia = i => i.fatores.filter(f => !['vo2max', 'imc'].includes(f.id)).map(f => [f.id, f.valor, f.n]).sort()
    const antes = L.idadeBio(base)
    expect(antes.fatores.map(f => f.id)).toContain('queda')
    for (const n of [1, 20, 24, 60]) {
      const abriu = comPassos(n)                                         // onde o app abre: 20 dez
      const hoje = { ...abriu, dia: abriu.real }                         // pela seta, o dia do calendário
      const i = L.idadeBio(hoje)
      expect(i.estado).toBe('pronto')
      expect(i.bio).toBe(L.idadeBio(abriu).bio)
      expect(deTodoDia(i)).toEqual(deTodoDia(antes))
      expect(L.historico(hoje)).toEqual(L.historico(abriu))
      expect(P.numeros(hoje).find(x => x.nome === 'Idade biológica').v).toBe(`${i.bioTxt} anos`)
      expect(L.deFora(hoje)).toEqual(L.deFora(base))
      expect(R.idade(hoje).rodape).toMatch(/ Sono, coração e passos contados até 20 dez( 2026)?\.$/)
      expect(R.idade(abriu).rodape).not.toContain('contados até')
    }
    // um dia do meio é um dia passado: as mesmas janelas, com o VO₂ máx contado até ele
    const meio = { ...comPassos(60), dia: somarDias(DIA, 45) }
    expect(L.idadeBio(meio)).toMatchObject({ estado: 'pronto', agora: false })
    expect(deTodoDia(L.idadeBio(meio))).toEqual(deTodoDia(antes))
    expect(vo2De(meio)).toMatchObject({ quandoTxt: 'medido 45 dias antes, contava 75%' })
  })
  it('o último ponto do mês a mês diz de que dia fala quando os dados param antes', () => {
    const base = completo({ mudar: (o, _, __, faltam) => { if (!faltam) o.vo2max = 44 } })
    expect(L.historico(base).map(p => p.ate === p.dia)).not.toContain(false)
    expect(G.diaDoPonto(L.historico(base).at(-1))).toMatch(/^20 dez(?! *, com)/)
    const pts = L.historico({ ...base, real: somarDias(DIA, 9) })
    expect(pts.at(-1)).toMatchObject({ dia: DIA, ate: somarDias(DIA, 9) })
    expect(G.diaDoPonto(pts.at(-1))).toMatch(/^29 dez.*, com dados até 20 dez/)
    expect(pts.slice(0, -1).every(p => G.diaDoPonto(p) === G.diaDoPonto({ dia: p.dia, ate: p.dia }))).toBe(true)
  })
  it('trocar o nascimento ou o peso das metas muda a conta na hora, com os mesmos dados', () => {
    const base = completo({ diario: { pesos: [], metas: { pesoKg: 65 } } })
    const antes = L.idadeBio(base)
    const nasceuAntes = { ...base, perfil: { ...base.perfil, nascimento: '1980-05-10' } }
    const pesaMais = { ...base, diario: { ...base.diario, metas: { pesoKg: 95 } } }
    for (const outro of [nasceuAntes, pesaMais]) {
      expect(L.idadeBio(outro).bio).toBeGreaterThan(antes.bio + 0.5)
      expect(L.historico(outro).at(-1).bio).toBe(L.idadeBio(outro).bio)
      expect(P.numeros(outro).find(x => x.nome === 'Idade biológica').v).toBe(`${L.idadeBio(outro).bioTxt} anos`)
    }
  })
  it('o que falta no IMC conta o peso registrado depois do último dia com dado', () => {
    // sem altura em lugar nenhum; a pessoa pesou ontem e o relógio ainda não mandou o dia: falta só a altura
    const e1 = { ...completo({ perfil: { alturaCm: null }, diario: { pesos: [{ dia: somarDias(DIA, 1), kg: 65 }] } }), real: somarDias(DIA, 2) }
    const imc = estado => L.idadeBio(estado).faltam.find(f => f.id === 'imc')
    expect(imc(e1)).toMatchObject({ pede: 'falta a altura', abrir: 'perfil' })
    // num dia passado, antes de pesar, faltavam os dois
    expect(imc({ ...e1, dia: somarDias(DIA, -5) })).toMatchObject({ pede: 'falta a altura e o peso', abrir: 'perfil' })
    // com a altura no perfil e sem peso nenhum, o caminho é registrar o peso
    expect(imc(completo({ diario: { pesos: [] } }))).toMatchObject({ pede: 'falta o peso', abrir: 'peso' })
  })
  it('num dia passado, o tempo se conta até ele e não se lê como se fosse de hoje', () => {
    // aberto em 20 nov (hoje é 20 dez): a medida de 6 nov era de 14 dias antes
    expect(vo2De({ ...medidoHa(44), dia: '2026-11-20' })).toMatchObject({ quandoTxt: 'medido 14 dias antes', aviso: true, chegouTxt: '' })
    expect(vo2De({ ...medidoHa(75), dia: '2026-11-20' })).toMatchObject({
      quandoTxt: 'medido 45 dias antes, contava 75%', baseTxt: 'Medida de 6 out: antiga, contava 75%. Aos 90\u00a0dias sai da conta.',
    })
    expect(vo2De({ ...medidoHa(35), dia: '2026-11-20' })).toMatchObject({ quandoTxt: 'medido em 15 nov', aviso: false })
    // sem medida nos 90 dias até o dia aberto, mesmo havendo uma depois dele
    const e1 = { ...completo({ n: 200, mudar: (o, _, __, faltam) => { if (faltam === 5 || faltam === 150) o.vo2max = 44 } }), dia: '2026-11-20' }
    expect(R.idade(e1).por).toMatch(/ Estimativa parcial: não havia VO₂ máx nos 90 dias até este\.$/)
    expect(R.idade(e1).fatos[2]).toEqual(['VO₂ máx', 'sem medida nos 90 dias até este'])
  })
  it('VO₂ máx velho: diz o que fazer se o iPhone tem medida mais nova, e não repete que ele pesa muito', () => {
    expect(vo2De(medidoHa(5))).toMatchObject({ chegouTxt: '', dicaTxt: expect.stringMatching(/^Está entre os que mais pesam\. /) })
    // o caminho dito traz medida de qualquer idade e não pede chave nova: mandar criar a automação de reforço levava a desvincular o aparelho
    expect(vo2De(medidoHa(14)).chegouTxt).toBe('Se o app Saúde mostra medida mais nova, ela não chegou aqui: “Trazer o histórico”, em Ajustes > iPhone, traz as que faltam.')
    expect(vo2De(medidoHa(14)).dicaTxt).toMatch(/^Está entre os que mais pesam\. /)
    expect(vo2De(medidoHa(88)).dicaTxt).toMatch(/^Caminhada ou corrida ao ar livre de 20\u00a0min /)
    expect(vo2De(medidoHa(88)).chegouTxt).not.toBe('')
    // o aviso é só do VO₂ máx: o IMC que conta pela metade (peso das metas, sem data) não ganha a frase
    const fs = L.idadeBio(completo({ mudar: (o, _, __, faltam) => { if (faltam === 60) o.vo2max = 44 }, diario: { pesos: [], metas: { pesoKg: 70 } } })).fatores
    expect(fs.find(f => f.id === 'imc')).toMatchObject({ fixo: true, forca: 0.5 })
    expect(fs.filter(f => f.chegouTxt).map(f => f.id)).toEqual(['vo2max'])
  })
  it('o destaque de atenção começa aos 14 dias, na tela', () => {
    expect(desenhar(medidoHa(13))).not.toContain('id-quando aviso')
    expect(desenhar(medidoHa(14))).toContain('id-quando aviso')
  })
  it('sem VO₂ máx em 90 dias: estimativa parcial, aqui e em "Sobre mim"', () => {
    const e1 = medidoHa(100)
    expect(L.idadeBio(e1)).toMatchObject({ estado: 'pronto', parcial: true })
    const r = R.idade(e1)
    expect(r.por).toMatch(/ Estimativa parcial: falta um VO₂ máx dos últimos 90 dias\.$/)
    expect(r.fatos[2]).toEqual(['VO₂ máx', 'sem medida em 90 dias'])
    expect(P.numeros(e1).find(x => x.nome === 'Idade biológica').nota).toBe('estimativa parcial, sem VO₂ máx')
    expect(L.idadeBio(completo()).parcial).toBe(false)
    expect(R.idade(completo()).por).not.toContain('parcial')
    expect(P.numeros(completo()).find(x => x.nome === 'Idade biológica').nota).toBe('estimativa')
  })
  it('o ponto do mês a mês diz quando saiu sem VO₂ máx, e quanto ele contava quando já era antigo', () => {
    const h = L.historico(medidoHa(100))
    expect(h[h.length - 1]).toMatchObject({ dia: DIA, parcial: true, vo2Pct: null })
    expect(G.fatoresDoPonto(h[h.length - 1])).toMatch(/^\d fatores medidos, sem VO₂ máx$/)
    expect(L.historico(completo()).every(p => !p.parcial && p.vo2Pct === null)).toBe(true)
    expect(G.fatoresDoPonto(L.historico(completo()).pop())).toMatch(/^\d fatores medidos$/)
    const velho = L.historico(medidoHa(60))
    expect(velho.slice(-2)).toMatchObject([{ parcial: false, vo2Pct: null }, { dia: DIA, parcial: false, vo2Pct: 50 }])      // 30 dias antes a medida contava inteira
    expect(G.fatoresDoPonto(velho.pop())).toMatch(/^\d fatores medidos, VO₂ máx contando 50%$/)
    // a frase não diz para onde a linha vai: com o VO₂ máx puxando contra os outros fatores, ela se afasta do calendário
    expect(textoDe(desenhar(medidoHa(60)))).toContain('depois de 30 dias sem medida nova ele conta cada vez menos, e a linha se move sem o corpo ter mudado.')
    expect(textoDe(desenhar(medidoHa(60)))).not.toContain('vai para a idade do calendário')
  })
  it('o guia da HRV avisa que na idade biológica entra só a da noite', async () => {
    const { GUIA } = await import('../src/interface/guia.js')
    expect(GUIA.vfc.ler.join(' ')).toContain('Na idade biológica entra só a HRV da noite: por isso o número de lá pode ser outro.')
  })
  it('a conta explicada diz os prazos do VO₂ máx e de quem é a mediana, com a fonte', () => {
    const html = desenhar(completo())
    const t = textoDe(html)
    expect(t).toContain('Do VO₂ máx vale a mediana do mês que termina na última medida. Depois de 30 dias sem medida nova ela vai contando menos, e aos 90 sai da conta.')
    expect(t).toContain('comparados com a mediana da sua idade e sexo num estudo da Apple , entre participantes que usam o relógio e não relataram doença do coração nem do pulmão')
    expect(html).toContain('href="https://www.apple.com/health/pdf/Development_of_Health_Age_DEC_2026.pdf"')
    for (const id of ['vo2max', 'vfc']) expect(L.idadeBio(completo()).fatores.find(f => f.id === id).refFonteUrl).toContain('apple.com/health/pdf')
    expect(L.idadeBio(medidoHa(100)).faltam.find(f => f.id === 'vo2max').pede).toBe('pede uma medida de VO₂ máx nos últimos 90\u00a0dias (caminhada ou corrida ao ar livre de 20\u00a0min)')
  })
  it('a HRV que entra é a da noite, com o estudo do risco e a régua da Apple', () => {
    const f = L.idadeBio(completo()).fatores.find(x => x.id === 'vfc')
    expect(f).toMatchObject({ nome: 'HRV da noite', fonteTxt: 'Hillebrand, Europace 2013', refFonteTxt: 'Apple, Health Age 2026', quandoTxt: '' })
    expect(f.baseTxt).toMatch(/^\d+ noites\.$/)
    // sem dormir com o relógio não há HRV da noite: o fator falta, e diz o que pede
    const semNoite = L.idadeBio(completo({ sono: () => null }))
    expect(semNoite.faltam.find(x => x.id === 'vfc').pede).toBe('pede 7 noites com HRV no último mês, dormindo com o relógio')
  })
  it('peso das metas: conta pela metade e aparece sem data', () => {
    const e1 = completo({ n: 200, diario: { pesos: [], metas: { pesoKg: 90 } } })
    expect(pesoEm(e1, DIA)).toMatchObject({ valor: 90, dia: null, fixo: true })
    expect(imcDe(e1)).toMatchObject({ quandoTxt: 'peso das metas, sem data', aviso: true, baseTxt: 'Peso das metas, sem data: conta pela metade.' })
    const medido = imcDe(completo({ n: 200, diario: { pesos: [{ dia: '2026-12-10', kg: 90 }] } }))
    expect(imcDe(e1).anos).toBeCloseTo(medido.anos / 2, 5)
    expect(medido).toMatchObject({ quandoTxt: 'medido em 10 dez', aviso: false, baseTxt: 'Medida de 10 dez.' })
  })
  it('peso medido há mais de 90 dias: a linha fechada já diz que conta metade', () => {
    const velho = imcDe(completo({ n: 200, diario: { pesos: [{ dia: '2026-08-01', kg: 90 }] } }))
    expect(velho).toMatchObject({ quandoTxt: 'medido há 141\u00a0dias, conta 50%', aviso: true })
  })
})

describe('quando não dá para estimar', () => {
  it('perfil incompleto: diz o que falta de verdade e oferece completar', () => {
    const por = perfil => R.idade(completo({ perfil })).por
    expect(por({ nascimento: null })).toBe('Falta o nascimento no seu perfil.')
    expect(por({ sexo: null })).toBe('Falta a tabela de referência no seu perfil.')
    expect(por({ nascimento: null, sexo: null })).toBe('Faltam o nascimento e a tabela de referência no seu perfil.')
    const e1 = completo({ perfil: { nascimento: null, sexo: null, alturaCm: null } })
    expect(R.idade(e1)).toMatchObject({ r: 'Ainda não sei' })
    expect(botoes(e1)).toBe('Completar o perfil')
    expect(ids(e1)).toEqual(['sem', 'como', 'fora'])
  })
  it('menor de 18: a conta não vale', () => {
    const e1 = completo({ perfil: { nascimento: '2012-01-01' } })
    expect(R.idade(e1)).toMatchObject({ r: 'Ainda não sei', por: 'Os estudos que sustentam esta conta são com adultos: ela começa a valer aos 18 anos.' })
    expect(ids(e1)).toEqual(['como', 'fora'])
  })
  it('poucos dados: diz quantas medidas tem e o que cada uma pede', () => {
    const e1 = fazerEstado({ n: 3 })
    expect(L.idadeBio(e1).estado).toBe('sem-dados')
    expect(R.idade(e1).por).toMatch(/^A conta pede 5 medidas, com VO₂ máx ou FC em repouso entre elas\. /)
    const t = textoDe(desenhar(e1))
    expect(t).toContain('pede 7 dias de FC em repouso no último mês')
    expect(L.idadeBio(e1).faltam.map(f => f.pede).join(' ')).toContain('pede 7\u00a0dias')            // juntos na quebra de linha
    expect(t).toContain('Registrar o peso')
    expect(botoes(e1)).toBe('')
  })
  it('muitas medidas, mas nenhuma das duas que sustentam a conta', () => {
    const e1 = fazerEstado({ n: 90, diario: PESO, mudar: o => { o.fcRepouso = null } })
    expect(L.idadeBio(e1).medidos.length).toBeGreaterThanOrEqual(5)
    expect(R.idade(e1).por).toBe('A conta não vale sem VO₂ máx ou FC em repouso, e os dois ainda faltam.')
  })
})

describe('o mês a mês e o que fica de fora', () => {
  it('um ponto a cada 30 dias, e o calendário anda junto', () => {
    const h = L.historico(completo())
    expect(h.length).toBeGreaterThanOrEqual(3)
    expect(h[h.length - 1].dia).toBe(DIA)
    expect(h[h.length - 1].idade).toBeGreaterThan(h[0].idade)
  })
  it('com menos de três meses, diz quando aparece', () => {
    expect(textoDe(desenhar(completo({ n: 40 })))).toContain('A evolução mês a mês aparece com 3 meses de dados.')
  })
  it('abre o último dia com medida antes do ponto', () => {
    const e1 = completo({ mudar: (o, d) => { o.vo2max = 44; return d === '2026-11-20' ? null : undefined } })
    expect(L.diaParaAbrir(e1, '2026-11-20')).toBe('2026-11-19')
    expect(L.diaParaAbrir(e1, '2020-01-01')).toBeNull()
  })
  it('o que fica de fora traz o valor típico e o porquê; sem medida é um traço', () => {
    const f = L.deFora(completo({ mudar: o => { o.vo2max = 44; o.ruido = null } }))
    expect(f.find(x => x.id === 'ruido').valorTxt).toBe('—')
    expect(f.find(x => x.id === 'spo2').valorTxt).toBe('96%')
    for (const x of f) expect(x.porque).toMatch(/\.$/)
  })
  it('a tela inteira desenha em todos os estados, sem número quebrado', () => {
    for (const x of [completo(), corpo(20), fazerEstado({ n: 1 }), completo({ perfil: { nascimento: null, sexo: null, alturaCm: null } }), completo({ perfil: { nascimento: '2012-01-01' } })]) {
      expect(textoDe(desenhar(x))).not.toMatch(/NaN|undefined|null|Infinity/)
    }
  })
  it('hoje sem a noite, a HRV e a FC em repouso: a estimativa segue com os dias que há', () => {
    const e1 = completo({ hoje: '2026-12-19', sono: (_, __, faltam) => (faltam ? {} : null), mudar: (o, _, __, faltam) => { o.vo2max = 44; if (!faltam) o.vfc = o.fcRepouso = undefined } })
    const [hoje, ontem] = [R.idade(e1).r, R.idade({ ...e1, dia: '2026-12-19' }).r].map(r => Number(/^\d+/.exec(r)[0]))
    expect(Math.abs(hoje - ontem)).toBeLessThanOrEqual(1)
    expect(textoDe(desenhar(e1))).not.toMatch(/NaN|undefined|null|Infinity/)
    expect(L.diaParaAbrir(e1, DIA)).toBe(DIA)
  })
  it('todo link de fonte abre fora, sem contar de onde veio', () => {
    for (const a of desenhar(completo()).match(/<a [^>]+>/g)) expect(a).toMatch(/target="_blank" rel="noreferrer"/)
  })
})
