// Gráficos do treino (1.5): a curva minuto a minuto (FC com as zonas ao fundo, velocidade, cadência,
// energia, altitude) e o volume por semana. SVG à mão, pixel = pixel, como os outros.
import React, { useMemo, useRef, useState } from 'react'
import { diaCurto, numero } from '../../nucleo/consultas.js'
import { LeituraGrafico, useLargura } from '../pecas.jsx'
import { xDoPonteiro } from '../movimento.js'

const limitar = (x, a, b) => Math.max(a, Math.min(b, x))
export const relogioDe = s => {
  if (!Number.isFinite(s)) return '—'
  const t = Math.round(s)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const seg = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${seg}` : `${m}:${seg}`
}

/** Série acumulada por balde → taxa por minuto. O primeiro balde e o último são mais curtos que 60 s. */
function porMinuto(serie, duracao) {
  return serie.map((p, i) => {
    const seg = (i + 1 < serie.length ? serie[i + 1][0] : Math.min(p[0] + 60, duracao || p[0] + 60)) - p[0]
    return seg >= 20 ? [p[0], (p[1] / Math.min(seg, 120)) * 60] : null
  }).filter(Boolean)
}
const suave = pts => pts.map((p, i) => {
  const v = pts.slice(Math.max(0, i - 1), i + 2).map(q => q[1])
  return [p[0], v.reduce((s, x) => s + x, 0) / v.length]
})

/** As curvas que ESTE treino tem: [{id, nome, un, casas, pts: [[s, valor, min?, max?]]}]. */
export function curvasDe(t) {
  const tem = s => Array.isArray(s) && s.length >= 4
  const saida = []
  if (tem(t.serieFc)) saida.push({ id: 'fc', nome: 'FC', un: 'bpm', casas: 0, pts: t.serieFc.map(p => [p[0], p[2], p[1], p[3]]) })
  if (tem(t.serieKm)) saida.push({ id: 'vel', nome: 'Velocidade', un: 'km/h', casas: 1, pts: suave(porMinuto(t.serieKm, t.duracaoS)).map(p => [p[0], p[1] * 60]) })
  if (tem(t.serieCadencia)) saida.push({ id: 'cad', nome: 'Cadência', un: 'ppm', casas: 0, pts: t.serieCadencia })
  else if (tem(t.seriePassos)) saida.push({ id: 'cad', nome: 'Cadência', un: 'passos/min', casas: 0, pts: suave(porMinuto(t.seriePassos, t.duracaoS)) })
  if (tem(t.serieKcal)) saida.push({ id: 'kcal', nome: 'Energia', un: 'kcal/min', casas: 1, pts: suave(porMinuto(t.serieKcal, t.duracaoS)) })
  if (tem(t.seriePotencia)) saida.push({ id: 'pot', nome: 'Potência', un: 'W', casas: 0, pts: t.seriePotencia })
  const alt = (t.rota || []).filter(p => Number.isFinite(p[2]) && Number.isFinite(p[4])).map(p => [p[4], p[2]])
  if (tem(alt)) saida.push({ id: 'alt', nome: 'Altitude', un: 'm', casas: 0, pts: alt })
  return saida
}

export function CurvaTreino({ curva, zonas = null, duracao }) {
  const svg = useRef(null)
  const [, W] = useLargura(760, svg)
  const [mira, setMira] = useState(null)
  const H = 230
  const [L, R, T, B] = [46, 14, 10, 24]
  const { pts } = curva
  const d = useMemo(() => {
    const todos = pts.flatMap(p => [p[1], p[2], p[3]]).filter(Number.isFinite)
    let lo = Math.min(...todos)
    let hi = Math.max(...todos)
    const folga = Math.max((hi - lo) * 0.12, curva.casas ? 0.3 : 2)
    lo = curva.id === 'fc' || curva.id === 'alt' ? lo - folga : Math.max(0, lo - folga)
    hi += folga
    const fim = Math.max(duracao || 0, pts[pts.length - 1][0], 60)
    const x = s => L + (s / fim) * (W - L - R)
    const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
    const passo = [60, 120, 300, 600, 900, 1800, 3600].find(p => fim / p <= Math.max(4, W / 110)) || 7200
    const rot = []
    for (let s = 0; s <= fim; s += passo) rot.push(s)
    return { lo, hi, x, y, rot, media: pts.reduce((s, p) => s + p[1], 0) / pts.length }
  }, [pts, curva, duracao, W])
  const { lo, hi, x, y } = d
  const linha = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('')
  const faixa = curva.id === 'fc' && pts.every(p => Number.isFinite(p[2]) && Number.isFinite(p[3]))
    ? `${pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[3]).toFixed(1)}`).join('')}${[...pts].reverse().map(p => `L${x(p[0]).toFixed(1)} ${y(p[2]).toFixed(1)}`).join('')}Z` : null
  const p = mira === null ? null : pts[Math.min(mira, pts.length - 1)]
  const z = p && zonas && curva.id === 'fc' ? zonas.find(k => k.ate === null || p[1] < k.ate) : null
  const mover = e => {
    const s = limitar((xDoPonteiro(e, svg.current) - L) / (W - L - R), 0, 1) * Math.max(duracao || 0, pts[pts.length - 1][0], 60)
    let k = 0
    pts.forEach((q, i) => { if (Math.abs(q[0] - s) < Math.abs(pts[k][0] - s)) k = i })
    setMira(k)
  }
  const f = v => numero(v, curva.casas)
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={!!p} svg={svg} fx={p ? x(p[0]) / W : 0}
        repouso={`média ${f(d.media)} ${curva.un}${faixa ? ' · faixa clara = mínima e máxima do minuto' : ''}`}>
        {p && <><b>{relogioDe(p[0])}</b><strong>{f(p[1])} {curva.un}</strong>{z ? <span>zona {z.n} · {z.nome}</span> : null}</>}
      </LeituraGrafico>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="st-grafico-svg" role="img" aria-label={`${curva.nome} ao longo do treino`}
        onPointerMove={mover} onPointerLeave={() => setMira(null)}>
        {zonas && curva.id === 'fc' ? zonas.map(k => {
          const a = limitar(k.de ?? lo, lo, hi)
          const b = limitar(k.ate ?? hi, lo, hi)
          if (b - a < (hi - lo) * 0.02) return null
          return (
            <g key={k.n}>
              <rect x={L} width={W - L - R} y={y(b)} height={y(a) - y(b)} className={`tr-zona-fundo z${k.n}`} />
              {y(a) - y(b) > 15 ? <text x={W - R - 6} y={y(b) + 13} textAnchor="end" className="st-g-eixo">Z{k.n}</text> : null}
            </g>
          )
        }) : null}
        {[0.08, 0.36, 0.64, 0.92].map(k => {
          const v = lo + k * (hi - lo)
          return (
            <g key={k}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="st-g-grade" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" className="st-g-eixo">{f(v)}</text>
            </g>
          )
        })}
        {d.rot.map(s => <text key={s} x={x(s)} y={H - 6} textAnchor={s ? 'middle' : 'start'} className="st-g-eixo">{s / 60}{s ? '' : ' min'}</text>)}
        {faixa ? <path d={faixa} className="st-g-faixa" /> : null}
        <path d={linha} className="st-g-linha" />
        {p ? (
          <g aria-hidden="true">
            <line x1={x(p[0])} x2={x(p[0])} y1={T} y2={H - B} className="st-g-mira" />
            <circle cx={x(p[0])} cy={y(p[1])} r="4.5" className="st-g-ponto-forte" />
          </g>
        ) : null}
      </svg>
    </div>
  )
}

