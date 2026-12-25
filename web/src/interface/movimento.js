// O que a tela sabe do aparelho: tela de celular, deitado, tela de toque (as mesmas consultas do CSS, iphone.css) e o toque dobrado.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Uma consulta de mídia, viva: muda quando a tela muda (girar o iPhone, por exemplo). A resposta é a da hora, não a guardada: o tamanho
 * novo chega antes do aviso da consulta, e o iPhone grande passaria pela forma do computador ao girar, montando tudo de novo.
 */
function useConsulta(consulta) {
  const ler = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(consulta).matches
  const [, setR] = useState(ler)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const m = window.matchMedia(consulta)
    const f = () => setR(m.matches)
    f()
    if (m.addEventListener) m.addEventListener('change', f)
    else m.addListener(f)
    return () => { if (m.removeEventListener) m.removeEventListener('change', f); else m.removeListener(f) }
  }, [consulta])
  return ler()
}

/** A tela do iPhone: estreita (em pé) ou baixa e de toque (deitado). São as mesmas consultas de iphone.css;
 *  a janela do aplicativo do PC nunca chega a elas (mínimo de 420 × 640, com mouse). */
export const CELULAR = '(max-width: 640px), (max-height: 500px) and (hover: none) and (pointer: coarse)'
/** Só o deitado: largo e baixo, de toque. */
export const DEITADO = '(max-height: 500px) and (hover: none) and (pointer: coarse)'
export const useDeitado = () => useConsulta(DEITADO)
/** Tela de toque (sem ponteiro que paira): os gráficos trocam "passe o mouse" por "toque". */
export const TOQUE = '(hover: none)'
export const useToque = () => useConsulta(TOQUE)

/**
 * Quem toca duas vezes para abrir uma tela: o segundo toque ainda é o de abrir, e não aciona o que apareceu embaixo do dedo. É do mesmo
 * gesto o que vem logo depois (os 500 ms de `outroGesto`, em controles.jsx) e a menos de um dedo do primeiro; o do teclado (`detail` 0) não.
 * O mesmo vale depois de um botão `data-some`, o que tira a própria linha da lista: a de baixo sobe e ficaria sob o dedo.
 */
export function useUmGesto(rota) {
  const ultimo = useRef(null)
  const abriu = useRef(null)
  useLayoutEffect(() => { abriu.current = ultimo.current }, [rota])
  return ev => {
    const a = abriu.current
    const repetido = a && ev.detail > 0 && ev.timeStamp - a.timeStamp < 500 && Math.hypot(ev.clientX - a.clientX, ev.clientY - a.clientY) < 44
    if (repetido) { ev.preventDefault(); ev.stopPropagation(); return }
    ultimo.current = ev.nativeEvent
    if (ev.target.closest('[data-some]')) abriu.current = ev.nativeEvent
  }
}
