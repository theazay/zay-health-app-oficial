// "ESTOU FICANDO DOENTE?": a resposta nunca promete o que as medidas não dizem, e cada marca da pessoa conta.
import React from 'react'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'
import { alertaDoDia, calibrar, episodios } from '../src/motor/alerta.js'
import { somarDias } from '../src/nucleo/consultas.js'

let tela = null            // o estado que `useLoja` entrega às seções
let ia = null
let marcar = null          // o que a loja faz com uma marca
vi.mock('../src/interface/loja.js', async original => {
  const l = await original()
  return { ...l, useLoja: () => tela, estado: () => tela, acoes: { ...l.acoes, marcar: (...a) => marcar(...a) } }
})
// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
const { desenhados } = vi.hoisted(() => ({ desenhados: [] }))
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('../src/nucleo/ia-loja.js', () => ({ useEstadoIA: () => ia, lerIA() {}, guardarIA() {} }))

let L, M, area
const queixas = []       // o que o React reclamou, fora o aviso de que não há tela para medir
beforeAll(async () => {
  fingirNavegador(vi)
  vi.spyOn(console, 'error').mockImplementation(m => { if (!/useLayoutEffect does nothing on the server/.test(String(m))) queixas.push(String(m)) })
  L = await import('../src/interface/areas/alerta/leituras.js')
  M = await import('../src/interface/leituras/medidas.js')
  area = (await import('../src/interface/areas/alerta/index.jsx')).default
})
afterAll(() => expect(queixas).toEqual([]))
const HOJE = '2026-12-20'
const dia = k => somarDias(HOJE, -k)
const DOENTE = { fcRepouso: 66, vfc: 34, tempPulso: 36.7, respiracao: 17, spo2: 93 }
const NORMAL = { fcRepouso: 53, vfc: 58, tempPulso: 35.6, respiracao: 14.3, spo2: 97 }
/** `quando`: há quantos dias (lista) o corpo saiu do normal. */
const estado = (quando = [], mais = {}) => fazerEstado({ n: 60, mudar: (o, _, __, faltam) => { if (quando.includes(faltam)) Object.assign(o, DOENTE) }, ...mais })
const responder = e => area.respostas.doente(e)
const desenhar = e => { tela = e; return area.partes.doente(e, {}).map(p => ({ ...p, html: renderToString(p.corpo), texto: textoDe(renderToString(p.corpo)) })) }
const parte = (e, id) => desenhar(e).find(p => p.id === id)
const botoes = e => { tela = e; return renderToString(React.createElement(area.botoes.doente)) }

