// O que as duas abas (iPhone e Avisos) e os primeiros passos repetem: o estado em letra grande, copiar, o recado e o erro.
import React, { useEffect, useRef } from 'react'
import { cx } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { Copiar } from '../../pecas.jsx'
import { mensagemDe } from '../../acao.js'

/** Como está agora, na cor do estado, como as respostas das perguntas. tom: 'bom' | 'normal' | 'ruim' | 'sem' */
export function Estado({ tom, titulo, nota }) {
  return <div className={cx('ip-estado', `st-${tom}`)}><strong>{titulo}</strong>{nota && <p>{nota}</p>}</div>
}
/** `aVista`: a resposta a um toque que pode ter sido bem mais acima, ou no pé da tela (com o iPhone deitado o botão fica rente
 *  à borda de baixo); se ela nascer fora da tela, a tela rola até ela. */
function useAVista(aVista, children) {
  const ref = useRef(null)
  useEffect(() => { if (aVista && children) ref.current.scrollIntoView({ block: 'nearest' }) }, [children])
  return ref
}
export function Erro({ children, aVista = false }) {
  const ref = useAVista(aVista, children)
  return children ? <p ref={ref} className="ip-erro" role="alert">{mensagemDe(children)}</p> : null
}
export function Feito({ children, aVista = false }) {
  const ref = useAVista(aVista, children)
  return children ? <p ref={ref} className="ip-feito" role="status"><Icone n="certo" t={18} /><span>{children}</span></p> : null
}

/** Um texto para levar a outro aparelho, à vista e com o botão de copiar. Onde o navegador não deixa copiar, ele fica marcado. */
export function Levar({ texto, nome }) {
  const codigo = useRef(null)
  const marcar = () => {
    const s = window.getSelection()
    if (s && codigo.current) s.selectAllChildren(codigo.current)
  }
  return <span className="ip-copiar"><code ref={codigo}>{texto}</code><Copiar texto={texto} nome={nome} semCopiar={marcar} /></span>
}

/** Um passo de uma lista numerada (`<ol className="z-passos">`). */
export function PassoDe({ titulo, children }) {
  return <li><b>{titulo}</b><div>{children}</div></li>
}
