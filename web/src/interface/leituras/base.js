// LEITURAS, o chão: formatos, datas, a memória das contas e o dia. Puro: recebe o estado da loja (`e`) e devolve dados
// prontos para a tela. Nenhuma tela refaz conta: a conta é do motor (nucleo/consultas.js), a frase é daqui, o desenho é dela.
import * as Q from '../../nucleo/consultas.js'
import { derivados } from '../loja.js'

export * from '../../nucleo/consultas.js'

export const ok = Number.isFinite
const { numero, duracaoH, diaCurto, diaLongo, somarDias, minutoDoDia } = Q

/* ------------------------------------------------ formatos */
export const litros = v => (v >= 1000 ? `${numero(v / 1000, 1)} L` : `${numero(v)} ml`)
export const mmss = s => (ok(s) ? `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}` : '—')
export const plural = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`
export const juntar = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)
export const maiuscula = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
/** Número e unidade não se separam na quebra de linha: '2 h', '120 bpm', '28 dias', '14 meses'. */
export const colado = t => (typeof t === 'string' ? t.replace(/(\d) (?=(?:dias?|mês|meses|anos?|horas?|minutos?|h|min|kcal|ml|L|kg|g|bpm|ms|km|km\/h|cm|m|°C|rpm|dB|MET|W|pontos?)(?![\wÀ-ú]))/g, '$1\u00a0') : t)
/** No meio da frase: "Tempo dormido" vira "tempo dormido", mas HRV, FC e VO₂ ficam como são. */
export const minuscula = s => String(s).replace(/^([A-ZÀ-Ú])(?=[a-zà-ú])/, x => x.toLowerCase())

/** O número como ele aparece escrito, lido de volta: o arredondamento é o de `numero`, e não outro parecido (35,675 se escreve 35,68). */
const escrito = (v, casas) => Number(numero(v, casas).replace(/\./g, '').replace(',', '.'))
/** A diferença entre dois números como eles aparecem escritos: 95 contra 96 é 1, mesmo que por dentro seja 1,6. */
export const difEscrita = (v, ref, casas = 0) => { const k = 10 ** casas; return Math.round((escrito(v, casas) - escrito(ref, casas)) * k) / k }
/** O mesmo para durações, em horas: 8h02 contra 7h02 é 1h00, e não 59 min. */
export const difHoras = (h, ref) => (Math.round(h * 60) - Math.round(ref * 60)) / 60

/** O começo de toda resposta que ainda não tem como ser dada. */
export const NAO_SEI = Object.freeze({ r: 'Ainda não sei', tom: 'sem', fatos: [] })

/* ------------------------------------------------ datas */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const mesLongo = m => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`
export const mesCurto = m => MESES[Number(m.slice(5, 7)) - 1].slice(0, 3)
export const SEMANA = 'DSTQQSS'
export const diasDe = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5)
const anoDeAgora = () => String(new Date().getFullYear())
/** '18 dez', com o ano quando não é o de agora: '18 dez 2025'. */
export const dataCurta = (d, ano = anoDeAgora()) => (d ? `${diaCurto(d)}${d.slice(0, 4) === String(ano).slice(0, 4) ? '' : ` ${d.slice(0, 4)}`}` : '—')
/** 'sexta, 25 dez', com o ano quando não é o de `ref`. */
export const diaDito = (dia, ref) => diaLongo(dia).replace(diaCurto(dia), dataCurta(dia, ref))
/** Distância até o dia que se olha: 'neste dia', 'na véspera', '3 dias antes', '4 meses antes'. */
export function haQuanto(d, ref) {
  const n = diasDe(d, ref)
  if (n <= 0) return 'neste dia'
  if (n === 1) return 'na véspera'
  if (n < 60) return `${n} dias antes`
  const m = Math.round(n / 30.44)
  return m < 24 ? `${m} meses antes` : `${Math.round(n / 365)} anos antes`
}
/** Minutos a partir da meia-noite, com a noite anterior em negativo: 23:30 vira -30 (dormir às 23h e à 1h ficam perto). */
export const relNoite = t => { const m = minutoDoDia(t); return m === null ? undefined : (m > 16 * 60 ? m - 1440 : m) }
export const h2 = h => `${String(h).padStart(2, '0')}h`

/* ------------------------------------------------ a memória das contas */
let memoria = { dados: null, noites: null, mapa: new Map() }
/** Guarda o resultado enquanto os dados forem os mesmos. `extras`: o que mais a conta olha (perfil, marcas, diário…). */
export function guardar(e, chave, conta, ...extras) {
  if (memoria.dados !== e.dados || memoria.noites !== e.noites || memoria.mapa.size > 6000) memoria = { dados: e.dados, noites: e.noites, mapa: new Map() }
  const g = memoria.mapa.get(chave)
  if (g && g.extras.length === extras.length && g.extras.every((x, i) => Object.is(x, extras[i]))) return g.valor
  const valor = conta()
  memoria.mapa.set(chave, { extras, valor })
  return valor
}

export function esquecerContas() { memoria = { dados: null, noites: null, mapa: new Map() } }

