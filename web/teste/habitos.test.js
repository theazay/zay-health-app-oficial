// "O QUE FALTA HOJE?": a água e os anéis, a origem da meta, os passos, os avisos de som, a atenção plena e a janela das metas.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

const DIA = '2026-12-20'
const ONTEM = '2026-12-19'
let e, area, L, R, M, Q, rascunho
vi.mock('../src/interface/loja.js', async original => ({ ...(await original()), useLoja: () => e }))
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/habitos/leituras.js')
  R = await import('../src/interface/areas/habitos/respostas.js')
  M = await import('../src/interface/leituras/medidas.js')
  Q = await import('../src/nucleo/consultas.js')
  area = (await import('../src/interface/areas/habitos/index.jsx')).default
  rascunho = await import('../src/nucleo/rascunho.js')
}, 30000)
beforeEach(() => rascunho.limparRascunhos())

const FECHADOS = { mover: 520, moverMeta: 500, exercicio: 32, exercicioMeta: 30, emPe: 12, emPeMeta: 12 }
/** Muda só o último dia (ou o dia que falta `k`). */
const noDia = (f, k = 0) => (o, _, __, faltam) => { if (faltam === k) f(o) }
/** O dia sem relógio: o motor também lê os anéis da energia ativa, do exercício e das horas em pé, então saem juntos. */
const DO_ANEL = { mover: 'energiaAtiva', exercicio: 'exercicioMin', emPe: 'emPeHoras' }
const semRelogio = o => { delete o.aneis; for (const k of Object.values(DO_ANEL)) o[k] = null }
const comAneis = (a, extra = {}) => fazerEstado({ mudar: noDia(o => { o.aneis = { ...FECHADOS, ...a }; for (const k of Object.keys(a)) if (a[k] === null) o[DO_ANEL[k]] = null }), ...extra })
const agua = (ml, dia = DIA) => ({ agua: ml ? [{ id: 'a', dia, hora: '08:00', ml }] : [] })
const resposta = estado => R.falta(estado)
const desenhar = estado => { e = estado; return renderToStaticMarkup(React.createElement(React.Fragment, null, ...area.partes.falta(estado, {}).map(p => React.createElement('section', { key: p.id }, p.frase, p.corpo)))) }
const janela = estado => { e = estado; return renderToStaticMarkup(area.janelas.aneis({}, estado).corpo) }