describe('a resposta', () => {
  it('dia comum: não parece, com a chance e o aviso de que é estimativa', () => {
    const r = responder(estado())
    expect(r).toMatchObject({ p: 'Estou ficando doente?', r: 'Não parece', tom: 'bom' })
    expect(r.fatos[0][0]).toBe('Chance')
    expect(r.rodape).toMatch(/não um diagnóstico/)
  })
  it('vários sinais juntos: parece que sim, com conselho de descanso e nunca ordem médica', () => {
    const r = responder(estado([0, 1]))
    expect(r).toMatchObject({ r: 'Parece que sim', tom: 'ruim', por: 'Vários sinais saíram juntos do seu normal: o corpo pode estar combatendo algo. Descanse, beba água e observe como você se sente.' })
    expect(JSON.stringify(r)).not.toMatch(/médico|remédio|diagnosticad/i)
  })
  it('num dia passado a pergunta e a frase vão para o passado, sem conselho', () => {
    const r = responder(estado([10, 11], { dia: dia(10) }))
    expect(r.p).toBe('Estava ficando doente?')
    expect(r.por).toBe('Vários sinais saíram juntos do seu normal neste dia: o corpo podia estar combatendo algo.')
    expect(r.por).not.toMatch(/Descanse|beba/)
  })
  it('a estimativa não crava 0% nem 100%', () => {
    expect([0, 0.004, 0.006, 0.25, 0.994, 0.996, 1].map(L.chanceTxt)).toEqual(['menos de 1%', 'menos de 1%', '1%', '25%', '99%', 'mais de 99%', 'mais de 99%'])
  })
  it('um sinal só, sozinho, não preocupa, e a frase diz qual', () => {
    const com = vfc => fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f < 2) Object.assign(o, NORMAL, { vfc, respiracao: 14.6, tempPulso: 35.7, spo2: 96 }); if (f === 0) o.fcRepouso = 58 } })
    const r = responder(com(55))
    expect(r.r).toBe('Não parece')
    expect(r.por).toBe('Só um sinal saiu do seu normal (FC em repouso): sozinho, não preocupa.')
    // com a HRV acima do normal (que é bom), "só um saiu do normal" já não seria verdade
    expect(responder(com(70)).por).toBe('Só um sinal pede atenção (FC em repouso): sozinho, não preocupa.')
  })
  it('"dentro do seu normal" só quando todos estão: HRV alta não preocupa, mas também não é o normal', () => {
    const e = vfc => fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f < 2) Object.assign(o, { fcRepouso: 54, vfc: 55, tempPulso: 35.7, respiracao: 14.6, spo2: 96 }); if (f === 0) o.vfc = vfc } })
    expect(responder(e(55)).por).toBe('Os sinais do corpo estão dentro do seu normal.')
    expect(responder(e(70)).por).toBe('Nenhum sinal do corpo pede atenção.')
    expect(responder(e(48)).por).toBe('Só um sinal saiu do seu normal (HRV): sozinho, não preocupa.')
  })
  it('alerta aceso por um sinal só, ou por nenhum fora do normal, não diz que "vários saíram juntos"', () => {
    const linhas = (...acesos) => ['fcRepouso', 'vfc'].map((id, k) => ({ id, nome: ['FC em repouso', 'HRV'][k], aceso: acesos.includes(id), daVespera: false, outroLado: false, txt: '' }))
    expect(L.frase('alto', linhas('fcRepouso'), false)).toBe('Um sinal saiu do seu normal (FC em repouso), o bastante para acender o alerta.')
    expect(L.frase('atencao', linhas(), true)).toBe('Nenhum sinal saiu sozinho do seu normal, mas a soma deles acendeu o alerta. Vale observar como você se sente.')
  })
  it('quando o que acendeu veio da véspera, a frase não diz que os números de hoje saíram do normal', () => {
    const e = fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f === 1) Object.assign(o, DOENTE, { tempPulso: 37.5, fcRepouso: 80 }); if (f === 0) Object.assign(o, { fcRepouso: 54, vfc: 55, tempPulso: 35.7, respiracao: 14.6, spo2: 96 }) } })
    const r = responder(e)
    expect(r.por).toMatch(r.r === 'Não parece' ? /saíram do seu normal ontem, mas não o bastante/ : /^O que acendeu o alerta veio de ontem\./)
    const passado = responder({ ...e, hoje: '2026-12-21', real: '2026-12-21' })
    expect(passado.por).toMatch(/da véspera\.$|na véspera, mas/)
  })
  it('a chance e o nível são os do motor, com o modelo calibrado pelas marcas', () => {
    const e = estado([0, 20], { marcas: { [dia(20)]: 'mal', [dia(5)]: 'bem' } })
    const ler = d => e.dados.dias[d]
    const a = alertaDoDia(ler, HOJE, calibrar(ler, e.dias, e.marcas.marcas))
    expect(L.lido(e).p).toBeCloseTo(a.p, 10)
    expect(responder(e).fatos[0][1]).toBe(L.chanceTxt(a.p))
  })
})

