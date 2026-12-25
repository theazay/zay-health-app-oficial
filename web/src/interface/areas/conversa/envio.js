// A PERGUNTA A CAMINHO. Ela sai de um lugar ("Perguntar outra coisa", na tela inicial) e a resposta aparece em outro (a
// janela da conversa), que pode ser fechada no meio. Por isso o que foi digitado, a espera e a recusa moram aqui, e não
// num componente. O texto é o rascunho 'conversa' (nucleo/rascunho.js): só na memória, e some ao sair da conta.
import { useSyncExternalStore } from 'react'
import { acoesDosAgentes, fotoAgentes, lerAgentes } from '../../../nucleo/agentes-loja.js'
import { guardarRascunho, largarRascunho, lerRascunho } from '../../../nucleo/rascunho.js'
import { acoes, estado } from '../../loja.js'
import { fraseDoErro } from './leituras.js'

const CHAVE = 'conversa'
const PARADO = { de: '', indo: false, fala: '', erro: '' }
let agora = PARADO                                          // `de`: de que conta é a pergunta que está no ar
const ouvintes = new Set()
const mudar = m => { agora = { ...agora, ...m }; ouvintes.forEach(f => f()) }
const assinar = f => { ouvintes.add(f); return () => ouvintes.delete(f) }
const foto = () => agora

const digitado = () => lerRascunho(CHAVE) || ''
const guardar = texto => (texto ? guardarRascunho(CHAVE, texto) : largarRascunho(CHAVE))
export function escrever(texto) { guardar(texto); mudar({ erro: '' }) }

/** { texto, indo, fala, erro }: o que está no campo, se há resposta a caminho, a pergunta que a espera, e a recusa da última. */
export function useEnvio() {
  const g = useSyncExternalStore(assinar, foto, foto)
  const meu = g.de === fotoAgentes().de ? g : PARADO
  return { texto: digitado(), indo: meu.indo, fala: meu.fala, erro: meu.erro }
}

const conversaAberta = () => estado().janelas.some(j => j.tipo === 'conversa')

/** Manda o que está no campo. Recusou: o texto volta para o campo, com o motivo. Um segundo envio, no meio, é ignorado. */
export async function enviar() {
  const { de } = fotoAgentes()
  const texto = digitado().trim()
  if (!texto || (agora.indo && agora.de === de)) return
  guardar('')
  mudar({ de, indo: true, fala: texto, erro: '' })
  let erro = ''
  try {
    await acoesDosAgentes.enviar(texto)
  } catch (err) {
    erro = fraseDoErro(err)
    if (err.status) lerAgentes()                            // o servidor recusou: a IA pode ter sido desligada em outro aparelho
  }
  if (fotoAgentes().de !== de) { if (agora.de === de) mudar(PARADO); return }        // outra pessoa entrou: nada disto é dela
  if (erro) guardar([texto, digitado()].filter(Boolean).join('\n'))
  mudar({ indo: false, fala: '', erro })
  if (!conversaAberta()) acoes.avisar(erro ? `A pergunta não foi enviada. ${erro}` : 'A resposta chegou na conversa.', { erro: !!erro })
}