describe('o que falta', () => {
  it('soma a água e só os anéis abertos', () => {
    const r = resposta(comAneis({ mover: 351, emPe: 7 }, { diario: agua(500) }))
    expect(r).toMatchObject({ p: 'O que falta hoje?', r: 'Três coisas', tom: 'normal', fatos: [] })
    expect(r.por).toMatch(/^Faltam [\d,]+ L de água, 149 kcal de movimento e 5 h em pé\.$/)
  })
  it('uma coisa só, no singular', () => {
    expect(resposta(comAneis({ emPe: 11 }, { diario: agua(6000) }))).toMatchObject({ r: 'Uma coisa', por: 'Falta 1 h em pé.' })
  })
  it('tudo feito é "Nada", e é bom', () => {
    expect(resposta(comAneis({}, { diario: agua(6000) }))).toMatchObject({ r: 'Nada', tom: 'bom', por: 'Água na meta e os três anéis fechados.' })
  })
  it('anel sem medida nunca vira "Nada"', () => {
    const r = resposta(comAneis({ exercicio: null }, { diario: agua(6000) }))
    expect(r).toMatchObject({ r: 'Só a medida', tom: 'normal' })
    expect(r.por).toBe('Água na meta e dois anéis fechados. Exercício está sem medida.')
  })
  it('anel sem meta também não', () => {
    const e1 = fazerEstado({ mudar: o => { o.aneis = { ...FECHADOS, emPeMeta: null } }, diario: agua(6000) })
    expect(resposta(e1)).toMatchObject({ r: 'Só a meta', tom: 'normal' })
    expect(resposta(e1).por).toMatch(/Em pé está sem meta\.$/)
  })
  it('o que falta e o que não se sabe aparecem juntos', () => {
    expect(resposta(comAneis({ mover: 400, exercicio: null }, { diario: agua(6000) })).por).toBe('Faltam 100 kcal de movimento. Exercício está sem medida.')
  })
  it('sem meta nenhuma, só a água responde', () => {
    const e1 = fazerEstado({ mudar: o => { o.aneis = { mover: 400, exercicio: 20, emPe: 9 } }, diario: agua(500) })
    expect(resposta(e1)).toMatchObject({ r: 'A água', tom: 'normal' })
    expect(resposta(e1).por).toContain('Sem meta, os anéis não dizem quanto falta.')
  })
  it('num dia passado pergunta o que faltou, sem culpar a água que ninguém registrou', () => {
    const e1 = fazerEstado({ dia: ONTEM, mudar: noDia(o => { o.aneis = { ...FECHADOS, emPe: 11 } }, 1) })
    const r = resposta(e1)
    expect(r.p).toBe('O que faltou?')
    expect(r.r).toBe('Uma coisa')
    expect(r.por).toBe('Faltou 1 h em pé. Nenhuma água foi registrada neste dia.')
  })
  it('dia passado sem anel e sem água: "Sem registro", nunca "Nada"', () => {
    const e1 = fazerEstado({ dia: ONTEM, mudar: noDia(semRelogio, 1) })
    expect(resposta(e1)).toMatchObject({ r: 'Sem registro' })
    expect(resposta(e1).tom).not.toBe('bom')
  })
  it('relógio atrasado: a água é de hoje e os anéis de ontem não entram na conta', () => {
    const e1 = fazerEstado({ ate: ONTEM, dia: ONTEM, real: DIA, diario: agua(500) })
    const r = resposta(e1)
    expect(r.r).toBe('A água')
    expect(r.por).toContain('Os anéis de hoje ainda não chegaram do relógio; os de baixo são de ontem.')
    expect(r.por).not.toMatch(/kcal|em pé/)
  })
  it('água batida e anel nenhum: faltam os anéis, nunca "Nada"', () => {
    const r = resposta(fazerEstado({ mudar: noDia(semRelogio), diario: agua(6000) }))
    expect(r).toMatchObject({ r: 'Os anéis', tom: 'normal', por: 'A meta de água foi batida. Os anéis de hoje ainda não chegaram do relógio.' })
  })
  it('quem nunca teve relógio não ouve que os anéis vão chegar', () => {
    const nunca = extra => fazerEstado({ mudar: semRelogio, ...extra })
    for (const x of [nunca({ diario: agua(500) }), nunca({ diario: agua(6000) }), nunca({ dia: ONTEM }), nunca({ dia: ONTEM, diaD: DIA, hoje: ONTEM, diario: agua(500) })]) {
      expect(resposta(x).por).toMatch(/Os anéis precisam do relógio, e ainda não chegou nenhum dia dele\.$/)
      expect(resposta(x).por).not.toContain('ainda não chegaram')
    }
  })
  it('"+250 ml" fica na lista, mesmo num dia sem anel', () => {
    for (const x of [fazerEstado(), comAneis({}), fazerEstado({ mudar: semRelogio })]) expect(resposta(x).rapido).toMatchObject({ rotulo: '+250 ml' })
  })
})

/** Hoje já tem passos e anéis, mas ainda não a noite, a HRV nem a FC em repouso: o app abre em ontem, e hoje se abre pela seta. */
const semNoite = { hoje: ONTEM, sono: (d, _, faltam) => (faltam ? {} : null) }
const DE_HOJE = { mover: 351, moverMeta: 500, exercicio: 32, exercicioMeta: 30, emPe: 7, emPeMeta: 12 }
const hojeSemNoite = (extra = {}, aneis = DE_HOJE) => fazerEstado({
  ...semNoite, diario: agua(500), mudar: noDia(o => { o.vfc = o.fcRepouso = undefined; if (aneis) o.aneis = aneis; else semRelogio(o) }), ...extra,
})
/** O mesmo dia, visto da tela de ontem: a água já é a de hoje. */
const deOntem = aneis => hojeSemNoite({ dia: ONTEM, diaD: DIA, agoraMin: 920 }, aneis)

