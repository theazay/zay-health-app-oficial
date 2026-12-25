// SONO: "Dormi bem?" e "Durmo na mesma hora?". Dados inventados; o que se cobra é o que já quebrou uma vez.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { duracaoH, somarDias } from '../src/nucleo/consultas.js'
import { faixaDe } from '../src/interface/leituras/base.js'
import { fazerEstado, fingirNavegador, noite } from './apoio.js'

let S, R, G, M, AREA
beforeAll(async () => {
  fingirNavegador(vi)
  S = await import('../src/interface/areas/sono/leituras.js')
  R = await import('../src/interface/areas/sono/respostas.js')
  G = await import('../src/interface/areas/sono/graficos.jsx')
  M = await import('../src/interface/leituras/medidas.js')
  AREA = (await import('../src/interface/areas/sono/index.jsx')).default
}, 30000)

const HOJE = '2026-12-20'
const TELA = { estreita: false, mini: false }
/** Todas as noites iguais, menos a última. */
const comUltima = (ultima, sempre = { deitou: -45, horas: 7.4 }, resto = {}) => fazerEstado({ sono: (_, __, faltam) => (faltam ? sempre : ultima), ...resto })
/** Troca os trechos da última noite por outros, mantendo a noite que o motor calculou. */
const comTrechos = (e, trechos) => ({ ...e, dados: { ...e.dados, trechosSono: trechos } })