describe('ainda não sei, e por quê', () => {
  const porque = e => { const r = responder(e); expect(r).toMatchObject({ r: 'Ainda não sei', tom: 'sem' }); expect(r.fatos || []).toHaveLength(0); return r.por }
  it('conta nova: conta os dias que faltam para o normal', () => {
    expect(porque(fazerEstado({ n: 4 }))).toBe('O app ainda está aprendendo o seu normal: faltam 4 dias de medidas.')
    expect(porque(fazerEstado({ n: 7 }))).toBe('O app ainda está aprendendo o seu normal: falta 1 dia de medidas.')
    expect(responder(fazerEstado({ n: 8 })).r).toBe('Não parece')
  })
  it('a noite ainda não chegou: não repete a de ontem como se fosse de hoje', () => {
    const semNoite = o => { for (const c of ['fcRepouso', 'vfc', 'tempPulso', 'respiracao', 'spo2']) delete o[c] }
    const e = estado([1], { mudar: (o, _, __, f) => { if (f === 0) semNoite(o); if (f === 1) Object.assign(o, DOENTE) } })
    expect(alertaDoDia(d => e.dados.dias[d], HOJE).nivel).not.toBe('semDados')      // o motor responderia só com a véspera
    expect(porque(e)).toBe('As medidas desta noite ainda não chegaram do iPhone.')
    expect(porque({ ...estado([], { mudar: (o, _, __, f) => { if (f === 9) semNoite(o) } }), dia: dia(9) })).toBe('Faltam medidas da noite para ler o alerta deste dia.')
  })
  it('um sinal só medido não basta', () => {
    const e = fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f < 2) for (const c of ['vfc', 'tempPulso', 'respiracao', 'spo2']) delete o[c] } })
    if (L.lido(e)) throw new Error('com um sinal só não pode haver nível')
    expect(porque(e)).toBe('Só um sinal foi medido (FC em repouso), e esta conta pede pelo menos dois.')
  })
  it('conta vazia, com ou sem dia', () => {
    for (const e of [fazerEstado({ n: 0 }), { ...fazerEstado({ n: 0 }), dia: null }]) {
      expect(porque(e)).toMatch(/nascem das suas medidas/)
      expect(desenhar(e).map(p => p.id)).toEqual(['alerta'])
      expect(botoes(e)).toBe('')
    }
  })
  it('a primeira seção vira o que esta resposta olha, sem oferecer IA', () => {
    ia = { ligada: true, configurada: true, provedorRotulo: 'Empresa', modelo: 'm', perfis: [] }
    const p = parte(fazerEstado({ n: 4 }), 'alerta')
    expect(p.nome).toBe('O que esta resposta olha')
    expect(p.texto).toMatch(/com pelo menos 7 dias de medida/)
    expect(p.texto).not.toMatch(/Explicar/)
  })
})

describe('os sinais do dia', () => {
  it('cada um diz quanto saiu do SEU normal, na unidade dele', () => {
    const l = Object.fromEntries(L.alerta(estado([0, 1])).linhas.map(x => [x.id, x]))
    expect(l.fcRepouso.txt).toMatch(/^\+1\d bpm$/)
    expect(l.vfc.txt).toMatch(/^−2\d ms$/)
    expect(l.tempPulso.txt).toMatch(/^\+[01],\d\d °C$/)
    expect(l.spo2.txt).toBe('−3 pontos')
    expect(Object.values(l).every(x => x.aceso)).toBe(true)
  })
  it('aceso só por causa da véspera diz isso, em vez de um "+0" em destaque', () => {
    const e = fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f === 1) Object.assign(o, DOENTE); if (f === 0) Object.assign(o, { fcRepouso: 54, vfc: 55, tempPulso: 35.7, respiracao: 14.6, spo2: 96 }) } })
    const l = L.alerta(e).linhas.filter(x => x.aceso)
    expect(l.length).toBeGreaterThan(1)
    expect(l.every(x => x.txt === 'de ontem')).toBe(true)
    const passado = { ...fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f === 5) Object.assign(o, DOENTE); if (f === 4) Object.assign(o, { fcRepouso: 54, vfc: 55, tempPulso: 35.7 }) } }), dia: dia(4) }
    expect(L.alerta(passado).linhas.find(x => x.id === 'fcRepouso').txt).toBe('da véspera')
    // a tela ainda está no dia de ontem, à espera da noite: a véspera dele é anteontem
    expect(L.alerta({ ...e, real: '2026-12-21' }).linhas.find(x => x.id === 'fcRepouso').txt).toBe('da véspera')
  })
  it('sem medida, sem normal ainda e igual ao normal são três coisas diferentes', () => {
    const e = fazerEstado({ n: 60, mudar: (o, _, __, f) => { if (f < 1) delete o.vfc; if (f > 3) delete o.respiracao; o.spo2 = 96 } })
    const l = Object.fromEntries(L.alerta(e).linhas.map(x => [x.id, x.txt]))
    expect(l).toMatchObject({ vfc: 'sem medida', respiracao: 'formando o seu normal', spo2: 'igual ao normal' })
  })
  it('um ponto, dois pontos', () => {
    const s = v => L.linhaDoSinal({ campo: 'spo2', nome: 'Oxigênio', unidade: '%', casas: 0, valor: v, normal: 96, contrib: 0, ruim: 0, entrada: 0 }, true).txt
    expect([95, 94, 97].map(s)).toEqual(['−1 ponto', '−2 pontos', '+1 ponto'])
  })
})

