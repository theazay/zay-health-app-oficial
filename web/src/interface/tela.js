// O TAMANHO DA TELA, num lugar só. A interface é desenhada em pixel lógico: em monitor grande ela inteira cresce (zoom),
// em vez de virar um texto miúdo num mar de vazio. `estreita` é a versão do telefone (uma coluna, a página rola).
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useDeitado } from './movimento.js'

const PADRAO = { l: 1440, a: 900, z: 1, estreita: false, deitado: false, mini: false, media: false, larga: false }
export const Tela = createContext(PADRAO)
export const useTela = () => useContext(Tela)
export const cx = (...xs) => xs.filter(Boolean).join(' ')

/** A conta, sem navegador: largura e altura da janela → o que muda no desenho. */
export function medir(largura, altura, deitado = false) {
  const z = largura <= 1600 ? 1 : Math.round(Math.min(2, 1 + (largura - 1600) / 2600, Math.max(1, altura / 780)) * 1000) / 1000
  const l = Math.round(largura / z)
  const a = Math.round(altura / z)
  const estreita = l < 860 || deitado           // com menos que isso, a resposta ao lado da lista teria menos lugar que no telefone
  return { l, a, z, estreita, deitado, mini: l < 360, media: !estreita && l < 1180, larga: l >= 1700 }
}
export function useMedidas() {
  const ler = () => (typeof window === 'undefined' ? [PADRAO.l, PADRAO.a] : [window.innerWidth, window.innerHeight])
  const [m, setM] = useState(ler)
  const deitado = useDeitado()
  useEffect(() => {
    const f = () => setM(ler())
    f()
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  return useMemo(() => medir(m[0], m[1], deitado), [m[0], m[1], deitado])
}
export const classesDa = t => cx(t.estreita ? 'estreita' : 'pc', t.deitado && 'deitado', t.mini && 'mini', t.media && 'media', t.larga && 'larga')

/**
 * Girar o iPad, ou arrastar a janela, troca uma forma pela outra e monta tudo de novo: a seção que estava no alto volta para o alto.
 * Ela é anotada enquanto se rola: na hora da troca a tela velha já tem o tamanho novo, e outra seção teria chegado ali.
 */
export function useMesmaParte(raiz, rota, estreita) {
  const parte = useRef(null)
  useEffect(() => {
    const ver = () => {
      // 100 px: o alto da tela, com o que fica preso nele no telefone. Com a faixa ainda ali, quem está no alto é a resposta
      const k = [...raiz.current.querySelectorAll('.faixa, [data-parte]')].find(x => x.getBoundingClientRect().bottom > 100)
      parte.current = k ? k.dataset.parte : null
    }
    document.addEventListener('scroll', ver, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', ver, { capture: true })
  }, [])
  useLayoutEffect(() => { parte.current = null }, [rota])            // toda tela abre no alto
  useLayoutEffect(() => {
    const id = parte.current
    const k = id && raiz.current.querySelector(`[data-parte=${id}]`)
    if (!k) return
    k.scrollIntoView({ block: 'start' })
    // a última seção pode não chegar ao alto: sem isto, a rolagem daqui anotaria a de cima, e desgirar pararia nela
    requestAnimationFrame(() => requestAnimationFrame(() => { parte.current = id }))
  }, [estreita])
}
