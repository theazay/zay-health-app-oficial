// HÁBITOS, as contas de tela: os três anéis (cada um fechado, faltando, sem meta ou sem medida), de onde veio a meta,
// os passos do dia e os avisos de som. A regra da meta é do motor (motor/atividade.js); aqui ela vira texto e número.
import { abreDia, aneisDe, asHoras, colado, dasHoras, dataCurta, guardar, maiuscula, metasVigentes, numero, ok, plural } from '../../leituras/base.js'
import { eventos } from '../../leituras/eventos.js'
import { medida, medidaDe, serieDe } from '../../leituras/medidas.js'

/** O normal desta pergunta: os 28 dias de antes, com pelo menos 7 medidos, em toda medida. Vale também para as que não vêm
 *  todo dia (andares, luz, marcha, fones): "O que mudou em mim?" as olha em 56 dias, porque lá o assunto é a tendência. */
export const REGRA = { janela: 28, minimo: 7 }
export const noDia = (e, id) => medida(e, id, e.dia, REGRA)

/** `campo`: a medida que o guia explica · `meta`: o nome no diário · `resto`: como se diz o que falta · `de`, `ate`: o que o servidor aceita. */
export const ANEIS = [
  { id: 'mover', nome: 'Mover', un: 'kcal', campo: 'energiaAtiva', meta: 'moverMeta', resto: 'de movimento', de: 10, ate: 5000 },
  { id: 'exercicio', nome: 'Exercício', un: 'min', campo: 'exercicioMin', meta: 'exercicioMeta', resto: 'de exercício', de: 1, ate: 300 },
  { id: 'emPe', nome: 'Em pé', un: 'h', campo: 'emPeHoras', meta: 'emPeMeta', resto: 'em pé', de: 1, ate: 24 },
]

/** O valor é o arredondado de sempre, igual em toda tela. Só na beira da meta ele para um antes: 559,6 de 560 é "559, falta 1",
 *  nunca "560 de 560, falta 0" nem "100%" num anel aberto. O feito e o que falta sempre somam a meta. `valor` é o número escrito. */
function anel({ id, nome, un, campo, resto }, x) {
  const base = { id, nome, un, campo, resto, meta: x.meta > 0 ? Math.max(1, Math.round(x.meta)) : null, fracao: x.fracao, valor: ok(x.valor) ? Math.round(x.valor) : null }
  if (!ok(x.valor)) return { ...base, estado: 'sem-medida', valorTxt: '—', falta: null, nota: 'sem medida' }
  if (!base.meta) return { ...base, estado: 'sem-meta', valorTxt: numero(x.valor), falta: null, nota: 'sem meta' }
  if (x.fracao >= 1) {
    const pct = Math.round(x.fracao * 100)
    return { ...base, estado: 'fechado', valorTxt: numero(x.valor), falta: 0, nota: pct > 100 ? `fechado, ${numero(pct)}%` : 'fechado' }
  }
  const feito = Math.min(base.meta - 1, Math.max(0, Math.round(x.valor)))
  const pct = Math.min(99, Math.max(0, Math.round(x.fracao * 100)))
  return { ...base, estado: 'falta', valor: feito, valorTxt: numero(feito), falta: base.meta - feito, nota: `${pct}% da meta` }
}

/** De onde vem a meta do dia. `herdada` do motor também vem preenchida quando a meta é da pessoa: quem manda é `origem`. */
function origemDaMeta(lista, { origem, herdada }, ano) {
  if (!lista.some(x => x.meta)) return { tipo: 'nenhuma', texto: 'Ainda não há meta para este dia. Ponha as suas, e os anéis dizem quanto falta.' }
  if (origem === 'voce') return { tipo: 'voce', texto: `Contra as suas metas, que valem desde ${dataCurta(herdada, ano)}.` }
  if (herdada) return { tipo: 'herdada', texto: `Contra as últimas metas que o relógio mandou, de ${dataCurta(herdada, ano)}.` }
  return { tipo: 'relogio', texto: 'Contra as metas que o relógio mandou neste dia.' }
}

export function aneis(e) {
  const a = aneisDe(e.dados, e.dia, e.diario.metasAneis)
  const lista = ANEIS.map(d => anel(d, a[d.id]))
  return { lista, medidos: lista.filter(x => x.estado !== 'sem-medida').length, origem: origemDaMeta(lista, a, e.real) }
}

