// CENTRAL DO DIA (fusão, rodada 3b) — a primeira informação é SONO, BATIMENTOS e HRV.
// Bloco de cima: o veredito de prontidão (compacto) e os três pilares; ao lado, as Missões
// do dia e os Avisos do Sistema (da status). Abaixo, os outros quatro sinais da nota e as
// áreas — só com o que ainda não está na tela. Regra: nenhum número aparece duas vezes aqui.
// "Como a nota é feita" abre a gaveta (Explicacao.jsx), que fica por cima e não empurra nada.
import React, { useMemo } from 'react'
import { NIVEIS, destaques, numero, duracaoH, hora, somarDias, comSinal, TREINOS, curvaFc } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { prontidao, lerNoite, ultimos, diaComAno, normalDe } from '../dados.js'
import { Desvio, Faisca, useEntrada, useLargura } from '../pecas.jsx'
import { useMov, useProgresso } from '../movimento.js'
import { CURTO, valorComp } from './comum.js'
import { Missoes, Avisos } from '../st/missoes.jsx'
import { Icone } from '../icones.jsx'
import { AlertaCartao } from './Alerta.jsx'
import { AguaCartao } from './Alimentacao.jsx'

const FRASE = {
  vfc: 'a HRV', fcRepouso: 'a FC em repouso', sono: 'o sono', reparador: 'o sono reparador',
  respiracao: 'a respiração', tempPulso: 'a temperatura do pulso', carga: 'o esforço de ontem',
}
const txt = v => (v.u ? `${v.n} ${v.u}` : v.n)
const pts = c => (Math.abs(c.pontos) < 0.05 ? '0' : comSinal(c.pontos, 1))
const lado = c => (c.pontos > 0.5 ? 'a-favor' : c.pontos < -0.5 ? 'contra' : '')

/** Por que um componente faltou: sem a medida no dia, ou sem histórico para o normal. */
function motivoFalta(id, dados, noites, dia) {
  const d = dados.dias[dia] || {}
  const n = noites[dia]
  const tem = {
    vfc: Number.isFinite(d.vfc), fcRepouso: Number.isFinite(d.fcRepouso), respiracao: Number.isFinite(d.respiracao),
    tempPulso: Number.isFinite(d.tempPulso), carga: Number.isFinite((dados.dias[somarDias(dia, -1)] || {}).energiaAtiva),
    sono: !!(n && !n.soNaCama), reparador: !!(n && !n.soNaCama),
  }[id]
  if (!tem) return id === 'sono' || id === 'reparador' ? (n && n.soNaCama ? 'só "na cama", sem fases' : 'sem noite') : 'sem medida'
  return 'pouco histórico para o normal'
}

/** O valor do dia mesmo quando o componente não entra na nota (sem histórico para o normal). */
function valorBruto(id, dados, noites, dia) {
  const d = dados.dias[dia] || {}
  const n = noites[dia]
  if (id === 'reparador') return n && !n.soNaCama ? n.profundoH + n.remH : null
  if (id === 'carga') return (dados.dias[somarDias(dia, -1)] || {}).energiaAtiva
  return d[id]
}

export default function TelaCentral() {
  const { app } = useCentral()
  const { dados, noites, dia } = app
  const p = useMemo(() => prontidao(dados, noites, dia), [dados, noites, dia])
  const comp = Object.fromEntries(p.componentes.map(c => [c.id, c]))
  return (
    <div className="central">
      <div className="cd-topo">
        {/* a coluna da esquerda leva TUDO (veredito, pilares, sinais, áreas): a lista de
            avisos à direita é longa e, numa linha só da grade, abria um vazio sob os pilares */}
        <div className="cd-princ">
          <Veredito p={p} />
          <div className="pilares">
            <PilarSono c={comp.sono} i={0} />
            <PilarBatimentos c={comp.fcRepouso} i={1} />
            <PilarHrv c={comp.vfc} i={2} />
          </div>
          <Sinais comp={comp} />
          <Pecas />
        </div>
        <aside className="cd-lado" aria-label="Alerta, missões, água e avisos">
          <AlertaCartao />
          <Missoes />
          <AguaCartao />
          <Avisos />
        </aside>
      </div>
    </div>
  )
}

