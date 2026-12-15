// Peças da Central: painel, número, faísca, medidor de afastamento, controles
// próprios (nenhum controle nativo) e o gráfico de série desenhado à mão em SVG.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useMov } from './movimento.js'
import { BotaoGuia, GuiaGaveta, useGuia } from './guia-gaveta.jsx'

/** Largura do contêiner, medida (os SVG desenham em pixel, sem esticar texto). */
export function useLargura(inicial = 640, refDeFora = null) {
  const proprio = useRef(null)
  const ref = refDeFora || proprio
  const [w, setW] = useState(inicial)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const medir = () => setW(Math.max(120, Math.floor(el.getBoundingClientRect().width)))
    medir()
    if (typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

/** Fecha um popover ao clicar fora ou apertar Esc. */
export function useFora(aberto, fechar) {
  const ref = useRef(null)
  useEffect(() => {
    if (!aberto) return undefined
    // a âncora (pai do popover) inclui o botão que abre: clicar nele fica com o próprio botão
    const clique = e => {
      const zona = ref.current && (ref.current.parentElement || ref.current)
      if (zona && !zona.contains(e.target)) fechar()
    }
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); fechar() } }
    document.addEventListener('mousedown', clique)
    document.addEventListener('keydown', tecla, true)
    return () => { document.removeEventListener('mousedown', clique); document.removeEventListener('keydown', tecla, true) }
  }, [aberto, fechar])
  return ref
}

/** guia = [{ campo, valor, base }] → botão "o que é isso?" no canto e a gaveta logo abaixo do título. */
export function Painel({ titulo, sub, frase, acao, guia, children, className = '', id, i }) {
  const gv = useGuia()
  const comGuia = guia && guia.length > 0
  return (
    <section className={`painel fu-bloco ${className}`} id={id} style={i !== undefined ? { '--i': i } : undefined}>
      {(titulo || acao) && (
        <header className="painel-topo">
          <div>
            {titulo && <h3 className="painel-titulo">{titulo}{comGuia && <BotaoGuia aberto={gv.aberto} onClick={gv.alternar} controla={gv.id} />}</h3>}
            {sub && <p className="painel-sub">{sub}</p>}
            {frase && <p className="painel-frase">{frase}</p>}
          </div>
          {acao}
        </header>
      )}
      {comGuia && gv.aberto && <GuiaGaveta itens={guia} id={gv.id} />}
      {children}
    </section>
  )
}

/** Número + unidade, em mono tabular. */
export function Num({ v, grande, className = '' }) {
  return (
    <span className={`num ${grande ? 'num-g' : ''} ${className}`}>
      {v.n}{v.u ? <small className="num-u">{v.u}</small> : null}
    </span>
  )
}

