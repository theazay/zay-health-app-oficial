// OS DOIS GRÁFICOS que só o treino tem: a curva ao longo do tempo (em segundos de verdade: uma falha de medida ocupa o
// espaço dela) e o percurso, desenhado aqui mesmo, sem mapa. Mesmas peças e mesma leitura dos outros (graficos/base.jsx).
import React, { useRef, useState } from 'react'
import { Dica, Leitura, area, caminho, escala, passos, useLargura } from '../../graficos/base.jsx'
import { numero } from '../../leituras/base.js'
import { aoSairComMouse } from '../../toque.js'
import { comBuracos, metrosDaEscala } from './curvas.js'
import { relogio } from './leituras.js'

/** Ler o ponto mais perto do ponteiro, com pontos que não têm o mesmo espaço entre eles (`xs`: onde cada um está). */
function usePontoPerto(xs, W) {
  const ref = useRef(null)
  const [i, setI] = useState(null)
  const ler = ev => {
    const r = ref.current.getBoundingClientRect(); const x = ((ev.clientX - r.left) / r.width) * W
    setI(xs.reduce((perto, q, k) => (Math.abs(q - x) < Math.abs(xs[perto] - x) ? k : perto), 0))
  }
  const tecla = ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    setI(k => (k === null ? (d > 0 ? 0 : xs.length - 1) : Math.max(0, Math.min(xs.length - 1, k + d))))
  }
  const apagar = () => setI(null)
  const eventos = { ref, tabIndex: 0, onPointerMove: ler, onPointerDown: ler, onPointerLeave: aoSairComMouse(apagar), onBlur: apagar, onKeyDown: tecla }
  return [i !== null && i < xs.length ? i : null, eventos]
}

/** De quanto em quanto tempo o eixo marca: o primeiro passo redondo que cabe na largura. */
const PASSOS_S = [60, 120, 300, 600, 900, 1800, 3600, 7200]
const passoDoTempo = (fim, W) => PASSOS_S.find(p => fim / p <= Math.max(4, W / 110)) || Math.ceil(fim / 4 / 3600) * 3600
const minutosTxt = s => (s < 3600 ? `${s / 60} min` : s % 3600 ? `${Math.floor(s / 3600)}h${String((s % 3600) / 60).padStart(2, '0')}` : `${s / 3600}h`)

/** O chão e o teto do gráfico. Só batimento e altitude podem começar acima de zero. */
function limitesDe(c) {
  const vs = c.pts.flatMap(p => [p.v, p.lo, p.hi]).filter(Number.isFinite)
  const [menor, maior] = [Math.min(...vs), Math.max(...vs)]
  const folga = Math.max((maior - menor) * 0.12, c.casas ? 0.3 : 2)
  return [c.id === 'fc' || c.id === 'alt' ? menor - folga : Math.max(0, menor - folga), maior + folga]
}
const zonaDe = (zonas, v) => zonas.find(z => (z.de === null || v >= z.de) && (z.ate === null || v < z.ate))

