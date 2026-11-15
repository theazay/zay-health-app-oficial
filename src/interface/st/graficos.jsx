// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// Gráficos desenhados à mão em SVG — nada externo. Cada um recebe dado pronto.
import React, { useMemo, useRef, useState } from 'react'
import { paraData, minutoDoDia, numero, duracaoH } from '../../nucleo/consultas.js'
import { diaAno, fmtRelogio, semanaCurta, relogio } from './dados.js'
import { useIdSvg } from './pecas.jsx'
import { LeituraGrafico, useLargura } from '../pecas.jsx'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const limitar = (x, a, b) => Math.max(a, Math.min(b, x))

function passoBonito(bruto) {
  const p = Math.pow(10, Math.floor(Math.log10(bruto)))
  const f = bruto / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}
function marcas(lo, hi, n, relogioMode) {
  let passo
  if (relogioMode) {
    const alvo = (hi - lo) / n
    passo = [15, 30, 60, 120, 180, 240].find(s => s >= alvo) || 360
  } else passo = passoBonito((hi - lo) / n || 1)
  const saida = []
  for (let v = Math.ceil(lo / passo) * passo; v <= hi + 1e-9; v += passo) saida.push(Math.round(v * 1e6) / 1e6)
  return saida
}
/** Caminho com quebras onde falta dado: pts = [{x,y}|null] */
function caminho(pts) {
  let d = ''
  let solto = true
  for (const p of pts) {
    if (!p) { solto = true; continue }
    d += `${solto ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    solto = false
  }
  return d
}
function rotuloMes(dia, comAno) {
  const m = Number(dia.slice(5, 7)) - 1
  return comAno ? `${MESES[m]} ${dia.slice(2, 4)}` : MESES[m]
}

/**
 * Série no tempo: pontos diários + média de 7 dias, ou médias por semana/mês.
 * serie = [{dia, valor}] ; fmt(v) → texto ; normal = número (linha tracejada "seu normal").
 */
export function GraficoSerie({ serie, fmt, modo = 'pontos', normal = null, faixa = null, marcado, onEscolher,
  altura = 260, compacto = false, relogio: modoRelogio = false, rotuloNormal = 'seu normal' }) {
  const idClip = useIdSvg('st-gs')
  const ultimaMira = useRef({ x: 0, y: 0 })
  const svg = useRef(null)
  const [, W] = useLargura(960, svg) // pixel = pixel: a grade de 960 esticada inflava o texto
  const H = altura
  const L = compacto ? 46 : 62
  const R = 14
  const T = 14
  const B = compacto ? 22 : 30
  const [mira, setMira] = useState(null)
  const n = serie.length

  const desenho = useMemo(() => {
    const x = i => L + (n <= 1 ? 0.5 : i / (n - 1)) * (W - L - R)
    let grupos = null
    if (modo === 'semanas' || modo === 'meses') {
      const k = modo === 'semanas' ? 7 : 30
      grupos = []
      for (let fim = n - 1; fim >= 0; fim -= k) {
        const ini = Math.max(0, fim - k + 1)
        const vs = serie.slice(ini, fim + 1).map(p => p.valor).filter(Number.isFinite)
        grupos.unshift({ ini, fim, meio: (ini + fim) / 2, dia: serie[ini].dia, ate: serie[fim].dia,
          valor: vs.length ? vs.reduce((s, v) => s + v, 0) / vs.length : null, n: vs.length })
      }
    }
    const fonte = grupos ? grupos.map(g => g.valor) : serie.map(p => p.valor)
    const vals = fonte.filter(Number.isFinite)
    if (!vals.length) return null
    let lo = Math.min(...vals)
    let hi = Math.max(...vals)
    if (Number.isFinite(normal)) { lo = Math.min(lo, normal); hi = Math.max(hi, normal) }
    if (faixa) { lo = Math.min(lo, faixa.lo); hi = Math.max(hi, faixa.hi) }
    if (lo === hi) { lo -= 1; hi += 1 }
    const folga = (hi - lo) * 0.12
    lo -= folga
    hi += folga
    const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
    const ticks = marcas(lo, hi, compacto ? 3 : 4, modoRelogio)
    // média móvel de 7 dias (só no modo diário)
    let media = null
    if (!grupos) {
      media = serie.map((p, i) => {
        const vs = serie.slice(Math.max(0, i - 6), i + 1).map(q => q.valor).filter(Number.isFinite)
        return vs.length >= 3 && Number.isFinite(p.valor) ? { x: x(i), y: y(vs.reduce((s, v) => s + v, 0) / vs.length) } : null
      })
    }
    // rótulos do eixo do tempo
    const rot = []
    if (n <= 45) {
      for (let i = n - 1; i >= 0; i -= 7) rot.push({ x: x(i), t: `${Number(serie[i].dia.slice(8))} ${MESES[Number(serie[i].dia.slice(5, 7)) - 1]}` })
    } else {
      const cada = n > 800 ? 6 : n > 400 ? 3 : 1
      serie.forEach((p, i) => {
        if (p.dia.slice(8) !== '01') return
        const m = Number(p.dia.slice(5, 7)) - 1
        if (m % cada) return
        rot.push({ x: x(i), t: rotuloMes(p.dia, m === 0 || rot.length === 0) })
      })
    }
    return { x, y, lo, hi, ticks, grupos, media, rot }
  }, [serie, modo, normal, faixa, H, n, compacto, modoRelogio, L, B, W])

  if (!desenho) return <div className="st-grafico-vazio">Sem medida neste período.</div>
  const { x, y, ticks, grupos, media, rot } = desenho

  function mover(e) {
    const r = svg.current.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const i = Math.round(limitar((px - L) / (W - L - R), 0, 1) * (n - 1))
    setMira(i)
  }
  const grupoDaMira = grupos && mira !== null ? grupos.find(g => mira >= g.ini && mira <= g.fim) : null
  const iMarcado = marcado ? serie.findIndex(p => p.dia === marcado) : -1
  if (mira !== null) {
    const vm = grupoDaMira ? grupoDaMira.valor : serie[mira].valor
    ultimaMira.current = { x: x(grupoDaMira ? grupoDaMira.meio : mira), y: Number.isFinite(vm) ? y(vm) : ultimaMira.current.y, temY: Number.isFinite(vm) }
  }
  const miraPos = ultimaMira.current
  const leitura = mira === null ? null : grupoDaMira
    ? <><b>{modo === 'semanas' ? 'semana de' : '30 dias desde'} {diaAno(grupoDaMira.dia)}</b><strong>{Number.isFinite(grupoDaMira.valor) ? fmt(grupoDaMira.valor) : 'sem medida'}</strong><span>média{grupoDaMira.n ? ` de ${grupoDaMira.n} dias` : ''}</span></>
    : <><b>{semanaCurta(serie[mira].dia)}, {diaAno(serie[mira].dia)}</b><strong>{Number.isFinite(serie[mira].valor) ? fmt(serie[mira].valor) : 'sem medida'}</strong></>

  return (
    <div className={`st-grafico ${compacto ? 'compacto' : ''}`}>
      <LeituraGrafico className="st-grafico-leitura" ativa={mira !== null} svg={svg} fx={miraPos.x / W}
        repouso={onEscolher ? 'passe o cursor para ler · clique para abrir o dia' : 'passe o cursor para ler'}>
        {leitura}{onEscolher && mira !== null ? <span className="dica">clique abre o dia</span> : null}
      </LeituraGrafico>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg"
        onPointerMove={mover} onPointerLeave={() => setMira(null)}
        onClick={() => { if (onEscolher && mira !== null) onEscolher(grupoDaMira ? grupoDaMira.ate : serie[mira].dia) }}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="st-g-grade" />
            <text x={L - 8} y={y(t) + 4} className="st-g-eixo" textAnchor="end">{modoRelogio ? fmtRelogio(t) : fmt(t, true)}</text>
          </g>
        ))}
        {rot.map((r, i) => <text key={i} x={r.x} y={H - 8} className="st-g-eixo" textAnchor="middle">{r.t}</text>)}
        <defs>
          <clipPath id={idClip}><rect x={L - 8} y="0" width={W - L - R + 16} height={H} className="st-revela" /></clipPath>
        </defs>
        {faixa ? (
          <rect x={L} width={W - L - R} y={y(faixa.hi)} height={Math.max(1, y(faixa.lo) - y(faixa.hi))} className="st-g-faixa-normal" />
        ) : null}
        {Number.isFinite(normal) ? (
          <g>
            <line x1={L} x2={W - R} y1={y(normal)} y2={y(normal)} className="st-g-normal" />
            <text x={W - R} y={y(normal) - 6} className="st-g-normal-txt" textAnchor="end">{rotuloNormal} {modoRelogio ? fmtRelogio(normal) : fmt(normal)}</text>
          </g>
        ) : null}
        {iMarcado >= 0 ? <line x1={x(iMarcado)} x2={x(iMarcado)} y1={T} y2={H - B} className="st-g-marcado" /> : null}
        <g clipPath={`url(#${idClip})`}>
        {grupos ? (
          <>
            <path d={caminho(grupos.map(g => (Number.isFinite(g.valor) ? { x: x(g.meio), y: y(g.valor) } : null)))} className="st-g-linha" />
            {grupos.map((g, i) => Number.isFinite(g.valor)
              ? <circle key={i} cx={x(g.meio)} cy={y(g.valor)} r="2.6" className="st-g-ponto-forte" /> : null)}
          </>
        ) : (
          <>
            {serie.map((p, i) => Number.isFinite(p.valor)
              ? <circle key={i} cx={x(i)} cy={y(p.valor)} r={n > 200 ? 1.4 : 2.4} className="st-g-ponto" /> : null)}
            <path d={caminho(media)} className="st-g-linha" />
          </>
        )}
        </g>
        <g className={`st-g-mira-g ${mira !== null ? 'ativo' : ''}`} aria-hidden="true">
          <line x1="0" x2="0" y1={T} y2={H - B} className="st-g-mira" style={{ transform: `translateX(${miraPos.x.toFixed(1)}px)` }} />
          <circle cx="0" cy="0" r="4.5" className={`st-g-ponto-forte st-g-mira-ponto ${miraPos.temY ? '' : 'oculto'}`}
            style={{ transform: `translate(${miraPos.x.toFixed(1)}px, ${miraPos.y.toFixed(1)}px)` }} />
        </g>
      </svg>
    </div>
  )
}

/** Curva de FC do dia (baldes por hora): faixa mín–máx e a média. */
export function CurvaFc({ curva, normal = null }) {
  const idClip = useIdSvg('st-fc')
  const svgFc = useRef(null)
  const [, W] = useLargura(960, svgFc) // pixel = pixel: a grade de 960 esticada inflava o texto
  const H = 220
  const L = 46
  const R = 14
  const T = 12
  const B = 26
  const [mira, setMira] = useState(null)
  const normais = normal ? normal.filter(Number.isFinite) : []
  const lo = Math.max(30, Math.floor((Math.min(...curva.map(c => c.min), ...normais) - 5) / 10) * 10)
  const hi = Math.ceil((Math.max(...curva.map(c => c.max), ...normais) + 5) / 10) * 10
  const x = h => L + ((h + 0.5) / 24) * (W - L - R)
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const porHora = {}
  curva.forEach(c => { porHora[c.hora] = c })
  const ticks = marcas(lo, hi, 4)
  const c = mira !== null ? porHora[mira] : null
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={mira !== null} svg={svgFc} fx={mira !== null ? x(mira) / W : 0}
        repouso={`faixa = mínima e máxima da hora · linha = média${normal ? ' · tracejado = seu normal na mesma hora (14 dias)' : ''}`}>
        {mira !== null && <>
          <b>{String(mira).padStart(2, '0')}h</b>
          {c ? <><strong>{numero(c.med)} bpm</strong><span>mín {numero(c.min)} · máx {numero(c.max)}</span></> : <span>sem medida</span>}
          {c && normal && Number.isFinite(normal[c.hora]) ? <span className="dica">seu normal {numero(normal[c.hora])}</span> : null}
        </>}
      </LeituraGrafico>
      <svg ref={svgFc} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg" onPointerLeave={() => setMira(null)}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="st-g-grade" />
            <text x={L - 8} y={y(t) + 4} className="st-g-eixo" textAnchor="end">{t}</text>
          </g>
        ))}
        {[0, 3, 6, 9, 12, 15, 18, 21].map(h => <text key={h} x={x(h) - (W - L - R) / 48} y={H - 7} className="st-g-eixo">{String(h).padStart(2, '0')}h</text>)}
        <defs>
          <clipPath id={idClip}><rect x={L - 4} y="0" width={W - L - R + 8} height={H} className="st-revela" /></clipPath>
        </defs>
        {normal ? <path d={caminho(normal.map((v, h) => (Number.isFinite(v) ? { x: x(h), y: y(v) } : null)))} className="st-g-normal-curva" /> : null}
        <g clipPath={`url(#${idClip})`}>
        {curva.map(k => (
          <rect key={k.hora} x={x(k.hora) - 13} width="26" y={y(k.max)} height={Math.max(2, y(k.min) - y(k.max))}
            className={`st-g-faixa ${mira === k.hora ? 'ativo' : ''}`} rx="2" />
        ))}
        <path d={caminho(Array.from({ length: 24 }, (_, h) => (porHora[h] ? { x: x(h), y: y(porHora[h].med) } : null)))} className="st-g-linha" />
        {curva.map(k => <circle key={k.hora} cx={x(k.hora)} cy={y(k.med)} r="2.6" className="st-g-ponto-forte" />)}
        </g>
        {Array.from({ length: 24 }, (_, h) => (
          <rect key={`a${h}`} x={x(h) - (W - L - R) / 48} width={(W - L - R) / 24} y={T} height={H - T - B}
            fill="transparent" onPointerEnter={() => setMira(h)} />
        ))}
      </svg>
    </div>
  )
}