/** Controle segmentado (botões); a opção escolhida tem o traço de luz embaixo. */
export function Segmentos({ opcoes, valor, aoMudar, rotulo, miudo }) {
  return (
    <div className={`seg ${miudo ? 'seg-miudo' : ''}`} role="radiogroup" aria-label={rotulo}>
      {opcoes.map(o => (
        <button key={o.id} type="button" role="radio" aria-checked={valor === o.id}
          className={valor === o.id ? 'on' : ''} onClick={() => aoMudar(o.id)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

/** Classe de entrada congelada na montagem: só anima se a tela acabou de abrir (ou se pedido). */
export function useEntrada(sempre = false) {
  const { abertura } = useMov()
  const [anima] = useState(() => abertura || sempre)
  return anima
}

/** Faísca: a tendência miúda. Valores nulos interrompem o traço (nunca liga buraco). */
export function Faisca({ valores, largura = 104, altura = 30, ponto = true }) {
  const anima = useEntrada()
  const vs = valores.filter(Number.isFinite)
  if (vs.length < 2) {
    return (
      <svg className="faisca" width={largura} height={altura} aria-hidden="true">
        <line x1="2" x2={largura - 2} y1={altura / 2} y2={altura / 2} className="faisca-vazia" />
      </svg>
    )
  }
  let min = Math.min(...vs)
  let max = Math.max(...vs)
  if (max === min) { max += 1; min -= 1 }
  const n = valores.length
  const x = i => 3 + (i * (largura - 6)) / Math.max(1, n - 1)
  const y = v => altura - 4 - ((v - min) / (max - min)) * (altura - 8)
  // um path por trecho contínuo: cada um se desenha da esquerda para a direita
  const trechos = []
  let atual = ''
  let ultimo = -1
  valores.forEach((v, i) => {
    if (!Number.isFinite(v)) { if (atual) trechos.push(atual); atual = ''; return }
    atual += `${atual ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    ultimo = i
  })
  if (atual) trechos.push(atual)
  const soltos = valores.map((v, i) => (Number.isFinite(v) && !Number.isFinite(valores[i - 1]) && !Number.isFinite(valores[i + 1]) ? i : -1)).filter(i => i >= 0)
  return (
    <svg className={`faisca ${anima ? 'fu-anima' : ''}`} width={largura} height={altura} aria-hidden="true">
      {trechos.map((d, k) => <path key={k} d={d} pathLength="1" className="faisca-linha fu-traca" />)}
      {soltos.map(i => <circle key={i} cx={x(i)} cy={y(valores[i])} r="1.4" className="faisca-solto" />)}
      {ponto && ultimo >= 0 && <circle cx={x(ultimo)} cy={y(valores[ultimo])} r="2.6" className="faisca-ponto fu-surge-tarde" />}
    </svg>
  )
}

/** Afastamento do normal: trilho com o normal no meio e o dia como ponto (±2,5 desvios).
 *  O ponto nasce no meio (o normal) e desliza até a posição do dia. */
export function Desvio({ z, sinal = 0, largura = 92 }) {
  const anima = useEntrada()
  const meio = largura / 2
  const ok = Number.isFinite(z)
  const zz = ok ? Math.max(-2.5, Math.min(2.5, z)) : 0
  const dx = (zz / 2.5) * (meio - 5)
  const classe = sinal > 0.5 ? 'a-favor' : sinal < -0.5 ? 'contra' : 'neutro'
  return (
    <svg className={`desvio ${classe} ${anima ? 'fu-anima' : ''}`} width={largura} height="12" aria-hidden="true">
      <line x1="3" x2={largura - 3} y1="6" y2="6" className="desvio-trilho" />
      <rect x={meio - (meio - 5) * 0.4} y="3" width={(meio - 5) * 0.8} height="6" rx="3" className="desvio-faixa" />
      <line x1={meio} x2={meio} y1="1.5" y2="10.5" className="desvio-meio" />
      {ok && <rect x={Math.min(meio, meio + dx)} y="5.25" width={Math.abs(dx)} height="1.5" className={`desvio-braco ${dx < 0 ? 'esq' : ''}`} />}
      {ok && <circle cx={meio} cy="6" r="3.4" className="desvio-ponto" style={{ '--dx': `${dx.toFixed(1)}px` }} />}
    </svg>
  )
}

/**
 * Gráfico de série desenhado à mão.
 * pontos: [{ chave, valor, rotulo }] ; faixa: { de, ate } (o normal) ; destaque: índice ;
 * fmt: v → texto do eixo ; rotuloX: (p, i) → texto ou null ; soPontos: medidas raras (sem linha)
 * desenhar: traça ao montar mesmo fora da abertura da tela (troca de medida, de treino)
 */
export function GraficoSerie({
  pontos, faixa, destaque = -1, fmt = v => String(Math.round(v)), rotuloX, altura = 200,
  soPontos = false, linhaRef = null, rotuloRef = '', aoEscolher, leitura, desenhar = false,
}) {
  const anima = useEntrada(desenhar)
  const [ref, largura] = useLargura()
  const [sob, setSob] = useState(-1)
  const m = { e: 46, d: 14, t: 14, b: 26 }
  const L = largura - m.e - m.d
  const A = altura - m.t - m.b
  const vs = pontos.map(p => p.valor).filter(Number.isFinite)
  const extras = [faixa?.de, faixa?.ate, linhaRef].filter(Number.isFinite)
  let min = Math.min(...vs, ...extras)
  let max = Math.max(...vs, ...extras)
  if (!vs.length) { min = 0; max = 1 }
  if (max === min) { max += 1; min -= 1 }
  const folga = (max - min) * 0.1
  min -= folga
  max += folga
  const n = pontos.length
  const x = i => m.e + (n <= 1 ? L / 2 : (i * L) / (n - 1))
  const y = v => m.t + A - ((v - min) / (max - min)) * A
  const ticks = [0, 0.5, 1].map(f => min + folga + f * (max - min - 2 * folga))

  const trechos = []
  if (!soPontos) {
    let atual = ''
    pontos.forEach((p, i) => {
      if (!Number.isFinite(p.valor)) { if (atual) trechos.push(atual); atual = ''; return }
      atual += `${atual ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valor).toFixed(1)}`
    })
    if (atual) trechos.push(atual)
  }
  const soltos = soPontos ? pontos.map((p, i) => (Number.isFinite(p.valor) ? i : -1)).filter(i => i >= 0)
    : pontos.map((p, i) => (Number.isFinite(p.valor) && !Number.isFinite(pontos[i - 1]?.valor) && !Number.isFinite(pontos[i + 1]?.valor) ? i : -1)).filter(i => i >= 0)

  const mover = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - r.left
    const i = Math.round(((px - m.e) / Math.max(1, L)) * (n - 1))
    setSob(i >= 0 && i < n ? i : -1)
  }
  const atual = sob >= 0 ? sob : destaque
  const pAtual = pontos[atual]
  const temAtual = atual >= 0 && atual < n

  return (
    <div className="grafico" ref={ref}>
      {leitura && (
        <LeituraGrafico ativa={sob >= 0 && !!pAtual} x={temAtual ? x(atual) : 0}
          repouso={aoEscolher ? 'passe o mouse para ler · clique para abrir o dia' : 'passe o mouse para ler'}>
          {sob >= 0 && pAtual ? leitura(pAtual, atual) : null}{aoEscolher ? <span className="dica">clique abre o dia</span> : null}
        </LeituraGrafico>
      )}
      <svg width={largura} height={altura} onMouseMove={mover} onMouseLeave={() => setSob(-1)}
        onClick={() => { if (aoEscolher && sob >= 0) aoEscolher(pontos[sob], sob) }}
        className={`${aoEscolher ? 'clicavel' : ''} ${anima ? 'fu-anima' : ''}`} role="img" aria-label="gráfico da série">
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={m.e} x2={m.e + L} y1={y(t)} y2={y(t)} className="g-grade" />
            <text x={m.e - 8} y={y(t) + 4} className="g-eixo" textAnchor="end">{fmt(t)}</text>
          </g>
        ))}
        {faixa && Number.isFinite(faixa.de) && Number.isFinite(faixa.ate) && (
          <rect x={m.e} width={L} y={y(faixa.ate)} height={Math.max(1, y(faixa.de) - y(faixa.ate))} className="g-faixa fu-surge" />
        )}
        {Number.isFinite(linhaRef) && (
          <g className="fu-surge">
            <line x1={m.e} x2={m.e + L} y1={y(linhaRef)} y2={y(linhaRef)} className="g-ref" />
            {rotuloRef && <text x={m.e + L} y={y(linhaRef) - 5} className="g-eixo" textAnchor="end">{rotuloRef}</text>}
          </g>
        )}
        {rotuloX && pontos.map((p, i) => {
          const t = rotuloX(p, i)
          return t ? <text key={p.chave} x={x(i)} y={altura - 7} className="g-eixo" textAnchor="middle">{t}</text> : null
        })}
        {trechos.map((d, k) => <path key={k} d={d} pathLength="1" className="g-linha fu-traca" />)}
        {soltos.map(i => <circle key={i} cx={x(i)} cy={y(pontos[i].valor)} r={soPontos ? 4.5 : 2} className="g-solto fu-surge" />)}
        {temAtual && (
          <g className="g-cursor" style={{ transform: `translateX(${x(atual).toFixed(1)}px)` }}>
            <line x1="0" x2="0" y1={m.t} y2={m.t + A} className="g-guia" />
            {Number.isFinite(pAtual?.valor) && (
              <circle cx="0" cy="0" r="4" className="g-ponto" style={{ transform: `translateY(${y(pAtual.valor).toFixed(1)}px)` }} />
            )}
          </g>
        )}
      </svg>
    </div>
  )
}

/**
 * Leitura do gráfico. Parada: uma dica discreta à direita. Lendo: um chip que segue
 * o cursor (centrado em `x`, preso às bordas) — o olho já está na linha-guia, não no canto.
 * Filhos: <b> data, <strong> valor principal, <span> resto, <span className="dica">.
 */
export function LeituraGrafico({ x, fx, svg, ativa, repouso, className = '', children }) {
  const chip = useRef(null)
  useLayoutEffect(() => {
    const el = chip.current
    if (!el || !ativa) return
    const caixa = el.parentElement
    const total = caixa.clientWidth
    let px = x
    if (svg && svg.current && Number.isFinite(fx)) { // gráfico em viewBox: a fração vira pixel do SVG na tela
      const rs = svg.current.getBoundingClientRect()
      px = rs.left - caixa.getBoundingClientRect().left + fx * rs.width
    }
    const w = el.offsetWidth
    const esq = Math.max(0, Math.min(total - w, (px || 0) - w / 2))
    const primeira = !el.dataset.posto
    if (primeira) el.style.transition = 'none' // nasce no lugar; só desliza entre um dia e outro
    el.style.transform = `translateX(${esq.toFixed(1)}px)`
    if (primeira) { void el.offsetWidth; el.style.transition = ''; el.dataset.posto = '1' }
  })
  return (
    <div className={`grafico-leitura ${className} ${ativa ? 'lendo' : ''}`} aria-live="polite">
      {/* chaves diferentes: sem elas o React reaproveita o <span> do chip e a dica herdava o translateX dele */}
      {ativa ? <span key="chip" className="grafico-chip" ref={chip}>{children}</span> : <span key="repouso" className="grafico-repouso">{repouso}</span>}
    </div>
  )
}

/** Mensagem calma para dado que não existe. */
export function Vazio({ children, miudo }) {
  return <p className={`vazio ${miudo ? 'vazio-miudo' : ''}`}>{children}</p>
}
