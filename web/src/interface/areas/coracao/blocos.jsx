// As seções de "Meu coração está descansado?": HRV, FC em repouso, o que se mede dormindo, hora a hora e os avisos do relógio.
import React from 'react'
import { B, Info, Linha, Seg, Vazio } from '../../controles.jsx'
import { Mini, Regua } from '../../graficos/base.jsx'
import { colado, dataCurta, faixaDe, faixaEscrita, maiuscula, numero, vivo } from '../../leituras/base.js'
import { TRILHAS } from '../../leituras/eventos.js'
import { formatar, medida, serieDe } from '../../leituras/medidas.js'
import { acoes, useLoja } from '../../loja.js'
import { useToque } from '../../movimento.js'
import { cx } from '../../tela.js'
import { paraToque } from '../../toque.js'
import { BatimentosPorHora, LinhaDosAvisos, SerieDiaria } from './graficos.jsx'
import { DORMINDO, avisos, contraONormal, horaAHora, hrv, podeAbrir, repouso } from './leituras.js'

const abrirDia = e => dia => { if (podeAbrir(e, dia)) acoes.irDia(dia) }
/** A nota que ensina a ler, no jeito do aparelho (mouse ou dedo), e o que mais houver a dizer. */
const ensina = toque => maiuscula((toque ? paraToque : String)('passe o mouse para ler cada dia, clique para abrir.'))
const ComoLer = ({ children }) => <p className="g-nota">{ensina(useToque())} {children}</p>
const SemMedidas = ({ children }) => <p className="z-p z-fraco">{children}</p>

/* ------------------------------------------------ as duas medidas que respondem */
export function Hrv({ altura }) {
  const e = useLoja()
  const h = hrv(e)
  if (h.vazio) return <SemMedidas>{h.vazio}</SemMedidas>
  return (
    <div className="b-grafico">
      <SerieDiaria pts={h.pts} mov={h.mov} faixa={faixaDe(h.x.base)} extremos={h.extremos} altura={altura} un="ms" nome={`HRV, ${h.pts.length} dias`} real={e.real} abrir={abrirDia(e)} />
      <p className="b-leg">
        <span><i className="q-traco" />média de 7 dias</span>
        <span><i className="q-ponto" />cada dia</span>
        {h.x.base && <span><i className="q-faixa" />o seu normal, {colado(`${faixaEscrita(h.x).map(v => numero(v)).join(' a ')} ms`)}</span>}
      </p>
      <ComoLer>Cada ponto é a média do dia (SDNN). Quando fica mais alta que o costume, ela acompanha boa recuperação.</ComoLer>
    </div>
  )
}
export function Repouso({ altura }) {
  const e = useLoja()
  const r = repouso(e)
  if (r.vazio) return <SemMedidas>{r.vazio}</SemMedidas>
  return <SerieDiaria pts={r.pts} faixa={faixaDe(r.x.base)} altura={altura} un="bpm" nome={`FC em repouso, ${r.pts.length} dias`} real={e.real} abrir={abrirDia(e)} />
}

/* ------------------------------------------------ dormindo */
const COR = { bom: 'mais', ruim: 'menos' }
function MedidaDaNoite({ id }) {
  const e = useLoja()
  const x = medida(e, id)
  return (
    <div className={cx('b-med', `tom-${x.tom}`)}>
      <header><span>{x.m.nome}</span><Info campo={id} nome={x.m.nome} /></header>
      <p className="b-med-v"><b className="n">{formatar(x.m, x.valor)}</b>{x.valor !== null && <em>{x.m.un}</em>}</p>
      <small className={COR[x.tom]}>{contraONormal(x, vivo(e))}</small>
      {x.base && <Regua x={x} />}
      <Mini pts={serieDe(e, id, 30)} h={34} faixa={faixaDe(x.base)} nome={`${x.m.nome}, 30 dias`} />
    </div>
  )
}
export const Dormindo = () => <div className="b-meds">{DORMINDO.map(id => <MedidaDaNoite key={id} id={id} />)}</div>