/* ------------------------------------------------ o dia */
/**
 * `e.hoje` é o último dia com HRV ou FC em repouso: é nele que o app abre, porque dali sai a nota. O dia do calendário pode já
 * ter passos, anéis e treinos sem ter a noite; ele também se abre (seta, teclado, calendário), e por isso o fim é `ultimoDia`.
 * `vivo`: o dia que se olha ainda está acontecendo. `ultimo`: a tela fala no presente, porque é o dia de hoje ou o da última
 * medida de repouso. Um dia entre os dois já acabou: fala no passado, como qualquer outro.
 */
export const vivo = e => e.dia === e.real
export const ultimo = e => e.dia === e.hoje || vivo(e)
export const ultimoDia = e => e.dias[e.dias.length - 1] || e.hoje
export const abreDia = (e, dia) => !!(dia && e.dados.dias[dia])
/** As medidas de repouso são de um dia que já passou: de quando são, e se há algo mais novo para ver. Senão, null. */
export function atraso(e) {
  if (e.dia !== e.hoje || e.dia >= e.real) return null
  const quando = diasDe(e.dia, e.real) === 1 ? 'ontem' : dataCurta(e.dia, e.real)
  const depois = e.dias.filter(d => d > e.dia)
  if (!depois.length) return `As medidas mais recentes que chegaram são de ${quando}.`
  const outros = depois.length > 1 ? 'Os dias seguintes já têm outras medidas: use a seta para vê-los.'
    : `${depois[0] === e.real ? 'O dia de hoje' : maiuscula(diaLongo(depois[0]))} já tem outras medidas: use a seta para vê-lo.`
  return `A HRV e a FC em repouso mais recentes são de ${quando}. ${outros}`
}
export function cabecalho(e) {
  const n = diasDe(e.dia, e.real)
  const doAno = e.dia.slice(0, 4) === e.real.slice(0, 4)
  return {
    dia: e.dia, titulo: `${maiuscula(diaLongo(e.dia))}${doAno ? '' : ` ${e.dia.slice(0, 4)}`}`, curto: dataCurta(e.dia, e.real),
    ehHoje: e.dia === ultimoDia(e), quando: n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`, atrasado: atraso(e),
  }
}

/* ------------------------------------------------ a nota e o alerta, crus (várias perguntas olham) */
export const prontidaoCrua = (e, d) => guardar(e, `p${d}`, () => Q.prontidaoDoDia(e.dados.dias, e.noites, d))
export function alertaCru(e, d = e.dia) {
  const { lerDia, modelo } = derivados(e)
  return guardar(e, `a${d}`, () => Q.alertaDoDia(lerDia, d, modelo), modelo)
}

/* ------------------------------------------------ calendário: só se abre dia que tem dado */
export const NIVEL = { pronto: 'Pronto', normal: 'No seu normal', leve: 'Pegue leve', semDados: 'Sem nota' }
const VAZIO = { nivel: 'semDados', nota: null }
export function calendario(e, mes) {
  const [a, m] = mes.split('-').map(Number)
  const n = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const dias = Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)
  return {
    titulo: maiuscula(mesLongo(mes)), vazios: Q.diaDaSemana(dias[0]),
    dias: dias.map(d => {
      const tem = abreDia(e, d)
      const { nota, nivel } = tem ? prontidaoCrua(e, d) : VAZIO
      return { dia: d, num: Number(d.slice(8)), tem, nota, nivel, atual: d === e.dia }
    }),
  }
}
export const mesAnterior = m => { const [a, b] = m.split('-').map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, '0')}` }
export const mesSeguinte = m => { const [a, b] = m.split('-').map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, '0')}` }

/* ------------------------------------------------ séries */
export const media = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
/** Média móvel de `k` dias; só existe onde houver ao menos 3 medidas na janela. */
export const mediaMovel = (pts, k = 7) => pts.map((p, i) => {
  const vs = pts.slice(Math.max(0, i - k + 1), i + 1).map(x => x.v).filter(ok)
  return { dia: p.dia, v: vs.length >= Math.min(3, k) ? media(vs) : null }
})
export const ultimosDias = (ate, n) => Q.diasEntre(somarDias(ate, -(n - 1)), ate)
/** A faixa do seu normal, para desenhar: [de, até] ou null. */
export const faixaDe = base => (base ? [base.mediana - base.desvio, base.mediana + base.desvio] : null)
/** A mesma faixa para escrever. Quem saiu dela por menos do que se escreve pareceria dentro ("52 ms, abaixo" de "52 a 58"): aí o limite
 *  anda um passo, "53 a 58", se não passar do próprio normal: numa faixa estreita viraria "97 a 97" com o normal em 96.
 *  `x` vem de medida(). O desenho e a conta ficam com faixaDe(). */
export function faixaEscrita({ m, valor, base, lado }) {
  const [de, ate] = faixaDe(base)
  const [sobe, desce] = [de + m.passo, ate - m.passo]
  return [
    lado === 'abaixo' && !m.conta(valor, de) && m.conta(sobe, base.mediana) <= 0 ? sobe : de,
    lado === 'acima' && !m.conta(valor, ate) && m.conta(desce, base.mediana) >= 0 ? desce : ate,
  ]
}
export { duracaoH }