/* ---------------- o veredito (compacto) ---------------- */
// a última nota mostrada: na troca de dia a conta parte dela (rápida), na abertura parte do 0
let notaMostrada = null

/** A nota conta até o valor e o arco enche junto (rAF próprio); devolve o progresso. */
function useNotaAnimada(nota, dia) {
  const { abertura } = useMov()
  const plano = useMemo(() => ({
    de: abertura || !Number.isFinite(notaMostrada) ? 0 : notaMostrada,
    dur: abertura ? 900 : 380,
    atraso: abertura ? 120 : 0,
    abertura,
  }), [dia, nota]) // eslint-disable-line react-hooks/exhaustive-deps
  const p = useProgresso(`${dia}|${nota}`, Number.isFinite(nota) ? plano.dur : 0, plano.atraso)
  React.useEffect(() => { if (p >= 1) notaMostrada = Number.isFinite(nota) ? nota : null }, [p, nota])
  const valor = Number.isFinite(nota) ? plano.de + (nota - plano.de) * p : null
  return { valor, p, abertura: plano.abertura }
}

function Arco({ nota, nivel, valor }) {
  const cx = 90
  const cy = 90
  const r = 74
  const a0 = -125
  const a1 = 125
  const ponto = a => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)]
  const arco = (de, ate) => {
    const [x0, y0] = ponto(de)
    const [x1, y1] = ponto(ate)
    return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${ate - de > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
  }
  const ang = v => a0 + ((a1 - a0) * v) / 100
  const tem = Number.isFinite(nota)
  return (
    <svg className={`arco nv-${nivel}`} viewBox="0 0 180 160" width="150" height="133" aria-hidden="true">
      <path d={arco(a0, a1)} className={`arco-trilho ${tem ? '' : 'tracejado'}`} />
      {tem && <path d={arco(a0, a1)} pathLength="1" className="arco-valor"
        style={{ strokeDasharray: '1 1', strokeDashoffset: 1 - Math.max(0, Math.min(100, valor)) / 100 }} />}
      {[55, 75].map(v => {
        const [x0, y0] = [cx + (r - 9) * Math.sin((ang(v) * Math.PI) / 180), cy - (r - 9) * Math.cos((ang(v) * Math.PI) / 180)]
        const [x1, y1] = [cx + (r + 9) * Math.sin((ang(v) * Math.PI) / 180), cy - (r + 9) * Math.cos((ang(v) * Math.PI) / 180)]
        return <line key={v} x1={x0} y1={y0} x2={x1} y2={y1} className="arco-marca" />
      })}
      <text x={cx} y={cy + 14} textAnchor="middle" className="arco-nota">{tem ? Math.round(valor) : '—'}</text>
      <text x={cx} y={cy + 38} textAnchor="middle" className="arco-de">{tem ? 'de 100' : 'sem nota'}</text>
    </svg>
  )
}

function Veredito({ p }) {
  const { abrirGaveta } = useCentral()
  const nv = NIVEIS[p.nivel]
  const { aFavor, contra } = destaques(p)
  const conta = useNotaAnimada(p.nota, p.dia)
  // o nível acende quando a conta termina (na abertura); na troca de dia só cruza
  const aceso = !conta.abertura || conta.p >= 1 || !Number.isFinite(p.nota)
  return (
    <section className={`veredito fu-veredito cd-veredito nv-${p.nivel} ${aceso ? 'aceso' : ''}`} aria-label="Prontidão do dia">
      <span className="fu-varredura" aria-hidden="true" />
      <Arco nota={p.nota} nivel={p.nivel} valor={conta.valor} />
      <div className="veredito-texto">
        <p className="rotulo-sis">Prontidão do dia</p>
        <h2 className="veredito-nivel">{nv.rotulo}</h2>
        <p className="veredito-frase">{nv.frase}</p>
        {(aFavor.length > 0 || contra.length > 0) && (
          <p className="veredito-porque">
            {aFavor.length > 0 && <span><b className="a-favor">Ajudou</b> {aFavor.map(c => FRASE[c.id]).join(' e ')}</span>}
            {contra.length > 0 && <span><b className="contra">Pesou</b> {contra.map(c => FRASE[c.id]).join(' e ')}</span>}
          </p>
        )}
        <div className="veredito-medida">
          <span>Medida do app, contra os seus últimos 28 dias. Não é diagnóstico.</span>
          <button type="button" className="bt-txt" onClick={abrirGaveta} aria-haspopup="dialog">Como a nota é feita</button>
        </div>
      </div>
    </section>
  )
}

