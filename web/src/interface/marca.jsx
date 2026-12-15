/* MARCA — o símbolo da família Zay, "Fluxo Contínuo": um Z desenhado como UMA
 * fita. Caminhos copiados verbatim de zay-track-app/src/console/pecas/Marca.jsx
 * (não redesenhar aqui; recalibrar é mexer só na espessura). A cor vem por
 * currentColor, então a marca segue o tema sozinha. */
import React from 'react'

export const MARCA_IDA = 'M18 32H72C80 32 82 38 76 42L24 72'
export const MARCA_VOLTA = 'M24 72C18 76 15 69 20 65L72 35'
export const MARCA_VIEWBOX = '0 0 96 96'
export const TRACO_APP = 5.5
export const TRACO_MIUDO = 7.5

export default function Marca({ tamanho = 40, className = 'marca-zay' }) {
  const traco = tamanho < 32 ? TRACO_MIUDO : TRACO_APP
  return (
    <svg className={className} viewBox={MARCA_VIEWBOX} role="img" aria-label="Zay"
      width={tamanho} height={tamanho}>
      <path d={MARCA_IDA} fill="none" stroke="currentColor"
        strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
      <path d={MARCA_VOLTA} fill="none" stroke="currentColor"
        strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