describe('a mesma leitura do resto do app', () => {
  it('em 120 dias, um sinal só está aceso quando a medida saiu do normal (nele ou na véspera), e saiu sempre que está aceso', () => {
    const e = fazerEstado({ n: 160 })
    let fora = 0
    for (let k = 0; k < 120; k += 1) {
      const d = { ...e, dia: dia(k) }
      for (const l of L.alerta(d).linhas) {
        const x = M.medida(d, l.id)
        const ruim = x.lado === (l.id === 'vfc' || l.id === 'spo2' ? 'abaixo' : 'acima')
        if (ruim) fora += 1
        expect(l.aceso && !l.daVespera, `${l.id} ${d.dia}`).toBe(ruim)
        expect(l.outroLado, `${l.id} ${d.dia}`).toBe(!ruim && x.lado !== 'dentro')
      }
    }
    expect(fora).toBeGreaterThan(30)
  })
})

describe('os 90 dias', () => {
  it('um ponto por dia do calendário, com buraco onde não houve medida', () => {
    const e = fazerEstado({ n: 120, mudar: (o, _, __, f) => (f === 5 ? null : undefined) })
    const pts = L.curva(e)
    expect(pts).toHaveLength(90)
    expect([pts[0].dia, pts.at(-1).dia]).toEqual([dia(89), HOJE])
    expect(pts.find(p => p.dia === dia(5))).toMatchObject({ v: null, nivel: null })
  })
  it('conta nova começa no primeiro dia medido, e o título diz quantos dias são', () => {
    const e = fazerEstado({ n: 30 })
    expect(L.curva(e)).toHaveLength(30)
    expect(parte(e, 'alerta90').nome).toBe('30 dias de alerta')
  })
  it('as faixas têm nome e os limites do motor, e as marcas aparecem com legenda', () => {
    const p = parte(estado([10], { marcas: { [dia(10)]: 'mal', [dia(30)]: 'bem' } }), 'alerta90')
    expect(p.texto.replace(/ %/g, '%')).toMatch(/0% 25% 60% 100%/)
    for (const t of ['atenção', 'alto', 'você marcou “ficando mal”', 'você marcou “bem”']) expect(p.texto).toContain(t)
    expect(p.html).toMatch(/g-m-mal/)
    expect(p.html).toMatch(/g-m-bem/)
    expect(parte(estado([10]), 'alerta90').texto).not.toMatch(/marcou/)
  })
  it('num dia passado, termina nele; antes de haver normal, diz isso em vez de desenhar um gráfico vazio', () => {
    expect(L.curva(estado([], { dia: dia(20) })).at(-1).dia).toBe(dia(20))
    const p = parte(estado([10], { dia: dia(59) }), 'alerta90')
    expect([p.nome, p.texto]).toEqual(['90 dias de alerta', 'Até este dia ainda não havia medidas bastantes para ler o alerta.'])
  })
})

