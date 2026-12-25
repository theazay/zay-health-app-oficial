// GRÁFICOS sem biblioteca: SVG na largura real do lugar. A cara vem de variáveis (--g-*); o desenho, de `estilo`.
// Todos leem com mouse, dedo e teclado (setas). Com mouse, o clique abre o dia; com o dedo, o primeiro toque lê e a
// leitura fica, e o segundo no mesmo ponto abre (toque.js). Os de uma área só moram na pasta dela.
import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { diaCurto, numero } from '../leituras/base.js'
import { estado } from '../loja.js'
import { abrirNoSegundoToque, aoSairComMouse } from '../toque.js'

const ok = Number.isFinite

/** A largura real do lugar onde o gráfico está, viva. */
export function useLargura(padrao = 600) {
  const ref = useRef(null)
  const [w, setW] = useState(padrao)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ler = () => { const x = el.offsetWidth; if (x > 0) setW(x) }
    ler()
    const o = new ResizeObserver(ler)
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, w]
}
export const escala = (a, b, c, d) => v => (b === a ? (c + d) / 2 : c + ((v - a) / (b - a)) * (d - c))
/** Marcas redondas (1, 2, 5 × 10ⁿ) entre `min` e `max`, umas `n`. */
export function passos(min, max, n) {
  const bruto = (max - min) / Math.max(1, n)
  const pot = 10 ** Math.floor(Math.log10(bruto || 1))
  const f = bruto / pot
  const p = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pot
  const s = []
  for (let v = Math.ceil(min / p) * p; v <= max + 1e-9; v += p) s.push(Math.round(v * 1e6) / 1e6)
  return s
}
/** Pontos [[x, y] | null] → o `d` do traço. Um null abre um buraco: o traço não inventa o que não foi medido. */
export function caminho(pts, suave) {
  let d = ''
  let aberto = false
  pts.forEach((p, i) => {
    if (!p) { aberto = false; return }
    const [x, y] = p.map(q => q.toFixed(1))
    if (!aberto) { d += `M${x} ${y}`; aberto = true; return }
    if (!suave) { d += `L${x} ${y}`; return }
    const a = pts[i - 1]
    const m = ((a[0] + p[0]) / 2).toFixed(1)
    d += `C${m} ${a[1].toFixed(1)} ${m} ${y} ${x} ${y}`
  })
  return d
}
/** A mancha entre duas linhas, também com buracos. */
export function area(cima, baixo) {
  const txt = ps => ps.map(p => p.map(x => x.toFixed(1)).join(' ')).join('L')
  let d = ''
  let k = 0
  while (k < cima.length) {
    while (k < cima.length && !cima[k]) k++
    const i = k
    while (k < cima.length && cima[k]) k++
    if (k - i > 1) d += `M${txt(cima.slice(i, k))}L${txt(baixo.slice(i, k).reverse())}Z`
  }
  return d
}

/**
 * O clique que abre o dia de um ponto: [tocar(ponto, abrir), apagou()]. Com o dedo, o segundo toque só abre se a leitura do primeiro
 * ainda está na tela. Quando ela se apaga (`apagou`), ou quando outro dia se abre e o gráfico anda, o próximo toque volta a só ler.
 */
export function useSegundoToque() {
  const id = useId()
  const vez = useRef(0)
  return [(ponto, abrir) => abrirNoSegundoToque([id, estado().dia, vez.current, ponto].join(':'), abrir), () => { vez.current += 1 }]
}
/** A leitura de um gráfico de `n` pontos: [índice lido ou null, o que ligar no <svg>]. `abrir(i)`: o que o clique faz (opcional). */
export function usePonto(n, W, x0, x1, abrir, inicial = null) {
  const [tocar, apagou] = useSegundoToque()
  const [i, setI] = useState(null)
  const ref = useRef(null)
  const de = ev => {
    const r = ref.current.getBoundingClientRect(); const x = ((ev.clientX - r.left) / r.width) * W
    return Math.max(0, Math.min(n - 1, Math.round(((x - x0) / Math.max(1, x1 - x0)) * (n - 1))))
  }
  const ler = ev => { const k = de(ev); setI(k); return k }
  const apagar = () => { apagou(); setI(null) }
  const abre = k => { apagar(); abrir(k) }                   // aberto o dia, o gráfico muda de lugar: a leitura velha apontaria outra data
  return [i !== null && i < n ? i : null, {
    ref, tabIndex: 0,
    onPointerMove: ler, onPointerDown: ler, onPointerLeave: aoSairComMouse(apagar), onBlur: apagar,
    onClick: ev => { const k = ler(ev); if (abrir) tocar(k, () => abre(k)) },
    onKeyDown: ev => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]
      if (d) { ev.preventDefault(); ev.stopPropagation(); setI(k => Math.max(0, Math.min(n - 1, (k ?? inicial ?? n - 1) + d))) }
      if (ev.key === 'Enter' && abrir && i !== null) abre(i)
    },
  }]
}
/** A leitura do ponto, presa ao gráfico. O leitor de tela a ouve (aria-live). */
export function Leitura({ children }) { return <div aria-live="polite" className="g-leitura">{children}</div> }
export function Dica({ x, W, y = 0, children }) {
  const lado = x > W * 0.72 ? 'esq' : x < W * 0.28 ? 'dir' : 'meio'
  return <div className={`g-dica g-dica-${lado}`} style={{ left: `${(x / W) * 100}%`, top: y }}>{children}</div>
}