/* ---------------- os três pilares ---------------- */
function Pilar({ titulo, sub, icone, c, area, i, children }) {
  const { ir } = useCentral()
  return (
    <button type="button" className="pilar fu-chega" style={{ '--i': i }} onClick={() => ir(area)}
      aria-label={`${titulo}: abrir a tela`}>
      <span className="pilar-topo">
        <Icone nome={icone} tamanho={16} />
        <span className="pilar-titulo">{titulo}</span>
        {c ? <span className={`pilar-pts num ${lado(c)}`}>{pts(c)} <small>pts</small></span> : <span className="pilar-pts fraco">fora da nota</span>}
      </span>
      {sub && <span className="pilar-sub">{sub}</span>}
      {children}
      <span className="pilar-abrir">abrir <Icone nome="seta-dir" tamanho={12} /></span>
    </button>
  )
}

function Normal({ c, valor, normal, fmt, motivo }) {
  if (!Number.isFinite(valor)) return <span className="pilar-normal fraco">{motivo}</span>
  if (!Number.isFinite(normal)) return <span className="pilar-normal fraco">{motivo}</span>
  const d = valor - normal
  return (
    <span className="pilar-normal">
      normal <b className="num">{fmt(normal)}</b>
      {c && <> · {c.leitura}</>}
      {!c && Math.abs(d) > 0 ? <> · {fmt(Math.abs(d))} {d > 0 ? 'acima' : 'abaixo'}</> : null}
    </span>
  )
}

function PilarSono({ c, i }) {
  const { app } = useCentral()
  const { noites, dia, dados, hoje } = app
  const n = noites[dia]
  const base = normalDe(lerNoite(noites), 'dormidoH', dia)
  const comFases = n && !n.soNaCama
  const valor = n ? (n.soNaCama ? n.naCamaH : n.dormidoH) : null
  const fases = comFases ? [['profundo', n.profundoH], ['core', n.coreH], ['rem', n.remH], ['acordado', n.acordadoH]] : []
  const total = fases.reduce((s, f) => s + f[1], 0) || 1
  return (
    <Pilar titulo="Sono" icone="sono" c={c} area="sono" i={i} sub={n ? `${hora(n.inicio)} → ${hora(n.fim)}${n.soNaCama ? ' · só na cama (iPhone)' : ''}` : null}>
      <span className="pilar-valor num">{valor !== null ? duracaoH(valor) : '—'}<small className="num-u">{comFases ? 'dormido' : n ? 'na cama' : ''}</small></span>
      <Normal c={c} valor={comFases ? n.dormidoH : null} normal={base ? base.mediana : null} fmt={duracaoH}
        motivo={n ? (n.soNaCama ? 'sem fases: fora da nota' : 'pouco histórico para o normal') : 'sem noite registrada'} />
      {comFases && (
        <span className="pilar-viz">
          <span className="pilar-fases" role="img" aria-label="Proporção das fases da noite">
            {fases.map(([id, h]) => <i key={id} className={`dn-est-${id}`} style={{ width: `${(h / total) * 100}%` }} />)}
          </span>
          <span className="pilar-leg">
            <span><i className="dn-est-profundo" />profundo</span><span><i className="dn-est-core" />essencial</span>
            <span><i className="dn-est-rem" />REM</span><span><i className="dn-est-acordado" />acordado</span>
          </span>
          {Number.isFinite(n.eficiencia) && <span className="pilar-extra">eficiência <b className="num">{Math.round(n.eficiencia * 100)}%</b></span>}
        </span>
      )}
      {!n && <span className="pilar-extra fraco">{!dados.dias[dia] ? '' : dia === hoje
        // no dia mais recente, o normal é a noite ainda não ter chegado do iPhone (15/11)
        ? 'a noite ainda não chegou do iPhone — com ele desbloqueado, o Health Auto Export manda no próximo envio'
        : 'o relógio não registrou sono que terminasse neste dia'}</span>}
    </Pilar>
  )
}

