// A idade biológica mês a mês contra a do calendário, que também anda: as duas linhas, ponto a ponto.
import React from 'react'
import { Dica, Leitura, caminho, escala, passos, useLargura, usePonto } from '../../graficos/base.jsx'
import { dataCurta, mesCurto, numero } from '../../leituras/base.js'
import { paraToque, telaDeToque } from '../../toque.js'

const [ESQ, DIR, TOPO, PE] = [32, 12, 12, 26]
const comoLer = (t = 'Num ponto, passe o mouse para ler e clique para abrir o dia.') => (telaDeToque() ? paraToque(t) : t)

/** Um rótulo por mês, sem repetir e com espaço para ler; o último ponto sempre tem o seu. */
function rotulos(pts, largura) {
  const cada = Math.max(1, Math.ceil((pts.length * 46) / largura))
  const n = pts.length - 1
  return pts.map((p, k) => ((n - k) % cada === 0 && (k === n || mesCurto(p.dia) !== mesCurto(pts[k + 1].dia)) ? mesCurto(p.dia) : ''))
}

/** A última linha da dica do ponto: quantos fatores entraram e, quando o VO₂ máx faltou ou já era antigo, isso também. */
export const fatoresDoPonto = p => `${p.n} fatores medidos${p.parcial ? ', sem VO₂ máx' : Number.isFinite(p.vo2Pct) ? `, VO₂ máx contando ${p.vo2Pct}%` : ''}`

/** O dia do ponto. O último é a conta de agora: quando os dados param antes, ele diz os dois dias. */
export const diaDoPonto = p => (p.ate > p.dia ? `${dataCurta(p.ate)}, com dados até ${dataCurta(p.dia)}` : dataCurta(p.dia))

/** pts = [{ dia, ate, bio, idade, n, parcial, vo2Pct }] · `aoAbrir(dia)`: o que o clique (ou o segundo toque) faz. */
export default function MesAMes({ pts, altura = 210, aoAbrir }) {
  const [box, W] = useLargura()
  const x1 = W - DIR
  const y1 = altura - PE
  const [i, liga] = usePonto(pts.length, W, ESQ, x1, k => aoAbrir(pts[k].dia), pts.length - 1)
  const vs = pts.flatMap(p => [p.bio, p.idade])
  const [lo, hi] = [Math.min(...vs) - 1, Math.max(...vs) + 1]
  const X = escala(0, pts.length - 1, ESQ, x1)
  const Y = escala(lo, hi, y1, TOPO)
  const linha = campo => caminho(pts.map((p, k) => [X(k), Y(p[campo])]))
  const meses = rotulos(pts, x1 - ESQ)
  const p = i === null ? null : pts[i]
  return (
    <div>
      <div ref={box} className="g g-linha">
        <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label="Idade biológica mês a mês" {...liga} className="g-clica">
          {passos(lo, hi, 3).map(t => (
            <g key={t}><line x1={ESQ} x2={x1} y1={Y(t)} y2={Y(t)} className="g-grade" /><text x={ESQ - 8} y={Y(t) + 4} textAnchor="end" className="g-t">{numero(t)}</text></g>
          ))}
          <path d={linha('idade')} className="id-calendario" />
          <path d={linha('bio')} className="g-traco" />
          {pts.map((q, k) => <circle key={q.dia} cx={X(k)} cy={Y(q.bio)} r={k === pts.length - 1 ? 5.5 : 4} className="g-ponto" />)}
          {meses.map((m, k) => m && <text key={k} x={X(k)} y={altura - 6} textAnchor={k === 0 ? 'start' : k === pts.length - 1 ? 'end' : 'middle'} className="g-t">{m}</text>)}
          {p && <g><line x1={X(i)} x2={X(i)} y1={TOPO} y2={y1} className="g-mira" /><circle cx={X(i)} cy={Y(p.bio)} r="4.5" className="g-foco" /></g>}
        </svg>
        <Leitura>
          {p && <Dica x={X(i)} W={W}><b>{numero(p.bio, 1)} anos</b><span>{diaDoPonto(p)}</span><span>calendário {numero(p.idade, 1)}</span><span>{fatoresDoPonto(p)}</span></Dica>}
        </Leitura>
      </div>
      <p className="g-nota">{comoLer()}</p>
    </div>
  )
}