/* ------------------------------------------------ série no tempo */
/**
 * pts = [{ dia, v }], um por posição; `v` null é um buraco. `mov`: a linha média (então os pontos viram nuvem).
 * estilo: 'linha' | 'area' | 'pontos' (ligados) | 'soltos' (medidas avulsas: nunca ligadas).
 * `faixa` = [de, até] do seu normal; `sel` = índice do dia que se olha.
 */
export function Linha({
  pts, mov, altura = 200, faixa, estilo = 'linha', fmt = v => numero(v), rotX = p => diaCurto(p.dia), aoClicar, sel, min, max, ticksX = 4, nome = '', dica, rotulo = fmt,
}) {
  const [box, W] = useLargura()
  const H = altura
  const x0 = 42
  const x1 = W - 8
  const [i, liga] = usePonto(pts.length, W, x0, x1, aoClicar && (k => pts[k] && aoClicar(pts[k], k)), sel)
  const vs = pts.map(p => p.v).filter(ok)
  if (!vs.length) return <div ref={box} className="g-vazio">Sem medidas neste período.</div>
  if (faixa) vs.push(...faixa)
  const menor = Math.min(...vs)
  const maior = Math.max(...vs)
  const respiro = (maior - menor || 1) * 0.12
  const lo = min ?? menor - respiro
  const hi = max ?? maior + respiro
  const y0 = 10
  const y1 = H - 24
  const X = escala(0, Math.max(1, pts.length - 1), x0, x1)
  const Y = escala(lo, hi, y1, y0)
  const P = pts.map((p, k) => (ok(p.v) ? [X(k), Y(p.v)] : null))
  const M = mov && mov.map((p, k) => (ok(p.v) ? [X(k), Y(p.v)] : null))
  const nT = Math.max(2, Math.min(ticksX, Math.floor(W / 90), Math.max(2, pts.length)))
  const ticks = [...new Set(Array.from({ length: nT }, (_, k) => Math.round((k / (nT - 1)) * (pts.length - 1))))]
  const lido = i
  const pontos = estilo === 'pontos' || estilo === 'soltos'
  const meio = faixa && Y((faixa[0] + faixa[1]) / 2)
  return (
    <div ref={box} className="g g-linha">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={nome} {...liga} className={aoClicar ? 'g-clica' : ''}>
        {faixa && (
          <g>
            <rect x={x0} width={x1 - x0} y={Y(faixa[1])} height={Math.max(2, Y(faixa[0]) - Y(faixa[1]))} className="g-faixa" />
            <line x1={x0} x2={x1} y1={meio} y2={meio} className="g-centro" />
          </g>
        )}
        {passos(lo, hi, H < 150 ? 2 : 3).map(t => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} className="g-grade" />
            <text x={x0 - 8} y={Y(t) + 4} textAnchor="end" className="g-t">{rotulo(t)}</text>
          </g>
        ))}
        {ticks.map((k, q) => (
          <text key={k} x={X(k)} y={H - 6} textAnchor={q === 0 ? 'start' : q === ticks.length - 1 ? 'end' : 'middle'} className="g-t">{rotX(pts[k])}</text>
        ))}
        {estilo === 'area' && <path d={area(P, P.map(p => p && [p[0], y1]))} className="g-area" />}
        {estilo !== 'soltos' && (M ? (
          <>
            <g>{P.map((p, k) => p && <circle key={k} cx={p[0]} cy={p[1]} r={pts.length > 200 ? 1.3 : 2} className="g-nuvem" />)}</g>
            <path d={caminho(M, true)} className="g-traco" />
          </>
        ) : <path d={caminho(P)} className="g-traco" />)}
        {/* uma medida cercada de buracos não faz traço: sem o ponto, ela sumiria */}
        {!M && !pontos && P.map((p, k) => p && !P[k - 1] && !P[k + 1] && <circle key={k} cx={p[0]} cy={p[1]} r="2" className="g-nuvem" />)}
        {pontos && P.map((p, k) => p && <circle key={k} cx={p[0]} cy={p[1]} r={k === sel ? 5.5 : 4} className={`g-ponto ${k === sel ? 'sel' : ''}`} />)}
        {ok(sel) && P[sel] && !pontos && <circle cx={P[sel][0]} cy={P[sel][1]} r="4.5" className="g-atual" />}
        {lido !== null && (
          <g>
            <line x1={X(lido)} x2={X(lido)} y1={y0} y2={y1} className="g-mira" />
            {P[lido] && <circle cx={P[lido][0]} cy={P[lido][1]} r="4.5" className="g-foco" />}
          </g>
        )}
      </svg>
      <Leitura>
        {lido !== null && (
          <Dica x={X(lido)} W={W}>
            {!P[lido] ? <><b>sem medida</b><span>{rotX(pts[lido])}</span></> : dica ? dica(pts[lido], lido) : <><b>{fmt(pts[lido].v)}</b><span>{rotX(pts[lido])}</span></>}
          </Dica>
        )}
      </Leitura>
    </div>
  )
}

