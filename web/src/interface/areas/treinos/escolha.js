// O que a pessoa escolheu nesta área (tipo de treino, medida, filtro) sobrevive a trocar de dia e a abrir outra pergunta.
import { acoes, useLoja } from '../../loja.js'

export function useEscolha(nome, padrao) {
  const guardado = (useLoja().sub.treinos || {})[nome]
  return [guardado === undefined ? padrao : guardado, v => acoes.sub('treinos', { [nome]: v })]
}
/** A opção guardada, se ela ainda existe na lista; senão, a primeira. */
export const daLista = (lista, valor, chave = 'id') => lista.find(x => x[chave] === valor) || lista[0] || null
