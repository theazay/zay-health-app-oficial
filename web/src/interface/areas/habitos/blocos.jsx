// As seções de "O que falta hoje?": anéis, passos, movimento, jeito de andar, som e atenção plena.
import React, { useState } from 'react'
import { B, Info, Vazio } from '../../controles.jsx'
import { Barras } from '../../graficos/base.jsx'
import { dataCurta, diaCurto, haQuanto, numero } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { Medida } from '../../pecas.jsx'
import { useTela } from '../../tela.js'
import { lerRascunho } from '../../../nucleo/rascunho.js'
import Aneis from './grafico.jsx'
import { REGRA, aneis, atencaoPlena, ausente, avisosDeSom, nadaNoMes, noDia, passos, semAneis } from './leituras.js'
import { hojeJaTemAneis } from './respostas.js'

/* ------------------------------------------------ anéis */
/** Se ficou uma meta digitada sem salvar, o botão leva de volta a ela. */
const BotaoDasMetas = () => <B onClick={() => acoes.abrir('aneis')}>{lerRascunho('hab-metas-aberto') ? 'Continuar as metas' : 'Mudar as metas'}</B>

export function AneisBloco() {
  const e = useLoja()
  const t = useTela()
  const a = aneis(e)
  if (!a.medidos) return <div className="b-aneis"><p className="z-p">{semAneis(e)}</p><footer><BotaoDasMetas /></footer></div>
  return (
    <div className="b-aneis">
      <Aneis lista={a.lista} tamanho={t.estreita ? 116 : 150} />
      <ul>
        {a.lista.map(x => (
          <li key={x.id} className={`an-${x.id}`}>
            <i />
            <span><span>{x.nome}<Info campo={x.campo} nome={x.nome} regra={{ ...REGRA, valor: x.valor }} /></span><small>{x.nota}</small></span>
            <b className="n">{x.valorTxt}<em>{x.meta ? ` de ${numero(x.meta)}` : ''} {x.un}</em></b>
          </li>
        ))}
      </ul>
      <footer><BotaoDasMetas /><p className="z-p z-fraco">{a.origem.texto}</p></footer>
    </div>
  )
}

/* ------------------------------------------------ passos */
function PassosPorHora({ p, altura }) {
  const itens = p.horas.map(q => ({ v: q.v, rot: `${q.h}h`, nome: q.nome }))
  return <Barras altura={altura} itens={itens} cada={6} sel={p.pico.h} nome="Passos por hora" fmt={v => `${numero(v)} passos`} />
}
/** Dia sem a conta por hora: as duas últimas semanas dizem se foi muito ou pouco. */
function PassosPorDia({ p, altura }) {
  const e = useLoja()
  const itens = p.quinzena.map(q => ({ v: q.v, rot: String(Number(q.dia.slice(8))), nome: diaCurto(q.dia), dia: q.dia }))
  return (
    <>
      <Barras altura={altura} itens={itens} cada={2} sel={itens.length - 1} nome="Passos nos últimos 14 dias" fmt={v => `${numero(v)} passos`}
        aoClicar={q => { if (e.dados.dias[q.dia]) acoes.irDia(q.dia) }} />
      <p className="g-nota">As duas últimas semanas: este dia não tem a conta por hora.</p>
    </>
  )
}
export function Passos() {
  const p = passos(useLoja())
  const altura = 180
  if (p.porHora) return <PassosPorHora p={p} altura={altura} />
  return p.temQuinzena ? <PassosPorDia p={p} altura={altura} /> : null
}

/* ------------------------------------------------ medidas contra o normal */
/**
 * Cada medida com o número do normal; enquanto o dia não acaba, a régua basta. Embaixo, o que hoje faltou e já foi medido.
 * `barras`: as medidas que não vêm todo dia, em que uma linha ligaria pontos que não existem.
 */
