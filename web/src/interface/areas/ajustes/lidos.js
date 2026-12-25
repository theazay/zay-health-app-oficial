// O QUE AS ABAS LEEM DO SERVIDOR (/api/conta e /api/admin). Fica em `e.sub`, só na memória e só enquanto a pessoa está
// dentro: voltar para uma aba mostra na hora o que já se sabia, enquanto a leitura nova chega.
import { useCallback, useEffect, useState } from 'react'
import { pegar, postar } from '../../../nucleo/ponte.js'
import { fotoSessao } from '../../../nucleo/sessao.js'
import { acoes, estado, useLoja } from '../../loja.js'
import { mensagemDe } from '../../acao.js'

const quemEstaAqui = () => { const { pessoa } = fotoSessao(); return pessoa ? pessoa.etiqueta : '' }

/** Lê e guarda. Se a pessoa saiu (ou trocou de conta) no meio do caminho, a resposta é de outra e não entra. */
async function ler(rota, chave) {
  const dono = quemEstaAqui()
  const lido = await pegar(rota)
  if (dono && dono === quemEstaAqui()) acoes.sub(chave, { lido })
  return lido
}
export const lerConta = () => ler('/api/conta', 'conta')
export const lerServidor = () => ler('/api/admin', 'servidor')

function useLido(chave, fazer) {
  const lido = (useLoja().sub[chave] || {}).lido || null
  const [erro, setErro] = useState('')
  const reler = useCallback(() => { setErro(''); return fazer().catch(e => setErro(mensagemDe(e))) }, [])
  useEffect(() => { reler() }, [])
  return { lido, erro, reler }
}
export const useConta = () => useLido('conta', lerConta)
export const useServidor = () => useLido('servidor', lerServidor)

/**
 * [indo, agir]. `agir(rota, corpo, { feito, para, reler, desfazer })` grava, relê e avisa. Login antigo abre a janela que
 * explica (`para`: o que a pessoa queria fazer); outra recusa aparece com as palavras do servidor. Devolve a resposta, ou null.
 */
export function useAgir(reler) {
  const [indo, setIndo] = useState(false)
  const agir = async (rota, corpo, { feito, para, desfazer } = {}) => {
    setIndo(true)
    try {
      const r = await postar(rota, corpo)
      await reler()
      if (feito) acoes.avisar(feito, { desfazer })
      return r
    } catch (erro) {
      recusou(erro, para)
      return null
    } finally { setIndo(false) }
  }
  return [indo, agir]
}
/** "Entre de novo" no lugar da janela `n`, que pediu. Se a pessoa já abriu outra enquanto o servidor não respondia, fica por cima dela. */
function pedirLogin(para, n) {
  const { janela } = estado()
  acoes.abrir('entrarDeNovo', { para, empilha: !!janela && janela.n !== n })
}
export function recusou(erro, para) {
  if (erro.motivo === 'entre-de-novo') pedirLogin(para)
  else acoes.avisar(mensagemDe(erro), { erro: true })
}
/** Para `.catch()` num formulário: a tela ficou aberta e o login envelheceu. O resto continua sendo erro do formulário. */
export const loginAntigo = (para, n) => erro => {
  if (erro.motivo !== 'entre-de-novo') throw erro
  pedirLogin(para, n)
  return null
}
