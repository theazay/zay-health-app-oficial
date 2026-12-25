// O HISTÓRICO SUBINDO (o export.zip do app Saúde). Um export de anos passa fácil de 1 GB: por isso vai por XMLHttpRequest, que
// conta o progresso, e mora fora da tela, para trocar de assunto não esconder nem interromper o envio.
import { useSyncExternalStore } from 'react'
import { conferir } from '../../../nucleo/ponte.js'
import { assinarSessao, fotoSessao } from '../../../nucleo/sessao.js'

const PARADO = Object.freeze({ fase: 'parado', enviado: 0, total: 0, texto: '' })
const CAIU = 'A conexão caiu no meio do envio. Pode mandar de novo: o que já entrou não se repete.'
const RECEBIDO = 'Recebido. A tradução leva alguns minutos e as telas se atualizam sozinhas.'
const REPETIDO = 'Este arquivo já tinha sido importado.'

/** fase: 'parado' | 'enviando' | 'guardando' (subiu tudo, o servidor confere) | 'feito' | 'cancelado' | 'erro' */
let estado = PARADO
let pedido = null
const ouvintes = new Set()
const por = v => { estado = v; ouvintes.forEach(f => f()) }
const assinar = f => { ouvintes.add(f); return () => ouvintes.delete(f) }

export const envioAtual = () => estado
export const useEnvio = () => useSyncExternalStore(assinar, envioAtual, envioAtual)
export const enviando = e => e.fase === 'enviando' || e.fase === 'guardando'

function terminou(x) {
  let r = {}
  try { r = JSON.parse(x.responseText) } catch { /* resposta sem corpo */ }
  if (x.status >= 200 && x.status < 300) por({ ...PARADO, fase: 'feito', texto: r.duplicado ? REPETIDO : RECEBIDO })
  else por({ ...PARADO, fase: 'erro', texto: r.erro || `o servidor não respondeu (erro ${x.status}); tente de novo daqui a pouco` })     // como em nucleo/ponte.js
  conferir()                                               // a fila aparece já; e, se a sessão caiu, é a ponte quem leva à entrada
}

/** `Pedido` só muda no teste. */
export function enviarHistorico(arquivo, Pedido = XMLHttpRequest) {
  if (enviando(estado)) return
  const x = new Pedido()
  const dono = fotoSessao().pessoa
  pedido = x
  por({ fase: 'enviando', enviado: 0, total: arquivo.size, texto: '' })
  const meu = f => (...a) => { if (pedido === x) f(...a) }  // o que um envio cancelado ainda disser não interessa mais
  const fim = f => meu(() => { pedido = null; f() })
  x.open('POST', '/api/importar')
  x.setRequestHeader('X-Zay-Painel', '1')
  if (dono && dono.etiqueta) x.setRequestHeader('X-Zay-Conta', dono.etiqueta)   // a saúde de uma pessoa nunca entra na conta de outra
  x.setRequestHeader('Content-Type', 'application/zip')
  x.upload.onprogress = meu(ev => {
    if (!ev.lengthComputable) return
    por({ ...estado, fase: ev.loaded >= ev.total ? 'guardando' : 'enviando', enviado: ev.loaded, total: ev.total })
  })
  x.onerror = fim(() => por({ ...PARADO, fase: 'erro', texto: CAIU }))
  x.onload = fim(() => terminou(x))
  x.send(arquivo)
}
export function cancelarEnvio() {
  if (!pedido) return
  const x = pedido
  pedido = null
  x.abort()
  por({ ...PARADO, fase: 'cancelado', texto: 'Envio cancelado. Nada deste arquivo ficou guardado.' })
}

assinarSessao(() => {
  if (fotoSessao().fase === 'dentro' || estado === PARADO) return
  cancelarEnvio()
  por(PARADO)
})
