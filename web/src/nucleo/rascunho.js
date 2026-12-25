// O QUE FOI DIGITADO NÃO SE PERDE AO TROCAR DE TELA. No iPhone não há botão de voltar: a pessoa volta com o gesto da
// borda, às vezes sem querer, no meio de um formulário. Cada formulário guarda aqui o que tem (só na memória desta página,
// nunca em disco) e, ao voltar para a tela, encontra tudo como deixou. Salvar ou cancelar larga o rascunho.
// Sair da conta ou trocar de pessoa apaga todos (ponte.js: esquecerTudo).
import { useCallback, useState } from 'react'

const guardados = new Map()

export const lerRascunho = chave => guardados.get(chave)
export const largarRascunho = chave => { guardados.delete(chave) }
export function limparRascunhos() { guardados.clear() }
export function guardarRascunho(chave, valor) { guardados.set(chave, valor) }

/** Como useState, mas o valor fica guardado sob `chave` até alguém largar. Trocou a chave, vale o que há sob a nova (ou `inicial`). */
export function useRascunho(chave, inicial) {
  const ler = () => (guardados.has(chave) ? guardados.get(chave) : typeof inicial === 'function' ? inicial() : inicial)
  const [estado, setEstado] = useState(() => ({ chave, valor: ler() }))
  let atual = estado
  if (estado.chave !== chave) { atual = { chave, valor: ler() }; setEstado(atual) }
  const mudar = useCallback(novo => setEstado(e => {
    const valor = typeof novo === 'function' ? novo(e.chave === chave ? e.valor : lerRascunho(chave)) : novo
    guardados.set(chave, valor)
    return { chave, valor }
  }), [chave])
  const largar = useCallback(() => { guardados.delete(chave) }, [chave])
  return [atual.valor, mudar, largar]
}
