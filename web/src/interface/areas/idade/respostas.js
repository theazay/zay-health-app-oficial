// "Que idade tem o meu corpo?": a estimativa, sempre com a margem, e o porquê quando ainda não dá para estimar.
import { NAO_SEI, VO2, juntar, ultimo } from '../../leituras/base.js'
import { anos, idadeBio } from './leituras.js'

const RODAPE = 'Estimativa feita com estudos de população. Não é exame nem diagnóstico.'

function porQueNao(i) {
  if (i.estado === 'menor') return 'Os estudos que sustentam esta conta são com adultos: ela começa a valer aos 18 anos.'
  if (i.estado === 'sem-perfil') return `${i.falta.length > 1 ? 'Faltam' : 'Falta'} ${juntar(i.falta)} no seu perfil.`
  const n = i.medidos.length
  if (n >= i.minimo) return 'A conta não vale sem VO₂ máx ou FC em repouso, e os dois ainda faltam.'
  const tenho = n === 0 ? 'Ainda não há nenhuma.' : `Você tem ${n}.`
  return `A conta pede ${i.minimo} medidas, com VO₂ máx ou FC em repouso entre elas. ${tenho}`
}
function comparada(i, agora) {
  if (Math.abs(i.dif) < 0.5) return `Pela estimativa, o seu corpo ${agora ? 'tem' : 'tinha'} a idade do calendário.`
  const lado = `Pela estimativa, o seu corpo ${agora ? 'parece' : 'parecia'} ${anos(i.dif)} mais ${i.dif < 0 ? 'novo' : 'velho'} que o calendário.`
  return i.dentro ? `${lado} A diferença cabe na margem de erro: leia como “perto da sua idade”.` : lado
}
/** Sem VO₂ máx recente a conta sai, mas a pessoa precisa saber: o número pode mexer só porque a medida venceu. */
const PARCIAL = `Estimativa parcial: falta um VO₂ máx dos últimos ${VO2.fim} dias.`

export function idade(e) {
  const agora = ultimo(e)
  const p = 'Que idade tem o meu corpo?'
  const i = idadeBio(e)
  if (i.estado !== 'pronto') return { ...NAO_SEI, p, por: porQueNao(i) }
  return {
    p, r: `${i.bioTxt} anos`, tom: i.tom, por: i.parcial ? `${comparada(i, agora)} ${PARCIAL}` : comparada(i, agora), rodape: RODAPE,
    fatos: [['Calendário', `${i.idadeTxt} anos`], ['Margem de erro', `${i.margemTxt} para mais ou para menos`], ['VO₂ máx', i.vo2Txt]],
  }
}
