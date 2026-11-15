// ALERTA DO CORPO na fusão: o cartão da Central e o painel de Coração (histórico + calibração).
// A conta é src/motor/alerta.js; aqui só a leitura, as marcas do dono ("bem" / "ficando mal")
// e as perguntas sobre episódios passados. Marcas no app: pref.fusaoMarcas (no app: o banco).
import React, { useCallback, useMemo, useState } from 'react'
import {
  numero, somarDias, alertaDoDia, calibrar, avaliar, episodios, serieAlerta, SINAIS, NIVEIS_ALERTA, modeloPadrao,
} from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { diaComAno } from '../dados.js'
import { Painel, LeituraGrafico, useLargura, useEntrada } from '../pecas.jsx'
import { Janela, Ic } from '../st/pecas.jsx'
import { BotaoIA } from './AlertaIA.jsx'

const VAZIO = Object.freeze({})
// a calibração (800 passos sobre ~400 dias) roda UMA vez por base de dados + marcas, não uma
// por componente: o trilho, a Central e o diário pedem o alerta ao mesmo tempo
const cacheModelo = new WeakMap()
function modeloDe(dados, diasCom, ler, marcas) {
  if (!cacheModelo.has(dados)) cacheModelo.set(dados, new Map())
  const c = cacheModelo.get(dados)
  const k = JSON.stringify(marcas)
  if (!c.has(k)) {
    if (c.size > 20) c.clear()
    c.set(k, calibrar(ler, diasCom, marcas))
  }
  return c.get(k)
}
const NOME_NIVEL = { calmo: 'Calmo', atencao: 'Atenção', alto: 'Alto', semDados: 'Sem dados' }

/** Marcas, modelo calibrado e o alerta do dia mostrado. */
export function useAlerta() {
  const { app } = useCentral()
  const { dados, dias, dia, hoje, gravarMarcas } = app
  const marcas = app.marcas || VAZIO
  const ignorados = app.ignorados || VAZIO
  const ler = useCallback(d => dados.dias[d], [dados])
  // só os dias em que o relógio já media (antes dele não há sinal para ler)
  const diasCom = useMemo(() => dias.filter(d => {
    const o = dados.dias[d]
    return o && (Number.isFinite(o.fcRepouso) || Number.isFinite(o.vfc))
  }), [dados, dias])
  const modelo = useMemo(() => modeloDe(dados, diasCom, ler, marcas), [dados, ler, diasCom, marcas])
  const alerta = useMemo(() => alertaDoDia(ler, dia, modelo), [ler, dia, modelo])
  const marcar = useCallback((d, estado) => {
    const m = { ...marcas }
    if (!estado || m[d] === estado) delete m[d]
    else m[d] = estado
    gravarMarcas({ marcas: m, ignorados }).catch(() => { /* a ponte já voltou ao que era */ })
  }, [marcas, ignorados, gravarMarcas])
  const ignorar = useCallback(d => {
    gravarMarcas({ marcas, ignorados: { ...ignorados, [d]: true } }).catch(() => {})
  }, [marcas, ignorados, gravarMarcas])
  return { ler, dias: diasCom, dia, hoje, modelo, marcas, ignorados, marcar, ignorar, alerta, setDia: app.setDia }
}

/** "+6 bpm", "−22%", "+0,42 °C": o quanto o sinal saiu do SEU normal. */
export function deltaDe(s) {
  if (s.valor === null || s.normal === null) return null
  if (s.campo === 'vfc') {
    const pct = Math.round(((s.valor - s.normal) / s.normal) * 100)
    return `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%`
  }
  const d = s.valor - s.normal
  return `${d >= 0 ? '+' : '−'}${numero(Math.abs(d), s.casas)}${s.unidade === '%' ? '' : ' '}${s.unidade}`
}

function frase(a) {
  if (a.nivel === 'semDados') return 'Faltam medidas da noite para ler o alerta deste dia.'
  if (a.nivel === 'alto') return 'Vários sinais saíram juntos do seu normal: o corpo pode estar combatendo algo. Descanse, beba água e observe como se sente.'
  if (a.nivel === 'atencao') return 'Alguns sinais saíram juntos do seu normal. Vale dormir bem e pegar leve hoje.'
  if (a.puxando.length === 1) return `Só um sinal fora do normal (${a.puxando[0].nome.toLowerCase()}) — sozinho, não preocupa.`
  return 'Os sinais estão no seu normal.'
}