describe('o dia de hoje antes de a noite chegar', () => {
  const botoes = estado => { e = estado; return textoDe(renderToStaticMarkup(React.createElement(area.botoes.falta, {}))) }
  it('aberto, responde com os anéis de hoje', () => {
    const r = resposta(hojeSemNoite())
    expect(r).toMatchObject({ p: 'O que falta hoje?', r: 'Três coisas' })
    expect(r.por).toMatch(/149 kcal de movimento e 5 h em pé\.$/)
    expect(botoes(hojeSemNoite())).not.toContain('Ver os anéis de hoje')
  })
  it('na tela de ontem a resposta é a mesma, diz de quando são os anéis de baixo e leva até os de hoje', () => {
    const r = resposta(deOntem(DE_HOJE))
    expect(r.r).toBe('Três coisas')
    expect(r.por).toBe(`${resposta(hojeSemNoite()).por} Os anéis de baixo são de ontem.`)
    expect(r.por).not.toContain('não chegaram')
    expect(botoes(deOntem(DE_HOJE))).toContain('Ver os anéis de hoje')
  })
  it('só diz que os anéis não chegaram quando não chegaram mesmo', () => {
    expect(resposta(deOntem(null)).por).toContain('Os anéis de hoje ainda não chegaram do relógio; os de baixo são de ontem.')
    expect(botoes(deOntem(null))).not.toContain('Ver os anéis de hoje')
  })
  it('um dia entre a última noite e hoje já acabou: a água e os anéis dele são passado', () => {
    const meio = fazerEstado({ hoje: '2026-12-18', dia: ONTEM, mudar: (o, _, __, faltam) => { if (faltam < 2) o.vfc = o.fcRepouso = undefined } })
    expect(resposta(meio).p).toBe('O que faltou?')
  })
  it('a tela desenha sem número quebrado, com e sem anéis', () => {
    for (const x of [hojeSemNoite(), hojeSemNoite({}, null), deOntem(DE_HOJE), deOntem(null)]) expect(textoDe(desenhar(x))).not.toMatch(/NaN|undefined|null|Infinity/)
  })
  it('um aviso de som de hoje abre o dia de hoje', () => {
    const aviso = [{ secao: 'audio_exposure_event', inicio: `${DIA} 10:00:00 -0300`, dados: {} }]
    expect(L.avisosDeSom(hojeSemNoite({ dia: ONTEM, diaD: DIA, eventos: aviso }))[0]).toMatchObject({ dia: DIA, abre: true })
  })
})

describe('o normal desta pergunta', () => {
  const lerDe = x => d => x.dados.dias[d]
  it('é o dos 28 dias de antes, também nas medidas que não vêm todo dia', () => {
    const x = fazerEstado({ mudar: (o, _, i) => { o.fones = i % 2 ? undefined : 50 + i / 2; o.luzDiaMin = 20 + i; o.apoioDuplo = 24 + i / 10 }, dia: ONTEM })
    for (const id of ['fones', 'luzDiaMin', 'apoioDuplo', 'andares', 'ruido', 'emPeMin']) {
      expect(L.noDia(x, id).base.mediana, id).toBe(Q.linhaDeBase(lerDe(x), id, ONTEM, { janela: 28, minimo: 7 }).mediana)
    }
    expect(L.noDia(x, 'luzDiaMin').base.mediana).not.toBe(M.medida(x, 'luzDiaMin').base.mediana)
    expect(textoDe(desenhar(x))).toContain(`(${L.noDia(x, 'luzDiaMin').normalTxt})`)
  })
  it('com menos de 7 medidas nos 28 dias ainda não há normal', () => {
    const x = fazerEstado({ mudar: (o, _, __, faltam) => { if (faltam % 5) o.fones = undefined } })
    expect(L.noDia(x, 'fones')).toMatchObject({ base: null, faltam: 2 })
    expect(M.medida(x, 'fones').base).not.toBeNull()
  })
})

