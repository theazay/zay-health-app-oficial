// SONO (fusão) — o bloco da noite do Diário (hipnograma + fases + fatos contra o normal),
// o código de barras das 60 noites da Central e as noites recentes. O relógio radial da
// status ficou de fora (pedido do dono).
import React, { useMemo, useState } from 'react'
import { duracaoH, somarDias, diaDaSemana } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { relogio, mediana, desvioRobusto, SEMANA_MEDIA, diaComAno, minutosDaNoite } from '../dados.js'
import { Painel, Vazio, LeituraGrafico, useLargura, useEntrada } from '../pecas.jsx'
import NoiteDiario from './NoiteDiario.jsx'

export default function TelaSono() {
  const { app } = useCentral()
  const { noites, dia } = app
  const n = noites[dia]

  return (
    <div className="tela tela-sono">
      <header className="tela-topo">
        <p className="rotulo-sis">Sono</p>
        <h2 className="tela-titulo">{n ? `A noite de ${diaComAno(somarDias(dia, -1), dia.slice(0, 4))} para ${diaComAno(dia, dia.slice(0, 4))}` : 'Sem noite registrada neste dia'}</h2>
      </header>
      <NoiteDiario i={0} />
      <div className="duas duas-sono">
        <Regularidade />
        <Recentes />
      </div>
    </div>
  )
}

/* --------- ASSINATURA 2 — "Código de barras do sono": 60 noites numa régua de relógio comum
   (18h da véspera em diante; nada de 23h–7h). Cada barra vai de quando deitou a quando acordou;
   a faixa clara é a sua janela típica (mediana de deitar → mediana de acordar). --------- */
function Regularidade() {
  const { app } = useCentral()
  const { noites, dia, setDia, hoje } = app
  const anima = useEntrada()
  const [ref, largura] = useLargura(760)
  const [sob, setSob] = useState(-1)
  const N = 60
  const linhas = useMemo(() => Array.from({ length: N }, (_, k) => {
    const d = somarDias(dia, k - N + 1)
    const n = noites[d]
    return { d, n, r: n ? minutosDaNoite(n) : null }
  }), [noites, dia])
  const com = linhas.filter(l => l.r)
  if (com.length < 3) {
    return <Painel titulo="Quando você dormiu nas últimas 60 noites?"><Vazio>Poucas noites registradas neste período para desenhar a regularidade.</Vazio></Painel>
  }
  const deitou = com.map(l => l.r.deitou)
  const acordou = com.map(l => l.r.acordou)
  const medD = mediana(deitou)
  const medA = mediana(acordou)
  const semana = linhas.slice(-7).filter(l => l.r)
  const medSemD = mediana(semana.map(l => l.r.deitou))
  const varSem = desvioRobusto(semana.map(l => l.r.deitou))
  const a0 = Math.floor((Math.min(...deitou) - 30) / 60) * 60
  const a1 = Math.ceil((Math.max(...acordou) + 30) / 60) * 60
  const m = { e: 46, d: 92, t: 8, b: 24 }
  const altura = 250
  const L = largura - m.e - m.d
  const A = altura - m.t - m.b
  const passo = L / N
  const x = i => m.e + i * passo
  const y = v => m.t + ((v - a0) / Math.max(1, a1 - a0)) * A
  const ticks = []
  for (let v = Math.ceil(a0 / 120) * 120; v <= a1; v += 120) ticks.push(v)
  const atual = sob >= 0 ? sob : N - 1
  const la = linhas[atual]
  const lendo = sob >= 0
  const dif = Number.isFinite(medSemD) ? Math.round(medSemD - medD) : null
  const frase = `Nas últimas 60 noites a sua janela típica foi das ${relogio(medD)} às ${relogio(medA)}.`
    + (semana.length >= 3 && dif !== null
      ? ` Nesta semana você deitou ${Math.abs(dif) < 10 ? 'no horário de sempre' : `${duracaoH(Math.abs(dif) / 60)} mais ${dif > 0 ? 'tarde' : 'cedo'} que isso`}, variando ±${Math.round(varSem || 0)} min de uma noite para outra.`
      : '')
  const mover = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = Math.floor((e.clientX - r.left - m.e) / passo)
    setSob(i >= 0 && i < N ? i : -1)
  }
  return (
    <Painel titulo="Quando você dormiu nas últimas 60 noites?" i={1}
      sub="cada barra é uma noite, de quando deitou (em cima) a quando acordou (embaixo) · a faixa clara é a sua janela típica"
      frase={frase}>
      <div className="grafico" ref={ref}>
        <LeituraGrafico ativa={lendo} x={x(atual) + passo / 2} repouso="passe o mouse numa noite para ler · clique para abrir o dia">
          {lendo && <>
            <b>{SEMANA_MEDIA[diaDaSemana(la.d)]}, {diaComAno(la.d, hoje.slice(0, 4))}</b>
            {la.r ? <>
              <strong>{duracaoH(la.n.soNaCama ? la.n.naCamaH : la.n.dormidoH)} {la.n.soNaCama ? 'na cama' : 'dormido'}</strong>
              <span>deitou {relogio(la.r.deitou)} · acordou {relogio(la.r.acordou)}</span>
              <span className="dica">clique abre o dia</span>
            </> : <span>sem registro</span>}
          </>}
        </LeituraGrafico>
        <svg width={largura} height={altura} role="img" aria-label="Horário de dormir e acordar nas últimas 60 noites"
          className={`clicavel ${anima ? 'fu-anima' : ''}`} onMouseMove={mover} onMouseLeave={() => setSob(-1)}
          onClick={() => { if (sob >= 0 && linhas[sob].n) setDia(linhas[sob].d) }}>
          <rect x={m.e} width={L} y={y(medD)} height={Math.max(1, y(medA) - y(medD))} className="barras-janela fu-surge" />
          <line x1={m.e} x2={m.e + L} y1={y(medD)} y2={y(medD)} className="g-ref" />
          <line x1={m.e} x2={m.e + L} y1={y(medA)} y2={y(medA)} className="g-ref" />
          <text x={m.e + L + 10} y={y(medD) + 4} className="sismo-valor">dorme {relogio(medD)}</text>
          <text x={m.e + L + 10} y={y(medA) + 4} className="sismo-valor">acorda {relogio(medA)}</text>
          {ticks.map(v => (
            <g key={v}>
              <line x1={m.e} x2={m.e + L} y1={y(v)} y2={y(v)} className="g-grade" />
              <text x={m.e - 8} y={y(v) + 4} textAnchor="end" className="g-eixo">{relogio(v).slice(0, 2)}h</text>
            </g>
          ))}
          <rect x={x(N - 7)} width={passo * 7} y={m.t} height={A} className="barras-semana" />
          {linhas.map((l, i) => (l.r ? (
            <rect key={l.d} x={x(i) + passo * 0.18} width={Math.max(1.5, passo * 0.64)} y={y(l.r.deitou)}
              height={Math.max(2, y(l.r.acordou) - y(l.r.deitou))} rx="1.5"
              className={`barra-noite ${i >= N - 7 ? 'semana' : ''} ${l.d === dia ? 'on' : ''} ${l.n.soNaCama ? 'cama' : ''}`} style={{ '--j': i }} />
          ) : <circle key={l.d} cx={x(i) + passo / 2} cy={m.t + A} r="1.2" className="sismo-falta" />))}
          {[0, 15, 30, 45, 59].map(i => (
            <text key={i} x={x(i) + passo / 2} y={altura - 6} textAnchor="middle" className="g-eixo">{diaComAno(linhas[i].d, hoje.slice(0, 4))}</text>
          ))}
          <g className="g-cursor" style={{ transform: `translateX(${(x(atual) + passo / 2).toFixed(1)}px)` }}>
            <rect x={-passo / 2} width={passo} y={m.t} height={A} className="sismo-cursor" />
          </g>
        </svg>
      </div>
      <p className="legenda">
        <span><i className="leg-noite" />noite</span>
        <span><i className="leg-noite semana" />últimos 7 dias</span>
        <span><i className="leg-faixa" />janela típica (mediana)</span>
        <span className="fraco">eixo: hora do relógio, de cima para baixo</span>
      </p>
    </Painel>
  )
}