/** Barras por hora (passos). */
export function BarrasHora({ baldes, campo = 'passos', fmt = v => numero(v), normal = null }) {
  const svgBarras = useRef(null)
  const [, W] = useLargura(960, svgBarras) // pixel = pixel: a grade de 960 esticada inflava o texto
  const H = 150
  const L = 10
  const R = 10
  const T = 10
  const B = 24
  const [mira, setMira] = useState(null)
  const vals = baldes.map(b => (b && Number.isFinite(b[campo]) ? b[campo] : 0))
  const hi = Math.max(1, ...vals, ...(normal || []).filter(Number.isFinite))
  const larg = (W - L - R) / 24
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={mira !== null} svg={svgBarras} fx={mira !== null ? (L + (mira + 0.5) * larg) / W : 0}
        repouso={`passos por hora${normal ? ' · traço = seu normal na mesma hora (14 dias)' : ''}`}>
        {mira !== null && <>
          <b>{String(mira).padStart(2, '0')}h</b><strong>{fmt(vals[mira])} passos</strong>
          {normal && Number.isFinite(normal[mira]) ? <span className="dica">seu normal {fmt(normal[mira])}</span> : null}
        </>}
      </LeituraGrafico>
      <svg ref={svgBarras} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg" onPointerLeave={() => setMira(null)}>
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="st-g-grade" />
        {vals.map((v, h) => {
          const alt = (v / hi) * (H - T - B)
          return (
            <g key={h} onPointerEnter={() => setMira(h)}>
              <rect x={L + h * larg} width={larg} y={T} height={H - T - B} fill="transparent" />
              <rect x={L + h * larg + 3} width={larg - 6} y={H - B - alt} height={Math.max(alt, v ? 1.5 : 0)}
                className={`st-g-barra st-cresce ${mira === h ? 'ativo' : ''}`} rx="1.5" style={{ animationDelay: `${120 + h * 18}ms` }} />
              {normal && Number.isFinite(normal[h])
                ? <line x1={L + h * larg + 1} x2={L + (h + 1) * larg - 1} y1={H - B - (normal[h] / hi) * (H - T - B)} y2={H - B - (normal[h] / hi) * (H - T - B)} className="st-g-normal-tick" /> : null}
            </g>
          )
        })}
        {[0, 3, 6, 9, 12, 15, 18, 21].map(h => <text key={h} x={L + h * larg + 2} y={H - 7} className="st-g-eixo">{String(h).padStart(2, '0')}h</text>)}
      </svg>
    </div>
  )
}