/* ------------------------------------------------------------------ o cartão da Central */
export function AlertaCartao() {
  const { ir } = useCentral()
  const { alerta: a, modelo, marcas, marcar, dia, hoje } = useAlerta()
  const marca = marcas[dia]
  const nCal = modelo.calibrado ? modelo.calibrado.mal + modelo.calibrado.bem : 0
  return (
    <Janela nome="Alerta do corpo" className={`st-alerta nivel-${a.nivel}`} ordem={0}
      sub={nCal ? `calibrado com ${nCal} ${nCal === 1 ? 'marca sua' : 'marcas suas'}` : 'pesos padrão · ainda sem marcas suas'}
      acao={<button type="button" className="st-link" onClick={() => ir('coracao')}>histórico <Ic nome="dir" tam={13} /></button>}>
      <div className="al-cabeca">
        <span className="al-nivel">{NOME_NIVEL[a.nivel]}</span>
        {a.nivel !== 'semDados' && <span className="al-chance num">chance estimada <b>{Math.round(a.p * 100)}%</b></span>}
      </div>
      <Termometro p={a.nivel === 'semDados' ? null : a.p} />
      <p className="al-frase">{frase(a)}</p>
      {a.puxando.length > 0 && (
        <ul className="al-sinais" aria-label="Sinais fora do normal">
          {a.puxando.slice(0, 4).map(s => (
            <li key={s.campo}><span>{s.nome}</span><b className="num">{deltaDe(s)}</b></li>
          ))}
        </ul>
      )}
      <div className="al-marcar" role="group" aria-label="Como você se sentiu">
        <span>{dia === hoje ? 'Como você está hoje?' : `Como você estava em ${diaComAno(dia, hoje.slice(0, 4))}?`}</span>
        <div>
          <button type="button" className={`al-bt bem ${marca === 'bem' ? 'on' : ''}`} aria-pressed={marca === 'bem'} onClick={() => marcar(dia, 'bem')}>Bem</button>
          <button type="button" className={`al-bt mal ${marca === 'mal' ? 'on' : ''}`} aria-pressed={marca === 'mal'} onClick={() => marcar(dia, 'mal')}>Ficando mal</button>
        </div>
      </div>
      <BotaoIA />
      <p className="al-pe">Orienta, não diagnostica. Cada marca sua ajusta o cálculo.</p>
    </Janela>
  )
}

/** Barra 0–100% com as três faixas e o ponteiro do dia. */
function Termometro({ p }) {
  const [a1, a2] = [NIVEIS_ALERTA[0].ate, NIVEIS_ALERTA[1].ate]
  return (
    <div className="al-termo" aria-hidden="true">
      <i className="z calmo" style={{ width: `${a1 * 100}%` }} />
      <i className="z atencao" style={{ left: `${a1 * 100}%`, width: `${(a2 - a1) * 100}%` }} />
      <i className="z alto" style={{ left: `${a2 * 100}%`, right: 0 }} />
      {p !== null && <i className="ponteiro" style={{ left: `${Math.min(99.5, p * 100)}%` }} />}
    </div>
  )
}

