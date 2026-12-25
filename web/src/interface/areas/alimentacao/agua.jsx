// A ÁGUA na tela: o copo com a linha do ritmo, o que já foi anotado, e os jeitos de somar mais um copo.
import React, { useState } from 'react'
import { B, Campo, Texto, num } from '../../controles.jsx'
import { asHoras, colado, dataCurta, litros, numero, relogioDe } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { useGravar } from '../../acao.js'
import { agua, bebidoEMeta, diaPassado, horaDaMeta, origemDaMeta, porCentoDaMeta } from './leituras.js'
import { comi } from './respostas.js'

const COPOS = [[200, 'Xícara'], [250, 'Copo'], [300, 'Copo grande'], [500, 'Garrafa']]
/** Os limites do servidor para um registro de água. */
const MENOR = 10
const MAIOR = 3000
const PRIMEIROS = 4

/** O copo enche até o que já foi bebido; a linha marca onde o ritmo pediria agora. */
function Copo({ a }) {
  const cheio = Math.min(1, a.fr)
  const linha = a.ritmo && !a.batida ? Math.min(1, a.ritmo.esperadoMl / a.meta.metaMl) : null
  return (
    <div className="b-copo" aria-hidden="true">
      <i style={{ transform: `scaleY(${cheio})` }} />
      {linha !== null && linha > 0 && <u style={{ bottom: `${linha * 100}%` }} />}
    </div>
  )
}
function Quanto({ a }) {
  // nada anotado não é "0 ml bebidos": aí o número grande é o da meta
  if (!a.lista.length) return <p className="b-agua-v"><b className="n">{colado(a.metaTxt)}</b><span>é a meta do dia</span></p>
  const [ml, meta] = bebidoEMeta(a.ml, a.meta.metaMl)
  return <p className="b-agua-v"><b className="n">{colado(ml)}</b><span className="n">de {colado(meta)}</span></p>
}

export function ListaAgua({ a, quantas = PRIMEIROS }) {
  const [todas, setTodas] = useState(false)
  // o último copo em cima: é o que se apaga quando o dedo errou
  const lista = [...a.lista].reverse()
  if (!lista.length) return null
  return (
    <div className="ali-vezes">
      <ul className="z-lista z-agua-l">
        {(todas ? lista : lista.slice(0, quantas)).map(x => (
          <li key={x.id}>
            <span className="n">{x.hora}</span>
            <b className="n">{numero(x.ml)} ml</b>
            <B tom="texto" icone="lixo" aria-label={`Apagar ${numero(x.ml)} ml, ${x.hora}`} onClick={() => acoes.apagarAgua(x.id)} />
          </li>
        ))}
      </ul>
      {lista.length > quantas && (
        <B tom="texto" className="ali-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${lista.length} vezes`}</B>
      )}
    </div>
  )
}

/**
 * O que o número grande não diz: a porcentagem, o que é a linha do copo e a hora em que a meta fecha. `por` é a frase da
 * resposta: a hora que ela já disse não se repete aqui. Sem água anotada, quanto o ritmo pede está nos lembretes.
 */
export function sobreOCopo(e, a, por) {
  const { ritmo } = a
  const comeco = a.lista.length ? `${numero(porCentoDaMeta(a))}% da meta.` : 'Nenhuma água anotada.'
  if (!ritmo || a.batida) return comeco
  const linha = ritmo.esperadoMl > 0 ? ` A linha no copo é o ritmo${a.lista.length ? `: ${litros(ritmo.esperadoMl)}` : ''} a esta hora.` : ''
  const fecha = e.agoraMin < ritmo.ateMin && !por.includes(relogioDe(ritmo.ateMin)) ? ` A meta fecha ${asHoras(horaDaMeta(a))}.` : ''
  return colado(`${comeco}${linha}${fecha}`)
}
/** A seção da resposta. A frase do ritmo já está no bloco de cor: aqui ficam a conta da meta e a lista. */
export function Agua() {
  const e = useLoja()
  const a = agua(e)
  return (
    <div className="b-agua">
      <Copo a={a} />
      <div>
        <Quanto a={a} />
        <p className="z-p">{sobreOCopo(e, a, comi(e).por)}</p>
        <p className="z-p z-fraco">{origemDaMeta(a.meta)}</p>
        <div className="z-acoes">
          <B icone="lapis" onClick={() => acoes.abrir('metas')}>Mudar a meta</B>
          {a.meta.modo === 'peso' && a.meta.pesoKg === null && <B icone="balanca" onClick={() => acoes.abrir('peso')}>Registrar peso</B>}
        </div>
      </div>
      <ListaAgua a={a} />
    </div>
  )
}

/** Os botões do bloco de cor: um toque, um copo. */
export function BotoesAgua() {
  return (
    <div className="acao">
      <button type="button" onClick={() => acoes.agua(250)}>Copo, 250 ml</button>
      <button type="button" onClick={() => acoes.agua(500)}>Garrafa, 500 ml</button>
      <button type="button" className="ali-outro" onClick={() => acoes.abrir('agua')}>Outro valor</button>
    </div>
  )
}

/** Quantidade digitada: Enter soma, e o que foi escrito só some quando gravou. */
function OutroValor() {
  const [txt, setTxt] = useState('')
  const { indo, erro, setErro, gravar } = useGravar()
  const somar = async ev => {
    ev.preventDefault()
    const ml = num(txt)
    if (ml === null || Math.round(ml) < MENOR || ml > MAIOR) { setErro(`Digite de ${MENOR} a ${numero(MAIOR)} ml.`); return }
    if (await gravar(() => acoes.agua(ml)) !== null) setTxt('')
  }
  return (
    <form onSubmit={somar} noValidate>
      <Campo rotulo="Outro valor" erro={erro}>
        {(id, aria) => (
          <div className="z-junto">
            <Texto id={id} {...aria} valor={txt} onChange={v => { setTxt(v); setErro('') }}
              numerico un="ml" enterKeyHint="done" maxLength={5} placeholder="330" />
            <B tipo="submit" tom={txt ? 'cheio' : 'linha'} disabled={indo || !txt}>{indo ? 'Somando…' : 'Somar'}</B>
          </div>
        )}
      </Campo>
    </form>
  )
}
export function SomarAgua() {
  const e = useLoja()
  const a = agua(e)
  return (
    <div className="ali-somar">
      <Quanto a={a} />
      {diaPassado(e) && <p className="z-p z-fraco">Lançando em {dataCurta(e.diaD, e.real)}, um dia que já passou: a hora entra como 12:00.</p>}
      <div className="ali-copos">
        {COPOS.map(([ml, nome]) => (
          <button key={ml} type="button" aria-label={`Somar ${ml} ml, ${nome.toLowerCase()}`} onClick={() => acoes.agua(ml)}>
            <b className="n">{ml} ml</b><small>{nome}</small>
          </button>
        ))}
      </div>
      <OutroValor />
    </div>
  )
}
export function JanelaAgua() {
  const e = useLoja()
  const a = agua(e)
  return (
    <div className="z-form ali-agua">
      <SomarAgua />
      {a.lista.length > 0 && <section><h3>Já anotado</h3><ListaAgua a={a} quantas={6} /></section>}
    </div>
  )
}