describe('os anéis', () => {
  const de = (a, id) => L.aneis(comAneis(a)).lista.find(x => x.id === id)
  it('o que foi feito e o que falta sempre somam a meta', () => {
    for (const mover of [0, 0.4, 120.5, 499.2, 499.9]) {
      const x = de({ mover }, 'mover')
      expect(x.estado).toBe('falta')
      expect(x.falta).toBeGreaterThanOrEqual(1)
      expect(Number(x.valorTxt) + x.falta).toBe(500)
    }
  })
  it('o anel aberto mostra o arredondado de sempre: 761,9 é 762, e 11 de 12 é 92%', () => {
    expect(de({ mover: 761.9, moverMeta: 800 }, 'mover')).toMatchObject({ valorTxt: '762', falta: 38, nota: '95% da meta' })
    expect(de({ emPe: 11 }, 'emPe')).toMatchObject({ valorTxt: '11', falta: 1, nota: '92% da meta' })
    expect(de({ emPe: 13, emPeMeta: 14 }, 'emPe').nota).toBe('93% da meta')
  })
  it('acima da meta está fechado e diz quanto passou', () => {
    expect(de({ mover: 565 }, 'mover')).toMatchObject({ estado: 'fechado', falta: 0, nota: 'fechado, 113%' })
    expect(de({ mover: 500 }, 'mover').nota).toBe('fechado')
  })
  it('o guia aberto pelo anel leva o número do anel', () => {
    const e1 = comAneis({ exercicio: 12, mover: 499.9 })
    expect(L.aneis(e1).lista.map(x => x.valor)).toEqual([499, 12, 12])
    expect(de({ mover: 565.4 }, 'mover').valor).toBe(565)
    expect(de({ mover: null }, 'mover').valor).toBeNull()
  })
  it('quase fechado não é 100%', () => { expect(de({ mover: 499.9 }, 'mover').nota).toBe('99% da meta') })
  it('sem valor não é zero', () => { expect(de({ mover: null }, 'mover')).toMatchObject({ estado: 'sem-medida', valorTxt: '—', falta: null }) })
  it('sem o bloco dos anéis, o motor lê a energia, o exercício e as horas em pé do dia', () => {
    const e1 = fazerEstado({ mudar: noDia(o => { delete o.aneis; o.energiaAtiva = 300 }) })
    expect(L.aneis(e1).lista[0]).toMatchObject({ estado: 'falta', valorTxt: '300', falta: 200 })
  })
  it('diz de onde vem a meta: do dia, a última do relógio ou a sua', () => {
    expect(L.aneis(fazerEstado()).origem.tipo).toBe('relogio')
    const semMeta = noDia(o => { o.aneis = { mover: 300, exercicio: 10, emPe: 8 } })
    expect(L.aneis(fazerEstado({ mudar: semMeta })).origem).toMatchObject({ tipo: 'herdada', texto: 'Contra as últimas metas que o relógio mandou, de 19 dez.' })
    const suas = [{ desde: DIA, moverMeta: 700, exercicioMeta: 40, emPeMeta: 10 }]
    const e1 = fazerEstado({ mudar: semMeta, diario: { metasAneis: suas } })
    expect(L.aneis(e1).origem).toMatchObject({ tipo: 'voce', texto: 'Contra as suas metas, que valem desde 20 dez.' })
    expect(L.aneis(e1).lista.map(x => x.meta)).toEqual([700, 40, 10])
  })
  it('sem anel nenhum, diz por quê', () => {
    const soDepois = (o, _, __, faltam) => { if (faltam > 5) semRelogio(o) }
    expect(L.semAneis(fazerEstado({ dia: '2026-12-01', mudar: soDepois }))).toBe('Os anéis começam em 15 dez, o primeiro dia que o relógio mediu.')
    expect(L.semAneis(fazerEstado({ mudar: noDia(semRelogio) }))).toBe('O relógio ainda não mandou os anéis de hoje.')
    expect(L.semAneis(fazerEstado({ mudar: semRelogio }))).toMatch(/primeiro dia de movimento/)
  })
})

