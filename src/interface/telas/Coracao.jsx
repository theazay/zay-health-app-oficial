// CORAÇÃO — a HRV no topo (hoje, média de 7 dias, 90 dias contra o
// normal); a FC em repouso com a tendência; a curva de FC do dia contra o normal do horário;
// o corpo à noite; e o Log do Sistema (os avisos do relógio, da status).
import React, { useMemo, useState } from 'react'
import { numero, somarDias, curvaFc, minutoDoDia, diaDe } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { normalDe, ultimos, diaComAno } from '../dados.js'
import { LogSistema } from '../st/assinaturas.jsx'
import { eventosAgrupados } from '../st/dados.js'
import { diferenca } from './comum.js'
import { guiaDoDia } from '../guia-gaveta.jsx'
import { PainelAlerta } from './Alerta.jsx'
import { Painel, Vazio, GraficoSerie, Faisca, LeituraGrafico, useLargura, useEntrada } from '../pecas.jsx'

export default function TelaCoracao() {
  return (
    <div className="tela tela-coracao">
      <header className="tela-topo">
        <p className="rotulo-sis">Coração</p>
        <h2 className="tela-titulo">HRV, repouso e o dia batimento a batimento</h2>
      </header>
      <HrvSecao />
      <PainelAlerta i={1} />
      <div className="duas duas-curva">
        <Tendencia i={1} campo="fcRepouso" titulo="FC em repouso" unidade="bpm" casas={0}
          dica="mais baixa que o normal costuma acompanhar boa recuperação" />
        <ANoite />
      </div>
      <CurvaDoDia />
      <LogDoSistema />
    </div>
  )
}

/* ---------------- HRV: o lugar dela (pedido do dono) ----------------
   Só dado real: dados.dias[d].vfc é a média do dia em ms (SDNN); não existe HRV por noite. */
