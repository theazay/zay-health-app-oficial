// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// VISUALIZAÇÕES-ASSINATURA da Janela de status (rodada 2). Cada uma responde a uma
// pergunta escrita, traz uma frase que lê o dado, legenda/escala visíveis, leitura
// exata ao passar o mouse e o "seu normal" desenhado. Só SVG próprio, só dado real.
//   1. BarraStatus  — "De onde veio a nota?": cascata da base 68 até a nota
//   4. LogSistema   — "O que o relógio avisou, e quando?": trilha dos meses
import React, { useMemo, useRef, useState } from 'react'
import { comSinal, duracaoH, minutoDoDia, numero, paraData } from '../../nucleo/consultas.js'
import { useIdSvg } from './pecas.jsx'
import { LeituraGrafico, useLargura } from '../pecas.jsx'
import { COMPONENTES, diaAno, fmtComp, fmtRelogio, haQuanto, relogio, semanaCurta } from './dados.js'

const limitar = (x, a, b) => Math.max(a, Math.min(b, x))
const minusculo = t => t[0].toLowerCase() + t.slice(1)

/* =====================================================================
 * 1. BARRA DE STATUS — a nota montada peça por peça (cascata)
 * ===================================================================== */
export function BarraStatus({ p }) {
  const [mira, setMira] = useState(null)
  const svgBarra = useRef(null)
  const [, W] = useLargura(960, svgBarra) // pixel = pixel: a grade de 960 esticada inflava o texto
  if (p.nota === null) return null
  const ativos = p.componentes.filter(c => Math.abs(c.pontos) >= 0.05)
  const neutros = p.componentes.filter(c => Math.abs(c.pontos) < 0.05)
  const soma = p.componentes.reduce((s, c) => s + c.pontos, 0)
  let corrente = 68
  const passos = ativos.map(c => {
    const de = corrente
    corrente += c.pontos
    return { ...c, de, ate: corrente }
  })
  const linhas = [{ tipo: 'base', rotulo: 'Base do app', de: 0, ate: 68 }, ...passos.map(s => ({ tipo: 'passo', ...s })),
    { tipo: 'nota', rotulo: 'Nota do dia', de: 0, ate: p.nota }]
  const ROT = 200
  const VAL = 70
  const ALT = 24
  const T = 26
  const H = T + linhas.length * ALT + 8
  const x = v => ROT + (limitar(v, 0, 100) / 100) * (W - ROT - VAL)
  const maior = [...ativos].sort((a, b) => Math.abs(b.pontos) - Math.abs(a.pontos))[0]
  const frase = maior
    ? `A nota partiu de 68 e ${soma >= 0 ? 'subiu' : 'desceu'} ${numero(Math.abs(soma), 1)}: quem mais pesou foi ${minusculo(maior.rotulo)} (${comSinal(maior.pontos, 1)}).`
    : 'Todas as linhas ficaram no seu normal: a nota ficou na base do app.'
  const lida = mira === null ? null : linhas[mira]
  const leitura = !lida ? 'passe o cursor numa linha para ler os pontos'
    : lida.tipo === 'base' ? 'Base do app: 68 pontos — todo dia começa aqui, antes de comparar com o seu normal.'
      : lida.tipo === 'nota' ? `Nota do dia: ${p.nota} (base 68 ${comSinal(soma, 1)}, limitada entre 0 e 100).`
        : `${lida.rotulo}: ${fmtComp(lida, lida.valor)} contra ${fmtComp(lida, lida.normal)} do normal → ${comSinal(lida.pontos, 1)} pontos.`
  return (
    <figure className="st-assin st-barra">
      <figcaption className="st-assin-cab">
        <span className="st-assin-pergunta">De onde veio a nota?</span>
        <span className="st-leitura">{frase}</span>
      </figcaption>
      <div className="st-grafico-leitura num" aria-live="polite">{leitura}</div>
      <svg ref={svgBarra} viewBox={`0 0 ${W} ${H}`} width="100%" className="st-grafico-svg" onPointerLeave={() => setMira(null)}
        role="img" aria-label={frase}>
        {/* zonas dos níveis, de cima a baixo */}
        {[[0, 55, 'leve', 'pegue leve'], [55, 75, 'normal', 'no seu normal'], [75, 100, 'pronto', 'pronto']].map(([a, b, cls, nome]) => (
          <g key={cls}>
            <rect x={x(a)} width={x(b) - x(a)} y={T - 6} height={H - T} className={`st-barra-zona zona-${cls}`} />
            <text x={(x(a) + x(b)) / 2} y={T - 12} textAnchor="middle" className="st-barra-zona-txt">{nome} · {a}–{b === 100 ? 100 : b - 1}</text>
          </g>
        ))}
        {linhas.map((l, i) => {
          const y = T + i * ALT
          const neg = l.tipo === 'passo' && l.pontos < 0
          const x1 = x(Math.min(l.de, l.ate))
          const x2 = x(Math.max(l.de, l.ate))
          return (
            <g key={i} className={`st-barra-linha tipo-${l.tipo} ${neg ? 'neg' : 'pos'} ${mira === i ? 'ativo' : ''}`}
              onPointerEnter={() => setMira(i)} style={{ '--i': i }}>
              <rect x="0" width={W} y={y} height={ALT} className="st-barra-alvo" />
              <text x="0" y={y + ALT / 2 + 4} className="st-barra-rot">{l.rotulo}</text>
              <rect x={x1} width={Math.max(2, x2 - x1)} y={y + 5} height={ALT - 10} rx="1.5" className="st-barra-seg" />
              {l.tipo === 'passo' && i < linhas.length - 2
                ? <line x1={x(l.ate)} x2={x(l.ate)} y1={y + ALT - 5} y2={y + ALT + 5} className="st-barra-liga" /> : null}
              <text x={W} y={y + ALT / 2 + 4} textAnchor="end" className="st-barra-val">
                {l.tipo === 'passo' ? comSinal(l.pontos, 1) : numero(l.ate)}
              </text>
            </g>
          )
        })}
      </svg>
      {neutros.length ? (
        <p className="st-nota">Sem efeito hoje: {neutros.map(c => minusculo(c.rotulo)).join(', ')} — ficaram no seu normal.</p>
      ) : null}
    </figure>
  )
}