describe('passos', () => {
  it('mostra as 24 horas e a mais ativa', () => {
    const e1 = fazerEstado()
    e1.dados.horas[DIA][17].passos = 2000
    const p = L.passos(e1)
    expect(p).toMatchObject({ porHora: true })
    expect(p.horas).toHaveLength(24)
    expect(p.frase).toMatch(/A hora mais ativa foi às 17h\.$/)
  })
  it('a hora 1 é "à 1h" e "da 1h às 2h"', () => {
    const e1 = fazerEstado()
    e1.dados.horas[DIA][1].passos = 5000
    expect(L.passos(e1).frase).toMatch(/A hora mais ativa foi à 1h\.$/)
    expect(L.passos(e1).horas.slice(0, 3).map(q => q.nome)).toEqual(['das 0h à 1h', 'da 1h às 2h', 'das 2h às 3h'])
  })
  it('sem a conta por hora, mostra as duas últimas semanas', () => {
    const e1 = fazerEstado()
    delete e1.dados.horas[DIA]
    expect(L.passos(e1)).toMatchObject({ porHora: false, temQuinzena: true })
    expect(L.passos(e1).quinzena).toHaveLength(14)
    expect(textoDe(desenhar(e1))).toContain('este dia não tem a conta por hora')
  })
  it('hora sem medida é nula, não zero', () => {
    const e1 = fazerEstado()
    e1.dados.horas[DIA][3] = null
    expect(L.passos(e1).horas[3].v).toBeNull()
  })
  it('sem passos no dia', () => { expect(L.passos(fazerEstado({ mudar: noDia(o => { o.passos = null }) })).frase).toBe('Sem passos neste dia.') })
})

describe('som e atenção plena', () => {
  const som = (dia, hora) => ({ secao: 'audio_exposure_event', inicio: `${dia} ${hora}:00 -0300`, dados: {} })
  const plena = (dia, hora = '22:05') => ({ secao: 'mindful_session', inicio: `${dia} ${hora}:00 -0300`, dados: {} })
  it('os avisos de som vêm do mais novo ao mais velho, juntos por dia, e só abre dia com dado', () => {
    const e1 = fazerEstado({ n: 10, eventos: [som('2026-12-15', '20:00'), som('2026-12-15', '21:00'), som('2026-12-18', '19:00'), som('2026-06-01', '10:00')] })
    const x = L.avisosDeSom(e1)
    expect(x.map(a => a.dia)).toEqual(['2026-12-18', '2026-12-15', '2026-06-01'])
    expect(x[1].n).toBe(2)
    expect(x.map(a => a.abre)).toEqual([true, true, false])
  })
  it('aviso sem horário não derruba a tela', () => {
    expect(() => desenhar(fazerEstado({ eventos: [{ secao: 'audio_exposure_event', inicio: null, dados: {} }] }))).not.toThrow()
  })
  it('conta as sessões até o dia que se olha', () => {
    const eventos = [plena('2026-12-18'), plena('2026-12-10'), plena('2026-10-25'), plena('2026-12-19')]
    expect(L.atencaoPlena(fazerEstado({ eventos })).frase).toBe('4 sessões até este dia, 3 nos últimos 30\u00a0dias.')
    expect(L.atencaoPlena(fazerEstado({ eventos, dia: '2026-12-15' })).frase).toBe('2 sessões até este dia, 1 nos últimos 30\u00a0dias.')
    expect(L.atencaoPlena(fazerEstado()).frase).toBe('Nenhuma sessão até este dia.')
  })
  it('sintoma, remédio, ciclo e estado de espírito nunca aparecem', () => {
    const eventos = ['symptoms', 'medications', 'cycleTracking', 'stateOfMind'].map(secao => ({ secao, inicio: `${DIA} 10:00:00 -0300`, dados: { name: 'SEGREDO' } }))
    expect(desenhar(fazerEstado({ eventos }))).not.toContain('SEGREDO')
  })
})

describe('a tela inteira', () => {
  it('desenha com tudo, com quase nada e com o perfil vazio', () => {
    for (const x of [fazerEstado(), fazerEstado({ n: 1 }), fazerEstado({ perfil: { nascimento: null, sexo: null, alturaCm: null } }), fazerEstado({ mudar: o => { for (const k of Object.keys(o)) delete o[k]; o.passos = 4000 } })]) {
      const t = textoDe(desenhar(x))
      expect(t).not.toMatch(/NaN|undefined|null|Infinity/)
    }
  })
  it('a medida que hoje não veio diz em quantos dias existe', () => {
    expect(textoDe(desenhar(fazerEstado({ n: 20, mudar: noDia(o => { o.fones = null }) })))).toContain('Volume nos fones: 19 dias com medida, mas não neste.')
  })
  it('sem nada do jeito de andar, um aviso no lugar de quatro quadros vazios', () => {
    const semMarcha = o => { for (const k of ['velocidadeCaminhada', 'passadaCm', 'apoioDuplo', 'assimetria']) o[k] = null }
    expect(textoDe(desenhar(fazerEstado({ mudar: semMarcha })))).toContain('Sem medida do jeito de andar')
  })
})

