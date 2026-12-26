// FORA DA INTERFACE: abrindo, sem conexão, tela quebrada. Uma mensagem no meio, com a marca, e a janela do PC funcionando
// (o aplicativo não tem a barra do Windows: sem os botões daqui, não haveria como fechar nem arrastar).
import React from 'react'
import Marca from './marca.jsx'
import Nome from './nome.jsx'
import { BotoesDaJanela, propsDeArrasto } from './moldura/Moldura.jsx'
import { useMedidas } from './tela.js'

/** O fundo das telas de fora (também entrar, cadastro e primeiros passos): letra e cor da casa, no tema padrão. */
export function FundoDeFora({ children, className = '' }) {
  return (
    <div className={`p-perguntas estreita de-fora ${className}`} data-tema="monarca">
      <BotoesDaJanela />
      <div className="capa-topo" aria-hidden="true" {...propsDeArrasto} />
      {children}
    </div>
  )
}
export default function Fora({ titulo, texto, children }) {
  const { z } = useMedidas()                              // em monitor grande tudo cresce junto, como dentro da interface
  return (
    <FundoDeFora>
      <div className="fora" style={{ '--z': z, zoom: z === 1 ? undefined : z }} {...propsDeArrasto}>
        <div className="fora-caixa">
          <Marca tamanho={44} />
          <p className="fora-marca"><Nome /></p>
          <h1>{titulo}</h1>
          {texto && <p>{texto}</p>}
          {children}
        </div>
      </div>
    </FundoDeFora>
  )
}
