// TENDÊNCIAS, as leituras: o que saiu do normal no dia, e a história de uma medida num período. As contas partem de
// medida() (leituras/medidas.js), que já sabe o que é o normal de cada uma. Regras: menos de 14 dias medidos não têm rumo;
// o período começa onde a medida nasceu; medida tirada de vez em quando (peso, VO₂) nunca vira linha.
import {
  colado, daHora, dataCurta, diaLongo, diasDe, faixaDe, faixaEscrita, guardar, maiuscula, media, mediaMovel, mesCurto, minuscula, numero, ok, plural, ultimo,
} from '../../leituras/base.js'
import { GRUPOS, MEDIDAS, avulsas, comUnidade, formatar, medida, medidaDe, serieDe } from '../../leituras/medidas.js'

/* ------------------------------------------------ o dia */
/** As que saíram do normal neste dia, da mais longe para a mais perto. */
export const fora = e => MEDIDAS.filter(m => !m.quieta).map(m => medida(e, m.id))
  .filter(x => x.lado === 'acima' || x.lado === 'abaixo').sort((a, b) => Math.abs(b.z) - Math.abs(a.z))
/** Quantas medidas do dia já têm um normal com que comparar, quantas ainda não, e quantas só se comparam quando o dia acabar. */
export function cobertura(e) {
  const xs = MEDIDAS.filter(m => !m.quieta && !m.avulsa).map(m => medida(e, m.id)).filter(x => x.valor !== null)
  const abertas = xs.filter(x => x.lado === 'parcial').length
  const com = xs.filter(x => x.base).length - abertas
  return { com, sem: xs.length - com - abertas, abertas }
}
/** Todas as medidas do dia, por grupo → [{ grupo, com: [medida…], sem: [nome…] }]. */
export const porGrupo = e => GRUPOS.map(grupo => {
  const xs = MEDIDAS.filter(m => m.grupo === grupo).map(m => medida(e, m.id))
  return { grupo, com: xs.filter(x => x.valor !== null), sem: xs.filter(x => x.valor === null).map(x => minuscula(x.m.nome)) }
})
export const dasDoGrupo = grupo => MEDIDAS.filter(m => m.grupo === grupo)

/* ------------------------------------------------ o período */
export const PERIODOS = [{ id: 30, nome: '30 dias' }, { id: 90, nome: '90 dias' }, { id: 182, nome: '6 meses' }, { id: 365, nome: '1 ano' }, { id: 0, nome: 'Tudo' }]
const POUCO = 14                                          // dias medidos: com menos, o app não diz para onde vai
/** Quantos dias cabem num ponto do gráfico: um ano desenhado dia a dia vira borrão (e milhares de círculos). */
export const diasPorPonto = dias => (dias <= 120 ? 1 : dias <= 400 ? 7 : 30)

/** Em que dias esta medida existe, até o dia que se olha. */
const medidos = (e, id) => guardar(e, `tend-dias-${id}-${e.dia}`, () => {
  const m = medidaDe(id)
  const dias = [...new Set([...e.dias, ...Object.keys(e.noites)])].sort()
  return dias.filter(d => d <= e.dia && ok(m.ler(e, d)))
})
/** A primeira do grupo que tem alguma medida; se nenhuma tem, a primeira. */
export function primeiraDoGrupo(e, grupo) {
  const xs = dasDoGrupo(grupo)
  return (xs.find(m => (m.avulsa ? soltas(e, m.id) : medidos(e, m.id)).length > 0) || xs[0]).id
}

/** Pontos de um dia → pontos de `k` dias, contados de trás para a frente: o último sempre termina no dia que se olha.
 *  `abre`: o último dia medido do grupo, que é o que o clique abre. */
function agrupar(pts, k) {
  const saida = []
  for (let ate = pts.length; ate > 0; ate -= k) {
    const g = pts.slice(Math.max(0, ate - k), ate)
    const com = g.filter(p => ok(p.v))
    saida.unshift({ dia: g[0].dia, v: com.length ? media(com.map(p => p.v)) : null, n: com.length, abre: com.length ? com[com.length - 1].dia : null })
  }
  return saida
}