/** A faísca: a série recente, sem eixo. Com menos de duas medidas, diz isso em vez de um risco vazio. */
export function Mini({ pts, h = 36, faixa, estilo = 'linha', nome }) {
  const [box, W] = useLargura(120)
  const medidos = pts.filter(p => ok(p.v)).length
  if (medidos < 2) return <div ref={box} className="g-mini g-mini-vazia" style={{ height: h }}><span>poucas medidas</span></div>
  const vs = pts.map(p => p.v).filter(ok)
  if (faixa) vs.push(...faixa)
  const X = escala(0, pts.length - 1, 3, W - 5)
  const Y = escala(Math.min(...vs), Math.max(...vs), h - 4, 4)
  const P = pts.map((p, i) => (ok(p.v) ? [X(i), Y(p.v)] : null))
  const u = P.length - 1 - [...P].reverse().findIndex(Boolean)
  const lp = W / pts.length
  return (
    <div ref={box} className="g-mini" style={{ height: h }}>
      <svg viewBox={`0 0 ${W} ${h}`} width="100%" height={h} aria-hidden={!nome} role={nome ? 'img' : undefined} aria-label={nome}>
        {faixa && <rect x="0" width={W} y={Y(faixa[1])} height={Math.max(2, Y(faixa[0]) - Y(faixa[1]))} className="g-faixa" />}
        {estilo === 'barras'
          ? P.map((p, i) => p && <rect key={i} x={i * lp + lp * 0.18} width={lp * 0.64} y={p[1]} height={h - p[1]} rx="1.5" className={`g-barra ${i === u ? 'sel' : ''}`} />)
          : (
            <>
              <path d={caminho(P)} className="g-traco" />
              {/* medida dia sim, dia não: sem os pontos, a linha não teria o que ligar e sumiria */}
              {P.map((p, i) => p && !P[i - 1] && !P[i + 1] && <circle key={i} cx={p[0]} cy={p[1]} r="1.6" className="g-nuvem" />)}
              <circle cx={P[u][0]} cy={P[u][1]} r="3.2" className="g-atual" />
            </>
          )}
      </svg>
    </div>
  )
}

