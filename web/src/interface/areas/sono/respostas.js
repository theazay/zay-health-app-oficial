// "Dormi bem?" e "Durmo na mesma hora?" em poucas palavras. Sem normal formado, noite só do iPhone ou noite que não veio:
// a resposta diz isso, nunca um "Sim".
import { NAO_SEI, duracaoH, hora, juntar, maiuscula, numero, plural } from '../../leituras/base.js'
import { HORAS_CURTAS, medida } from '../../leituras/medidas.js'
import { noiteDoDia } from '../../leituras/noite.js'
import { horarios, temFases } from './leituras.js'

const DORMI = 'Dormi bem?'
const HORARIO = 'Durmo na mesma hora?'
const PERTO_H = 0.25                       // até 15 min de diferença é "perto do seu normal"; a frase dá os dois números

/* ------------------------------------------------ Dormi bem? */
function contraONormal(x) {
  if (!x.base) return ''
  if (Math.abs(x.dif) < PERTO_H) return ', perto do seu normal'
  return `, ${duracaoH(Math.abs(x.dif))} ${x.dif > 0 ? 'a mais' : 'a menos'} que o seu normal${x.lado === 'dentro' ? ', dentro do que costuma variar' : ''}`
}
/** As duas fases, cada uma contra o seu normal: a frase nomeia a que saiu, e assim não desmente os números logo abaixo dela. */
function comoForamAsFases(e, n, soma) {
  if (!temFases(n)) return ' Esta noite veio sem as fases do sono.'
  if (!soma.base) return ''
  const fases = [['o sono profundo', medida(e, 'profundoH').lado], ['o REM', medida(e, 'remH').lado]]
  const [longas, curtas] = ['acima', 'abaixo'].map(lado => fases.filter(f => f[1] === lado).map(f => f[0]))
  if (longas.length === 2) return ' O sono profundo e o REM vieram mais longos que o costume.'
  if (curtas.length === 2) return ' O sono profundo e o REM vieram curtos.'
  if (longas.length && curtas.length) return ` ${maiuscula(longas[0])} veio mais longo que o costume e ${curtas[0]}, mais curto.`
  if (longas.length) return ` ${maiuscula(longas[0])} veio mais longo que o costume.`
  if (curtas.length) return ` ${maiuscula(curtas[0])} veio curto.`
  // as duas dentro, e só a soma saiu: é ela que pesa na nota e na resposta
  if (soma.lado === 'abaixo') return ' Somados, o sono profundo e o REM vieram um pouco curtos.'
  if (soma.lado === 'acima') return ' Somados, o sono profundo e o REM passaram um pouco do costume.'
  return ' O sono profundo e o REM ficaram no costume.'
}
function cochilos(lista = []) {
  if (!lista.length) return 'nenhum'
  const horas = juntar(lista.map(c => `${hora(c.inicio)} a ${hora(c.fim)}`))
  return lista.length === 1 ? horas : `${lista.length}, ${horas}`
}
const fatosDaNoite = n => [
  Number.isFinite(n.eficiencia) && ['Eficiência', `${numero(n.eficiencia * 100)}%, ${duracaoH(n.janelaH)} na cama`],
  ['Despertares', numero(n.despertares)],
  ['Cochilos', cochilos(n.cochilos)],
].filter(Boolean)

export function dormi(e) {
  const { estado, noite: n, frase, valorTxt } = noiteDoDia(e)
  if (!n) return { ...NAO_SEI, p: DORMI, por: frase }
  if (estado === 'na-cama') return { ...NAO_SEI, p: DORMI, r: 'Só na cama', por: frase, fatos: [['Na cama', valorTxt]] }

  const tempo = medida(e, 'dormidoH')
  const reparador = medida(e, 'reparadorH')
  const fatos = fatosDaNoite(n)
  const curta = n.dormidoH < HORAS_CURTAS
  const dormiu = `Você dormiu ${duracaoH(n.dormidoH)}${contraONormal(tempo)}.`
  if (!tempo.base) {
    const falta = `Com mais ${plural(tempo.faltam, 'noite', 'noites')} dá para comparar com o seu normal.`
    return { ...NAO_SEI, p: DORMI, por: `${dormiu}${curta ? ` É pouco: menos de ${HORAS_CURTAS} horas.` : ''} ${falta}`, fatos }
  }
  const curtos = [tempo, reparador].filter(x => x.lado === 'abaixo').length
  const bemCurto = x => x.desvios < -1
  // "Mal" pede as duas bem abaixo; menos de 6 h nunca é "Sim", mesmo para quem costuma dormir pouco; sem as fases para conferir,
  // curta e bem abaixo do costume já é "Mal"
  const mal = bemCurto(tempo) && (bemCurto(reparador) || (curta && reparador.valor === null))
  const grau = mal ? 2 : curtos || curta ? 1 : 0
  const costume = tempo.base.mediana < HORAS_CURTAS + 0.5 ? ', mesmo sendo o seu costume' : ''
  const pouco = curta && !curtos ? ` Menos de ${HORAS_CURTAS} horas é pouco${costume}.` : ''
  return { p: DORMI, r: ['Sim', 'Mais ou menos', 'Mal'][grau], tom: ['bom', 'normal', 'ruim'][grau], por: `${dormiu}${pouco}${comoForamAsFases(e, n, reparador)}`, fatos }
}

/* ------------------------------------------------ Durmo na mesma hora? */
export function horario(e) {
  const h = horarios(e)
  if (!h.janela) {
    const ate = h.com ? ` Até aqui ${h.com === 1 ? 'chegou uma' : `chegaram ${h.com}`}; com 7 ele aparece.` : ''
    return { ...NAO_SEI, p: HORARIO, por: `Ainda faltam noites para saber o seu horário de costume.${ate}` }
  }
  if (h.indice === null) return { ...NAO_SEI, p: HORARIO, por: `${h.costume} Faltam noites seguidas com o relógio para medir a regularidade.` }
  // o "Sim" pede também que a maioria das noites tenha começado perto do costume: senão a frase desmentiria a resposta
  const grau = h.indice >= 85 && h.perto * 2 >= h.com ? 0 : h.indice >= 70 ? 1 : 2
  return { p: HORARIO, r: ['Sim', 'Quase sempre', 'Ainda não'][grau], tom: ['bom', 'normal', 'ruim'][grau], por: h.costume, fatos: [] }
}
