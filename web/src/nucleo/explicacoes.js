// AS EXPLICAÇÕES DA IA já recebidas: só na memória, por conta, tipo e dia. Trocar de dia ou de pergunta e voltar não perde a
// resposta (cada pedido custa). Nunca vão para o disco; sair da conta esvazia.
import { aoEsquecer } from './ponte.js'

const NADA = Object.freeze({ texto: '', erro: '', indo: false })
const respostas = new Map()
const ouvintes = new Set()
const avisar = () => ouvintes.forEach(f => f())
export const assinarExplicacoes = f => { ouvintes.add(f); return () => ouvintes.delete(f) }
export const explicacaoDe = chave => respostas.get(chave) || NADA
/** Só entra a resposta de um pedido que ainda está aqui: quem saiu no meio não a encontra quando voltar, nem deixa nada para trás. */
export function porExplicacao(chave, r) {
  if (!r.indo && !respostas.has(chave)) return
  respostas.set(chave, { ...NADA, ...r })
  avisar()
}
aoEsquecer(() => { respostas.clear(); avisar() })