const N_HRV = 90
function HrvSecao() {
  const { app } = useCentral()
  const { dados, dia, hoje, setDia } = app
  const anima = useEntrada()
  const [ref, w] = useLargura(900)
  const [sob, setSob] = useState(-1)
  const ler = d => dados.dias[d]
  const base = normalDe(ler, 'vfc', dia)
  const pts = useMemo(() => Array.from({ length: N_HRV }, (_, k) => {
    const d = somarDias(dia, k - N_HRV + 1)
    const o = ler(d)
    return { d, v: o && Number.isFinite(o.vfc) ? o.vfc : null }
  }), [dados, dia]) // eslint-disable-line react-hooks/exhaustive-deps
  // média de 7 dias (com pelo menos 3 medidas na janela)
  const media7 = pts.map((p, k) => {
    const vs = pts.slice(Math.max(0, k - 6), k + 1).map(x => x.v).filter(Number.isFinite)
    return vs.length >= 3 ? vs.reduce((s, v) => s + v, 0) / vs.length : null
  })
  const com = pts.filter(p => Number.isFinite(p.v))
  const ano = hoje.slice(0, 4)
  if (com.length < 2) {
    return (
      <Painel i={0} className="hrv" titulo="HRV · Como está a sua variabilidade da frequência cardíaca?">
        <Vazio>{com.length ? 'Só uma medida de HRV nos últimos 90 dias.' : 'Sem HRV nos 90 dias até este dia: o relógio mede desde 30/09/2025.'}</Vazio>
      </Painel>
    )
  }
  const vHoje = pts[N_HRV - 1].v
  const m7 = media7[N_HRV - 1]
  const m7ant = media7[N_HRV - 8]
  const melhor = com.reduce((a, b) => (b.v > a.v ? b : a))
  const pior = com.reduce((a, b) => (b.v < a.v ? b : a))
  const rel = (v, ref0) => (Number.isFinite(v) && ref0 ? Math.round(((v - ref0) / ref0) * 100) : null)
  const r7 = base ? rel(m7, base.mediana) : null
  const rSem = rel(m7, m7ant)
  const frase = !Number.isFinite(m7) ? 'Poucas medidas nos últimos 7 dias para uma média.'
    : `Sua HRV média dos últimos 7 dias é ${numero(m7)} ms${r7 === null ? '' : Math.abs(r7) < 3 ? ', no seu normal' : `, ${Math.abs(r7)}% ${r7 > 0 ? 'acima' : 'abaixo'} do seu normal`}`
      + (rSem === null ? '.' : Math.abs(rSem) < 3 ? ', parecida com a semana anterior.' : ` e ${Math.abs(rSem)}% ${rSem > 0 ? 'acima' : 'abaixo'} da semana anterior.`)
      + ' Mais alta que o normal costuma acompanhar boa recuperação.'

  const m = { e: 40, d: 12, t: 10, b: 24 }
  const altura = 220
  const L = w - m.e - m.d
  const A = altura - m.t - m.b
  const vals = [...com.map(p => p.v), ...(base ? [base.mediana - base.desvio, base.mediana + base.desvio] : [])]
  const lo = Math.floor((Math.min(...vals) - 4) / 5) * 5
  const hi = Math.ceil((Math.max(...vals) + 4) / 5) * 5
  const x = k => m.e + (k / (N_HRV - 1)) * L
  const y = v => m.t + A - ((v - lo) / Math.max(1, hi - lo)) * A
  const trechos = []
  let atual = ''
  media7.forEach((v, k) => {
    if (!Number.isFinite(v)) { if (atual) trechos.push(atual); atual = ''; return }
    atual += `${atual ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`
  })
  if (atual) trechos.push(atual)
  const ticks = [lo, Math.round((lo + hi) / 2), hi]
  const mover = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const k = Math.round(((e.clientX - r.left - m.e) / Math.max(1, L)) * (N_HRV - 1))
    setSob(k >= 0 && k < N_HRV ? k : -1)
  }
  const ps = sob >= 0 ? pts[sob] : null
  return (
    <Painel i={0} className="hrv" titulo="HRV · Como está a sua variabilidade da frequência cardíaca?"
      guia={[{ campo: 'vfc', valor: vHoje, base }]}
      sub="média do dia medida pelo relógio (SDNN, em ms) · 90 dias · comparada com o seu normal (28 dias antes do dia)"
      frase={frase}>
      <div className="hrv-numeros">
        <div className="medida destaque"><span className="medida-rotulo">Hoje</span>
          <span className="medida-valor num">{numero(vHoje)}<small className="num-u">{Number.isFinite(vHoje) ? 'ms' : ''}</small></span>
          <span className="medida-normal">{base ? `normal ${numero(base.mediana)} ms (faixa ${numero(base.mediana - base.desvio)}–${numero(base.mediana + base.desvio)})` : 'sem normal ainda'}</span></div>
        <div className="medida"><span className="medida-rotulo">Média de 7 dias</span>
          <span className="medida-valor num">{numero(m7)}<small className="num-u">{Number.isFinite(m7) ? 'ms' : ''}</small></span>
          <span className="medida-normal">{r7 === null ? '—' : `${r7 > 0 ? '+' : r7 < 0 ? '−' : ''}${Math.abs(r7)}% do normal`}</span></div>
        <div className="medida"><span className="medida-rotulo">Maior em 90 dias</span>
          <span className="medida-valor num">{numero(melhor.v)}<small className="num-u">ms</small></span>
          <span className="medida-normal">{diaComAno(melhor.d, ano)}</span></div>
        <div className="medida"><span className="medida-rotulo">Menor em 90 dias</span>
          <span className="medida-valor num">{numero(pior.v)}<small className="num-u">ms</small></span>
          <span className="medida-normal">{diaComAno(pior.d, ano)}</span></div>
        <div className="medida"><span className="medida-rotulo">Dias com medida</span>
          <span className="medida-valor num">{com.length}<small className="num-u">de {N_HRV}</small></span></div>
      </div>
      <div className="grafico" ref={ref}>
        <LeituraGrafico ativa={!!ps} x={sob >= 0 ? x(sob) : 0} repouso="passe o mouse para ler cada dia · clique para abrir o dia">
          {ps && <>
            <b>{diaComAno(ps.d, ano)}</b>
            <strong>{Number.isFinite(ps.v) ? `${numero(ps.v)} ms` : 'sem medida'}</strong>
            {Number.isFinite(media7[sob]) && <span>média de 7 dias {numero(media7[sob])} ms</span>}
            <span className="dica">clique abre o dia</span>
          </>}
        </LeituraGrafico>
        <svg width={w} height={altura} role="img" aria-label="HRV diária nos últimos 90 dias" className={`clicavel ${anima ? 'fu-anima' : ''}`}
          onMouseMove={mover} onMouseLeave={() => setSob(-1)} onClick={() => { if (ps && dados.dias[ps.d]) setDia(ps.d) }}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={m.e} x2={m.e + L} y1={y(t)} y2={y(t)} className="g-grade" />
              <text x={m.e - 8} y={y(t) + 4} textAnchor="end" className="g-eixo">{t}</text>
            </g>
          ))}
          {base && <rect x={m.e} width={L} y={y(base.mediana + base.desvio)} height={Math.max(1, y(base.mediana - base.desvio) - y(base.mediana + base.desvio))} className="g-faixa fu-surge" />}
          {base && <line x1={m.e} x2={m.e + L} y1={y(base.mediana)} y2={y(base.mediana)} className="g-ref fu-surge" />}
          {[0, 30, 60, 89].map(k => <text key={k} x={x(k)} y={altura - 6} textAnchor={k === 0 ? 'start' : k === 89 ? 'end' : 'middle'} className="g-eixo">{diaComAno(pts[k].d, ano)}</text>)}
          {pts.map((p, k) => (Number.isFinite(p.v) ? <circle key={p.d} cx={x(k)} cy={y(p.v)} r={p.d === dia ? 3.6 : 2} className={`hrv-ponto ${p.d === dia ? 'on' : ''} fu-surge`} /> : null))}
          {trechos.map((d, k) => <path key={k} d={d} pathLength="1" className="g-linha fu-traca" />)}
          {sob >= 0 && (
            <g className="g-cursor" style={{ transform: `translateX(${x(sob).toFixed(1)}px)` }}>
              <line x1="0" x2="0" y1={m.t} y2={m.t + A} className="g-guia" />
              {Number.isFinite(media7[sob]) && <circle cx="0" cy={y(media7[sob])} r="3" className="g-ponto-media" />}
              {ps && Number.isFinite(ps.v) && <circle cx="0" cy={y(ps.v)} r="4.5" className="g-ponto" />}
            </g>
          )}
        </svg>
      </div>
      <p className="legenda">
        <span><i className="leg-ponto" />HRV do dia</span>
        <span><i className="leg-linha" />média de 7 dias</span>
        <span><i className="leg-faixa" />o seu normal (mediana ± desvio)</span>
        <span className="fraco">ms · não é diagnóstico</span>
      </p>
    </Painel>
  )
}