describe('você ficou mal aqui?', () => {
  const ANTIGOS = [3, 12, 21, 30, 39, 48]
  it('os períodos sem resposta, do mais forte ao mais fraco, quatro de cada vez', () => {
    const e = fazerEstado({ n: 90, mudar: (o, _, __, f) => { if (ANTIGOS.includes(f)) Object.assign(o, DOENTE) } })
    expect(L.perguntas(e).length).toBeGreaterThan(4)
    const p = parte(e, 'perguntas')
    expect(p.html.match(/Não lembro, /g)).toHaveLength(4)
    expect(p.nota).toBe(`${L.perguntas(e).length} para responder`)
    expect(p.texto).toMatch(/entra o próximo/)
  })
  it('marca perto do período, ou "não lembro" dentro dele, já é resposta', () => {
    const base = { n: 90, mudar: (o, _, __, f) => { if ([12, 40].includes(f)) Object.assign(o, DOENTE) } }
    const nomes = e => L.perguntas(e).map(q => q.pico)
    expect(nomes(fazerEstado(base)).sort()).toEqual([dia(40), dia(12)].sort())
    expect(nomes(fazerEstado({ ...base, marcas: { [dia(14)]: 'mal' } }))).not.toContain(dia(12))
    expect(nomes(fazerEstado({ ...base, ignorados: { [dia(12)]: true } }))).toEqual([dia(40)])
    expect(nomes(fazerEstado({ ...base, ignorados: { [dia(20)]: true } }))).toHaveLength(2)
  })
  it('os respondidos saem ANTES do corte em 20: os mais fracos também chegam a ser perguntados', () => {
    const quando = Array.from({ length: 24 }, (_, i) => 6 + i * 16)
    const e = fazerEstado({ n: 400, mudar: (o, _, __, f) => { if (quando.includes(f)) Object.assign(o, DOENTE) } })
    const todos = episodios(d => e.dados.dias[d], e.dias, undefined, { limite: Infinity })
    expect(todos.length).toBeGreaterThanOrEqual(24)
    expect(L.perguntas(e)).toHaveLength(20)
    const ignorados = Object.fromEntries(L.perguntas(e).map(q => [q.pico, true]))
    expect(L.perguntas({ ...e, marcas: { marcas: {}, ignorados } }).length).toBe(todos.length - 20)
  })
  it('o nome do período: um dia, um trecho no mês, um trecho entre meses e outro ano', () => {
    const de = quando => L.perguntas(fazerEstado({ n: 400, mudar: (o, d) => { if (quando.includes(d)) Object.assign(o, DOENTE) } })).map(q => q.titulo)
    expect(de(['2026-12-04', '2026-12-05', '2026-12-06'])[0]).toMatch(/^de 4 a \d dez$/)
    expect(de(['2026-11-29', '2026-11-30', '2026-12-01'])[0]).toMatch(/^de 29 nov a \d dez$/)
    expect(de(['2025-12-28'])[0]).toMatch(/2025/)
  })
  it('o dia mais forte já aberto não repete os números que estão logo acima', () => {
    const p = parte(estado([0, 1]), 'perguntas')
    expect(p.texto).toMatch(/O dia mais forte é este que você está vendo/)
    expect(p.html).not.toMatch(/al-periodo/)
    expect(parte(estado([10, 11]), 'perguntas').texto).toMatch(/Chegou a (mais de )?\d+%\. .*(bpm|°C)/)
  })
  it('nada a perguntar também se diz', () => {
    expect(parte(estado(), 'perguntas')).toMatchObject({ nota: null, texto: 'Nenhum período para perguntar. Quando o alerta acender de novo, ele aparece aqui.' })
  })
})

describe('o placar e os pesos', () => {
  const placar = marcas => L.placar(estado([], { marcas, mudar: (o, _, __, f) => { if (f === 10) Object.assign(o, DOENTE); if (f > 26 && f < 34) Object.assign(o, NORMAL) } }))
  it('sem marca, convida; com marca, conta o que aconteceu', () => {
    expect(placar({})).toBe('Marque como você estava e o alerta aprende o seu jeito.')
    expect(placar({ [dia(10)]: 'mal' })).toBe('No dia que você marcou como “mal”, o alerta tinha acendido antes.')
    expect(placar({ [dia(30)]: 'mal' })).toBe('No dia que você marcou como “mal”, o alerta não tinha acendido antes.')
    expect(placar({ [dia(10)]: 'mal', [dia(30)]: 'mal', [dia(40)]: 'bem' })).toBe('Dos 2 dias que você marcou como “mal”, o alerta acendeu antes em 1. No dia marcado como “bem”, ficou quieto.')
    expect(placar({ [dia(35)]: 'bem', [dia(40)]: 'bem' })).toBe('Nos 2 marcados como “bem”, ficou quieto em 2.')
  })
  it('marca em dia sem medida não vira acerto nem erro', () => {
    const e = estado([], { mudar: (o, _, __, f) => (f === 20 ? null : undefined), marcas: { [dia(20)]: 'bem' } })
    expect(L.placar(e)).toMatch(/dias sem medida bastante/)
  })
  it('sem calibração: pesos padrão, sem dizer que mudou em você', () => {
    const p = parte(estado(), 'pesos')
    expect(p.nota).toBe('pesos padrão')
    expect(p.texto).not.toMatch(/em você|como no começo/)
  })
  it('com marcas: diz quantas calibram e o que mudou, do que mais pesa ao que menos pesa', () => {
    const e = estado([10], { marcas: { [dia(10)]: 'mal', [dia(30)]: 'bem' } })
    expect(parte(e, 'pesos').nota).toBe('calibrado com 2 marcas suas')
    const { linhas } = L.pesos(e)
    expect(linhas.map(l => l.fracao)).toEqual(linhas.map(l => l.fracao).sort((a, b) => b - a))
    expect(linhas.every(l => /^(pesa mais em você|pesa menos em você|como no começo)$/.test(l.leitura))).toBe(true)
  })
})

