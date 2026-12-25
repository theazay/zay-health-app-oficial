// GRAVAR EM AJUSTES > IA: um pedido por vez, e o erro aparece junto do controle que o causou (`onde`), não num aviso que some.
import { useEffect, useRef, useState } from 'react'
import { fotoAgentes, lerAgentes } from '../../../nucleo/agentes-loja.js'
import { guardarIA } from '../../../nucleo/ia-loja.js'
import { postar } from '../../../nucleo/ponte.js'
import { acoes } from '../../loja.js'
import { erroEmTexto } from './leituras.js'

const PARADO = { indo: null, onde: null, erro: '' }

/** O estado novo da IA vale para a tela inteira, e a conversa também precisa saber dele. */
async function espalhar(estado) {
  guardarIA(estado)
  await lerAgentes()
  // uma leitura que já estava no ar quando se gravou responde com o estado velho: lê de novo
  const { estado: a } = fotoAgentes()
  if (a && (a.ia.ligada !== estado.ligada || a.ia.configurada !== estado.configurada)) lerAgentes()
}

/**
 * → indo: o que está sendo gravado, ou null · erroDe(onde) · esquecer(onde)
 *   fazer(onde, pedido, aviso) e ia(onde, acao, dados, aviso): devolvem a resposta, ou null se falhou
 */
export function useGravar() {
  const [estado, setEstado] = useState(PARADO)
  const ocupado = useRef(false)
  const montado = useRef(true)
  useEffect(() => { montado.current = true; return () => { montado.current = false } }, [])
  const por = novo => { if (montado.current) setEstado(novo) }

  const fazer = async (onde, pedido, aviso) => {
    if (ocupado.current) return null
    ocupado.current = true
    por({ indo: onde, onde: null, erro: '' })
    try {
      const r = await pedido()
      por(PARADO)
      if (aviso) acoes.avisar(aviso)
      return r
    } catch (err) {
      por({ indo: null, onde, erro: erroEmTexto(err) })
      return null
    } finally {
      ocupado.current = false
    }
  }
  const ia = (onde, acao, dados, aviso) => fazer(onde, async () => {
    const r = await postar(`/api/ia/${acao}`, dados)
    espalhar(r)
    return r
  }, aviso)
  const erroDe = onde => (estado.onde === onde ? estado.erro : '')
  /** Mexeu no que estava errado: o erro de antes já não vale. */
  const esquecer = onde => { if (erroDe(onde)) por(PARADO) }
  return { indo: estado.indo, erroDe, esquecer, fazer, ia }
}
