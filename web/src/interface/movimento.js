// Movimento da Central (rodada 2). Só CSS (movimento.css) + requestAnimationFrame
// próprio para a contagem da nota. `prefers-reduced-motion: reduce` desliga tudo:
// aqui a contagem pula direto para o valor; lá, todas as animações e transições.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** { abertura: a tela acabou de abrir (≤ 1,25 s) ; reduzido: pouco movimento pedido } */
export const MovCtx = createContext({ abertura: false, reduzido: false })
export const useMov = () => useContext(MovCtx)

const consulta = '(prefers-reduced-motion: reduce)'
export function useReduzido() {
  const [r, setR] = useState(() => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(consulta).matches)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const m = window.matchMedia(consulta)
    const f = () => setR(m.matches)
    if (m.addEventListener) m.addEventListener('change', f)
    else m.addListener(f)
    return () => { if (m.removeEventListener) m.removeEventListener('change', f); else m.removeListener(f) }
  }, [])
  return r
}

const desacelera = x => 1 - Math.pow(1 - x, 3)

/** Progresso 0→1 (desacelerando) a cada `chave` nova. Com pouco movimento, sempre 1. */
export function useProgresso(chave, dur, atraso = 0) {
  const { reduzido } = useMov()
  const [estado, setEstado] = useState({ chave, v: 0 })
  useEffect(() => {
    if (reduzido || !(dur > 0) || typeof requestAnimationFrame === 'undefined') { setEstado({ chave, v: 1 }); return undefined }
    let raf
    let t0 = null
    const passo = t => {
      if (t0 === null) t0 = t
      const x = Math.min(1, Math.max(0, (t - t0 - atraso) / dur))
      setEstado({ chave, v: desacelera(x) })
      if (x < 1) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    // aba/janela em segundo plano não entrega quadros: o número nunca fica preso no meio
    const garantia = setTimeout(() => setEstado({ chave, v: 1 }), atraso + dur + 250)
    return () => { cancelAnimationFrame(raf); clearTimeout(garantia) }
  }, [chave, dur, atraso, reduzido])
  if (reduzido) return 1
  return estado.chave === chave ? estado.v : 0
}

/** Reinicia uma classe de animação num elemento (sem remontar o conteúdo). */
export function reiniciar(el, classe, todas) {
  if (!el) return
  todas.forEach(c => el.classList.remove(c))
  void el.offsetWidth // força o recálculo: a animação recomeça
  if (classe) el.classList.add(classe)
}

/** Troca de dia: o conteúdo entra pela direção do tempo (seguinte pela direita, anterior pela esquerda). */
export function useDeslizeDoDia(dia) {
  const ref = useRef(null)
  const anterior = useRef(dia)
  useLayoutEffect(() => {
    const de = anterior.current
    anterior.current = dia
    if (de === dia) return
    reiniciar(ref.current, dia > de ? 'fu-vem-dir' : 'fu-vem-esq', ['fu-vem-dir', 'fu-vem-esq'])
  }, [dia])
  return ref
}

/* A escala de tela larga (fusao.css, --z): getBoundingClientRect e clientX vêm em pixel da TELA, e o desenho é em
   pixel da interface. Quem mistura os dois passa por aqui. */
export const escalaDe = el => (el && el.currentCSSZoom) || 1
/** O x do ponteiro dentro do elemento, em pixel da interface. */
export const xDoPonteiro = (e, el = e.currentTarget) => (e.clientX - el.getBoundingClientRect().left) / escalaDe(el)

/** Indicador que desliza até o item marcado (`seletor`) dentro do contêiner. */
export function useIndicador(seletor, deps, vertical) {
  const caixa = useRef(null)
  const marca = useRef(null)
  useLayoutEffect(() => {
    const c = caixa.current
    const m = marca.current
    if (!c || !m) return
    const alvo = c.querySelector(seletor)
    if (!alvo) { m.style.opacity = '0'; return }
    const rc = c.getBoundingClientRect()
    const ra = alvo.getBoundingClientRect()
    const z = escalaDe(c)
    m.style.opacity = '1'
    if (vertical) {
      m.style.height = `${ra.height / z}px`
      m.style.transform = `translateY(${(ra.top - rc.top) / z}px)`
    } else {
      m.style.width = `${ra.width / z}px`
      m.style.transform = `translateX(${(ra.left - rc.left) / z}px)`
    }
  }, deps)
  return [caixa, marca]
}