const LINHAS_SONO = [
  { e: 'Awake', nome: 'Acordado', cls: 'acordado' },
  { e: 'REM', nome: 'REM', cls: 'rem' },
  { e: 'Core', nome: 'Core', cls: 'core' },
  { e: 'Deep', nome: 'Profundo', cls: 'profundo' },
]
const LINHA_DE = { Awake: 0, REM: 1, Core: 2, Asleep: 2, Deep: 3 }

/** Hipnograma: as fases da noite em linha do tempo, no horário real em que ela aconteceu. */
export function Hipnograma({ trechos, noite }) {
  const idClip = useIdSvg('st-hp')
  const svgHipno = useRef(null)
  const [, W] = useLargura(960, svgHipno) // pixel = pixel: a grade de 960 esticada inflava o texto
  const H = 220
  const L = 86
  const R = 14
  const T = 10
  const B = 28
  const a = +paraData(noite.inicio)
  const b = +paraData(noite.fim)
  const alt = (H - T - B) / 4
  const x = t => L + ((t - a) / (b - a)) * (W - L - R)
  const yc = l => T + l * alt + alt / 2
  const m0 = minutoDoDia(noite.inicio)
  const horas = []
  if (m0 !== null) {
    for (let k = 60 - (m0 % 60); a + k * 60000 < b; k += 60) {
      const h = Math.round((m0 + k) / 60) % 24
      horas.push({ x: x(a + k * 60000), t: `${String(h).padStart(2, '0')}h` })
    }
  }
  const ligacoes = []
  for (let i = 1; i < trechos.length; i++) {
    const p = trechos[i - 1]
    const q = trechos[i]
    if (Math.abs(q.ini - p.fim) < 120000 && LINHA_DE[p.estagio] !== LINHA_DE[q.estagio]) {
      ligacoes.push({ x: x(q.ini), y1: yc(LINHA_DE[p.estagio]), y2: yc(LINHA_DE[q.estagio]) })
    }
  }
  return (
    <svg ref={svgHipno} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg st-hipno" role="img"
      aria-label={`Fases da noite de ${noite.inicio.slice(11, 16)} a ${noite.fim.slice(11, 16)}`}>
      {LINHAS_SONO.map((l, i) => (
        <g key={l.e}>
          <rect x={L} width={W - L - R} y={T + i * alt + 1} height={alt - 2} className="st-hipno-faixa" />
          <text x={L - 12} y={yc(i) + 4} textAnchor="end" className={`st-hipno-rot ${l.cls}`}>{l.nome}</text>
        </g>
      ))}
      {horas.map((h, i) => (
        <g key={i}>
          <line x1={h.x} x2={h.x} y1={T} y2={H - B} className="st-g-grade" />
          <text x={h.x} y={H - 8} textAnchor="middle" className="st-g-eixo">{h.t}</text>
        </g>
      ))}
      <defs>
        <clipPath id={idClip}><rect x={L} y="0" width={W - L - R + 2} height={H} className="st-revela lento" /></clipPath>
      </defs>
      <g clipPath={`url(#${idClip})`}>
      {ligacoes.map((g, i) => <line key={i} x1={g.x} x2={g.x} y1={g.y1} y2={g.y2} className="st-hipno-liga" />)}
      {trechos.map((t, i) => {
        const l = LINHA_DE[t.estagio]
        const cls = LINHAS_SONO[l].cls
        return (
          <rect key={i} x={x(t.ini)} width={Math.max(1.5, x(t.fim) - x(t.ini))} y={yc(l) - alt * 0.3}
            height={alt * 0.6} rx="2" className={`st-hipno-trecho ${cls}`} />
        )
      })}
      </g>
    </svg>
  )
}