/** O começo contra o fim do período, por terços. Só muda de verdade o que passa de meio desvio do seu normal (o desvio cru: o corte
 *  da nota é para julgar um dia), e o que se escreve igual nas duas pontas não mudou. */
function rumoDe(m, base, vs) {
  const k = Math.max(7, Math.floor(vs.length / 3))
  const ini = media(vs.slice(0, k))
  const fim = media(vs.slice(-k))
  const limite = base ? base.desvio / (m.corte || 1) / 2 : Math.max(m.piso, Math.abs(ini) * 0.03)
  const dif = fim - ini
  return { ini, fim, dif, rumo: Math.abs(dif) < limite || !m.conta(fim, ini) ? 'estavel' : dif > 0 ? 'subiu' : 'caiu' }
}
function fraseDoRumo(m, r, geral) {
  const F = v => comUnidade(m, v)
  if (r.rumo === 'estavel') return `Ficou estável, por volta ${m.horario ? daHora(F(geral)) : `de ${F(geral)}`}.`
  const bom = (r.dif > 0) === (m.melhor > 0)
  const sinal = !m.melhor || (bom && m.doisLados) ? '.' : bom ? ': bom sinal.' : ': vale observar.'      // nas de dois lados, cair demais também sai do normal
  const verbo = m.horario ? 'Foi' : r.rumo === 'subiu' ? 'Subiu' : 'Caiu'
  return `${verbo} de ${F(r.ini)} para ${F(r.fim)} do começo ao fim do período${sinal}`
}

const extremo = (pts, melhor) => pts.reduce((a, p) => (melhor(p.v, a.v) ? p : a))
/** A história de uma medida diária. `n`: dias (0 = tudo). estado: 'vazio' | 'pouco' | 'ok'. */
export function tendencia(e, id, n) {
  return guardar(e, `tend-${id}-${n}-${e.dia}`, () => {
    const m = medidaDe(id)
    const dias = medidos(e, id)
    if (!dias.length) return { m, estado: 'vazio', frase: 'Esta medida ainda não chegou nenhuma vez.' }
    const pedidos = n || Infinity
    const desdeQueNasceu = diasDe(dias[0], e.dia) + 1
    const tamanho = Math.max(2, Math.min(pedidos, desdeQueNasceu))
    // o dia que ainda não acabou não entra: 900 passos ao meio-dia não são a menor marca do período
    const hoje = medida(e, id)
    const aberto = hoje.lado === 'parcial'
    const pts = serieDe(e, id, tamanho).map((p, i, xs) => (aberto && i === xs.length - 1 ? { ...p, v: null } : p))
    const com = pts.filter(p => ok(p.v))
    const nasceu = { desde: dias[0], total: dias.length, cortado: n > 0 && desdeQueNasceu < n }
    if (!com.length) return { m, estado: 'vazio', frase: `Sem medida neste período. A última foi em ${dataCurta(dias[dias.length - 1], e.real)}.`, ...nasceu }
    const vs = com.map(p => p.v)
    const base = id === 'nota' ? null : hoje.base          // a nota já nasce do seu normal: não tem outro
    const geral = media(vs)
    const passo = diasPorPonto(tamanho)
    return {
      m, ...nasceu, aberto, passo, base, faixa: faixaDe(base), escrita: base && faixaEscrita(hoje), media: geral, dias: com.length, de: pts.length,
      pts: passo === 1 ? pts : agrupar(pts, passo), mov: passo === 1 && com.length >= POUCO ? mediaMovel(pts, 7) : null,
      menor: extremo(com, (a, b) => a < b), maior: extremo(com, (a, b) => a > b),
      estado: com.length < POUCO ? 'pouco' : 'ok',
      frase: com.length < POUCO ? 'Poucos dias com medida neste período: não dá para dizer para onde vai.' : fraseDoRumo(m, rumoDe(m, base, vs), geral),
    }
  }, e.real)
}

