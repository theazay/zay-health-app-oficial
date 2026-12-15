// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// Peças da Janela de status: ícones (SVG próprios), a moldura de janela do
// Sistema, a linha de status contra o normal e o contexto compartilhado.
import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react'

export const Ctx = createContext(null)
export const useStatus = () => useContext(Ctx)

/* ------------------------------ movimento ------------------------------ */
/** O dono pediu menos movimento no sistema? Então tudo vai direto ao estado final. */
export function reduzido() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}
const desacelera = t => 1 - Math.pow(1 - t, 3)

/**
 * Número que anda (requestAnimationFrame próprio): na primeira vez conta de 0 até o
 * valor (`dur`, depois de `atraso`); nas trocas seguintes (outro dia), vai do valor
 * anterior ao novo, rápido (`durTroca`). `aoFim` avisa quando chegou.
 */
export function useAnimado(valor, { dur = 900, durTroca = 380, atraso = 0, aoFim } = {}) {
  const [mostrado, setMostrado] = useState(() => (reduzido() || !Number.isFinite(valor) ? valor : 0))
  const atual = useRef(mostrado)
  const primeira = useRef(true)
  const fim = useRef(aoFim)
  fim.current = aoFim
  useEffect(() => {
    if (!Number.isFinite(valor) || reduzido()) {
      atual.current = valor
      setMostrado(valor)
      primeira.current = false
      if (fim.current) fim.current()
      return undefined
    }
    const de = Number.isFinite(atual.current) ? atual.current : 0
    const d = primeira.current ? dur : durTroca
    const espera = primeira.current ? atraso : 0
    primeira.current = false
    let raf = 0
    let t0 = null
    const passo = t => {
      if (t0 === null) t0 = t
      const k = Math.min(1, Math.max(0, (t - t0 - espera) / d))
      const v = de + (valor - de) * desacelera(k)
      atual.current = v
      setMostrado(v)
      if (k < 1) raf = requestAnimationFrame(passo)
      else if (fim.current) fim.current()
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps
  return mostrado
}

/** Um número que conta. `fmt` recebe o valor do quadro atual. */
export function Num({ valor, fmt, ...opcoes }) {
  const v = useAnimado(valor, opcoes)
  return fmt(Number.isFinite(v) ? v : valor)
}

/** id seguro para url(#...) no SVG (o useId traz dois-pontos). */
export function useIdSvg(prefixo) {
  return `${prefixo}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
}

const ICONES = {
  status: <><path d="M4 5h16v14H4z" /><path d="M8 10h8M8 14h5" /></>,
  sono: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  coracao: <><path d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z" /><path d="M7.5 12.5h2.5l1-2 2 4 1-2h2.5" /></>,
  treinos: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h5.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H16" /></>,
  habitos: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4.5" /><path d="M12 4v3.5" /></>,
  tendencias: <><path d="M4 4v16h16" /><path d="M7 15l4-5 3 3 5-6" /></>,
  // engrenagem da família (o desenho do Sistema no Timesheet)
  sistema: <><path d="M9.75 4.74L10.11 2.18L13.89 2.18L14.25 4.74A7.6 7.6 0 0 1 15.55 5.28L17.61 3.72L20.28 6.39L18.72 8.45A7.6 7.6 0 0 1 19.26 9.75L21.82 10.11L21.82 13.89L19.26 14.25A7.6 7.6 0 0 1 18.72 15.55L20.28 17.61L17.61 20.28L15.55 18.72A7.6 7.6 0 0 1 14.25 19.26L13.89 21.82L10.11 21.82L9.75 19.26A7.6 7.6 0 0 1 8.45 18.72L6.39 20.28L3.72 17.61L5.28 15.55A7.6 7.6 0 0 1 4.74 14.25L2.18 13.89L2.18 10.11L4.74 9.75A7.6 7.6 0 0 1 5.28 8.45L3.72 6.39L6.39 3.72L8.45 5.28A7.6 7.6 0 0 1 9.75 4.74z" /><circle cx="12" cy="12" r="3.2" /></>,
  esq: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  dir: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  baixo: <path d="M6 9.5l6 6 6-6" />,
  calendario: <><rect x="4" y="5.5" width="16" height="14" rx="1" /><path d="M4 10h16M9 3.5v4M15 3.5v4" /></>,
  tema: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" stroke="none" /></>,
  fechar: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  pulso: <path d="M3 12h4l2-5 3 10 2-5h7" />,
  som: <><path d="M5 10v4h3l4 3.5v-11L8 10z" /><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10" /></>,
  mente: <><circle cx="12" cy="12" r="2.5" /><circle cx="12" cy="12" r="7.5" strokeDasharray="2 3" /></>,
  iphone: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
  importar: <><path d="M12 4v10.5M7.5 10l4.5 4.5 4.5-4.5" /><path d="M5 19.5h14" /></>,
  sinal: <><path d="M5 18a10 10 0 0 1 14 0" /><path d="M8 15a6 6 0 0 1 8 0" /><circle cx="12" cy="18.5" r="1" /></>,
  escudo: <path d="M12 3.5l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9v-5z" />,
  pessoa: <><circle cx="12" cy="8" r="4" /><path d="M4 20.500c.6-4.200 3.900-6.500 8-6.500s7.400 2.300 8 6.500" /></>,
  idade: <><path d="M7 4h10M7 20h10" /><path d="M8 4c0 4.5 8 5.5 8 8s-8 3.500-8 8M16 4c0 4.500-8 5.500-8 8s8 3.500 8 8" /></>,
  rota: <><circle cx="6" cy="6" r="2" /><path d="M8 6h6a3 3 0 0 1 0 6H10a3 3 0 0 0 0 6h6" /><path d="M16 18h3" /></>,
  sol: <><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></>,
  prato: <><circle cx="13" cy="12.5" r="6.5" /><circle cx="13" cy="12.5" r="3.6" /><path d="M3.5 4v5.5a1.5 1.5 0 0 0 3 0V4M5 9.5V20" /></>,
  gota: <path d="M12 3.5c3.2 4.2 5.5 7.4 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2.8 2.3-6 5.5-10.2z" />,
  mais: <path d="M12 5.5v13M5.5 12h13" />,
  lixo: <><path d="M5 7h14M9.5 7V5h5v2M7 7l1 12.5h8L17 7" /></>,
  passos: <><path d="M8 4c1.8 0 2.6 2.2 2.3 4.6L10 11H6.6L6 8.5C5.6 6 6.3 4 8 4z" /><path d="M6.7 13h3.2l-.2 2.2a1.6 1.6 0 0 1-3.1 0z" /><path d="M16 8c1.7 0 2.4 2 2 4.4L17.6 15h-3.4l-.5-2.6C13.3 10 14.2 8 16 8z" /><path d="M14.3 17h3.2l-.2 1.8a1.6 1.6 0 0 1-3.1 0z" /></>,
}

export function Ic({ nome, tam = 18, className = '' }) {
  return (
    <svg className={`st-ic ${className}`} viewBox="0 0 24 24" width={tam} height={tam} aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {ICONES[nome] || null}
    </svg>
  )
}

/** A janela do Sistema: vidro escuro, linha de luz no alto, colchetes nos cantos. */
export function Janela({ nome, sub, acao, children, className = '', corpo = true, ordem = 0, pergunta }) {
  return (
    <section className={`st-jan ${className}`} style={{ '--ordem': ordem }}>
      <i className="st-jan-varre" aria-hidden="true" />
      <header className="st-jan-topo">
        <span className="st-jan-nome"><i className="st-losango" aria-hidden="true" />{nome}</span>
        {pergunta ? <span className="st-jan-pergunta">{pergunta}</span> : null}
        {sub ? <span className="st-jan-sub">{sub}</span> : null}
        {acao ? <span className="st-jan-acao">{acao}</span> : null}
      </header>
      {corpo ? <div className="st-jan-corpo">{children}</div> : children}
    </section>
  )
}

const limitar = (x, a, b) => Math.max(a, Math.min(b, x))

/** Régua do afastamento: centro = o seu normal; a faixa clara = "no normal" (±0,75 desvio). */
export function Desvio({ z, tom = 'neutro', largura = 132 }) {
  const W = largura
  const H = 14
  const x = v => W / 2 + (limitar(v, -3, 3) / 3) * (W / 2 - 5)
  return (
    <svg className={`st-desvio tom-${tom}`} viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <line x1="2" x2={W - 2} y1={H / 2} y2={H / 2} className="st-desvio-trilho" />
      <rect x={x(-0.75)} width={x(0.75) - x(-0.75)} y={H / 2 - 3} height="6" className="st-desvio-faixa" />
      <line x1={W / 2} x2={W / 2} y1="1" y2={H - 1} className="st-desvio-centro" />
      {Number.isFinite(z) ? (
        <circle cx={W / 2} cy={H / 2} r="3.6" className="st-desvio-marca"
          style={{ transform: `translateX(${(x(z) - W / 2).toFixed(1)}px)` }} />
      ) : null}
    </svg>
  )
}

/** Tom de uma linha pelo sentido do que ela significa (pontos da prontidão ou "maior é melhor"). */
export function tomDe(pontos) {
  if (!Number.isFinite(pontos)) return 'neutro'
  return pontos > 0.5 ? 'favor' : pontos < -0.5 ? 'contra' : 'neutro'
}

/** Linha de status: rótulo, valor, o seu normal e a régua. */
export function LinhaStatus({ rotulo, valor, normal, z, tom = 'neutro', leitura, lateral, onClick, ativo }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`st-linha ${lateral !== undefined ? 'com-lat' : ''} ${onClick ? 'clicavel' : ''} ${ativo ? 'ativo' : ''}`} onClick={onClick}
      type={onClick ? 'button' : undefined}>
      <span className="st-linha-rot">{rotulo}</span>
      <span className="st-linha-val num">{valor}</span>
      <span className="st-linha-base">
        <Desvio z={z} tom={tom} />
        <span className="st-linha-normal">{normal ? <>normal <b className="num">{normal}</b></> : 'sem normal ainda'}</span>
      </span>
      {lateral !== undefined ? <span className={`st-linha-lat num tom-${tom}`}>{lateral}</span> : null}
      {leitura ? <span className="st-linha-leitura">{leitura}</span> : null}
    </Tag>
  )
}

/** Botões em pílula (troca de faixa, de grupo...) — sem controle nativo. */
export function Chaves({ opcoes, valor, onChange, rotulo, className = '' }) {
  return (
    <div className={`st-chaves ${className}`} role="radiogroup" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={valor === o.id}
          className={valor === o.id ? 'ativo' : ''} onClick={() => onChange(o.id)}>
          {o.nome}
        </button>
      ))}
    </div>
  )
}

export function Vazio({ children, icone = 'sinal' }) {
  return <div className="st-vazio"><Ic nome={icone} tam={16} /><span>{children}</span></div>
}