describe('Dormi bem?', () => {
  it('noite no costume é "Sim", com a diferença dita e as fases no costume', () => {
    const x = R.dormi(comUltima({ deitou: -45, horas: 7.4 }))
    expect(x).toMatchObject({ r: 'Sim', tom: 'bom' })
    expect(x.por).toContain('perto do seu normal')
    expect(x.por).toContain('no costume')
  })
  it('noite curta nas duas medidas é "Mal"', () => {
    const x = R.dormi(comUltima({ deitou: 150, horas: 3 }))
    expect(x).toMatchObject({ r: 'Mal', tom: 'ruim' })
    expect(x.por).toMatch(/a menos que o seu normal/)
  })
  it('menos de 6 horas nunca é "Sim", nem para quem dorme sempre pouco', () => {
    const x = R.dormi(comUltima({ deitou: 0, horas: 5 }, { deitou: 0, horas: 5 }))
    expect(x).toMatchObject({ r: 'Mais ou menos', tom: 'normal' })
    expect(x.por).toContain('Menos de 6 horas é pouco, mesmo sendo o seu costume.')
  })
  it('noite só na cama do iPhone não é sono: sem "Sim", sem fases, sem eficiência', () => {
    const e = comUltima({ deitou: -40, horas: 7.5, soNaCama: true })
    const x = R.dormi(e)
    expect(x).toMatchObject({ r: 'Só na cama', tom: 'sem', fatos: [['Na cama', '7h30']] })
    expect(AREA.partes.dormi(e, TELA).filter(Boolean).map(p => p.id)).toEqual(['noite'])
  })
  it('noite que ainda não chegou e noite passada sem registro dizem coisas diferentes', () => {
    const hoje = R.dormi(comUltima(null))
    expect(hoje).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(hoje.por).toContain('ainda não chegou')
    const passado = R.dormi(fazerEstado({ dia: '2026-12-10', sono: d => (d === '2026-12-10' ? null : {}) }))
    expect(passado).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(passado.por).not.toContain('ainda não chegou')
  })
  it('sem sete noites antes não há "Sim": diz quantas faltam', () => {
    const e = fazerEstado({ n: 4 })
    const x = R.dormi(e)
    expect(x).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(x.por).toContain('Com mais 4 noites')
    expect(S.normaisDaNoite(e)).toBeNull()
    expect(AREA.partes.dormi(e, TELA).filter(Boolean).map(p => p.id)).toEqual(['noite', 'fases'])
  })
  it('noite inteira sem estágio não vira profundo e REM de zero minuto', () => {
    const base = comUltima({ deitou: -45, horas: 7.4 })
    const n = base.noites[HOJE]
    const e = { ...base, noites: { ...base.noites, [HOJE]: { ...n, profundoH: 0, remH: 0, coreH: 0, semEstagioH: n.dormidoH } } }
    const x = R.dormi(e)
    expect(x.r).toBe('Sim')
    expect(x.por).toContain('sem as fases')
    expect(S.noiteMedida(e).fases).toBeNull()
  })
  it('longe da mediana mas dentro do que costuma variar: diz as duas coisas, e a resposta segue "Sim"', () => {
    const e = fazerEstado({ sono: (_, i, faltam) => ({ deitou: -45, horas: faltam ? 7.4 + [-1.2, 0, 1.2][i % 3] : 6.8 }) })
    const x = R.dormi(e)
    expect(M.medida(e, 'dormidoH').leitura).toBe('no seu normal')
    expect(x.por).toMatch(/^Você dormiu 6h39, \d+ min a menos que o seu normal, dentro do que costuma variar\./)
    expect(R.dormi(comUltima({ deitou: 0, horas: 6.3 })).por).not.toContain('costuma variar')
  })
  it('um pouco abaixo nas duas é "Mais ou menos"; "Mal" pede as duas bem abaixo', () => {
    const e = { ...comUltima({ deitou: -45, horas: 7.4 }) }
    const n = e.noites[HOJE]
    const com = (sono, reparador) => ({ ...e, noites: { ...e.noites, [HOJE]: { ...n, dormidoH: n.dormidoH - sono, remH: n.remH - reparador } } })
    expect(R.dormi(com(0.35, 0.17))).toMatchObject({ r: 'Mais ou menos', tom: 'normal' })
    expect(R.dormi(com(0.35, 0.17)).por).toContain('O REM veio curto.')
    expect(R.dormi(com(0.6, 0.4))).toMatchObject({ r: 'Mal', tom: 'ruim' })
  })
  it('a frase das fases nunca desmente os números logo abaixo: nomeia a que saiu, para o lado que saiu', () => {
    const e = comUltima({ deitou: -45, horas: 7.4 })
    const n = e.noites[HOJE]
    const [p, r] = [n.profundoH, n.remH]
    const frase = (profundoH, remH) => /(?: O sono profundo| O REM| Somados).*$/.exec(R.dormi({ ...e, noites: { ...e.noites, [HOJE]: { ...n, profundoH, remH } } }).por)[0].trim()
    expect(frase(p, r)).toBe('O sono profundo e o REM ficaram no costume.')
    expect(frase(p - 0.25, r + 0.5)).toBe('O REM veio mais longo que o costume e o sono profundo, mais curto.')
    expect(frase(p + 0.5, r - 0.25)).toBe('O sono profundo veio mais longo que o costume e o REM, mais curto.')
    expect(frase(p - 0.3, r)).toBe('O sono profundo veio curto.')
    expect(frase(p, r + 0.4)).toBe('O REM veio mais longo que o costume.')
    expect(frase(p - 0.3, r - 0.3)).toBe('O sono profundo e o REM vieram curtos.')
    expect(frase(p + 0.4, r + 0.4)).toBe('O sono profundo e o REM vieram mais longos que o costume.')
    // cada uma dentro do que costuma variar, e só a soma saiu
    expect(frase(p - 0.1, r - 0.1)).toBe('Somados, o sono profundo e o REM vieram um pouco curtos.')
    expect(frase(p + 0.1, r + 0.1)).toBe('Somados, o sono profundo e o REM passaram um pouco do costume.')
  })
  it('a frase das fases e as medidas concordam em 120 noites', () => {
    const e = fazerEstado({ n: 160 })
    let fora = 0
    for (let k = 0; k < 120; k += 1) {
      const x = { ...e, dia: somarDias(HOJE, -k) }
      const lados = ['profundoH', 'remH'].map(id => M.medida(x, id).lado)
      expect(/ficaram no costume/.test(R.dormi(x).por), x.dia).toBe(lados.every(l => l === 'dentro') && M.medida(x, 'reparadorH').lado === 'dentro')
      if (lados.some(l => l !== 'dentro')) fora += 1
    }
    expect(fora).toBeGreaterThan(5)
  })
  it('a diferença é a das horas escritas: 8h02 contra 7h02 é 1h00, e 7h59 contra a meta de 8 h falta 1 min', () => {
    const e = comUltima({ deitou: -45, horas: 7.4 })
    const meta = { ...e, dados: { ...e.dados, eventos: [{ secao: 'sleep_duration_goal', inicio: `${HOJE} 08:00:00 -0300`, resumo: '8' }] } }
    const com = (base, minutos) => ({ ...base, noites: Object.fromEntries(Object.entries(e.noites).map(([d, n]) => [d, { ...n, dormidoH: (d === HOJE ? minutos : 422.4) / 60 }])) })
    expect(R.dormi(com(e, 481.6)).por).toMatch(/^Você dormiu 8h02, 1h00 a mais que o seu normal\./)
    expect(S.noiteMedida(com(meta, 479.4)).meta).toBe('Faltaram 1 min para a meta de sono do iPhone, de 8 h.')
    expect(S.noiteMedida(com(meta, 479.6)).meta).toBe('Você cumpriu a meta de sono do iPhone, de 8 h.')
  })
  it('hoje já tem passos e ainda não tem a noite: ela "ainda não chegou", na resposta, na seção e nos dois gráficos', () => {
    const e = { ...comUltima(null), hoje: '2026-12-19' }
    expect(R.dormi(e)).toMatchObject({ p: 'Dormi bem?', r: 'Ainda não sei' })
    expect(R.dormi(e).por).toMatch(/^A noite ainda não chegou do iPhone\./)
    const [p] = AREA.partes.dormi(e, TELA)
    expect(p.corpo.props.estado).toBe('nao-chegou')
    expect(S.horarios(e).noites.at(-1)).toMatchObject({ dia: HOJE, n: null, falta: 'Ainda não chegou' })
    expect(S.ultimasNoites(e).noites.at(-1).falta).toBe('Ainda não chegou')
    expect(R.horario(e).r).toBe('Sim')
    expect(S.horarios(e).semana).toMatch(/^Nos últimos 7 dias/)
    const antes = fazerEstado({ sono: d => (d === '2026-12-10' ? null : {}) })
    expect(S.horarios(antes).noites.find(x => x.dia === '2026-12-10').falta).toBe('Sem registro')
  })
  it('quando o relógio vira, a semana do dia aberto deixa de ser "os últimos 7 dias"', () => {
    const e = { ...comUltima({}), hoje: '2026-12-18' }
    expect(S.horarios(e).semana).toMatch(/^Nos últimos 7 dias/)
    expect(S.horarios({ ...e, real: '2026-12-21' }).semana).toMatch(/^Nos 7 dias até este/)
    expect(S.horarios({ ...e, dia: '2026-12-19' }).semana).toMatch(/^Nos 7 dias até este/)
  })
  it('os cochilos aparecem com o horário de cada um', () => {
    const base = comUltima({ deitou: -45, horas: 7.4 })
    const cochilos = [{ inicio: `${HOJE} 14:10:00 -0300`, fim: `${HOJE} 14:40:00 -0300` }, { inicio: `${HOJE} 20:05:00 -0300`, fim: `${HOJE} 20:30:00 -0300` }]
    const com = lista => R.dormi({ ...base, noites: { ...base.noites, [HOJE]: { ...base.noites[HOJE], cochilos: lista } } }).fatos.find(f => f[0] === 'Cochilos')[1]
    expect(com([])).toBe('nenhum')
    expect(com(cochilos.slice(0, 1))).toBe('14:10 a 14:40')
    expect(com(cochilos)).toBe('2, 14:10 a 14:40 e 20:05 a 20:30')
  })
})

