// A MOLDURA DAS TELAS DE FORA: a marca, o que a tela pede e o conteúdo, numa coluna no meio (ou em duas, no cadastro).
// Quem rola é a página. Em monitor grande tudo cresce junto, como dentro da interface (tela.js).
import React from 'react'
import { FundoDeFora } from '../../fora.jsx'
import Marca from '../../marca.jsx'
import { propsDeArrasto } from '../../moldura/Moldura.jsx'
import { cx, useMedidas } from '../../tela.js'

/** `aoLado`: a segunda coluna. `enviar` e `forma`: a tela inteira é um formulário (o cadastro). */
export default function Porta({ titulo, texto, aoLado, enviar, forma, children }) {
  const { z } = useMedidas()
  const Caixa = enviar ? 'form' : 'div'
  return (
    <FundoDeFora>
      <main className="z-entrada" style={{ '--z': z, zoom: z === 1 ? undefined : z }} {...propsDeArrasto}>
        <Caixa className={cx('z-entrada-c', aoLado && 'z-entrada-2')} ref={forma} {...(enviar ? { onSubmit: enviar, noValidate: true } : {})}>
          <div className="z-entrada-m">
            <Marca tamanho={56} />
            <h1>{titulo}</h1>
            <p className="z-p">{texto}</p>
            {children}
          </div>
          {aoLado}
        </Caixa>
      </main>
    </FundoDeFora>
  )
}