/**
 * Regularidade: cada noite como uma barra no relógio (da hora em que pegou no
 * sono até a hora em que acordou). A escala vai de onde as noites estão — nada
 * de 23h–7h fixo.
 */
export function Regularidade({ itens, marcado, onEscolher, normalDeitou, normalAcordou }) {
  const svgReg = useRef(null)
  const [, W] = useLargura(960, svgReg) // pixel = pixel: a grade de 960 esticada inflava o texto
  const linha = 26
  const L = 92
  const R = 70
  const T = 8
  const B = 26
  const H = T + B + itens.length * linha
  const ins = itens.filter(i => i.noite).map(i => ({ s: relogio(i.noite.inicio), e: relogio(i.noite.inicio) + i.noite.janelaH * 60 }))
  let lo = Math.min(22 * 60, ...ins.map(i => i.s)) - 30
  let hi = Math.max(1440 + 10 * 60, ...ins.map(i => i.e)) + 30
  lo = Math.floor(lo / 120) * 120
  hi = Math.ceil(hi / 120) * 120
  const x = v => L + ((limitar(v, lo, hi) - lo) / (hi - lo)) * (W - L - R)
  const grades = []
  for (let v = lo; v <= hi; v += 120) grades.push(v)
  return (
    <svg ref={svgReg} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg st-regular">
      {grades.map(v => (
        <g key={v}>
          <line x1={x(v)} x2={x(v)} y1={T} y2={H - B} className="st-g-grade" />
          <text x={x(v)} y={H - 8} textAnchor="middle" className="st-g-eixo">{fmtRelogio(v).slice(0, 2)}h</text>
        </g>
      ))}
      {Number.isFinite(normalDeitou) ? <line x1={x(normalDeitou)} x2={x(normalDeitou)} y1={T} y2={H - B} className="st-g-normal" /> : null}
      {Number.isFinite(normalAcordou) ? <line x1={x(normalAcordou)} x2={x(normalAcordou)} y1={T} y2={H - B} className="st-g-normal" /> : null}
      {itens.map((it, i) => {
        const y0 = T + i * linha
        const ativo = it.dia === marcado
        const n = it.noite
        return (
          <g key={it.dia} className={`st-regular-linha ${ativo ? 'ativo' : ''}`} role="button" tabIndex={0}
            aria-label={`Abrir ${diaAno(it.dia)}`}
            onClick={() => onEscolher(it.dia)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEscolher(it.dia) } }}>
            <rect x="0" width={W} y={y0} height={linha} className="st-regular-fundo" />
            <text x="8" y={y0 + linha / 2 + 4} className="st-regular-dia">{semanaCurta(it.dia)} {Number(it.dia.slice(8))}</text>
            {n ? (
              <>
                <rect x={x(relogio(n.inicio))} width={Math.max(2, x(relogio(n.inicio) + n.janelaH * 60) - x(relogio(n.inicio)))}
                  y={y0 + 7} height={linha - 14} rx="3" className={`st-regular-barra st-estica ${n.soNaCama ? 'so-cama' : ''}`}
                  style={{ animationDelay: `${100 + i * 35}ms` }} />
                <text x={W - 8} y={y0 + linha / 2 + 4} textAnchor="end" className="st-regular-dur">
                  {n.soNaCama ? `${duracaoH(n.naCamaH)} cama` : duracaoH(n.dormidoH)}
                </text>
              </>
            ) : <text x={L + 6} y={y0 + linha / 2 + 4} className="st-regular-sem">sem noite registrada</text>}
          </g>
        )
      })}
    </svg>
  )
}

