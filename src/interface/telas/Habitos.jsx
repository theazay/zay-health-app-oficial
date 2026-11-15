// HÁBITOS — os anéis contra as metas reais do dono, passos (hora a hora quando
// há baldes), tempo em pé e luz do dia, o ambiente (ruído e fones) e a marcha.
import React, { useMemo } from 'react'
import { numero, aneisDoDia, somarDias, EVENTOS, comSinal } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { normalDe, ultimos, diaComAno, agruparEventos, EVENTOS_SOM, primeiroDia } from '../dados.js'
import { diferenca } from './comum.js'
import { Painel, Vazio, Faisca, useLargura, useEntrada } from '../pecas.jsx'
import { guiaDoDia } from '../guia-gaveta.jsx'

export default function TelaHabitos() {
  return (
    <div className="tela tela-habitos">
      <header className="tela-topo">
        <p className="rotulo-sis">Hábitos</p>
        <h2 className="tela-titulo">O dia a dia: mexer, ficar em pé, luz, som e o jeito de andar</h2>
      </header>
      <div className="tres">
        <Aneis />
        <Passos />
        <EmPe />
      </div>
      <div className="duas">
        <Ambiente />
        <Marcha />
      </div>
    </div>
  )
}

function Anel({ r, fracao, classe, k }) {
  const f = Number.isFinite(fracao) ? Math.max(0, Math.min(1, fracao)) : 0
  // pathLength=1: o traço é a fração; enche de 0 até ela na abertura (stroke-dashoffset)
  return (
    <g className={classe}>
      <circle cx="80" cy="80" r={r} className="anel-trilho" />
      {f > 0 && <circle cx="80" cy="80" r={r} pathLength="1" className="anel-valor"
        style={{ strokeDasharray: `${f} 1`, '--f': f, '--j': k }} transform="rotate(-90 80 80)" />}
    </g>
  )
}