/* ------------------------------------------------ hora a hora */
export function HoraAHora({ altura }) {
  const d = horaAHora(useLoja())
  if (d.vazio) return <SemMedidas>{d.vazio}</SemMedidas>
  return (
    <div className="b-grafico">
      <BatimentosPorHora d={d} altura={altura} />
      <p className="b-leg">
        <span><i className="q-traco" />média da hora</span>
        <span><i className="q-banda" />da mínima à máxima</span>
        {d.temNormal && <span><i className="q-costume" />o seu costume no horário</span>}
      </p>
    </div>
  )
}

/* ------------------------------------------------ os avisos do relógio */
const PRIMEIROS = 5
const MAIS = 40
function QuandoFoi({ aviso, e }) {
  const texto = `${dataCurta(aviso.dia, e.real)}${aviso.quando ? `, ${aviso.quando}` : ''}`
  if (!podeAbrir(e, aviso.dia) || aviso.dia === e.dia) return <em className="n">{texto}</em>
  return <B tom="texto" aria-label={`Abrir ${texto}`} onClick={() => acoes.irDia(aviso.dia)}>{texto}</B>
}
/** O filtro e quantos estão à vista moram na loja: girar o iPad monta a tela de novo, e a lista aberta não pode se fechar. */
const guardarAvisos = m => acoes.sub('coracao', m)
function ListaDeAvisos({ lista }) {
  const e = useLoja()
  const { quantos = PRIMEIROS } = e.sub.coracao || {}
  const setQuantos = n => guardarAvisos({ quantos: n })
  const resta = lista.length - quantos
  return (
    <>
      <ul className="z-lista">
        {lista.slice(0, quantos).map(a => <Linha key={a.id} nome={`${a.nome}${a.n > 1 ? ` ×${a.n}` : ''}`} nota={colado(a.diz)}><QuandoFoi aviso={a} e={e} /></Linha>)}
      </ul>
      {lista.length > PRIMEIROS && (
        <p className="b-mais">
          {resta > 0 && <B tom="texto" onClick={() => setQuantos(quantos + MAIS)}>{resta <= MAIS ? `Ver os ${lista.length}` : `Ver mais ${MAIS}`}</B>}
          {quantos > PRIMEIROS && <B tom="texto" onClick={() => setQuantos(PRIMEIROS)}>Mostrar menos</B>}
        </p>
      )}
    </>
  )
}
export function Avisos() {
  const e = useLoja()
  const a = avisos(e)
  if (a.vazio) return <Vazio titulo="Nenhum aviso do relógio">Alerta de batimentos, ritmo irregular, ECG e som alto aparecem aqui quando o relógio registrar.</Vazio>
  // a trilha do coração fica sempre à vista: vazia, ela também responde
  const nomes = Object.fromEntries(Object.entries(TRILHAS).filter(([id]) => id === 'coracao' || a.lista.some(x => x.trilha === id)))
  const opcoes = Object.entries(nomes).map(([id, nome]) => ({ id, nome, nota: a.lista.filter(x => x.trilha === id).length })).filter(o => o.nota)
  const { filtro: pedido = 'todos' } = e.sub.coracao || {}
  const filtro = opcoes.some(o => o.id === pedido) ? pedido : 'todos'
  const quais = filtro === 'todos' ? a.lista : a.lista.filter(x => x.trilha === filtro)
  return (
    <div className="b-log">
      <LinhaDosAvisos lista={a.lista} nomes={nomes} de={a.de} ate={a.ate} dia={e.dia} real={e.real} abrir={abrirDia(e)} />
      {opcoes.length > 1 && <Seg rotulo="Que avisos mostrar" opcoes={[{ id: 'todos', nome: 'Todos', nota: a.lista.length }, ...opcoes]} valor={filtro} onChange={id => guardarAvisos({ filtro: id, quantos: PRIMEIROS })} />}
      <ListaDeAvisos lista={quais} />
      <p className="g-nota">O que o relógio avisou, sem interpretação do app. Nenhum aviso é diagnóstico.</p>
    </div>
  )
}