function CurvaMiuda({ baldes }) {
  const anima = useEntrada()
  const [ref, w] = useLargura(220)
  const curva = curvaFc(baldes)
  const h = 46
  if (!curva.length) return <span className="pilar-extra fraco">sem FC por hora neste dia</span>
  const lo = Math.min(...curva.map(c => c.min)) - 3
  const hi = Math.max(...curva.map(c => c.max)) + 3
  const x = hr => ((hr + 0.5) / 24) * w
  const y = v => h - 2 - ((v - lo) / Math.max(1, hi - lo)) * (h - 4)
  const area = `M${curva.map(c => `${x(c.hora).toFixed(1)} ${y(c.max).toFixed(1)}`).join('L')}L${[...curva].reverse().map(c => `${x(c.hora).toFixed(1)} ${y(c.min).toFixed(1)}`).join('L')}Z`
  const linha = `M${curva.map(c => `${x(c.hora).toFixed(1)} ${y(c.med).toFixed(1)}`).join('L')}`
  return (
    <span className="pilar-curva" ref={ref}>
      <svg width={w} height={h} className={anima ? 'fu-anima' : ''} aria-hidden="true">
        <path d={area} className="g-area fu-surge" />
        <path d={linha} pathLength="1" className="g-linha fu-traca" />
      </svg>
      <span className="pilar-eixo"><span>0h</span><span>12h</span><span>24h</span></span>
    </span>
  )
}

function PilarBatimentos({ c, i }) {
  const { app } = useCentral()
  const { dados, dia } = app
  const d = dados.dias[dia] || {}
  const base = normalDe(x => dados.dias[x], 'fcRepouso', dia)
  return (
    <Pilar titulo="Batimentos" icone="coracao" c={c} area="coracao" i={i} sub="FC em repouso">
      <span className="pilar-valor num">{Number.isFinite(d.fcRepouso) ? numero(d.fcRepouso) : '—'}<small className="num-u">bpm</small></span>
      <Normal c={c} valor={d.fcRepouso} normal={base ? base.mediana : null} fmt={v => `${numero(v)} bpm`}
        motivo={Number.isFinite(d.fcRepouso) ? 'pouco histórico para o normal' : 'sem medida neste dia'} />
      <span className="pilar-viz">
        <CurvaMiuda baldes={dados.horas ? dados.horas[dia] : null} />
        {Number.isFinite(d.fcMin) && Number.isFinite(d.fcMax) && (
          <span className="pilar-extra">no dia: mín. <b className="num">{numero(d.fcMin)}</b> · máx. <b className="num">{numero(d.fcMax)}</b> bpm</span>
        )}
      </span>
    </Pilar>
  )
}

function HrvMiuda({ dia, dados }) {
  const anima = useEntrada()
  const [ref, w] = useLargura(220)
  const ler = x => dados.dias[x]
  const vs = ultimos(ler, 'vfc', dia, 14)
  const base = normalDe(ler, 'vfc', dia)
  const h = 46
  const ok = vs.filter(Number.isFinite)
  if (ok.length < 2) return <span className="pilar-extra fraco">menos de 2 medidas nos últimos 14 dias</span>
  const extra = base ? [base.mediana - base.desvio, base.mediana + base.desvio] : []
  const lo = Math.min(...ok, ...extra) - 2
  const hi = Math.max(...ok, ...extra) + 2
  const x = k => 3 + (k / 13) * (w - 6)
  const y = v => h - 3 - ((v - lo) / Math.max(1, hi - lo)) * (h - 6)
  let d = ''
  let caneta = false
  vs.forEach((v, k) => {
    if (!Number.isFinite(v)) { caneta = false; return }
    d += `${caneta ? 'L' : 'M'}${x(k).toFixed(1)} ${y(v).toFixed(1)}`
    caneta = true
  })
  const ult = vs.length - 1
  return (
    <span className="pilar-curva" ref={ref}>
      <svg width={w} height={h} className={anima ? 'fu-anima' : ''} aria-hidden="true">
        {base && <rect x="0" width={w} y={y(base.mediana + base.desvio)} height={Math.max(1, y(base.mediana - base.desvio) - y(base.mediana + base.desvio))} className="g-faixa fu-surge" />}
        <path d={d} pathLength="1" className="g-linha fu-traca" />
        {Number.isFinite(vs[ult]) && <circle cx={x(ult)} cy={y(vs[ult])} r="3" className="faisca-ponto fu-surge-tarde" />}
      </svg>
      <span className="pilar-eixo"><span>14 dias</span><span>faixa = seu normal</span></span>
    </span>
  )
}

