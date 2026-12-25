// O PESO NO TEMPO. As pesagens são avulsas e a distância entre elas importa (três numa semana não valem três meses):
// por isso o eixo é de datas de verdade, e um intervalo longo sem pesagem abre um buraco no traço.
import React, { useId, useRef, useState } from 'react'
import { Dica, Leitura, caminho, escala, passos, useLargura } from '../../graficos/base.jsx'
import { dataCurta, diasDe, mesCurto, mesSeguinte, numero } from '../../leituras/base.js'
import { eventosDeLeitura } from '../../toque.js'
import { kgTxt } from './leituras.js'

const BURACO = 75                     // dias sem pesagem que quebram o traço
const MUITOS = 60                     // com mais pontos que isso, só o traço
const [ESQ, DIR, TOPO, PE] = [40, 10, 12, 26]

/** O primeiro dia de cada mês entre as pontas, no máximo `n`, sempre com o mesmo passo. */
function meses(de, ate, n) {
  const todos = []
  for (let m = mesSeguinte(de.slice(0, 7)); `${m}-01` <= ate; m = mesSeguinte(m)) todos.push(`${m}-01`)
  const salto = Math.ceil(todos.length / Math.max(1, n))
  return todos.filter((_, k) => k % salto === 0)
}
/** Os pontos com um null onde ninguém se pesou por muito tempo. */
function comBuracos(pts, xy) {
  return pts.flatMap((p, k) => (k && diasDe(pts[k - 1].dia, p.dia) > BURACO ? [null, xy(p)] : [xy(p)]))
}

export function GraficoPeso({ pts, altura = 220, hoje }) {
  const id = useId()
  const [caixa, W] = useLargura()
  const svg = useRef(null)
  const [lido, setLido] = useState(null)
  const [de, ate] = [pts[0].dia, pts[pts.length - 1].dia]
  const kgs = pts.map(p => p.v)
  const folga = Math.max(0.6, (Math.max(...kgs) - Math.min(...kgs)) * 0.15)
  const [lo, hi] = [Math.min(...kgs) - folga, Math.max(...kgs) + folga]
  const X = escala(0, diasDe(de, ate), ESQ, W - DIR)
  const Y = escala(lo, hi, altura - PE, TOPO)
  const x = p => X(diasDe(de, p.dia))
  const maisPerto = ev => {
    const r = svg.current.getBoundingClientRect()
    const alvo = ((ev.clientX - r.left) / r.width) * W
    let k = 0
    pts.forEach((p, q) => { if (Math.abs(x(p) - alvo) < Math.abs(x(pts[k]) - alvo)) k = q })
    setLido(k)
    return k
  }
  const setas = ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    setLido(k => Math.max(0, Math.min(pts.length - 1, (k ?? pts.length) + d)))
  }
  const p = lido === null ? null : pts[lido]
  const casas = hi - lo < 4 ? 1 : 0
  const fim = pts[pts.length - 1]
  return (
    <div ref={caixa} className="g">
      <svg ref={svg} viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" tabIndex={0}
        aria-label={`Peso de ${dataCurta(de, hoje)} a ${dataCurta(ate, hoje)}: de ${kgTxt(pts[0].v)} a ${kgTxt(fim.v)}`}
        onKeyDown={setas} onBlur={() => setLido(null)} {...eventosDeLeitura(id, maisPerto, () => setLido(null))}>
        {passos(lo, hi, 3).map(v => (
          <g key={v}>
            <line x1={ESQ} x2={W - DIR} y1={Y(v)} y2={Y(v)} className="g-grade" />
            <text x={ESQ - 8} y={Y(v) + 4} textAnchor="end" className="g-t">{numero(v, casas)}</text>
          </g>
        ))}
        {meses(de, ate, Math.floor((W - ESQ) / 56)).map(d => (
          <text key={d} x={X(diasDe(de, d))} y={altura - 6} textAnchor="middle" className="g-t">{mesCurto(d.slice(0, 7))}</text>
        ))}
        <path d={caminho(comBuracos(pts, q => [x(q), Y(q.v)]))} className="g-traco" />
        {pts.length <= MUITOS && pts.map(q => <circle key={q.dia} cx={x(q)} cy={Y(q.v)} r="3.5" className="g-ponto" />)}
        <circle cx={x(fim)} cy={Y(fim.v)} r="5" className="g-atual" />
        {p && <line x1={x(p)} x2={x(p)} y1={TOPO} y2={altura - PE} className="g-mira" />}
        {p && <circle cx={x(p)} cy={Y(p.v)} r="5" className="g-foco" />}
      </svg>
      <Leitura>{p && <Dica x={x(p)} W={W}><b>{kgTxt(p.v)}</b><span>{dataCurta(p.dia, hoje)}</span></Dica>}</Leitura>
    </div>
  )
}
