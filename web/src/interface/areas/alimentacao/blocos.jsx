// AS SEÇÕES de "Bebi e comi bem?", fora a água (agua.jsx): refeições, lembretes com a IA, padrões e os 14 dias.
import React from 'react'
import { B, Vazio, cx } from '../../controles.jsx'
import ExplicarIA from '../../explicar-ia.jsx'
import { Barras } from '../../graficos/base.jsx'
import Icone from '../../icones.jsx'
import { colado, diaCurto, litros, numero, plural } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { telaDeToque } from '../../toque.js'
import { bebidoEMeta, comida, diaPassado, historico, lembretesDoDia, padroesDoDiario, resumoParaIA } from './leituras.js'
import { pelaMetade, porSalvar } from './refeicao.jsx'

/* ------------------------------------------------ refeições */
/** Cinco bolinhas: a nota que a própria pessoa deu à comida. */
function Nota({ q }) {
  if (q === null) return null
  return <i role="img" aria-label={`qualidade ${q} de 5`}>{[1, 2, 3, 4, 5].map(k => <u key={k} className={k <= q ? 'on' : ''} />)}</i>
}
function UmaRefeicao({ r, dia }) {
  return (
    <li>
      <button type="button" onClick={() => acoes.abrir('refeicao', { id: r.id })}>
        <span className="n">{r.hora}</span>
        <span><b>{r.nome}</b>{r.texto && <small>{r.texto}</small>}{porSalvar(r.id, dia) && <small>Com mudanças por salvar</small>}</span>
        <span className="b-ref-k">{r.kcal !== null && <span className="n">{numero(r.kcal)} kcal</span>}<Nota q={r.qualidade} /></span>
      </button>
    </li>
  )
}
function Soma({ c }) {
  const { kcal, prot, carb, gord } = c.totais
  const deQuantas = c.kcalMeta ? ` de ${numero(c.kcalMeta)}` : ''
  return (
    <p className="z-p">
      {c.todasDetalhadas ? 'Soma' : 'Só as detalhadas somam'} <b className="n">{colado(`${numero(kcal)}${deQuantas} kcal`)}</b>
      {colado(`: proteína ${numero(prot)} g, carboidrato ${numero(carb)} g, gordura ${numero(gord)} g.`)}
    </p>
  )
}
export function Refeicoes() {
  const e = useLoja()
  const c = comida(e)
  return (
    <div className="b-ref">
      {c.lista.length
        ? <ul>{c.lista.map(r => <UmaRefeicao key={r.id} r={r} dia={e.diaD} />)}</ul>
        : (
          <Vazio titulo={diaPassado(e) ? `Nada anotado em ${diaCurto(e.diaD)}` : 'Nada anotado hoje'}>
            Basta escrever o que comeu. As calorias são opcionais: só entram se você detalhar os alimentos.
          </Vazio>
        )}
      {c.totais && <Soma c={c} />}
      {!c.totais && c.kcalMeta && <p className="z-p">{colado(`Sua meta é de ${numero(c.kcalMeta)} kcal por dia. Detalhe os alimentos para ver a soma.`)}</p>}
      <div className="z-acoes">
        <B tom="cheio" icone="mais" onClick={() => acoes.abrir('refeicao')}>{pelaMetade(e.diaD) ? 'Continuar a refeição' : 'Registrar refeição'}</B>
      </div>
    </div>
  )
}

/* ------------------------------------------------ lembretes */
const SINAL = { aviso: 'alerta', ok: 'certo', info: 'info' }
export function Lembretes() {
  const e = useLoja()
  const lista = lembretesDoDia(e)
  return (
    <div className="b-lemb">
      {lista.length > 0
        ? <ul>{lista.map(l => <li key={l.id} className={`le-${l.tom}`}><Icone n={SINAL[l.tom]} t={19} /><span>{l.texto}</span></li>)}</ul>
        : <p className="z-p z-fraco">{diaPassado(e) ? 'Nada a apontar neste dia.' : 'Nada a lembrar por enquanto.'}</p>}
      <ExplicarIA tipo="diario" dia={e.diaD} rotulos={['Comentar o dia com IA', 'Comentar de novo']} montar={() => resumoParaIA(e)} />
    </div>
  )
}

/* ------------------------------------------------ padrões */
export function Padroes() {
  const { grupos, frase } = padroesDoDiario(useLoja())
  if (frase) return <p className="z-p z-fraco">{frase}</p>
  return (
    <div className="b-pad">
      {grupos.map(g => (
        <div key={g.chave}>
          <h3>{g.nome}</h3>
          <small>{g.sobre}</small>
          <dl>
            {g.medidas.map(m => (
              <div key={m.medida}>
                <dt>{m.quando}<small>{m.dias}</small></dt>
                <dd><b className={cx('n', m.pior ? 'menos' : 'mais')}>{m.com}</b><small className="n">sem isso, {m.sem}</small></dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
      <p className="z-p z-fraco">Aconteceram juntos nos seus dias. É correlação, não causa.</p>
    </div>
  )
}

/* ------------------------------------------------ 14 dias */
const MAX_BOLINHAS = 5
function DicaDoDia({ d }) {
  return (
    <>
      <b>{d.ml ? bebidoEMeta(d.ml, d.metaMl).join(' de ') : 'sem água anotada'}</b>
      <span>{d.data} · {d.refeicoes ? plural(d.refeicoes, 'refeição', 'refeições') : 'sem refeição'}</span>
    </>
  )
}
export function Catorze({ estreita }) {
  const e = useLoja()
  const h = historico(e)
  const itens = h.dias.map(d => ({ v: d.ml, rot: Number(d.dia.slice(8)), alvo: d.metaMl, tom: d.batida ? 'batida' : '', d }))
  const temComida = h.dias.some(d => d.refeicoes > 0)
  if (!h.comAgua && !temComida) return <p className="z-p z-fraco">{h.frase}</p>
  return (
    <div className="b-14">
      <p className="z-p">{h.frase}</p>
      <Barras itens={itens} altura={estreita ? 170 : 200} fmt={litros} sel={h.dias.length - 1} nome={`Água dos últimos 14 dias. ${h.frase}`}
        dica={it => <DicaDoDia d={it.d} />} aoClicar={it => { if (it.d.abre) acoes.irDia(it.d.dia) }} />
      {temComida && (
        <div className="b-14-r" aria-hidden="true">
          {h.dias.map(d => <span key={d.dia}>{Array.from({ length: Math.min(MAX_BOLINHAS, d.refeicoes) }, (_, k) => <i key={k} />)}</span>)}
        </div>
      )}
      <p className="b-leg">
        <span><i className="tra" />a meta do dia</span>
        {h.batidas > 0 && <span><i className="bat" />meta batida</span>}
        {temComida && <span><i className="ref" />uma refeição</span>}
        <span>{telaDeToque() ? 'toque para ler, de novo para abrir o dia' : 'clique numa barra para abrir o dia'}</span>
      </p>
    </div>
  )
}