function Tendencia({ campo, titulo, unidade, casas, dica, i }) {
  const { app } = useCentral()
  const { dados, dia, setDia } = app
  const ler = d => dados.dias[d]
  const pontos = useMemo(() => {
    const s = []
    for (let k = 59; k >= 0; k--) {
      const d = somarDias(dia, -k)
      const o = ler(d)
      s.push({ chave: d, valor: o && Number.isFinite(o[campo]) ? o[campo] : null })
    }
    return s
  }, [dados, dia, campo])
  const base = normalDe(ler, campo, dia)
  const hoje = (dados.dias[dia] || {})[campo]
  const tem = pontos.some(p => Number.isFinite(p.valor))
  return (
    <Painel titulo={titulo} sub={dica} i={i} guia={[{ campo, valor: hoje, base }]}
      acao={(
        <div className="painel-numero">
          <span className="num num-m">{numero(hoje, casas)}<small className="num-u">{unidade}</small></span>
          <span className="fraco">{base ? `normal ${numero(base.mediana, casas)} ${unidade}` : 'sem normal ainda'}</span>
        </div>
      )}>
      {tem ? (
        <GraficoSerie pontos={pontos} destaque={pontos.length - 1} altura={170}
          faixa={base ? { de: base.mediana - base.desvio, ate: base.mediana + base.desvio } : null}
          fmt={v => numero(v, 0)}
          rotuloX={(p, i) => (i % 14 === 3 ? diaComAno(p.chave, dia.slice(0, 4)) : null)}
          aoEscolher={p => setDia(p.chave)}
          leitura={p => <><b>{diaComAno(p.chave, dia.slice(0, 4))}</b><strong>{Number.isFinite(p.valor) ? `${numero(p.valor, casas)} ${unidade}` : 'sem medida'}</strong></>} />
      ) : <Vazio>Sem medidas nos 60 dias até este. O relógio mede isto desde out/2025.</Vazio>}
      {tem && <p className="legenda"><span><i className="leg-faixa" />faixa do seu normal (28 dias antes do dia)</span><span className="fraco">60 dias · clique num ponto para abrir o dia</span></p>}
    </Painel>
  )
}