function PilarHrv({ c, i }) {
  const { app } = useCentral()
  const { dados, dia } = app
  const v = (dados.dias[dia] || {}).vfc
  const base = normalDe(x => dados.dias[x], 'vfc', dia)
  return (
    <Pilar titulo="HRV" icone="hrv" c={c} area="coracao" i={i} sub="variabilidade da frequência cardíaca">
      <span className="pilar-valor num">{Number.isFinite(v) ? numero(v) : '—'}<small className="num-u">ms</small></span>
      <Normal c={c} valor={v} normal={base ? base.mediana : null} fmt={x => `${numero(x)} ms`}
        motivo={Number.isFinite(v) ? 'pouco histórico para o normal' : 'sem medida neste dia'} />
      <span className="pilar-viz"><HrvMiuda dia={dia} dados={dados} /></span>
    </Pilar>
  )
}

/* ---------------- os outros quatro sinais da nota ---------------- */
const RESTO = ['reparador', 'respiracao', 'tempPulso', 'carga']
function Sinais({ comp }) {
  const { app } = useCentral()
  const { dados, noites, dia } = app
  return (
    <section className="porques sinais" aria-label="Os outros sinais da nota">
      <p className="sinais-titulo"><span className="rotulo-sis">Os outros sinais da nota</span>
        <span className="fraco">cada um contra o seu normal · respiração, temperatura e esforço só tiram pontos quando fogem do normal</span></p>
      <div className="porques-linha sinais-linha">
        {RESTO.map((id, k) => {
          const c = comp[id]
          if (!c) {
            const bruto = valorComp(id, valorBruto(id, dados, noites, dia))
            return (
              <div key={id} className="porque falta fu-chega" style={{ '--i': k }}>
                <span className="porque-rotulo">{CURTO[id]}</span>
                <span className="porque-valor num">{bruto.n}{bruto.u && <small className="num-u">{bruto.u}</small>}</span>
                <span className="porque-normal">{motivoFalta(id, dados, noites, dia)}</span>
              </div>
            )
          }
          const v = valorComp(id, c.valor)
          return (
            <div key={id} className="porque fu-chega" style={{ '--i': k }}>
              <span className="porque-rotulo">{CURTO[id]}</span>
              <span className="porque-valor num">{v.n}{v.u && <small className="num-u">{v.u}</small>}</span>
              <span className="porque-normal">normal {txt(valorComp(id, c.normal))}</span>
              <Desvio z={c.afastamento} sinal={c.pontos} />
              <span className={`porque-pontos ${lado(c)}`}>{pts(c)} pts · {c.leitura}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ---------------- as áreas: só o que ainda não está na tela ---------------- */
function Peca({ titulo, icone, valor, sub, faisca, ir, rotuloIr, aviso, i = 0 }) {
  return (
    <button type="button" className="peca fu-chega" style={{ '--i': i }} onClick={ir} aria-label={`${titulo}: abrir ${rotuloIr}`}>
      <span className="peca-topo">
        <Icone nome={icone} tamanho={16} />
        <span className="peca-titulo">{titulo}</span>
        <Icone nome="seta-dir" tamanho={14} className="peca-seta" />
      </span>
      <span className="peca-corpo">
        <span className="peca-valor num">{valor.n}{valor.u && <small className="num-u">{valor.u}</small>}</span>
        {faisca}
      </span>
      <span className={`peca-sub ${aviso ? 'fraco' : ''}`}>{sub}</span>
    </button>
  )
}

function Pecas() {
  const { app, ir } = useCentral()
  const { dados, dia, hoje } = app
  const d = dados.dias[dia] || {}
  const lerD = x => dados.dias[x]
  const ano = hoje.slice(0, 4)
  const vazio = { n: '—', u: '' }

  const atvSub = [Number.isFinite(d.distanciaKm) ? `${numero(d.distanciaKm, 1)} km` : null,
    Number.isFinite(d.andares) ? `${numero(d.andares)} ${d.andares === 1 ? 'andar' : 'andares'}` : null].filter(Boolean).join(' · ') || 'sem distância medida'

  const treinos = (dados.treinos || []).filter(t => t.inicio.slice(0, 10) <= dia).sort((x, y) => (x.inicio < y.inicio ? 1 : -1))
  const de30 = somarDias(dia, -29)
  const no30 = treinos.filter(t => t.inicio.slice(0, 10) >= de30)
  const ult = treinos[0]
  const barras = []
  for (let k = 7; k >= 0; k--) {
    const ini = somarDias(dia, -7 * k - 6)
    const fim = somarDias(dia, -7 * k)
    barras.push(treinos.filter(t => t.inicio.slice(0, 10) >= ini && t.inicio.slice(0, 10) <= fim).length)
  }
  const treinoSub = ult ? `último: ${(TREINOS[ult.tipoCodigo] || ult.nome).toLowerCase()}, ${diaComAno(ult.inicio.slice(0, 10), ano)}` : 'nenhum treino até este dia'
  const noiteSub = Number.isFinite(d.disturbiosResp) ? `distúrbios respiratórios ${numero(d.disturbiosResp, 1)}/h` : 'sem distúrbios medidos'
  const ambSub = Number.isFinite(d.fones) ? `fones ${numero(d.fones)} dB` : Number.isFinite(d.ruido) ? 'sem uso de fones medido' : 'sem medida neste dia'

  return (
    <section className="pecas pecas-4" aria-label="Áreas">
      <Peca i={0} titulo="Atividade" icone="atividade" valor={Number.isFinite(d.passos) ? { n: numero(d.passos), u: 'passos' } : vazio}
        sub={atvSub} rotuloIr="Hábitos" faisca={<Faisca valores={ultimos(lerD, 'passos', dia)} />} ir={() => ir('habitos')} />
      <Peca i={1} titulo="Treinos" icone="treinos" valor={{ n: String(no30.length), u: 'em 30 dias' }}
        sub={treinoSub} rotuloIr="Treinos" aviso={!ult} faisca={<BarrasMiudas valores={barras} />} ir={() => ir('treinos')} />
      <Peca i={2} titulo="Corpo à noite" icone="noite" valor={Number.isFinite(d.spo2) ? { n: numero(d.spo2), u: '% SpO₂' } : vazio}
        sub={noiteSub} rotuloIr="Coração" faisca={<Faisca valores={ultimos(lerD, 'spo2', dia)} />} ir={() => ir('coracao')} aviso={!Number.isFinite(d.spo2)} />
      <Peca i={3} titulo="Ambiente" icone="ambiente" valor={Number.isFinite(d.ruido) ? { n: numero(d.ruido), u: 'dB' } : vazio}
        sub={ambSub} rotuloIr="Hábitos" faisca={<Faisca valores={ultimos(lerD, 'ruido', dia)} />} ir={() => ir('habitos')} aviso={!Number.isFinite(d.ruido)} />
    </section>
  )
}

function BarrasMiudas({ valores, largura = 104, altura = 30 }) {
  const anima = useEntrada()
  const max = Math.max(1, ...valores)
  const w = largura / valores.length
  return (
    <svg className={`faisca ${anima ? 'fu-anima' : ''}`} width={largura} height={altura} aria-hidden="true">
      {valores.map((v, i) => (
        <rect key={i} x={i * w + 2} width={w - 4} y={v ? altura - 2 - (v / max) * (altura - 6) : altura - 3}
          height={v ? (v / max) * (altura - 6) : 1} rx="1" className={`${v ? 'barra-miuda' : 'barra-zero'} fu-cresce`} style={{ '--j': i }} />
      ))}
    </svg>
  )
}
