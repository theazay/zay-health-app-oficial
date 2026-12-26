/* MARCA — o símbolo do Zay Health: a "Frequência".
 *
 * A base é a marca da família, "Fluxo Contínuo": um Z desenhado como UMA fita, com ida (a barra
 * de cima e a descida) e volta (o gancho embaixo e a subida). Desde 24/12/2026 cada app da família
 * põe o SEU gesto sobre essa fita, na linha das "duas canetas" do Zay Lens: fundo preto, a ida
 * clara por cima e a volta na tinta do app. O do Health é a FREQUÊNCIA: do pé do Z sai a linha de
 * base, que vira batimento; ela e a volta vão no roxo de sempre. (Entrou no lugar do "Pulso", que
 * batia na barra de cima, no dia 25/12/2026.)
 *
 * Este é o único arquivo que conhece o desenho. `src/favicon.svg` é a cópia em arquivo (o teste
 * confere que é igual), e dele saem o ícone do aplicativo e o do iPhone, com
 * `python ferramentas/gerar_icone.py`. No app a ida vem por currentColor e a tinta é fixa. */
import React from 'react'

/* a ida e a volta são as da família, sem mexer. O pulso nasce no pé (24, 72), junto da volta, corre
   reto e bate: sobe a 64, desce a 80 e volta para 70. Vem por baixo da ida, como a volta. */
export const MARCA_IDA = 'M18 32H72C80 32 82 38 76 42L24 72'
export const MARCA_VOLTA = 'M24 72C18 76 15 69 20 65L72 35'
export const MARCA_PULSO = 'M24 72H52L61 64L67 80L74 70H79'
export const MARCA_VIEWBOX = '0 0 96 96'
export const TRACO_APP = 5.5
export const TRACO_MIUDO = 7.5

/* cores do ícone da aba, fixas (favicon não herda tema): o preto e o claro da família, e o roxo
   do Health. */
export const FAVICON_FUNDO = '#0a0d10'
export const FAVICON_COR = '#eef3f5'
export const FAVICON_TINTA = '#b99cff'

/** O símbolo como texto SVG, para o que não monta JSX (o favicon). Um desenho, duas saídas. */
export function marcaSvgTexto({
  cor = FAVICON_COR, tinta = FAVICON_TINTA, fundo = FAVICON_FUNDO, traco = TRACO_MIUDO,
} = {}) {
  const moldura = fundo ? `<rect x="0" y="0" width="96" height="96" rx="20" fill="${fundo}"/>` : ''
  const fita = (d, tom) => `<path d="${d}" fill="none" stroke="${tom}"`
    + ` stroke-width="${traco}" stroke-linecap="round" stroke-linejoin="round"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARCA_VIEWBOX}">`
    + moldura + fita(MARCA_VOLTA, tinta) + fita(MARCA_PULSO, tinta) + fita(MARCA_IDA, cor) + '</svg>'
}

export default function Marca({ tamanho = 40, className = 'marca-zay' }) {
  const traco = tamanho < 32 ? TRACO_MIUDO : TRACO_APP
  const tinta = `var(--marca-tinta, ${FAVICON_TINTA})`
  return (
    <svg className={className} viewBox={MARCA_VIEWBOX} role="img" aria-label="Zay"
      width={tamanho} height={tamanho}>
      {/* a tinta é fixa, a do Health; `--marca-tinta` é a porta para um tema que precise de outra */}
      <path d={MARCA_VOLTA} fill="none" stroke={tinta}
        strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
      <path d={MARCA_PULSO} fill="none" stroke={tinta}
        strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
      <path d={MARCA_IDA} fill="none" stroke="currentColor"
        strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