function CurvaDoDia() {
  const { app } = useCentral()
  const { dados, noites, dia, hoje } = app
  const anima = useEntrada()
  const [ref, largura] = useLargura(900)
  const [sob, setSob] = useState(-1)
  const curva = curvaFc(dados.horas ? dados.horas[dia] : null)
  // o seu normal para cada hora: mediana (e quartis) da FC média daquela hora nos 28 dias antes
  const normalHora = useMemo(() => Array.from({ length: 24 }, (_, h) => {
    const vs = []
    for (let k = 1; k <= 28; k++) {
      const b = dados.horas && dados.horas[somarDias(dia, -k)]
      if (b && b[h] && b[h].fc) vs.push(b[h].fc[1])
    }
    if (vs.length < 7) return null
    vs.sort((a, b) => a - b)
    const q = f => vs[Math.min(vs.length - 1, Math.floor(f * (vs.length - 1)))]
    return { q1: q(0.25), med: q(0.5), q3: q(0.75) }
  }), [dados, dia])
  const primeiro = useMemo(() => Object.keys(dados.horas || {}).sort()[0], [dados])
  if (!curva.length) {
    return (
      <Painel titulo="Como o seu coração andou hoje, hora a hora?" i={3}>
        <Vazio>{primeiro && dia < primeiro
          ? `A frequência cardíaca por hora começa em ${diaComAno(primeiro)}, quando o relógio chegou. Este dia é de antes.`
          : 'O relógio não registrou batimentos por hora neste dia.'}</Vazio>
      </Painel>
    )
  }
  const m = { e: 46, d: 14, t: 12, b: 26 }
  const altura = 230
  const L = largura - m.e - m.d
  const A = altura - m.t - m.b
  const vals = [...curva.map(c => c.min), ...curva.map(c => c.max), ...normalHora.filter(Boolean).flatMap(n => [n.q1, n.q3])]
  const lo = Math.floor((Math.min(...vals) - 5) / 10) * 10
  const hi = Math.ceil((Math.max(...vals) + 5) / 10) * 10
  const x = h => m.e + (h / 24) * L
  const y = v => m.t + A - ((v - lo) / (hi - lo)) * A
  const meio = h => x(h + 0.5)
  const faixa = `M${curva.map(c => `${meio(c.hora).toFixed(1)} ${y(c.max).toFixed(1)}`).join('L')}L${[...curva].reverse().map(c => `${meio(c.hora).toFixed(1)} ${y(c.min).toFixed(1)}`).join('L')}Z`
  const trechos = []
  let atualD = ''
  let prev = null
  curva.forEach(c => {
    if (prev !== null && c.hora !== prev + 1) { trechos.push(atualD); atualD = '' }
    atualD += `${atualD ? 'L' : 'M'}${meio(c.hora).toFixed(1)} ${y(c.med).toFixed(1)}`
    prev = c.hora
  })
  if (atualD) trechos.push(atualD)
  const comNormal = normalHora.map((n, h) => (n ? { h, ...n } : null)).filter(Boolean)
  const faixaNormal = comNormal.length > 1
    ? `M${comNormal.map(n => `${meio(n.h).toFixed(1)} ${y(n.q3).toFixed(1)}`).join('L')}L${[...comNormal].reverse().map(n => `${meio(n.h).toFixed(1)} ${y(n.q1).toFixed(1)}`).join('L')}Z`
    : null
  // sono que terminou neste dia, sombreado na régua (a parte depois da meia-noite)
  const n = noites[dia]
  let sono = null
  if (n) {
    const a = diaDe(n.inicio) === dia ? minutoDoDia(n.inicio) / 60 : 0
    const b = minutoDoDia(n.fim) / 60
    if (b > a) sono = { a, b }
  }
  // frase: a hora mais acima do normal daquele horário
  const desvios = curva.filter(c => normalHora[c.hora]).map(c => ({ h: c.hora, d: c.med - normalHora[c.hora].med }))
  const maior = desvios.reduce((p, c) => (!p || c.d > p.d ? c : p), null)
  const pico = curva.reduce((p, c) => (c.max > p.max ? c : p), curva[0])
  const hh = h => `${String(h).padStart(2, '0')}h`
  const frase = maior
    ? (maior.d >= 5
      ? `O momento mais acima do seu normal foi entre ${hh(maior.h)} e ${hh((maior.h + 1) % 24)}: média de ${numero(maior.d + normalHora[maior.h].med)} bpm, ${numero(maior.d)} bpm acima do que costuma ser nesse horário. Pico do dia: ${numero(pico.max)} bpm às ${hh(pico.hora)}.`
      : `O dia todo ficou perto do seu normal para cada horário. Pico do dia: ${numero(pico.max)} bpm às ${hh(pico.hora)}.`)
    : `Pico do dia: ${numero(pico.max)} bpm às ${hh(pico.hora)}. Ainda não há 7 dias anteriores com medida por hora para desenhar o seu normal.`
  const ticksY = [lo, Math.round((lo + hi) / 2), hi]
  const cAtual = curva.find(c => c.hora === sob)
  const mover = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const h = Math.floor(((e.clientX - r.left - m.e) / Math.max(1, L)) * 24)
    setSob(h >= 0 && h < 24 ? h : -1)
  }
  return (
    <Painel titulo="Como o seu coração andou hoje, hora a hora?" i={3}
      sub="faixa escura: mínima e máxima de cada hora · linha: a média · faixa clara: o seu normal para aquele horário (28 dias antes)"
      frase={frase}>
      <div className="grafico" ref={ref}>
        <LeituraGrafico ativa={sob >= 0} x={sob >= 0 ? meio(sob) : 0} repouso={`${diaComAno(dia, hoje.slice(0, 4))} · passe o mouse para ler cada hora`}>
          {sob >= 0 && <>
            <b>{hh(sob)}–{hh((sob + 1) % 24)}</b>
            {cAtual ? <><strong>{numero(cAtual.med)} bpm</strong><span>mín. {numero(cAtual.min)} · máx. {numero(cAtual.max)}</span></> : <span>sem medida</span>}
            {normalHora[sob] && <span className="dica">normal {numero(normalHora[sob].med)} bpm</span>}
          </>}
        </LeituraGrafico>
        <svg width={largura} height={altura} role="img" aria-label="Frequência cardíaca hora a hora"
          className={anima ? 'fu-anima' : ''} onMouseMove={mover} onMouseLeave={() => setSob(-1)}>
          {sono && <rect x={x(sono.a)} width={x(sono.b) - x(sono.a)} y={m.t} height={A} className="g-sono fu-surge" />}
          {sono && <text x={x(sono.a) + 6} y={m.t + 14} className="g-eixo">dormindo</text>}
          {ticksY.map(v => (
            <g key={v}>
              <line x1={m.e} x2={m.e + L} y1={y(v)} y2={y(v)} className="g-grade" />
              <text x={m.e - 8} y={y(v) + 4} textAnchor="end" className="g-eixo">{v}</text>
            </g>
          ))}
          {[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => (
            <text key={h} x={x(h)} y={altura - 7} textAnchor="middle" className="g-eixo">{String(h % 24).padStart(2, '0')}h</text>
          ))}
          {faixaNormal && <path d={faixaNormal} className="g-faixa fu-surge" />}
          <path d={faixa} className="g-area fu-surge" />
          {trechos.map((d, k) => <path key={k} d={d} pathLength="1" className="g-linha fu-traca" />)}
          {sob >= 0 && (
            <g className="g-cursor" style={{ transform: `translateX(${meio(sob).toFixed(1)}px)` }}>
              <line x1="0" x2="0" y1={m.t} y2={m.t + A} className="g-guia" />
              {cAtual && <circle cx="0" cy="0" r="4" className="g-ponto" style={{ transform: `translateY(${y(cAtual.med).toFixed(1)}px)` }} />}
            </g>
          )}
        </svg>
      </div>
      <p className="legenda">
        <span><i className="leg-area" />mín.–máx. da hora</span>
        <span><i className="leg-linha" />média da hora (bpm)</span>
        <span><i className="leg-faixa" />o seu normal para o horário</span>
        {sono && <span><i className="leg-sono" />dormindo</span>}
      </p>
    </Painel>
  )
}

