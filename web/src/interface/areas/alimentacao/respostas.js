// "Bebi e comi bem?": a água tem meta e ritmo; a comida só tem o que a pessoa anotou e a nota que ela mesma deu.
// Por isso sem refeição anotada a resposta nunca é um "Sim" inteiro: metade da pergunta ficou sem resposta.
import { NAO_SEI, abreDia, ateAs, colado, litros } from '../../leituras/base.js'
import { agua, comida, conselhoDoRitmo, diaPassado, horaDaMeta } from './leituras.js'

export const P = 'Bebi e comi bem?'
/** Abaixo disso o motor já chama de pouca água; entre isso e a meta, faltou pouco. */
const POUCO = 0.7
/** A nota vai de 1 a 5: média abaixo do meio é comida que a própria pessoa achou fraca. */
const NOTA_FRACA = 2.5
const FRACAS = 'As refeições ficaram fracas, pela nota que você deu.'

/** O diário já está em hoje e as medidas ainda são de ontem: diz o que falta de verdade. O dia pode já ter passos, ou até a noite. */
function doisDias(e) {
  if (e.diaD === e.dia) return null
  const falta = !abreDia(e, e.diaD) ? 'O relógio ainda não mandou medidas de hoje' : e.noites[e.diaD] ? 'A HRV e a FC em repouso de hoje ainda não chegaram' : 'A noite de hoje ainda não chegou'
  return `${falta}; o diário já está no dia de hoje.`
}

/** O que a água diz: { estado, por }. estado: 'sim' | 'ritmo' | 'atras' | 'quase' | 'pouco' | 'nada'. */
function aAgua(e, a) {
  if (a.batida) return { estado: 'sim', por: 'Meta de água batida.' }
  // nada anotado não é nada bebido: quem só anotou a comida não ouve que bebeu pouco
  if (!a.ml) return { estado: 'nada', por: `Nenhuma água anotada ${diaPassado(e) ? 'neste dia' : 'hoje'}.` }
  if (diaPassado(e)) {
    return { estado: a.fr >= POUCO ? 'quase' : 'pouco', por: `Faltaram ${litros(a.falta)} para a meta de água.` }
  }
  if (e.agoraMin >= a.ritmo.ateMin) {
    const por = `Faltaram ${litros(a.falta)} para a meta de água. Está perto da sua hora de deitar: não precisa compensar agora.`
    return { estado: a.fr >= POUCO ? 'quase' : 'pouco', por }
  }
  if (!a.atras) return { estado: 'ritmo', por: `Faltam ${litros(a.falta)} ${ateAs(horaDaMeta(a))}.` }
  return { estado: 'atras', por: conselhoDoRitmo(e, a) }
}

function palavra(estado, passou, semComida, fraca) {
  if (estado === 'nada') return ['Falta anotar', 'sem']
  if (estado === 'atras') return ['Falta água', 'ruim']
  if (estado === 'pouco') return [passou ? 'Bebeu pouco' : 'Faltou água', 'ruim']
  if (fraca) return ['Em parte', 'normal']
  if (estado === 'quase') return ['Quase', 'normal']
  if (estado === 'sim') return semComida ? ['Água, sim', 'normal'] : ['Sim', 'bom']
  return ['No ritmo', semComida ? 'normal' : 'bom']
}

export function comi(e) {
  const passou = diaPassado(e)
  const a = agua(e)
  const c = comida(e)
  const rapido = passou ? null : { rotulo: '+250 ml', nome: 'Somar 250 ml de água' }
  const rodape = doisDias(e)
  const semComida = !c.lista.length
  if (!a.ml && semComida) {
    const por = passou ? 'Nada foi anotado neste dia.' : 'Anote água ou uma refeição para ter resposta.'
    return { ...NAO_SEI, p: P, r: 'Sem registro', por, rapido, rodape }
  }
  const { estado, por } = aAgua(e, a)
  const fraca = c.nota !== null && c.nota < NOTA_FRACA
  const [r, tom] = palavra(estado, passou, semComida, fraca)
  const daComida = semComida ? `Nenhuma refeição anotada ${passou ? 'neste dia' : 'ainda'}.` : fraca ? FRACAS : ''
  return { p: P, r, tom, por: colado(`${por} ${daComida}`.trim()), fatos: [], rapido, rodape }
}