describe('a janela das metas', () => {
  const metas = n => Array.from({ length: n }, (_, k) => ({ desde: `2026-${String(k + 1).padStart(2, '0')}-10`, moverMeta: 500 + k, exercicioMeta: 30, emPeMeta: 12 }))
  it('começa com as metas de agora e a data de hoje', () => {
    const html = janela(fazerEstado())
    for (const v of ['500', '30', '12', '20/12/2026']) expect(html).toContain(`value="${v}"`)
  })
  it('a data de hoje não fica presa: o rascunho aberto na véspera vale a partir do dia que já virou', () => {
    rascunho.guardarRascunho('hab-metas', { desde: null, moverMeta: '600', exercicioMeta: '30', emPeMeta: '12' })
    expect(janela(fazerEstado())).toContain('value="20/12/2026"')
    expect(janela(fazerEstado({ real: '2026-12-21' }))).toContain('value="21/12/2026"')
    // a data que a pessoa escolheu continua a dela, e a que está pela metade não vira hoje
    rascunho.guardarRascunho('hab-metas', { desde: '2026-12-01', moverMeta: '600', exercicioMeta: '30', emPeMeta: '12' })
    expect(janela(fazerEstado({ real: '2026-12-21' }))).toContain('value="01/12/2026"')
    rascunho.guardarRascunho('hab-metas', { desde: '', moverMeta: '600', exercicioMeta: '30', emPeMeta: '12' })
    expect(janela(fazerEstado())).not.toContain('value="20/12/2026"')
  })
  it('sem meta conhecida, os campos vêm vazios', () => {
    expect(janela(fazerEstado({ mudar: o => { delete o.aneis } })).match(/value=""/g)).toHaveLength(3)
  })
  it('avisa quando já há metas na data, e até quando o relógio mandou as dele', () => {
    expect(textoDe(janela(fazerEstado({ diario: { metasAneis: [{ desde: DIA, moverMeta: 500, exercicioMeta: 30, emPeMeta: 12 }] } })))).toContain('salvar troca as de lá')
    expect(textoDe(janela(fazerEstado()))).toContain('O relógio mandou metas até 20 dez. Nos dias em que ele manda, valem as dele.')
  })
  it('lista as trocas da mais nova à mais velha, cinco de cada vez', () => {
    const html = janela(fazerEstado({ diario: { metasAneis: metas(7) } }))
    expect(html.match(/aria-label="Remover as metas de/g)).toHaveLength(5)
    expect(html.indexOf('10 jul')).toBeLessThan(html.indexOf('10 jun'))
    expect(textoDe(html)).toContain('Ver as 7 trocas')
  })
  it('o que foi digitado e não salvo continua lá, e o botão diz isso', () => {
    rascunho.guardarRascunho('hab-metas', { desde: '2026-12-01', moverMeta: '777', exercicioMeta: '', emPeMeta: '9' })
    rascunho.guardarRascunho('hab-metas-aberto', true)
    expect(janela(fazerEstado())).toContain('value="777"')
    expect(textoDe(desenhar(fazerEstado()))).toContain('Continuar as metas')
  })
  it('os títulos não pulam nível: a janela é h2, e dentro dela vem h3', () => {
    const html = janela(fazerEstado({ diario: { metasAneis: metas(2) } }))
    expect(html).toContain('<h3>Metas que você já pôs</h3>')
    expect(html).not.toMatch(/<h[456]/)
  })
  it('nenhum controle nativo', () => { expect(janela(fazerEstado())).not.toMatch(/<select|<details|<datalist|type="(date|time|checkbox|number)"/) })
})
