// A CHAVE DE UM IPHONE NOVO, enquanto ela está à mostra. O servidor a diz uma vez só: por isso ela não mora na janela que a
// mostra (um toque errado a fecharia para sempre), e sim aqui, na memória desta página. Some quando a pessoa conclui, sai do
// assunto iPhone ou sai da conta. Nunca vai para o disco do navegador.
import { useSyncExternalStore } from 'react'
import { postar } from '../../../nucleo/ponte.js'
import { assinarSessao, fotoSessao } from '../../../nucleo/sessao.js'

/** { url, token, automacoes: [{ titulo, descricao, recomendada, link }], abertas: [titulo] } ou null */
let atual = null
const ouvintes = new Set()
const por = v => { atual = v; ouvintes.forEach(f => f()) }
const assinar = f => { ouvintes.add(f); return () => ouvintes.delete(f) }

export const vinculoAtual = () => atual
export const useVinculo = () => useSyncExternalStore(assinar, vinculoAtual, vinculoAtual)

export async function criarVinculo() {
  const v = await postar('/api/aparelhos/criar', { nome: 'iPhone' })
  por({ ...v, automacoes: v.automacoes || [], abertas: [] })
}
/** A pessoa foi criar esta automação no Health Auto Export: na volta, ela vê por onde já passou. */
export function marcarAberta(titulo) {
  if (atual && !atual.abertas.includes(titulo)) por({ ...atual, abertas: [...atual.abertas, titulo] })
}
export function largarVinculo() { if (atual) por(null) }

assinarSessao(() => { if (fotoSessao().fase !== 'dentro') largarVinculo() })