/* --------- noites recentes: 14 linhas, cada uma leva ao seu dia --------- */
function Recentes() {
  const { app } = useCentral()
  const { noites, dia, setDia } = app
  const lista = []
  for (let k = 1; k <= 14; k++) {
    const d = somarDias(dia, -k)
    lista.push({ d, n: noites[d] })
  }
  const maxJanela = Math.max(1, ...lista.filter(l => l.n).map(l => (l.n.soNaCama ? l.n.naCamaH : l.n.janelaH)))
  return (
    <Painel titulo="Noites recentes" sub="as 14 noites antes desta · clique para abrir o dia" i={2}>
      <ul className={`noites ${useEntrada() ? 'fu-anima' : ''}`}>
        {lista.map(({ d, n }, k) => (
          <li key={d} style={{ '--j': k }}>
            <button type="button" className={`noite-linha ${d === dia ? 'on' : ''}`} onClick={() => setDia(d)} disabled={!n}>
              <span className="noite-dia">{SEMANA_MEDIA[diaDaSemana(d)]} {Number(d.slice(8))}</span>
              <span className="noite-dur num">{n ? duracaoH(n.soNaCama ? n.naCamaH : n.dormidoH) : '—'}</span>
              <span className="noite-pilha">
                {n && !n.soNaCama && ['profundoH', 'coreH', 'remH', 'acordadoH'].map(k => (
                  <i key={k} className={`pilha-${k}`} style={{ width: `${(n[k] / maxJanela) * 100}%` }} />
                ))}
                {n && n.soNaCama && <i className="pilha-cama" style={{ width: `${(n.naCamaH / maxJanela) * 100}%` }} />}
              </span>
              <span className="noite-ef num">{n && Number.isFinite(n.eficiencia) ? `${Math.round(n.eficiencia * 100)}%` : ''}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="legenda">
        <span><i className="pilha-profundoH" />Profundo</span>
        <span><i className="pilha-coreH" />Essencial</span>
        <span><i className="pilha-remH" />REM</span>
        <span><i className="pilha-acordadoH" />Acordado</span>
        <span className="fraco">% = eficiência</span>
      </p>
    </Painel>
  )
}
