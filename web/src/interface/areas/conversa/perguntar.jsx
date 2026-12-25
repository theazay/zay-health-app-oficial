// "Perguntar outra coisa": o campo que está sempre à mão, com a conta dos recados por ler. Enviar abre a conversa com a
// resposta a caminho; com a IA desligada, a conversa abre com o texto guardado no campo de lá.
import React, { useId } from 'react'
import { MAX_INSTRUCAO } from '../../../nucleo/agentes.js'
import Icone from '../../icones.jsx'
import { acoes, useLoja } from '../../loja.js'
import { telaDeToque } from '../../toque.js'
import { enviar, escrever, useEnvio } from './envio.js'
import { contagem, notaDoCampo, podeEscrever } from './leituras.js'

const nomeDoBotao = n => `Conversa e agentes${n > 0 ? `: ${n === 1 ? '1 recado novo' : `${n} recados novos`}` : ''}`

export default function Perguntar() {
  const e = useLoja()
  const { texto } = useEnvio()
  const id = useId()
  const nota = notaDoCampo(e.agentes)
  const temTexto = !!texto.trim()
  const mandar = ev => {
    ev.preventDefault()
    // no telefone o teclado se recolhe; nos outros casos o foco volta para cá quando a conversa fechar
    if (telaDeToque() && document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur()
    acoes.abrir('conversa')
    if (podeEscrever(e.agentes)) enviar()
  }
  return (
    <>
      <form className="perg" onSubmit={mandar}>
        <input value={texto} onChange={ev => escrever(ev.target.value)} placeholder="Perguntar outra coisa" aria-label="Perguntar outra coisa" aria-describedby={nota ? id : undefined}
          enterKeyHint="send" autoComplete="off" maxLength={MAX_INSTRUCAO} />
        <button type="submit" aria-label={temTexto ? 'Enviar' : nomeDoBotao(e.naoLidos)}>
          <Icone n={temTexto ? 'enviar' : 'conversa'} t={21} />
          {!temTexto && e.naoLidos > 0 && <em aria-hidden="true">{contagem(e.naoLidos)}</em>}
        </button>
      </form>
      {nota && <p className="perg-nota" id={id}>{nota}</p>}
    </>
  )
}

/** No telefone, dentro de uma pergunta e em Ajustes, o campo não aparece: a conversa fica num botão, com a conta dos recados. */
export function BotaoConversa() {
  const { naoLidos } = useLoja()
  return (
    <button type="button" className="bt-conv" aria-label={nomeDoBotao(naoLidos)} onClick={() => acoes.abrir('conversa')}>
      <Icone n="conversa" t={21} />
      {naoLidos > 0 && <em aria-hidden="true">{contagem(naoLidos)}</em>}
    </button>
  )
}
