// RÓTULOS DE EIXO QUE NÃO SE ENCAVALAM (iPhone). Os gráficos são desenhados em pixel, na largura do painel; num painel
// de 250 px os rótulos de data do eixo de baixo (pensados para 700 px) caem uns sobre os outros. Aqui, depois de cada
// desenho, os textos de um mesmo gráfico que estão na mesma linha e se tocam são rareados: fica o mais recente
// (o da direita) e, a partir dele, os que couberem. No PC nada disto roda (só na tela do celular).
import { useEffect } from 'react'
import { CELULAR } from './movimento.js'

/** caixas = [{ esq, dir, topo }] de textos de UM gráfico. Devolve os índices a esconder. `folga`: respiro mínimo entre dois rótulos. */
export function rotulosAEsconder(caixas, folga = 4) {
  const linhas = []
  caixas.forEach((c, i) => {
    const linha = linhas.find(l => Math.abs(l.topo - c.topo) <= 3)
    if (linha) linha.itens.push({ ...c, i })
    else linhas.push({ topo: c.topo, itens: [{ ...c, i }] })
  })
  const esconder = []
  for (const { itens } of linhas) {
    if (itens.length < 2) continue
    itens.sort((a, b) => b.dir - a.dir)                 // da direita (o mais recente) para a esquerda
    let limite = Infinity
    for (const c of itens) {
      if (c.dir <= limite - folga) limite = c.esq
      else esconder.push(c.i)
    }
  }
  return esconder.sort((a, b) => a - b)
}

/** Rareia os rótulos dos gráficos dentro de `raiz` a cada mudança de desenho. */
export function useEixosLegiveis(ref) {
  useEffect(() => {
    const raiz = ref.current
    if (!raiz || typeof MutationObserver === 'undefined' || !window.matchMedia) return undefined
    const consulta = window.matchMedia(CELULAR)
    let quadro = 0
    const passar = () => {
      quadro = 0
      for (const svg of raiz.querySelectorAll('svg')) {
        const textos = [...svg.querySelectorAll('text')]
        if (textos.length < 2) continue
        for (const t of textos) if (t.dataset.zhOculto) { t.style.visibility = ''; delete t.dataset.zhOculto }
        if (!consulta.matches) continue
        const caixas = textos.map(t => { const r = t.getBoundingClientRect(); return { esq: r.left, dir: r.right, topo: r.top } })
        for (const i of rotulosAEsconder(caixas)) { textos[i].style.visibility = 'hidden'; textos[i].dataset.zhOculto = '1' }
      }
    }
    const pedir = () => { if (!quadro) quadro = requestAnimationFrame(passar) }
    const olho = new MutationObserver(pedir)
    olho.observe(raiz, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['x', 'y', 'width', 'transform'] })
    window.addEventListener('resize', pedir)
    pedir()
    return () => { olho.disconnect(); window.removeEventListener('resize', pedir); if (quadro) cancelAnimationFrame(quadro) }
  }, [ref])
}