describe('o seu normal da noite', () => {
  it('"entre X e Y" não inclui a noite que a resposta diz estar fora dele', () => {
    const base = fazerEstado({ sono: (_, i) => ({ deitou: -45, horas: 7.4 + [-0.4, 0, 0.4][i % 3] }) })
    const [de] = faixaDe(M.medida(base, 'dormidoH').base)
    const com = horas => ({ ...base, noites: { ...base.noites, [HOJE]: { ...base.noites[HOJE], dormidoH: horas } } })
    const nota = e => S.normaisDaNoite(e)[0].nota
    const fora = com(de - 0.001)              // já está fora, e ainda se escreve igual ao limite
    expect([M.medida(fora, 'dormidoH').lado, duracaoH(de - 0.001)]).toEqual(['abaixo', duracaoH(de)])
    expect(nota(fora)).toBe(nota(com(de + 0.001)).replace(duracaoH(de), duracaoH(de + 1 / 60)))
    expect(nota(fora)).not.toBe(nota(com(de + 0.001)))
  })
})

describe('a fita da noite', () => {
  it('só entram os trechos da fonte da noite: dois aparelhos não se sobrepõem', () => {
    const base = comUltima({ deitou: -45, horas: 7.4 })
    const e = comTrechos(base, [...base.dados.trechosSono, ...noite(HOJE, { deitou: -20, horas: 6, fonte: 'Outro app' })])
    const t = S.trechosDaNoite(e, base.noites[HOJE])
    expect(t.length).toBe(S.trechosDaNoite(base, base.noites[HOJE]).length)
    for (let i = 1; i < t.length; i += 1) expect(t[i].de).toBeGreaterThanOrEqual(t[i - 1].ate)
  })
  it('o buraco entre dois trechos aparece como "sem registro", e meio minuto não', () => {
    const virada = [0, 0]
    const b = S.comBuracos([{ de: -30, ate: 0, fase: 'core', virada }, { de: 0.5, ate: 20, fase: 'rem', virada }, { de: 50, ate: 90, fase: 'core', virada }])
    expect(b.map(x => x.fase)).toEqual(['core', 'rem', 'vazio', 'core'])
  })
  it('na noite em que o horário de verão acaba nenhum trecho some nem encavala, e a leitura diz a hora do relógio', () => {
    const DIA = '2026-11-01'
    const t = (inicio, fim, estagio) => ({ inicio, fim, estagio, fonte: 'Watch' })
    const trechos = [
      t('2026-10-31 23:00:00 -0400', `${DIA} 00:40:00 -0400`, 'Core'), t(`${DIA} 00:40:00 -0400`, `${DIA} 01:40:00 -0400`, 'Deep'),
      t(`${DIA} 01:40:00 -0400`, `${DIA} 01:20:00 -0500`, 'REM'), t(`${DIA} 01:20:00 -0500`, `${DIA} 06:00:00 -0500`, 'Core'),
    ]
    const n = { dia: DIA, inicio: trechos[0].inicio, fim: trechos[3].fim, fonte: 'Watch' }
    const fita = S.comBuracos(S.trechosDaNoite({ dados: { trechosSono: trechos } }, n))
    expect(fita.map(b => [b.fase, b.ate - b.de])).toEqual([['core', 100], ['profundo', 60], ['rem', 40], ['core', 280]])
    for (let i = 1; i < fita.length; i += 1) expect(fita[i].de).toBe(fita[i - 1].ate)
    expect([-60, 0, 60, 120, 180, 420].map(m => S.horaNaFita(fita, m))).toEqual(['23:00', '00:00', '01:00', '01:00', '02:00', '06:00'])
    const html = renderToStaticMarkup(React.createElement(G.Fita, { blocos: fita, altura: 120 }))
    expect(html.match(/>\d\dh</g)).toEqual(['>23h<', '>00h<', '>01h<', '>01h<', '>02h<', '>03h<', '>04h<', '>05h<', '>06h<'])
  })
  it('nas outras noites a fita continua na hora do relógio', () => {
    const e = comUltima({ deitou: -45, horas: 7.4 })
    for (const b of S.noiteMedida(e).blocos) expect(b.virada).toEqual([0, 0])
    expect(S.horaNaFita(S.noiteMedida(e).blocos, S.noiteMedida(e).blocos[0].de)).toBe('23:15')
  })
  it('noite com fases contadas e sem trechos não quebra: a fita fica sem blocos', () => {
    const e = comTrechos(comUltima({}), [])
    expect(S.noiteMedida(e).blocos).toEqual([])
    expect(S.noiteMedida(e).fases.length).toBe(4)
  })
  it('as horas do eixo são cheias e ficam a 54 px ou mais uma da outra', () => {
    for (const largura of [260, 400, 960, 2900]) {
      const h = G.horasDoEixo(-65, 356, largura)
      expect(h.every(m => m % 60 === 0)).toBe(true)
      expect(h.length).toBeGreaterThan(0)
      for (let i = 1; i < h.length; i += 1) expect(((h[i] - h[i - 1]) / 421) * largura).toBeGreaterThanOrEqual(54)
    }
  })
  it('a data da noite leva o mês e o ano só quando mudam', () => {
    expect(S.nomeDaNoite('2026-12-20', HOJE)).toBe('19 para 20 dez')
    expect(S.nomeDaNoite('2026-12-01', HOJE)).toBe('30 nov para 1 dez')
    expect(S.nomeDaNoite('2026-01-01', HOJE)).toBe('31 dez 2025 para 1 jan')
    expect(S.nomeDaNoite('2025-12-25', HOJE)).toBe('24 para 25 dez 2025')
  })
})