describe('os botões do bloco de cor', () => {
  it('hoje e dia passado têm nomes próprios, e o grupo diz de que dia se fala', () => {
    expect(textoDe(botoes(estado()))).toBe('Estou bem Estou ficando mal')
    expect(botoes(estado())).toMatch(/aria-label="Como você está hoje\?"/)
    const p = botoes(estado([], { dia: dia(3) }))
    expect(textoDe(p)).toBe('Estava bem Fiquei mal')
    expect(p).toMatch(/Como você estava em 17 dez\?/)
  })
  it('a marca do dia aparece apertada, e existe também quando ainda não há resposta', () => {
    const html = botoes(estado([], { marcas: { [HOJE]: 'mal' } }))
    expect(html).toMatch(/aria-pressed="false">Estou bem/)
    expect(html).toMatch(/aria-pressed="true">Estou ficando mal/)
    expect(botoes(fazerEstado({ n: 3 }))).toMatch(/Estou bem/)
  })
  describe('tocados com uma marca ainda sem resposta', () => {
    let foi, noAr
    /** Toca nos botões do dia; a loja de mentira só responde quando `responder` é chamado: `gravou` diz se o servidor aceitou. */
    const abrir = () => {
      foi = []
      noAr = []
      marcar = (d, como) => { foi.push(como); return new Promise(ok => noAr.push(gravou => { if (gravou) tela.marcas.marcas[d] = como; ok(gravou || null) })) }
      desenhados.length = 0
      botoes(estado())
      const [bem, mal] = desenhados.filter(([t, p]) => t === 'button' && 'aria-pressed' in p).map(([, p]) => p.onClick)
      return { bem, mal }
    }
    const responder = async gravou => { noAr.shift()(gravou); await new Promise(f => setTimeout(f)) }
    it('o último toque vale, e vai quando a primeira volta: gravada ou não', async () => {
      for (const primeira of [true, false]) {
        const { bem, mal } = abrir()
        bem(); mal(); bem(); mal()
        expect(foi).toEqual(['bem'])                          // uma de cada vez: duas no ar poderiam chegar trocadas
        await responder(primeira)
        expect(foi).toEqual(['bem', 'mal'])
        await responder(true)
        expect(tela.marcas.marcas[HOJE]).toBe('mal')
        bem()                                                 // e os botões continuam vivos
        expect(foi).toEqual(['bem', 'mal', 'bem'])
      }
    })
    it('tocar duas vezes na mesma não tira o que acabou de ser marcado', async () => {
      const { bem } = abrir()
      bem(); bem()
      await responder(true)
      expect(foi).toEqual(['bem'])
      expect(tela.marcas.marcas[HOJE]).toBe('bem')
    })
    it('a pessoa saiu no meio: o toque que esperava não vai para a conta de quem entrou', async () => {
      const { bem, mal } = abrir()
      bem(); mal()
      tela = { ...tela, pessoa: { ...tela.pessoa, etiqueta: 'bia' }, marcas: { marcas: {}, ignorados: {} } }
      await responder(false)
      expect(foi).toEqual(['bem'])
    })
  })
})

describe('regras da casa', () => {
  const casos = () => [estado(), estado([0, 1]), estado([1]), estado([10], { dia: dia(10), marcas: { [dia(10)]: 'mal' } }), fazerEstado({ n: 4 }), fazerEstado({ n: 0 })]
  it('nenhum texto tem travessão, "clique" ou nome interno', () => {
    for (const e of casos()) {
      const tudo = JSON.stringify(responder(e)) + desenhar(e).map(p => [p.nome, p.nota, p.frase, p.texto].join(' ')).join(' ')
      expect(tudo).not.toMatch(/—|clique|undefined|NaN|\bnull\b|vfc|fcRepouso|semDados/)
    }
  })
  it('número e unidade não se separam no texto que explica a conta', () => {
    const { html: texto } = parte(fazerEstado({ n: 4 }), 'alerta')
    for (const x of ['28\u00a0dias anteriores', '7\u00a0dias de medida']) expect(texto).toContain(x)
  })
  it('todo botão é type="button"', () => {
    const html = desenhar(estado([10])).map(p => p.html).join('') + botoes(estado())
    expect((html.match(/<button/g) || []).length).toBe((html.match(/<button type="button"/g) || []).length)
  })
})