/* ------------------------------------------------------------- o painel de Coração */
export function PainelAlerta({ i = 0 }) {
  const al = useAlerta()
  const { ler, dias, dia, hoje, modelo, marcas, ignorados, marcar, ignorar, setDia } = al
  const ate = dia
  const de = somarDias(ate, -89)
  const janela = useMemo(() => dias.filter(d => d >= de && d <= ate), [dias, de, ate])
  const serie = useMemo(() => serieAlerta(ler, janela, modelo), [ler, janela, modelo])
  const av = useMemo(() => avaliar(ler, marcas, modelo), [ler, marcas, modelo])
  const eps = useMemo(() => episodios(ler, dias.filter(d => d <= hoje), modelo, { limite: 20 }), [ler, dias, hoje, modelo])
  // pergunta só sobre episódio sem resposta: nenhuma marca no trecho (±2 dias) e não descartado
  const perguntas = eps.filter(e => {
    if (ignorados[e.pico.dia]) return false
    for (let d = somarDias(e.de, -2); d <= somarDias(e.ate, 2); d = somarDias(d, 1)) if (marcas[d]) return false
    return true
  }).slice(0, 4)
  const nMal = Object.values(marcas).filter(m => m === 'mal').length
  const nBem = Object.values(marcas).filter(m => m === 'bem').length
  const placar = !nMal && !nBem
    ? 'Ainda sem marcas: o alerta usa os pesos padrão. Responda as perguntas abaixo para ele aprender com você.'
    : [
      nMal === 1 ? `No dia que você marcou como "mal", o alerta ${av.avisouAntes ? 'tinha acendido' : 'não tinha acendido'} antes.`
        : nMal ? `Dos ${nMal} dias que você marcou como "mal", o alerta acendeu antes em ${av.avisouAntes}.` : '',
      nBem === 1 ? `No dia marcado como "bem", ${av.falsos ? 'acendeu (alarme falso)' : 'ficou quieto'}.`
        : nBem ? `Nos ${nBem} marcados como "bem", ficou quieto em ${nBem - av.falsos}.` : '',
    ].filter(Boolean).join(' ')
  return (
    <Painel i={i} className="al-painel" titulo="Alerta do corpo · O seu corpo está combatendo algo?"
      sub="5 sinais contra o seu normal (FC em repouso, HRV, temperatura do pulso, respiração e oxigênio) · 90 dias até o dia mostrado"
      frase={placar}>
      <CurvaAlerta serie={serie} marcas={marcas} dia={dia} setDia={setDia} ano={hoje.slice(0, 4)} />
      <div className="al-baixo">
        <Pesos modelo={modelo} />
        <div className="al-perguntas">
          <h4>Você ficou mal aqui?</h4>
          {!perguntas.length
            ? <p className="fraco">Nenhum episódio sem resposta. Quando o alerta acender de novo, ele aparece aqui.</p>
            : (
              <ul>
                {perguntas.map(e => (
                  <li key={e.de}>
                    <button type="button" className="al-ep-dia" onClick={() => setDia(e.pico.dia)} title="abrir o dia">
                      {e.de === e.ate ? diaComAno(e.de, hoje.slice(0, 4)) : `${diaComAno(e.de, hoje.slice(0, 4))} – ${diaComAno(e.ate, hoje.slice(0, 4))}`}
                      <small className="num">pico {Math.round(e.pico.p * 100)}%</small>
                    </button>
                    <span className="al-ep-sinais">{e.pico.puxando.slice(0, 3).map(s => `${s.nome} ${deltaDe(s)}`).join(' · ')}</span>
                    <span className="al-ep-bts">
                      <button type="button" className="al-bt mal" onClick={() => marcar(e.pico.dia, 'mal')}>Sim, fiquei mal</button>
                      <button type="button" className="al-bt bem" onClick={() => marcar(e.pico.dia, 'bem')}>Não, estava bem</button>
                      <button type="button" className="al-bt neutro" onClick={() => ignorar(e.pico.dia)}>Não lembro</button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>
    </Painel>
  )
}

/** O que mais pesa para você: os pesos atuais (calibrados ou padrão), em barras. */
function Pesos({ modelo }) {
  const padrao = modeloPadrao().w
  const max = Math.max(...SINAIS.map(s => modelo.w[s.campo]), 0.01)
  const ord = [...SINAIS].sort((a, b) => modelo.w[b.campo] - modelo.w[a.campo])
  return (
    <div className="al-pesos">
      <h4>O que mais pesa para você</h4>
      <ul>
        {ord.map(s => {
          const w = modelo.w[s.campo]
          const dif = w - padrao[s.campo]
          return (
            <li key={s.campo}>
              <span>{s.nome}</span>
              <i style={{ '--w': `${(w / max) * 100}%` }} />
              <small className="num">{numero(w, 1)}{modelo.calibrado && Math.abs(dif) >= 0.1 ? ` (${dif > 0 ? '+' : '−'}${numero(Math.abs(dif), 1)})` : ''}</small>
            </li>
          )
        })}
      </ul>
      <p className="fraco">{modelo.calibrado ? 'Entre parênteses: quanto as suas marcas mudaram o peso padrão.' : 'Pesos padrão; mudam com as suas marcas.'}</p>
    </div>
  )
}

/** Curva da chance com as faixas e as suas marcas (▲ mal em cima, ● bem embaixo). */
function CurvaAlerta({ serie, marcas, dia, setDia, ano }) {
  const anima = useEntrada()
  const [ref, largura] = useLargura()
  const [sob, setSob] = useState(-1)
  const m = { e: 40, d: 12, t: 16, b: 24 }
  const altura = 190
  const L = largura - m.e - m.d
  const A = altura - m.t - m.b
  const n = serie.length
  const x = k => m.e + (n <= 1 ? L / 2 : (k / (n - 1)) * L)
  const y = p => m.t + A - p * A
  const [a1, a2] = [NIVEIS_ALERTA[0].ate, NIVEIS_ALERTA[1].ate]
  const trechos = []
  let atual = ''
  serie.forEach((s, k) => {
    if (s.p === null) { if (atual) trechos.push(atual); atual = ''; return }
    atual += `${atual ? 'L' : 'M'}${x(k).toFixed(1)} ${y(s.p).toFixed(1)}`
  })
  if (atual) trechos.push(atual)
  const mover = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const k = Math.round(((e.clientX - r.left - m.e) / Math.max(1, L)) * (n - 1))
    setSob(k >= 0 && k < n ? k : -1)
  }
  const ps = sob >= 0 ? serie[sob] : null
  if (!n) return <p className="vazio">Sem dias com medida nestes 90 dias.</p>
  return (
    <div className="grafico al-curva" ref={ref}>
      <LeituraGrafico ativa={!!ps} x={sob >= 0 ? x(sob) : 0} repouso="passe o mouse para ler cada dia · clique para abrir o dia">
        {ps && <>
          <b>{diaComAno(ps.dia, ano)}</b>
          <strong>{ps.p === null ? 'sem dados' : `${Math.round(ps.p * 100)}%`}</strong>
          {ps.p !== null && <span>{NOME_NIVEL[ps.nivel].toLowerCase()}</span>}
          {marcas[ps.dia] && <span className="dica">você marcou: {marcas[ps.dia] === 'mal' ? 'ficando mal' : 'bem'}</span>}
        </>}
      </LeituraGrafico>
      <svg width={largura} height={altura} role="img" aria-label="Chance estimada do alerta do corpo, dia a dia"
        className={`clicavel ${anima ? 'fu-anima' : ''}`} onMouseMove={mover} onMouseLeave={() => setSob(-1)}
        onClick={() => { if (ps) setDia(ps.dia) }}>
        <rect x={m.e} width={L} y={y(1)} height={y(a2) - y(1)} className="al-zona alto" />
        <rect x={m.e} width={L} y={y(a2)} height={y(a1) - y(a2)} className="al-zona atencao" />
        {[0, a1, a2, 1].map(t => (
          <g key={t}>
            <line x1={m.e} x2={m.e + L} y1={y(t)} y2={y(t)} className="g-grade" />
            <text x={m.e - 8} y={y(t) + 4} textAnchor="end" className="g-eixo">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {/* à esquerda: o fim da curva é o dia mostrado, e é ali que ela sobe quando o alerta acende */}
        <text x={m.e + 6} y={y(1) + 12} className="g-eixo al-zona-txt">alto</text>
        <text x={m.e + 6} y={y(a2) + 12} className="g-eixo al-zona-txt">atenção</text>
        {[0, 30, 60, n - 1].filter(k => k < n).map(k => (
          <text key={k} x={x(k)} y={altura - 6} textAnchor={k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle'} className="g-eixo">{diaComAno(serie[k].dia, ano)}</text>
        ))}
        {trechos.map((d, k) => <path key={k} d={d} pathLength="1" className="g-linha fu-traca" />)}
        {serie.map((s, k) => {
          const mk = marcas[s.dia]
          if (!mk) return null
          return mk === 'mal'
            ? <path key={s.dia} d={`M${(x(k) - 5).toFixed(1)} ${m.t - 12}h10l-5 8z`} className="al-marca mal" />
            : <circle key={s.dia} cx={x(k)} cy={y(0) - 5} r="3.5" className="al-marca bem" />
        })}
        {serie.map((s, k) => (s.dia === dia ? <line key="dia" x1={x(k)} x2={x(k)} y1={m.t} y2={m.t + A} className="al-hoje" /> : null))}
        {ps && ps.p !== null && (
          <g className="g-cursor" style={{ transform: `translateX(${x(sob).toFixed(1)}px)` }}>
            <line x1="0" x2="0" y1={m.t} y2={m.t + A} className="g-guia" />
            <circle cx="0" cy={y(ps.p)} r="4.5" className="g-ponto" />
          </g>
        )}
      </svg>
      <p className="legenda">
        <span><i className="leg-linha" />chance estimada do dia</span>
        <span><i className="leg-al atencao" />atenção (≥ {Math.round(a1 * 100)}%)</span>
        <span><i className="leg-al alto" />alto (≥ {Math.round(a2 * 100)}%)</span>
        <span><i className="leg-al-mal" />você: ficando mal</span>
        <span><i className="leg-al-bem" />você: bem</span>
      </p>
    </div>
  )
}