describe('a meta de sono do iPhone', () => {
  const meta = (inicio, resumo) => ({ secao: 'sleep_duration_goal', inicio, resumo })
  it('vale a que estava em vigor no dia, e a frase diz quanto faltou', () => {
    const e = comUltima({ deitou: 0, horas: 6 }, undefined, { eventos: [meta('2026-11-01 08:00:00 -0300', '7'), meta('2026-12-01 08:00:00 -0300', '8')] })
    expect(S.metaDeSono(e)).toBe(8)
    expect(S.metaDeSono({ ...e, dia: '2026-11-20' })).toBe(7)
    expect(S.noiteMedida(e).meta).toMatch(/^Faltaram .* para a meta de sono do iPhone, de 8 h\.$/)
  })
  it('sem meta, sem número ou sem data: nada é dito', () => {
    expect(S.metaDeSono(comUltima({}))).toBeNull()
    expect(S.metaDeSono(comUltima({}, undefined, { eventos: [meta('2026-12-01 08:00:00 -0300', 'x'), meta(null, '8')] }))).toBeNull()
  })
})

describe('Durmo na mesma hora?', () => {
  it('sempre na mesma hora é "Sim"; horário que pula de madrugada para manhã, não', () => {
    expect(R.horario(comUltima({ deitou: -45, horas: 7.4 }))).toMatchObject({ r: 'Sim', tom: 'bom' })
    const pulando = fazerEstado({ sono: (_, i) => ({ deitou: i % 2 ? -60 : 240, horas: 6 }) })
    expect(R.horario(pulando)).toMatchObject({ r: 'Ainda não', tom: 'ruim' })
  })
  it('índice alto não basta para o "Sim" se a maioria das noites começou longe do costume', () => {
    const x = R.horario(fazerEstado({ sono: (_, i) => ({ deitou: [-90, -45, 0][i % 3] - 1, horas: 7.4 }) }))
    expect(x.r).not.toBe('Sim')
  })
  it('com menos de 7 noites não há costume', () => {
    const e = fazerEstado({ n: 5 })
    expect(R.horario(e)).toMatchObject({ r: 'Ainda não sei', tom: 'sem' })
    expect(S.horarios(e)).toMatchObject({ janela: null, com: 5 })
    expect(S.horarios(e).noites.length).toBe(14)
  })
  it('sono de tarde é lido pela data em que começou, não pela hora', () => {
    // deitou 17h e acordou 23h do mesmo dia: a barra tem 6 horas, não 30
    const u = S.horarios(comUltima({ deitou: 17 * 60, horas: 6 })).noites.pop()
    expect(Math.round(u.fim - u.ini)).toBe(360)
  })
  it('noite só na cama entra com o tempo na cama, e noite sem registro continua vazia', () => {
    const e = fazerEstado({ sono: (_, __, faltam) => (faltam === 1 ? null : faltam === 0 ? { deitou: -40, horas: 7.5, soNaCama: true } : {}) })
    const [ontem, hoje] = S.horarios(e).noites.slice(-2)
    expect(ontem.n).toBeNull()
    expect(hoje).toMatchObject({ naCama: true, h: 7.5 })
    const u = S.ultimasNoites(e).noites
    expect(u.length).toBe(14)
    expect(u[13].partes).toEqual([{ id: 'cama', h: 7.5 }])
    expect(u[12]).toMatchObject({ partes: [], total: null })
  })
  it('a frase da semana pede 3 noites e muda de nome num dia passado', () => {
    const e = fazerEstado({ sono: (_, __, faltam) => (faltam < 7 ? { deitou: 20, horas: 7 } : { deitou: -45, horas: 7.4 }) })
    expect(S.horarios(e).semana).toMatch(/^Nos últimos 7 dias você dormiu 1h05 mais tarde que o costume/)
    expect(S.horarios({ ...e, dia: '2026-12-18' }).semana).toMatch(/^Nos 7 dias até este/)
    expect(S.horarios(fazerEstado({ sono: (_, __, faltam) => (faltam < 5 ? null : {}) })).semana).toBeNull()
  })
  it('só se abre dia que tem noite', () => {
    const e = fazerEstado({ sono: (_, __, faltam) => (faltam === 1 ? null : {}) })
    expect(S.podeAbrir(e, HOJE)).toBe(true)
    expect(S.podeAbrir(e, '2026-12-19')).toBe(false)
    expect(S.podeAbrir(e, '2020-01-01')).toBe(false)
  })
})

describe('contas nos extremos', () => {
  it('sem nenhum dia, as duas respostas existem e nenhuma é boa', () => {
    const e = fazerEstado({ n: 0 })
    for (const id of ['dormi', 'horario']) expect(AREA.respostas[id](e).tom, id).toBe('sem')
    expect(AREA.partes.horario(e, TELA)).toEqual([])
  })
  it('nenhuma frase tem travessão nem número quebrado', () => {
    for (const e of [comUltima({}), comUltima({ deitou: 150, horas: 3 }), fazerEstado({ n: 5 }), fazerEstado({ n: 400 })]) {
      const textos = [R.dormi(e), R.horario(e)].flatMap(x => [x.r, x.por, ...x.fatos.flat()]).concat(S.horarios(e).semana || '')
      for (const t of textos) expect(t).not.toMatch(/—|NaN|undefined|null|\d\.\d/)
    }
  })
})