/* =====================================================================
 * 4. LOG DO SISTEMA — cada aviso do relógio como um glifo na trilha dos meses
 * ===================================================================== */
const FAIXAS_LOG = [
  { id: 'coracao', nome: 'Coração' },
  { id: 'som', nome: 'Ruído' },
  { id: 'mente', nome: 'Atenção plena' },
]
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dataMs = d => Date.parse(`${d}T12:00:00Z`)

function Glifo({ g, x, y }) {
  const t = 5 + Math.min(5, Math.sqrt(g.n - 1) * 1.6)
  if (g.secao === 'hypertension_event') return <path d={`M${x} ${y - t - 1}L${x + t + 1} ${y + t}L${x - t - 1} ${y + t}Z`} className="st-glifo forte" />
  if (g.secao === 'ecg') return <circle cx={x} cy={y} r={t} className="st-glifo vazado" />
  if (g.categoria === 'coracao') return <path d={`M${x} ${y - t}L${x + t} ${y}L${x} ${y + t}L${x - t} ${y}Z`} className="st-glifo forte" />
  if (g.categoria === 'som') return <rect x={x - t * 0.75} y={y - t * 0.75} width={t * 1.5} height={t * 1.5} className="st-glifo" />
  return <circle cx={x} cy={y} r={t * 0.8} className="st-glifo vazado" />
}

