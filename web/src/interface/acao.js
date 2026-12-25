// UM PEDIDO AO SERVIDOR FEITO POR UM BOTÃO: enquanto ele não responde o botão espera, e a recusa aparece com as palavras
// dele. Serve às telas de fora, às abas de Ajustes e aos formulários, onde o erro precisa ficar à vista e não num recado que some.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CONTA_MUDOU } from '../nucleo/ponte.js'
import { acoes, comoFrase, estado } from './loja.js'

export { comoFrase }
export const SEM_REDE = 'Sem conexão com o servidor. Confira a Tailscale e tente de novo.'
/** O navegador fala inglês quando a rede cai, e cada um de um jeito; às vezes só a frase dele sobrou. */
const REDE_CAIU = /failed to fetch|load failed|networkerror/i

/** O erro de um pedido, como frase. */
export function mensagemDe(erro) {
  const texto = String((erro && erro.message) || erro || '')
  return erro instanceof TypeError || REDE_CAIU.test(texto) ? SEM_REDE : comoFrase(texto)
}

const deQuem = () => { const { pessoa } = estado(); return (pessoa && pessoa.etiqueta) || '' }
/** A janela fechou antes da recusa: ela vai no recado, para a mesma conta `de` que pediu. Na tela de entrar (sem conta) não há recado. */
export function recusaSemJanela(erro, de) {
  if (de && de === deQuem() && erro.motivo !== CONTA_MUDOU) acoes.avisar(mensagemDe(erro), { erro: true })
}

const PARADA = Object.freeze({ indo: false, erro: '' })
/**
 * [{ indo, erro }, rodar, limpar]. `rodar(fazer)` devolve o que `fazer` devolveu (ou true), e null se não deu certo.
 * Um pedido por vez: o segundo Enter pode vir antes de o botão se desligar, e gravaria de novo. `junto`: uma leitura, que não grava nada.
 */
export function useAcao() {
  const [s, por] = useState(PARADA)
  const naTela = useRef(true)
  const ocupado = useRef(false)
  useEffect(() => { naTela.current = true; return () => { naTela.current = false } }, [])
  const rodar = useCallback(async (fazer, { junto = false } = {}) => {
    if (!junto) {
      if (ocupado.current) return null
      ocupado.current = true
    }
    por({ indo: true, erro: '' })
    const de = deQuem()
    try {
      const r = await fazer()
      if (naTela.current) por(PARADA)
      return r === undefined ? true : r
    } catch (erro) {
      if (naTela.current) por({ indo: false, erro: mensagemDe(erro) })
      else if (!junto) recusaSemJanela(erro, de)
      return null
    } finally { if (!junto) ocupado.current = false }
  }, [])
  /** A pessoa mexeu no que foi recusado: a recusa sai da tela. */
  const limpar = useCallback(() => por(a => (a.erro ? PARADA : a)), [])
  return [s, rodar, limpar]
}

/**
 * Para formulários que gravam pela loja (`acoes.peso(…)`): ela mostra o erro num recado, que some em segundos; aqui ele vem
 * para dentro do formulário, que continua aberto com o que foi digitado.
 * → { indo, erro, setErro, gravar }. `gravar(fazer)` devolve o que a ação devolveu, ou null se não gravou; uma gravação por vez.
 */
export function useGravar() {
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const naTela = useRef(true)
  const ocupado = useRef(false)
  useEffect(() => { naTela.current = true; return () => { naTela.current = false } }, [])
  const gravar = async fazer => {
    if (ocupado.current) return null
    ocupado.current = true
    setErro('')
    setIndo(true)
    const r = await fazer()
    ocupado.current = false
    setIndo(false)
    const { recado } = estado()
    // a pessoa fechou o formulário antes da resposta: o erro fica no recado, que ela ainda vê
    if (r === null && naTela.current) {
      setErro(recado && recado.erro ? recado.texto : 'Não deu para gravar. Tente de novo.')
      if (recado && recado.erro) acoes.limparRecado()
    }
    return r
  }
  return { indo, erro, setErro, gravar }
}
/** Fecha a janela `n` só se ela ainda for a de cima: a pessoa pode tê-la fechado, ou aberto outra, durante a gravação. Diz se fechou. */
export function fecharEsta(n) {
  const j = estado().janela
  if (!j || j.n !== n) return false
  acoes.fechar()
  return true
}
