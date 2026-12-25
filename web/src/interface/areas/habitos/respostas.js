// "O que falta hoje?": a água e os três anéis. Só conta como falta o que tem medida e meta; o que não se sabe é dito, e
// com alguma coisa por saber a resposta nunca é "Nada".
import { NAO_SEI, dataCurta, diasDe, juntar, litros, maiuscula, numero, ok } from '../../leituras/base.js'
import { agua } from '../../leituras/agua.js'
import { acoes } from '../../loja.js'
import { aneis, primeiroAnel, temAnel } from './leituras.js'

const QUANTAS = ['', 'Uma coisa', 'Duas coisas', 'Três coisas', 'Quatro coisas']
const RAPIDO = { rotulo: '+250 ml', nome: 'Registrar 250 ml de água', fazer: () => acoes.agua(250) }

/** 1 h em pé falta; 5 h em pé, 1,6 L de água ou duas coisas faltam. */
function verbo(itens, agora) {
  const um = itens.length === 1 && /^1 /.test(itens[0])
  return agora ? (um ? 'Falta' : 'Faltam') : um ? 'Faltou' : 'Faltaram'
}
const nomes = xs => maiuscula(juntar(xs.map(x => x.nome.toLowerCase())))
const estao = xs => (xs.length === 1 ? 'está' : 'estão')

/** O que ficou por saber, em frases. */
function porSaber(semMedida, semMeta, semAgua) {
  return [
    semMedida.length > 0 && `${nomes(semMedida)} ${estao(semMedida)} sem medida.`,
    semMeta.length > 0 && `${nomes(semMeta)} ${estao(semMeta)} sem meta.`,
    semAgua && 'Nenhuma água foi registrada neste dia.',
  ].filter(Boolean)
}
/** O que já está feito, quando nada falta mas ainda há o que saber. */
function feito(fechados, batida) {
  const aneisFeitos = ['', 'um anel fechado', 'dois anéis fechados', 'os três anéis fechados'][fechados.length]
  const partes = [batida && 'água na meta', aneisFeitos].filter(Boolean)
  return partes.length ? `${maiuscula(juntar(partes))}.` : ''
}

/** O "hoje" desta pergunta é o do calendário, o mesmo da água. A tela pode ainda estar em ontem, à espera da noite de hoje. */
const ehDeHoje = e => e.diaD >= e.real
const emOntem = e => ehDeHoje(e) && e.dia < e.real
/** A tela está em ontem, mas os anéis de hoje já vieram: são eles que respondem, e um botão leva até eles. */
export const hojeJaTemAneis = e => emOntem(e) && temAnel(e, e.real)
const diaDaTela = e => (diasDe(e.dia, e.real) === 1 ? 'ontem' : dataCurta(e.dia, e.real))

/** Sem anel para comparar: de hoje, a água ainda responde; de um dia passado, só se alguém a registrou. */
function soAgua(e, a, p, agora, semMeta) {
  const dia = e.dados.dias[e.dia] || {}
  const porque = !primeiroAnel(e) ? 'Os anéis precisam do relógio, e ainda não chegou nenhum dia dele.'
    : emOntem(e) && !temAnel(e, e.real) ? `Os anéis de hoje ainda não chegaram do relógio; os de baixo são de ${diaDaTela(e)}.`
    : semMeta ? 'Sem meta, os anéis não dizem quanto falta.'
      : agora ? 'Os anéis de hoje ainda não chegaram do relógio.'
        : ok(dia.passos) ? 'Os passos deste dia são do iPhone: sem o relógio não há anéis.' : 'O relógio não mandou os anéis deste dia.'
  if (!agora && !a.ml) return { ...NAO_SEI, p, r: 'Sem registro', por: `Nenhuma água foi registrada. ${porque}` }
  const falta = a.falta > 0
  const quanto = falta ? `${verbo([litros(a.falta)], agora)} ${litros(a.falta)} de água.` : 'A meta de água foi batida.'
  return { p, r: falta ? 'A água' : 'Os anéis', tom: 'normal', por: `${quanto} ${porque}`, fatos: [], rapido: RAPIDO }
}

function contar(e, jaVieram) {
  const agora = ehDeHoje(e)
  const p = agora ? 'O que falta hoje?' : 'O que faltou?'
  const a = agua(e)
  const { lista, medidos } = aneis(jaVieram ? { ...e, dia: e.real } : e)
  const de = estado => lista.filter(x => x.estado === estado)
  const [abertos, fechados] = [de('falta'), de('fechado')]
  if ((emOntem(e) && !jaVieram) || !(abertos.length + fechados.length)) return soAgua(e, a, p, agora, medidos > 0)

  const semAgua = !agora && !a.ml                              // dia passado sem registro: não se sabe se bebeu
  const itens = [a.falta > 0 && !semAgua && `${litros(a.falta)} de água`, ...abertos.map(x => `${numero(x.falta)} ${x.un} ${x.resto}`)].filter(Boolean)
  const semMedida = de('sem-medida')
  const semMeta = de('sem-meta')
  const duvidas = porSaber(semMedida, semMeta, semAgua)
  const pronta = { p, tom: 'normal', fatos: [], rapido: RAPIDO }
  if (itens.length) return { ...pronta, r: QUANTAS[itens.length], por: [`${verbo(itens, agora)} ${juntar(itens)}.`, ...duvidas].join(' ') }
  if (!duvidas.length) return { ...pronta, r: 'Nada', tom: 'bom', por: 'Água na meta e os três anéis fechados.' }
  const r = semMedida.length ? 'Só a medida' : semMeta.length ? 'Só a meta' : 'Só o registro'
  return { ...pronta, r, por: [feito(fechados, a.batida), ...duvidas].filter(Boolean).join(' ') }
}

export function falta(e) {
  const jaVieram = hojeJaTemAneis(e)
  const r = contar(e, jaVieram)
  return jaVieram ? { ...r, por: `${r.por} Os anéis de baixo são de ${diaDaTela(e)}.` } : r
}