function Aneis() {
  const { app } = useCentral()
  const { dados, dia } = app
  const anima = useEntrada()
  const d = dados.dias[dia]
  const a = aneisDoDia(d)
  const tem = d && d.aneis
  const itens = [
    { id: 'mover', rotulo: 'Mover', x: a.mover, u: 'kcal', classe: 'anel-1' },
    { id: 'exercicio', rotulo: 'Exercício', x: a.exercicio, u: 'min', classe: 'anel-2' },
    { id: 'emPe', rotulo: 'Em pé', x: a.emPe, u: 'h', classe: 'anel-3' },
  ]
  return (
    <Painel titulo="Anéis" sub="contra as suas metas do relógio" i={0} guia={guiaDoDia(dados, dia, ['energiaAtiva', 'exercicioMin', 'emPeHoras'])}>
      {tem ? (
        <div className="aneis">
          <svg viewBox="0 0 160 160" width="150" height="150" role="img" aria-label="Anéis de atividade" className={anima ? 'fu-anima' : ''}>
            <Anel k={0} r={68} fracao={a.mover.fracao} classe="anel-1" />
            <Anel k={1} r={52} fracao={a.exercicio.fracao} classe="anel-2" />
            <Anel k={2} r={36} fracao={a.emPe.fracao} classe="anel-3" />
          </svg>
          <ul className="aneis-lista">
            {itens.map(i => (
              <li key={i.id} className={i.classe}>
                <i className="anel-cor" />
                <span className="aneis-rotulo">{i.rotulo}</span>
                <span className="aneis-valor">
                  <span className="num">{numero(i.x.valor)}<small className="num-u">/ {numero(i.x.meta)} {i.u}</small></span>
                  <span className="fraco num">{Number.isFinite(i.x.fracao) ? `${Math.round(i.x.fracao * 100)}%` : ''}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : <Vazio>Os anéis só existem desde que o relógio chegou (30/09/2025).</Vazio>}
    </Painel>
  )
}

function Passos() {
  const { app } = useCentral()
  const { dados, dia } = app
  const anima = useEntrada()
  const [ref, largura] = useLargura(360)
  const d = dados.dias[dia] || {}
  const ler = x => dados.dias[x]
  const base = normalDe(ler, 'passos', dia)
  const baldes = dados.horas ? dados.horas[dia] : null
  const altura = 96
  let grafico
  if (baldes) {
    const vs = baldes.map(b => (b && Number.isFinite(b.passos) ? b.passos : 0))
    const max = Math.max(1, ...vs)
    const w = largura / 24
    grafico = (
      <svg width={largura} height={altura + 18} role="img" aria-label="Passos por hora" className={anima ? 'fu-anima' : ''}>
        {vs.map((v, h) => (
          <rect key={h} x={h * w + 1.5} width={Math.max(1, w - 3)} y={altura - (v / max) * (altura - 4)}
            height={Math.max(1, (v / max) * (altura - 4))} rx="1.5" className={`${v ? 'barra' : 'barra-zero'} fu-cresce`} style={{ '--j': h }} />
        ))}
        {[0, 6, 12, 18].map(h => <text key={h} x={h * w + 2} y={altura + 14} className="g-eixo">{String(h).padStart(2, '0')}h</text>)}
      </svg>
    )
  } else {
    const vs = ultimos(ler, 'passos', dia, 14)
    const max = Math.max(1, ...vs.filter(Number.isFinite))
    const w = largura / vs.length
    grafico = (
      <svg width={largura} height={altura + 18} role="img" aria-label="Passos nos últimos 14 dias" className={anima ? 'fu-anima' : ''}>
        {vs.map((v, i) => (
          <rect key={i} x={i * w + 2} width={Math.max(1, w - 4)} y={Number.isFinite(v) ? altura - (v / max) * (altura - 4) : altura - 1}
            height={Number.isFinite(v) ? Math.max(1, (v / max) * (altura - 4)) : 1} rx="1.5" className={`${i === vs.length - 1 ? 'barra on' : 'barra'} fu-cresce`} style={{ '--j': i }} />
        ))}
        <text x="2" y={altura + 14} className="g-eixo">{diaComAno(somarDias(dia, -13), dia.slice(0, 4))}</text>
        <text x={largura - 2} y={altura + 14} textAnchor="end" className="g-eixo">{diaComAno(dia, dia.slice(0, 4))}</text>
      </svg>
    )
  }
  return (
    <Painel i={1} titulo="Passos" guia={guiaDoDia(dados, dia, ['passos'])} sub={baldes ? 'hora a hora neste dia' : 'por dia, nas duas últimas semanas (este dia não tem a conta por hora; ela começa com o relógio, em 30/09/2025)'}
      acao={(
        <div className="painel-numero">
          <span className="num num-m">{numero(d.passos)}</span>
          <span className="fraco">{base ? `normal ${numero(base.mediana)}` : 'sem normal'}</span>
        </div>
      )}>
      <div className="grafico" ref={ref}>{grafico}</div>
      <p className="legenda">
        <span>{numero(d.distanciaKm, 1)} km</span>
        <span>{Number.isFinite(d.andares) ? `${numero(d.andares)} andares` : 'andares sem medida'}</span>
      </p>
    </Painel>
  )
}

function Linha({ rotulo, v, u, casas = 0, base, faisca, nota }) {
  return (
    <div className="linha-medida">
      <span className="linha-rotulo">{rotulo}</span>
      <span className="num linha-valor">{numero(v, casas)}<small className="num-u">{Number.isFinite(v) ? u : ''}</small></span>
      <span className="linha-normal fraco">
        {nota || (base && Number.isFinite(v) ? diferenca(v, base.mediana, casas) : base ? `normal ${numero(base.mediana, casas)}` : 'sem normal ainda')}
      </span>
      {faisca}
    </div>
  )
}

function EmPe() {
  const { app } = useCentral()
  const { dados, noites, dias, dia } = app
  const d = dados.dias[dia] || {}
  const ler = x => dados.dias[x]
  const luz = primeiroDia('luzDiaMin', dados, noites, dias)
  return (
    <Painel titulo="Em pé e luz do dia" sub="14 dias" i={2} guia={guiaDoDia(dados, dia, ['emPeMin', 'luzDiaMin'])}>
      <div className="lista-medidas">
        <Linha rotulo="Tempo em pé" v={d.emPeMin} u="min" base={normalDe(ler, 'emPeMin', dia)}
          faisca={<Faisca valores={ultimos(ler, 'emPeMin', dia)} largura={96} />} />
        <Linha rotulo="Luz do dia" v={d.luzDiaMin} u="min" base={normalDe(ler, 'luzDiaMin', dia)}
          nota={Number.isFinite(d.luzDiaMin) ? null : `sem medida neste dia (medida em ${luz.n} dias)`}
          faisca={<Faisca valores={ultimos(ler, 'luzDiaMin', dia)} largura={96} />} />
      </div>
    </Painel>
  )
}

function Ambiente() {
  const { app } = useCentral()
  const { dados, noites, dias, dia, hoje, setDia } = app
  const d = dados.dias[dia] || {}
  const ler = x => dados.dias[x]
  const fones = primeiroDia('fones', dados, noites, dias)
  const eventos = useMemo(() => agruparEventos(dados.eventos, EVENTOS_SOM), [dados])
  return (
    <Painel i={3} titulo="Ambiente" sub="o som em volta e nos fones, em decibéis · 14 dias" guia={guiaDoDia(dados, dia, ['ruido', 'fones'])}>
      <div className="lista-medidas">
        <Linha rotulo="Ruído ambiente" v={d.ruido} u="dB" base={normalDe(ler, 'ruido', dia)}
          faisca={<Faisca valores={ultimos(ler, 'ruido', dia)} largura={96} />} />
        <Linha rotulo="Volume nos fones" v={d.fones} u="dB" base={normalDe(ler, 'fones', dia)}
          nota={Number.isFinite(d.fones) ? null : `sem fones medidos neste dia (há medida em ${fones.n} dias)`}
          faisca={<Faisca valores={ultimos(ler, 'fones', dia)} largura={96} />} />
      </div>
      <p className="sub-titulo">Avisos de som alto</p>
      {eventos.length === 0 ? <Vazio miudo>Nenhum aviso de som alto.</Vazio> : (
        <ul className="alertas alertas-curtas">
          {eventos.slice(0, 4).map(g => (
            <li key={`${g.dia}${g.secao}`}>
              <button type="button" className={`alerta-linha ${g.dia === dia ? 'on' : ''}`} onClick={() => setDia(g.dia)}>
                <span className="alerta-dia num">{diaComAno(g.dia, hoje.slice(0, 4))}</span>
                <span className="alerta-nome">{EVENTOS[g.secao] || g.secao}{g.n > 1 ? <span className="alerta-n"> ×{g.n}</span> : null}</span>
                <span className="alerta-hora fraco num">{g.primeiro}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Painel>
  )
}

function Marcha() {
  const { app } = useCentral()
  const { dados, dia } = app
  const d = dados.dias[dia] || {}
  const ler = x => dados.dias[x]
  const ate = somarDias(dia, 0)
  const atencao = (dados.eventos || []).filter(e => e.secao === 'mindful_session' && e.inicio.slice(0, 10) <= ate)
  const itens = [
    { id: 'velocidadeCaminhada', rotulo: 'Velocidade caminhando', u: 'km/h', c: 1 },
    { id: 'passadaCm', rotulo: 'Comprimento do passo', u: 'cm', c: 0 },
    { id: 'apoioDuplo', rotulo: 'Apoio duplo', u: '%', c: 0 },
    { id: 'assimetria', rotulo: 'Assimetria', u: '%', c: 0 },
  ]
  return (
    <Painel i={4} titulo="Marcha" sub="o jeito de andar, medido pelo iPhone no bolso · 30 dias" guia={guiaDoDia(dados, dia, ['velocidadeCaminhada', 'passadaCm', 'apoioDuplo', 'assimetria'])}>
      <div className="lista-medidas">
        {itens.map(i => (
          <Linha key={i.id} rotulo={i.rotulo} v={d[i.id]} u={i.u} casas={i.c} base={normalDe(ler, i.id, dia)}
            nota={Number.isFinite(d[i.id]) ? null : 'sem medida neste dia'}
            faisca={<Faisca valores={ultimos(ler, i.id, dia, 30)} largura={96} />} />
        ))}
      </div>
      <p className="legenda">
        <span className="fraco">Atenção plena: {atencao.length ? `${atencao.length} ${atencao.length === 1 ? 'sessão' : 'sessões'} registradas, a última em ${diaComAno(atencao[atencao.length - 1].inicio.slice(0, 10))}` : 'nenhuma sessão até este dia'}</span>
      </p>
    </Painel>
  )
}
