// "QUE IDADE TEM O MEU CORPO?": a estimativa com a sua margem, o que falta para ela existir e de onde sai cada fator.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const DIA = '2026-12-20'
let e, area, L, R, pesoEm
vi.mock('../src/interface/loja.js', async original => ({ ...(await original()), useLoja: () => e }))
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/idade/leituras.js')
  ;({ pesoEm } = await import('../src/interface/leituras/idade.js'))
  R = await import('../src/interface/areas/idade/respostas.js')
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
    expect(r.fatos.map(f => f[0])).toEqual(['Calendário', 'Margem de erro'])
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