/** `curva`: de curvas.js. `zonas`: as cinco zonas de FC, que ficam ao fundo da curva de batimentos. */
export function Curva({ curva, zonas, segundos, altura = 220 }) {
  const [box, W] = useLargura()
  const { pts, casas, un } = curva
  const fim = Math.max(segundos || 0, pts[pts.length - 1].s, 1)
  const [lo, hi] = limitesDe(curva)
  const largo = W > 560
  // os nomes das zonas ficam ao lado do desenho, nunca por cima da curva; onde não cabem, vai o número delas
  const [x0, x1, y0, y1] = [42, W - (zonas ? (largo ? 78 : 22) : 8), 8, altura - 24]
  const X = escala(0, fim, x0, x1)
  const Y = escala(lo, hi, y1, y0)
  const [i, liga] = usePontoPerto(pts.map(p => X(p.s)), W)
  const inteiros = comBuracos(pts)
  const passo = passoDoTempo(fim, W)
  const marcas = Array.from({ length: Math.floor(fim / passo) + 1 }, (_, k) => k * passo)
  const faixas = (zonas || []).map(z => ({ ...z, cima: Y(Math.min(hi, z.ate ?? hi)), baixo: Y(Math.max(lo, z.de ?? lo)) })).filter(z => z.baixo - z.cima > 0.5)
  const ancora = s => (s === 0 ? 'start' : X(s) > x1 - 20 ? 'end' : 'middle')
  /** Uma borda da faixa clara: a maior ('hi') ou a menor ('lo') batida de cada minuto. */
  const borda = qual => inteiros.map(p => p && [X(p.s), Y(p[qual] ?? p.v)])
  const lido = i === null ? null : pts[i]
  const zona = lido && zonas && zonaDe(zonas, Math.round(lido.v))
  return (
    <div ref={box} className="g">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label={`${curva.nome} ao longo do treino`} {...liga}>
        {faixas.map(z => (
          <g key={z.n} className={`cv-z cv-z${z.n}`}>
            <rect x={x0} width={x1 - x0} y={z.cima} height={z.baixo - z.cima} />
            {z.baixo - z.cima > 15 && <text x={x1 + 8} y={(z.cima + z.baixo) / 2 + 4} className="g-t">{largo ? z.nome : z.n}</text>}
          </g>
        ))}
        {passos(lo, hi, 3).map(v => (
          <g key={v}>
            <line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} className="g-grade" />
            <text x={x0 - 8} y={Y(v) + 4} textAnchor="end" className="g-t">{numero(v, casas && hi - lo < 4 ? 1 : 0)}</text>
          </g>
        ))}
        {marcas.map(s => <text key={s} x={X(s)} y={altura - 6} textAnchor={ancora(s)} className="g-t">{minutosTxt(s)}</text>)}
        {pts.some(p => Number.isFinite(p.lo)) && <path d={area(borda('hi'), borda('lo'))} className="g-banda" />}
        <path d={caminho(inteiros.map(p => p && [X(p.s), Y(p.v)]))} className="g-traco" />
        {lido && (
          <g>
            <line x1={X(lido.s)} x2={X(lido.s)} y1={y0} y2={y1} className="g-mira" />
            <circle cx={X(lido.s)} cy={Y(lido.v)} r="4.5" className="g-foco" />
          </g>
        )}
      </svg>
      <Leitura>
        {lido && (
          <Dica x={X(lido.s)} W={W}>
            <b>{numero(lido.v, casas)} {un}</b>
            <span>aos {relogio(lido.s)}{zona ? `, zona ${zona.n}, ${zona.nome.toLowerCase()}` : ''}</span>
          </Dica>
        )}
      </Leitura>
    </div>
  )
}

/** O percurso em metros, com o norte para cima. Nenhum mapa é pedido a ninguém: o desenho sai das próprias posições. */
export function Percurso({ percurso, altura = 230 }) {
  const [box, W] = useLargura()
  const [margem, pe] = [14, 26]
  const porMetro = Math.min((W - 2 * margem) / Math.max(percurso.largura, 1), (altura - margem - pe - 10) / Math.max(percurso.altura, 1))
  const px = (W - percurso.largura * porMetro) / 2
  const py = margem + (altura - margem - pe - 10 - percurso.altura * porMetro) / 2
  const P = percurso.pts.map(([x, y]) => [px + x * porMetro, py + (percurso.altura - y) * porMetro])
  const [inicio, fim] = [P[0], P[P.length - 1]]
  const metros = metrosDaEscala(porMetro, W)
  const medida = metros >= 1000 ? `${numero(metros / 1000)} km` : `${numero(metros)} m`
  return (
    <div ref={box} className="g pc-r">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label="Desenho do percurso, com o norte para cima">
        <path d={caminho(P)} className="g-traco" />
        <rect x={fim[0] - 5.5} y={fim[1] - 5.5} width="11" height="11" rx="1.5" className="pc-fim" />
        <circle cx={inicio[0]} cy={inicio[1]} r="5" className="pc-ini" />
        <g className="pc-n"><path d={`M${W - 12} 24V8M${W - 16} 13l4 -5l4 5`} /><text x={W - 12} y="38" textAnchor="middle" className="g-t">N</text></g>
        <path d={`M2 ${altura - 12}v5h${(metros * porMetro).toFixed(1)}v-5`} className="pc-escala" />
        <text x={8 + metros * porMetro} y={altura - 6} className="g-t">{medida}</text>
      </svg>
      <p className="b-leg">
        <span><i className="pc-l-ini" />início</span><span><i className="pc-l-fim" />fim</span>
        <span>desenhado sem mapa, nada sai da máquina</span>
      </p>
    </div>
  )
}