function Quadros({ ids, avisar = [], barras = [] }) {
  const e = useLoja()
  const faltas = avisar.map(id => ausente(e, id)).filter(Boolean)
  return (
    <>
      <div className="b-meds">{ids.map(id => <Medida key={id} id={id} serie regra={REGRA} normal={noDia(e, id).lado !== 'parcial'} estilo={barras.includes(id) ? 'barras' : undefined} />)}</div>
      {faltas.map(t => <p key={t} className="z-p z-fraco">{t}</p>)}
    </>
  )
}
const MOVIMENTO = ['distanciaKm', 'andares', 'emPeMin', 'luzDiaMin']
export const Movimento = () => <Quadros ids={MOVIMENTO} barras={MOVIMENTO} avisar={['luzDiaMin']} />

const MARCHA = ['velocidadeCaminhada', 'passadaCm', 'apoioDuplo', 'assimetria']
export function Marcha() {
  const e = useLoja()
  if (nadaNoMes(e, MARCHA)) return <Vazio titulo="Sem medida do jeito de andar">O iPhone mede quando você caminha com ele no bolso.</Vazio>
  return <Quadros ids={MARCHA} />
}

/* ------------------------------------------------ som */
/** As primeiras da lista e um botão para o resto. */
function Lista({ itens, n = 4, children }) {
  const [tudo, setTudo] = useState(false)
  return (
    <>
      <ul className="hab-lista">{(tudo ? itens : itens.slice(0, n)).map(children)}</ul>
      {itens.length > n && <B tom="texto" className="hab-todas" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : 'Ver todas as datas'}</B>}
    </>
  )
}
function Aviso({ x }) {
  const e = useLoja()
  const aberto = x.dia === e.dia
  const quando = `${dataCurta(x.dia, e.real)}${x.quando ? `, ${x.quando}` : ''}`
  const linha = <><span><b>{x.nome}{x.n > 1 ? ` ×${x.n}` : ''}</b><small>{x.detalhe}</small></span><small>{quando}</small></>
  if (!x.abre || aberto) return <li className={aberto ? 'aberto' : undefined} aria-current={aberto ? 'date' : undefined}>{linha}</li>
  return <li><button type="button" aria-label={`${x.nome}${x.n > 1 ? `, ${x.n} vezes` : ''}, ${quando}. Abrir esse dia`} onClick={() => acoes.irDia(x.dia)}>{linha}</button></li>
}
export function Som() {
  const avisos = avisosDeSom(useLoja())
  return (
    <>
      <Quadros ids={['ruido', 'fones']} barras={['fones']} avisar={['fones']} />
      {avisos.length ? <Lista itens={avisos}>{x => <Aviso key={x.id} x={x} />}</Lista> : <p className="z-p z-fraco">Nenhum aviso de som alto.</p>}
    </>
  )
}

/* ------------------------------------------------ atenção plena */
export function Plena() {
  const e = useLoja()
  const { lista, frase } = atencaoPlena(e)
  return (
    <>
      <p className="z-p">{frase}</p>
      {lista.length > 0 && (
        <Lista itens={lista}>
          {x => <li key={x.id}><b>{dataCurta(x.dia, e.real)}{x.quando ? `, ${x.quando}` : ''}{x.n > 1 ? ` ×${x.n}` : ''}</b><small>{haQuanto(x.dia, e.dia)}</small></li>}
        </Lista>
      )}
    </>
  )
}

/* ------------------------------------------------ o que dá para fazer agora */
export function Botoes() {
  const e = useLoja()
  return (
    <div className="acao">
      <button type="button" onClick={() => acoes.agua(250)}>+250 ml</button>
      <button type="button" onClick={() => acoes.agua(500)}>+500 ml</button>
      <button type="button" onClick={() => acoes.abrir('refeicao')}>Registrar refeição</button>
      {hojeJaTemAneis(e) && <button type="button" onClick={() => acoes.irDia(e.real)}>Ver os anéis de hoje</button>}
    </div>
  )
}