/** Os três anéis (missões do dia), concêntricos. */
export function Aneis({ aneis, tam = 168 }) {
  const ordem = [['mover', 70], ['exercicio', 52], ['emPe', 34]]
  return (
    <svg viewBox="0 0 168 168" width={tam} height={tam} className="st-aneis" aria-hidden="true">
      {ordem.map(([id, r]) => {
        const f = aneis[id].fracao
        const c = 2 * Math.PI * r
        const feito = Number.isFinite(f) && f >= 1
        return (
          <g key={id} className={`st-anel anel-${id} ${feito ? 'feito' : ''}`}>
            <circle cx="84" cy="84" r={r} className="st-anel-trilho" />
            {Number.isFinite(f) ? (
              <circle cx="84" cy="84" r={r} className="st-anel-valor" strokeDasharray={c}
                style={{ '--c': c.toFixed(2), '--fim': (c * (1 - limitar(f, 0, 1))).toFixed(2), strokeDashoffset: (c * (1 - limitar(f, 0, 1))).toFixed(2) }}
                transform="rotate(-90 84 84)" />
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

/** Medidor da prontidão: arco de 0 a 100 com os limites do motor (55 e 75). */
export function Medidor({ nota, tam = 220 }) {
  const cx = 110
  const cy = 110
  const r = 92
  const ini = 140
  const varre = 260
  const pt = ang => [cx + r * Math.cos((ang * Math.PI) / 180), cy + r * Math.sin((ang * Math.PI) / 180)]
  const arco = (de, ate) => {
    const [x1, y1] = pt(de)
    const [x2, y2] = pt(ate)
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${ate - de > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
  }
  const ang = v => ini + (varre * v) / 100
  const marca = v => {
    const a = (ang(v) * Math.PI) / 180
    return { x1: cx + (r - 14) * Math.cos(a), y1: cy + (r - 14) * Math.sin(a), x2: cx + (r + 9) * Math.cos(a), y2: cy + (r + 9) * Math.sin(a) }
  }
  return (
    <svg viewBox="0 0 220 220" width={tam} height={tam} className="st-medidor" aria-hidden="true">
      <path d={arco(ini, ini + varre)} className="st-medidor-trilho" />
      {Number.isFinite(nota) && nota > 0 ? <path d={arco(ini, ang(nota))} className="st-medidor-valor" /> : null}
      {[55, 75].map(v => <line key={v} {...marca(v)} className="st-medidor-limite" />)}
    </svg>
  )
}

/** Rota de GPS como uma linha — sem mapa, sem nada de fora. */
export function Rota({ pontos }) {
  const W = 560
  const H = 360
  const P = 26
  const lat0 = pontos.reduce((s, p) => s + p[0], 0) / pontos.length
  const kx = Math.cos((lat0 * Math.PI) / 180) * 111320
  const ky = 110540
  const xs = pontos.map(p => p[1] * kx)
  const ys = pontos.map(p => p[0] * ky)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const esc = Math.min((W - 2 * P) / Math.max(1, maxX - minX), (H - 2 * P) / Math.max(1, maxY - minY))
  const ox = (W - (maxX - minX) * esc) / 2
  const oy = (H - (maxY - minY) * esc) / 2
  const px = i => ox + (xs[i] - minX) * esc
  const py = i => H - (oy + (ys[i] - minY) * esc)
  const d = pontos.map((_, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(i).toFixed(1)}`).join('')
  const metros = [20, 50, 100, 200, 250, 500, 1000, 2000].find(m => m * esc >= W / 6) || 5000
  const fimI = pontos.length - 1
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="st-rota" role="img" aria-label="Desenho da rota do treino">
      <defs>
        <pattern id="st-rota-grade" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M28 0H0V28" className="st-rota-grade" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#st-rota-grade)" />
      <path d={d} className="st-rota-brilho" pathLength="1" />
      <path d={d} className="st-rota-linha" pathLength="1" />
      <circle cx={px(0)} cy={py(0)} r="6" className="st-rota-inicio" />
      <rect x={px(fimI) - 5} y={py(fimI) - 5} width="10" height="10" className="st-rota-fim" />
      <g transform={`translate(${P} ${H - 16})`}>
        <line x1="0" x2={metros * esc} y1="0" y2="0" className="st-rota-escala" />
        <line x1="0" x2="0" y1="-4" y2="4" className="st-rota-escala" />
        <line x1={metros * esc} x2={metros * esc} y1="-4" y2="4" className="st-rota-escala" />
        <text x={metros * esc + 8} y="4" className="st-g-eixo">{metros >= 1000 ? `${metros / 1000} km` : `${metros} m`}</text>
      </g>
      <g transform={`translate(${W - P} ${P})`}>
        <path d="M0 14V-2M-5 4l5-6 5 6" className="st-rota-escala" />
        <text x="-12" y="6" textAnchor="end" className="st-g-eixo">N</text>
      </g>
    </svg>
  )
}
