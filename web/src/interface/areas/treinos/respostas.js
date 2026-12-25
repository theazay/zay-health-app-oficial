// "Posso treinar pesado?" e "Estou evoluindo nos treinos?". Quem ainda não tem base para responder diz isso: sem carga
// normal não existe "Pode", e tipo com poucos treinos ("cedo") ou largado ("parado") não vira "Estável".
import { NAO_SEI, juntar, maiuscula, minuscula, numero, plural, ultimo } from '../../leituras/base.js'
import { prontidao } from '../../leituras/prontidao.js'
import { carga, evolucao, tipos, ultimosDiasDeTreino } from './leituras.js'

/* ------------------------------------------------ treinar */
export const MUITO = 1.3                                 // vezes o costume: daqui para cima a semana subiu rápido
export const DEMAIS = 1.5

const RESPOSTA = { sim: ['Pode', 'Dava', 'bom'], meio: ['Treino normal', 'Treino normal', 'normal'], nao: ['Melhor não', 'Melhor não', 'ruim'] }
/** A recuperação do dia e a carga dos últimos 7 dias → [resposta, porquê]. */
function decidir(nivel, razao, agora) {
  if (nivel === 'leve') return ['nao', `A recuperação ficou abaixo do costume. Caminhada ou descanso ${agora ? 'rendem mais hoje' : 'rendiam mais neste dia'}.`]
  const subiu = agora ? 'subiu' : 'tinha subido'
  if (razao > DEMAIS) return ['meio', `A carga dos últimos dias já ${subiu} demais sobre o seu costume: não ${agora ? 'é' : 'era'} hora de aumentar.`]
  if (nivel === 'normal') return ['meio', `O corpo ${agora ? 'aguenta' : 'aguentava'} o plano de sempre, sem buscar recorde.`]
  if (razao === null) return ['meio', 'Recuperação alta, mas ainda faltam semanas de treino para saber se cabe um treino pesado.']
  if (razao > MUITO) return ['meio', `Você ${agora ? 'está' : 'estava'} bem, mas a semana já ${subiu} rápido.`]
  return ['sim', `Recuperação alta e semana ${razao < 0.8 ? 'abaixo' : 'dentro'} do costume.`]
}
function semanaTxt(e) {
  const s = ultimosDiasDeTreino(e, 7)
  if (!s.treinos) return 'nenhum treino'
  return [plural(s.treinos, 'treino', 'treinos'), s.minutos > 0 && `${numero(s.minutos)} min`].filter(Boolean).join(', ')
}
export function treinar(e) {
  const agora = ultimo(e)
  const p = agora ? 'Posso treinar pesado?' : 'Dava para treinar pesado?'
  const n = prontidao(e)
  if (n.nota === null) return { ...NAO_SEI, p, por: 'Sem a nota do dia não dá para dizer.', fatos: [['Últimos 7 dias', semanaTxt(e)]] }
  const [qual, por] = decidir(n.nivel, carga(e).razao, agora)
  const [hoje, antes, tom] = RESPOSTA[qual]
  return { p, r: agora ? hoje : antes, tom, por, fatos: [['Últimos 7 dias', semanaTxt(e)]] }
}

/* ------------------------------------------------ evoluindo */
const FRASES = [['evoluindo', 'evoluindo em'], ['estavel', 'estável em'], ['caindo', 'caindo em']]
function semVeredito(T, p) {
  const cedo = T.filter(t => t.ev.estado === 'cedo').sort((a, b) => a.ev.faltam - b.ev.faltam)[0]
  if (cedo) return { ...NAO_SEI, p, por: `Com mais ${plural(cedo.ev.faltam, 'treino', 'treinos')} de ${minuscula(cedo.tipo)} já dá para comparar.` }
  const perto = Math.min(...T.map(t => t.ev.parado))
  return { p, r: 'Parado', tom: 'normal', fatos: [], por: `O último treino que dá para comparar foi há ${perto} dias. Volte e a comparação recomeça.` }
}
export function evoluindo(e) {
  const p = 'Estou evoluindo nos treinos?'
  const T = tipos(e).slice(0, 5).map(t => ({ ...t, ev: evolucao(e, t.chave) }))
  if (!T.length) return { ...NAO_SEI, p, por: 'Faltam treinos do mesmo tipo para comparar.' }
  const dizer = t => minuscula(T.filter(q => q.tipo === t.tipo).length > 1 ? t.nome : t.tipo)
  const quais = estado => T.filter(t => t.ev.estado === estado).map(dizer)
  const julgados = T.filter(t => FRASES.some(([estado]) => estado === t.ev.estado)).length
  if (!julgados) return semVeredito(T, p)
  const [sobe, , cai] = FRASES.map(([estado]) => quais(estado).length)
  const [r, tom] = sobe > julgados / 2 ? ['Sim', 'bom'] : sobe ? ['Em parte', 'normal'] : cai ? ['Caiu um pouco', 'ruim'] : ['Estável', 'normal']
  const por = FRASES.map(([estado, frase]) => quais(estado).length && `${frase} ${juntar(quais(estado))}`).filter(Boolean).join('; ')
  return { p, r, tom, por: `${maiuscula(por)}.`, fatos: [] }
}