/** Barras por semana. campo: 'min' | 'km' | 'sessoes' | 'carga' | 'kcal'. */
export function BarrasSemanas({ semanas, campo, un, casas = 0 }) {
  const svg = useRef(null)
  const [, W] = useLargura(560, svg)
  const [mira, setMira] = useState(null)
  const H = 150
  const B = 22
  const T = 8
  const hi = Math.max(1, ...semanas.map(s => s[campo]))
  const larg = W / semanas.length
  const s = mira === null ? null : semanas[mira]
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={!!s} svg={svg} fx={s ? ((mira + 0.5) * larg) / W : 0} repouso="por semana, de segunda a domingo">
        {s && <><b>{diaCurto(s.de)} a {diaCurto(s.ate)}</b><strong>{numero(s[campo], casas)} {un}</strong><span>{s.sessoes} {s.sessoes === 1 ? 'treino' : 'treinos'}</span></>}
      </LeituraGrafico>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="st-grafico-svg" role="img" aria-label="Volume por semana" onPointerLeave={() => setMira(null)}>
        <line x1="0" x2={W} y1={H - B} y2={H - B} className="st-g-grade" />
        {semanas.map((k, i) => {
          const a = (k[campo] / hi) * (H - T - B)
          return (
            <g key={k.de} onPointerEnter={() => setMira(i)}>
              <rect x={i * larg} width={larg} y="0" height={H} fill="transparent" />
              <rect x={i * larg + larg * 0.16} width={larg * 0.68} y={H - B - a} height={Math.max(a, k[campo] ? 2 : 0)} rx="2" className={`st-g-barra ${i === mira || (mira === null && i === semanas.length - 1) ? 'ativo' : ''}`} />
              {(semanas.length - 1 - i) % (larg < 46 ? 2 : 1) === 0 ? <text x={(i + 0.5) * larg} y={H - 6} textAnchor="middle" className="st-g-eixo">{diaCurto(k.de)}</text> : null}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Um ponto por sessão (a medida escolhida), com a mediana do começo e do fim da fase. */
export function Sessoes({ valores, fmt, aoEscolher }) {
  const svg = useRef(null)
  const [, W] = useLargura(560, svg)
  const [mira, setMira] = useState(null)
  const H = 150
  const [L, R, T, B] = [52, 14, 10, 22]
  const vs = valores.map(v => v.valor).filter(Number.isFinite)
  if (vs.length < 2) return <div className="st-grafico-vazio">Poucas sessões com esta medida.</div>
  const folga = (Math.max(...vs) - Math.min(...vs)) * 0.15 || 1
  const lo = Math.min(...vs) - folga
  const hi = Math.max(...vs) + folga
  const x = i => L + ((i + 0.5) / valores.length) * (W - L - R)
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const p = mira === null ? null : valores[mira]
  const bons = valores.map((v, i) => [i, v.valor]).filter(q => Number.isFinite(q[1]))
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={!!p} svg={svg} fx={p ? x(mira) / W : 0} repouso="um ponto por treino · clique para abrir">
        {p && <><b>{diaCurto(p.dia)}</b><strong>{Number.isFinite(p.valor) ? fmt(p.valor) : 'sem medida'}</strong></>}
      </LeituraGrafico>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="st-grafico-svg tr-clicavel" role="img" aria-label="Medida por treino" onPointerLeave={() => setMira(null)}>
        {[lo + folga, (lo + hi) / 2, hi - folga].map((v, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="st-g-grade" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="st-g-eixo">{fmt(v, true)}</text>
          </g>
        ))}
        <path d={bons.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} className="st-g-linha" />
        {bons.map(([i, v]) => <circle key={i} cx={x(i)} cy={y(v)} r={i === mira ? 5 : 3.4} className="st-g-ponto-forte" />)}
        {[0, valores.length - 1].map(i => <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="st-g-eixo">{diaCurto(valores[i].dia)}</text>)}
        {valores.map((v, i) => (
          <rect key={i} x={L + (i / valores.length) * (W - L - R)} width={(W - L - R) / valores.length} y="0" height={H} fill="transparent"
            onPointerEnter={() => setMira(i)} onClick={() => aoEscolher(v.id)} />
        ))}
      </svg>
    </div>
  )
}