/* ------------------------------------------------ barras */
/** itens = [{ v, rot, nome?, tom?, alvo? }]. `alvo`: a meta daquela barra. `cada`: de quantas em quantas barras vai um rótulo. */
export function Barras({ itens, altura = 160, fmt = v => numero(v), aoClicar, nome = '', sel, cada = 1, dica }) {
  const [box, W] = useLargura()
  const H = altura
  const n = itens.length
  const lp = W / Math.max(1, n)
  const [i, liga] = usePonto(n, W, lp / 2, W - lp / 2, aoClicar && (k => itens[k] && aoClicar(itens[k], k)), sel)
  const maior = Math.max(1e-6, ...itens.map(x => x.v || 0), ...itens.map(x => x.alvo || 0))
  const y1 = H - 22
  const Y = escala(0, maior * 1.06, y1, 6)
  const lb = Math.min(lp * 0.66, 44)
  const barra = (cx, y) => {
    const canto = Math.min(4, (y1 - y) / 2)
    const lado = Math.min(4, lb / 2)
    return `M${cx - lb / 2} ${y1}V${y + canto}Q${cx - lb / 2} ${y} ${cx - lb / 2 + lado} ${y}H${cx + lb / 2 - lado}Q${cx + lb / 2} ${y} ${cx + lb / 2} ${y + canto}V${y1}Z`
  }
  return (
    <div ref={box} className="g g-barras">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={nome} {...liga} className={aoClicar ? 'g-clica' : ''}>
        <line x1="0" x2={W} y1={y1} y2={y1} className="g-base" />
        {itens.map((it, k) => {
          const cx = k * lp + lp / 2
          const y = Y(it.v || 0)
          return (
            <g key={k} className={`${it.tom || ''} ${k === sel ? 'sel' : ''} ${k === i ? 'foco' : ''}`}>
              {it.v > 0 && <path d={barra(cx, y)} className={`g-barra ${k === sel ? 'sel' : ''}`} />}
              {it.alvo > 0 && <line x1={cx - lb / 2 - 2} x2={cx + lb / 2 + 2} y1={Y(it.alvo)} y2={Y(it.alvo)} className="g-alvo" />}
              {k % cada === 0 && <text x={cx} y={H - 5} textAnchor="middle" className={`g-t ${k === sel ? 'g-t2' : ''}`}>{it.rot}</text>}
            </g>
          )
        })}
      </svg>
      <Leitura>
        {i !== null && itens[i] && (
          <Dica x={i * lp + lp / 2} W={W}>
            {dica ? dica(itens[i], i) : <><b>{ok(itens[i].v) ? fmt(itens[i].v) : 'sem medida'}</b><span>{itens[i].nome || itens[i].rot}</span></>}
          </Dica>
        )}
      </Leitura>
    </div>
  )
}

/* ------------------------------------------------ valor contra o normal */
/** Onde o dia ficou em relação ao seu normal: a faixa no meio é o normal; o ponto, o dia. `x` vem de medida(). */
export function Regua({ x }) {
  if (!x || !x.base || x.valor === null) return <div className="g-regua g-regua-vazia" aria-hidden="true"><i /></div>
  const d = Math.max(x.base.desvio, 1e-6)
  const v = Math.max(2, Math.min(98, 50 + ((x.valor - x.base.mediana) / d) * 15))
  return (
    <div className={`g-regua tom-${x.tom} lado-${x.lado}`} aria-hidden="true">
      <i className="r-faixa" style={{ left: '35%', width: '30%' }} />
      <i className="r-trilho" />
      <i className="r-normal" />
      <i className="r-dist" style={{ left: `${Math.min(50, v)}%`, width: `${Math.abs(v - 50)}%` }} />
      <i className="r-valor" style={{ left: `${v}%` }} />
    </div>
  )
}
/** A régua do guia: faixas com nome, o pino do dia ("hoje") e a marca do seu normal. */
export function ReguaZonas({ regua, valor, normal, fmt, rotulo = 'hoje' }) {
  const [a, b] = regua.dominio
  const p = v => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100))
  const larguras = regua.zonas.map((z, k) => p(Math.min(b, z.ate)) - p(k ? regua.zonas[k - 1].ate : a))
  const lado = v => (p(v) < 12 ? 'dir' : p(v) > 88 ? 'esq' : 'meio')
  return (
    <div className="g-zonas">
      <div className="gz-pinos" aria-hidden="true">
        {ok(valor) && <span className={`gz-pino gz-${lado(valor)}`} style={{ left: `${p(valor)}%` }}>{rotulo} {fmt(valor)}</span>}
      </div>
      <div className="gz-barra">
        {regua.zonas.map((z, k) => <i key={k} className={`tom-${z.tom}`} style={{ width: `${Math.max(0, larguras[k])}%` }} />)}
        {ok(normal) && <u style={{ left: `${p(normal)}%` }} />}
        {ok(valor) && <b style={{ left: `${p(valor)}%` }} />}
      </div>
      {ok(normal) && <div className="gz-pinos gz-baixo" aria-hidden="true"><span className={`gz-${lado(normal)}`} style={{ left: `${p(normal)}%` }}>seu normal {fmt(normal)}</span></div>}
      <div className="gz-nomes">
        {regua.zonas.map((z, k) => <span key={k}><i className={`tom-${z.tom}`} />{z.nome}{z.ate !== Infinity && <em>até {fmt(z.ate)}</em>}</span>)}
      </div>
    </div>
  )
}