const NOITE = [
  { id: 'spo2', rotulo: 'Oxigênio no sangue', u: '%', c: 0 },
  { id: 'respiracao', rotulo: 'Respiração', u: 'rpm', c: 1 },
  { id: 'tempPulso', rotulo: 'Temperatura do pulso', u: '°C', c: 2 },
  { id: 'disturbiosResp', rotulo: 'Distúrbios respiratórios', u: '/h', c: 1 },
]
function ANoite() {
  const { app } = useCentral()
  const { dados, dia } = app
  const ler = d => dados.dias[d]
  const hoje = dados.dias[dia] || {}
  return (
    <Painel titulo="O corpo à noite" sub="medidas do relógio enquanto você dorme · 30 dias" i={2}
      guia={guiaDoDia(dados, dia, NOITE.map(c => c.id))}>
      <div className="lista-medidas">
        {NOITE.map(c => {
          const b = normalDe(ler, c.id, dia)
          const v = hoje[c.id]
          return (
            <div key={c.id} className="linha-medida">
              <span className="linha-rotulo">{c.rotulo}</span>
              <span className="num linha-valor">{numero(v, c.c)}<small className="num-u">{Number.isFinite(v) ? c.u : ''}</small></span>
              <span className="linha-normal fraco">
                {b && Number.isFinite(v) ? diferenca(v, b.mediana, c.c) : b ? `normal ${numero(b.mediana, c.c)}` : 'sem normal ainda'}
              </span>
              <Faisca valores={ultimos(ler, c.id, dia, 30)} largura={120} />
            </div>
          )
        })}
      </div>
    </Painel>
  )
}

/** Os alertas como o "Log do Sistema" da status: cada aviso é um glifo na trilha dos meses. */
function LogDoSistema() {
  const { app } = useCentral()
  const { dados, dia, hoje, setDia } = app
  const grupos = useMemo(() => eventosAgrupados(dados, null), [dados])
  return (
    <Painel i={4} titulo="Log do Sistema" sub="todos os avisos do relógio, na trilha dos meses · o que o relógio avisou, sem interpretação do app · nenhum é diagnóstico">
      <LogSistema grupos={grupos} dia={dia} hoje={hoje} onEscolher={setDia} />
    </Painel>
  )
}
