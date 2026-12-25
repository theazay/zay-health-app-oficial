// A IA DESTA CONTA: ligada ou não, qual empresa, qual modelo. Uma consulta para a tela inteira (Ajustes > IA e os botões
// de explicar), e só para a conta que a fez: `de` é a etiqueta dela. A chave nunca passa por aqui: sobe uma vez e não volta.
import { useEffect, useSyncExternalStore } from 'react'
import { CONTA_MUDOU, aoEsquecer, pegar } from './ponte.js'
import { useSessao } from './sessao.js'

let guardado = { de: '', estado: null }
const ouvintes = new Set()
const guardar = (de, estado) => { guardado = { de, estado }; ouvintes.forEach(f => f()) }
aoEsquecer(() => guardar('', null))
/** A foto do momento, para quem não é componente. */
export const fotoIA = () => guardado
/** O estado novo que o servidor devolveu ao gravar algo em Ajustes > IA. */
export const guardarIA = estado => guardar(guardado.de, estado)
export function lerIA(de = guardado.de) {
  guardar(de, null)
  return pegar('/api/ia').then(e => guardar(de, e), err => {
    // a resposta que chega depois de sair não é erro de quem entrou: a tela dele faz a própria leitura
    if (err.motivo !== CONTA_MUDOU) guardar(de, { erro: String(err.message || err) })
  })
}
/** null enquanto não se sabe; { erro } se a leitura falhou; senão { ligada, configurada, provedorRotulo, modelo, perfis… } */
export function useEstadoIA() {
  const { pessoa } = useSessao()
  const de = (pessoa && pessoa.etiqueta) || ''
  const g = useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f) }, fotoIA)
  useEffect(() => { if (guardado.de !== de || !guardado.estado) lerIA(de) }, [de])
  return g.de === de ? g.estado : null
}