/** O relógio mandou algum anel deste dia. */
export const temAnel = (e, dia) => { const a = aneisDe(e.dados, dia); return ANEIS.some(x => ok(a[x.id].valor)) }
/** O primeiro dia com anel. Null: nunca houve relógio, e nada autoriza dizer que os anéis vão chegar. */
export const primeiroAnel = e => guardar(e, 'anel1', () => e.dias.find(d => temAnel(e, d)) || null)
/** Por que não há anel nenhum: o dia é de antes do relógio, ou o relógio não mandou. */
export function semAneis(e) {
  const primeiro = primeiroAnel(e)
  if (!primeiro) return 'Os anéis aparecem quando o relógio mandar o primeiro dia de movimento.'
  if (e.dia < primeiro) return `Os anéis começam em ${dataCurta(primeiro, e.real)}, o primeiro dia que o relógio mediu.`
  return e.dia === e.real ? 'O relógio ainda não mandou os anéis de hoje.' : 'O relógio não mandou os anéis deste dia.'
}

/** O último dia em que o próprio relógio mandou metas: até ele, as dele vencem as digitadas. */
export const metasDoRelogioAte = e => { const m = metasVigentes(e.dados.dias, e.real); return m ? m.desde : null }

/** Os passos do dia: a frase, as 24 horas (quando o dia tem a conta por hora) e as duas últimas semanas. */
export function passos(e) {
  const x = noDia(e, 'passos')
  const baldes = (e.dados.horas || {})[e.dia]
  const horas = (Array.isArray(baldes) ? baldes : []).map((b, h) => ({ h, nome: dasHoras(`${h}h`, `${h + 1}h`), v: b && ok(b.passos) ? b.passos : null }))
  const pico = horas.reduce((a, b) => (b.v > (a ? a.v : 0) ? b : a), null)
  const quinzena = serieDe(e, 'passos', 14)
  return { valor: x.valor, frase: fraseDosPassos(x, pico), horas, pico, porHora: !!pico, quinzena, temQuinzena: quinzena.some(p => ok(p.v)) }
}
function fraseDosPassos(x, pico) {
  if (x.valor === null) return 'Sem passos neste dia.'
  const total = plural(Math.round(x.valor), 'passo', 'passos')
  const normal = x.base ? `${total}; o seu normal é ${x.normalTxt}.` : `${total}. ${maiuscula(x.leitura)}.`
  return pico ? `${normal} A hora mais ativa foi ${asHoras(`${pico.h}h`)}.` : normal
}

/** A medida que falta hoje mas existe em outros dias: diz em quantos, para "sem medida" não parecer defeito. Null se há medida. */
export function ausente(e, id) {
  if (noDia(e, id).valor !== null) return null
  const n = guardar(e, `n-${id}`, () => e.dias.filter(d => ok(e.dados.dias[d][id])).length)
  const nome = medidaDe(id).nome
  return n ? colado(`${nome}: ${plural(n, 'dia', 'dias')} com medida, mas não neste.`) : `${nome}: nenhuma medida até agora.`
}
/** Nenhuma das medidas tem valor no último mês: um aviso só vale mais que quatro quadros vazios. */
export const nadaNoMes = (e, ids) => ids.every(id => serieDe(e, id, 30).every(p => p.v === null))

/** Todos os avisos de som, do mais novo ao mais velho; `abre`: o dia tem dado para mostrar. */
export const avisosDeSom = e => eventos(e, { ate: e.real, trilhas: ['som'] }).map(x => ({ ...x, abre: abreDia(e, x.dia) }))

/** As sessões de atenção plena até o dia que se olha. */
export function atencaoPlena(e) {
  const lista = eventos(e, { trilhas: ['plena'] })
  const total = lista.reduce((s, x) => s + x.n, 0)
  const mes = eventos(e, { dias: 30, trilhas: ['plena'] }).reduce((s, x) => s + x.n, 0)
  if (!total) return { lista, frase: 'Nenhuma sessão até este dia.' }
  const recentes = mes === total ? '' : `, ${mes || 'nenhuma'} nos últimos 30 dias`
  return { lista, frase: colado(`${plural(total, 'sessão', 'sessões')} até este dia${recentes}.`) }
}