/* ------------------------------------------------ como cada coisa se escreve */
const comAno = d => `${diaLongo(d)} ${d.slice(0, 4)}`
/** A leitura de um ponto → [valor, quando]. */
export function lerPonto(t, p) {
  if (t.passo === 1) return [comUnidade(t.m, p.v), maiuscula(comAno(p.dia))]
  return [comUnidade(t.m, p.v), `${t.passo === 7 ? 'semana de' : '30 dias desde'} ${dataCurta(p.dia, '')}, média de ${plural(p.n, 'dia', 'dias')}`]
}
/** Como o eixo de pé se desenha → { vezes, rotulo, min, max }. Horário vai em horas (as marcas caem em 23:00, 23:30, e não em
 *  23:10); a partir de dez mil tudo vira "5 mil", "10 mil", que cabe na margem; a nota vai sempre de 0 a 100.
 *  `vezes`: por quanto o valor é dividido para desenhar. */
export function eixoDe(m, maior = 0) {
  const vezes = m.horario ? 60 : 1
  const emMil = v => (v ? `${numero(v / 1000)} mil` : '0')
  const comum = v => formatar(m, v * vezes + 0)          // + 0: o -0 vira 0
  return { vezes, rotulo: maior >= 10000 ? emMil : comum, ...(m.id === 'nota' ? { min: 0, max: 100 } : {}) }
}
/** O rótulo do eixo: o dia em período curto, mês e ano no longo. */
export const rotuloDoEixo = (t, dia, real) => (t.passo === 1 ? dataCurta(dia, real) : `${mesCurto(dia)} ${dia.slice(0, 4)}`)
/** Os fatos do período. Com uma medida só, média, menor e maior seriam o mesmo número três vezes. */
export function fatosDe(t, real) {
  const F = v => comUnidade(t.m, v)
  if (t.dias === 1) return [{ nome: 'Única medida', v: F(t.media), nota: dataCurta(t.menor.dia, real) }]
  return [
    { nome: 'Média', v: F(t.media) },
    { nome: t.m.horario ? 'Mais cedo' : 'Menor', v: F(t.menor.v), nota: dataCurta(t.menor.dia, real) },
    { nome: t.m.horario ? 'Mais tarde' : 'Maior', v: F(t.maior.v), nota: dataCurta(t.maior.dia, real) },
    { nome: 'Dias medidos', v: String(t.dias), nota: `de ${t.de}` },
  ]
}
/** O que o desenho mostra, em frases curtas. */
export function notasDe(t, real) {
  const [de, ate] = t.escrita || []
  const semNormal = t.m.id === 'nota' ? null : 'O seu normal ainda está se formando.'
  return [
    t.cortado ? `O desenho começa em ${dataCurta(t.desde, real)}, o primeiro dia com esta medida.`
      : t.total > t.dias && `Ao todo são ${plural(t.total, 'dia medido', 'dias medidos')}, desde ${dataCurta(t.desde, real)}.`,
    t.passo === 1 ? t.mov && 'Cada ponto é um dia; a linha é a média de sete.' : `Cada ponto é a média de ${t.passo === 7 ? 'uma semana' : '30 dias'}.`,
    t.faixa ? colado(`A faixa é o seu normal: de ${formatar(t.m, de)} a ${comUnidade(t.m, ate)}, feito dos ${t.m.janela || 28} dias anteriores.`) : semNormal,
    t.aberto && 'O dia de hoje ainda não acabou e fica fora da conta.',
  ].filter(Boolean)
}

/* ------------------------------------------------ medidas soltas: peso, VO₂ máx, gordura, massa magra */
/** Até o dia que se olha; no dia mais novo entra também o que chegou depois dele (o peso anotado hoje). */
export const soltas = (e, id) => avulsas(e, id).filter(p => p.dia <= (ultimo(e) ? e.real : e.dia))
export function fraseDasSoltas(e, m, pts) {
  if (pts.length === 1) return 'Só existe uma medida desta. Com mais, elas aparecem lado a lado.'
  const [a, b] = [pts[0], pts[pts.length - 1]]
  const dif = m.conta(b.v, a.v)
  return `De ${dataCurta(a.dia, e.real)} até ${dataCurta(b.dia, e.real)}: ${dif ? m.difFmt(dif) : 'o mesmo valor'}.`
}