export function LogSistema({ grupos, dia, hoje, onEscolher }) {
  const [mira, setMira] = useState(null)
  const id = useIdSvg('st-log')
  // desenha na largura real (pixel = pixel): esticar uma grade de 960 até o painel inteiro inflava texto e glifos
  const [caixa, W] = useLargura(960)
  const L = 112
  const R = 18
  const T = 14
  const FX = 34
  const B = 26
  const H = T + FAIXAS_LOG.length * FX + B
  const ini = useMemo(() => {
    const menor = grupos.reduce((m, g) => (g.dia < m ? g.dia : m), hoje)
    return `${menor.slice(0, 7)}-01`
  }, [grupos, hoje])
  const a = dataMs(ini)
  const b = dataMs(hoje) + 864e5
  const x = d => L + ((dataMs(d) - a) / (b - a)) * (W - L - R)
  const meses = []
  for (let d = new Date(a); +d <= b; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const s = d.toISOString().slice(0, 10)
    meses.push({ s, x: x(s), t: d.getUTCMonth() === 0 || !meses.length ? `${MESES[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}` : MESES[d.getUTCMonth()] })
  }
  // painel estreito: rótulo de mês alternado para não encavalar (a grade de cada mês continua)
  const pulo = meses.length > 1 && (meses[1].x - meses[0].x) < 46 ? 2 : 1
  const coracao = grupos.filter(g => g.categoria === 'coracao' && g.secao !== 'ecg')
  const ultimo = coracao[0]
  const nMeses = Math.max(1, Math.round((b - a) / (30.44 * 864e5)))
  const frase = coracao.length
    ? `${new Set(coracao.map(g => g.dia)).size} dias com aviso de coração em ${nMeses} meses; o último foi em ${diaAno(ultimo.dia)} (${minusculo(ultimo.rotulo)}), ${haQuanto(ultimo.dia, hoje).replace('antes', 'atrás')}.`
    : 'Nenhum aviso de coração no período.'
  const lida = mira === null ? null : grupos[mira]
  const svgLog = useRef(null)
  return (
    <figure className="st-assin st-log">
      <figcaption className="st-assin-cab">
        <span className="st-assin-pergunta">O que o relógio avisou, e quando?</span>
        <span className="st-leitura">{frase}</span>
      </figcaption>
      <LeituraGrafico className="st-grafico-leitura" ativa={!!lida} svg={svgLog} fx={lida ? x(lida.dia) / W : 0}
        repouso="passe o cursor num glifo para ler · clique para abrir o dia">
        {lida && <>
          <b>{semanaCurta(lida.dia)}, {diaAno(lida.dia)}</b>
          <strong>{lida.rotulo}{lida.n > 1 ? ` ×${lida.n}` : ''}</strong>
          <span>{lida.faixa} · {lida.detalhe}</span>
        </>}
      </LeituraGrafico>
      <div ref={caixa}>
      <svg ref={svgLog} viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="st-grafico-svg" onPointerLeave={() => setMira(null)} role="img" aria-label={frase}>
        <defs>
          <clipPath id={id}><rect x={L - 12} y="0" width={W - L - R + 24} height={H} className="st-revela" /></clipPath>
        </defs>
        {meses.map((m, k) => (
          <g key={m.s}>
            <line x1={m.x} x2={m.x} y1={T} y2={H - B} className="st-g-grade" />
            {k % pulo === 0 && <text x={m.x + 4} y={H - 8} className="st-g-eixo">{m.t}</text>}
          </g>
        ))}
        {FAIXAS_LOG.map((f, i) => (
          <g key={f.id}>
            <text x="0" y={T + i * FX + FX / 2 + 4} className="st-log-faixa">{f.nome}</text>
            <line x1={L} x2={W - R} y1={T + i * FX + FX / 2} y2={T + i * FX + FX / 2} className="st-log-trilho" clipPath={`url(#${id})`} />
          </g>
        ))}
        {dia >= ini ? <line x1={x(dia)} x2={x(dia)} y1={T - 6} y2={H - B} className="st-g-marcado" /> : null}
        {grupos.map((g, k) => {
          const i = FAIXAS_LOG.findIndex(f => f.id === g.categoria)
          if (i < 0) return null
          const gx = x(g.dia)
          const gy = T + i * FX + FX / 2
          return (
            <g key={g.chave} className={`st-log-item cat-${g.categoria} ${g.secao === 'ecg' ? 'neutro' : ''} ${mira === k ? 'ativo' : ''} ${g.dia === dia ? 'do-dia' : ''}`}
              style={{ '--t': (gx - L) / (W - L - R) }} role="button" tabIndex={0}
              aria-label={`${diaAno(g.dia)}: ${g.rotulo}${g.n > 1 ? ` ×${g.n}` : ''}`}
              onPointerEnter={() => setMira(k)} onFocus={() => setMira(k)} onBlur={() => setMira(null)}
              onClick={() => onEscolher(g.dia)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onEscolher(g.dia) } }}>
              <circle cx={gx} cy={gy} r="13" className="st-log-alvo" />
              <Glifo g={g} x={gx} y={gy} />
            </g>
          )
        })}
      </svg>
      </div>
      <p className="st-legenda">
        <span><i className="lg-glifo losango" />FC alta</span>
        <span><i className="lg-glifo triangulo" />hipertensão</span>
        <span><i className="lg-glifo circulo" />ECG / atenção plena</span>
        <span><i className="lg-glifo quadrado" />ruído alto</span>
        <span>glifo maior = mais avisos no mesmo dia · linha clara = o dia mostrado</span>
      </p>
    </figure>
  )
}
