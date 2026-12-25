// As seções de "Dormi bem?" (a noite, o seu normal, as fases) e de "Durmo na mesma hora?" (60 noites, as últimas 14).
import React from 'react'
import { B, Info, Vazio } from '../../controles.jsx'
import { dataCurta, duracaoH, maiuscula, numero } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { useToque } from '../../movimento.js'
import { paraToque } from '../../toque.js'
import { Fita, NoitesPorFase, SessentaNoites } from './graficos.jsx'
import { aSemana, horarios, noiteMedida, normaisDaNoite, podeAbrir, ultimaMedida, ultimasNoites } from './leituras.js'

/** Abre "Dormi bem?" naquela noite. Dia sem noite não abre: não haveria o que mostrar. */
const abrirNoite = e => dia => { if (podeAbrir(e, dia)) acoes.irDia(dia, 'dormi') }
/** A nota que ensina a ler, no jeito do aparelho (mouse ou dedo), e o que mais houver a dizer. */
const ensina = toque => maiuscula((toque ? paraToque : String)('passe o mouse para ler cada noite, clique para abrir.'))
const ComoLer = ({ children }) => <p className="g-nota">{ensina(useToque())} {children}</p>

/* ------------------------------------------------ Dormi bem? */
export function ANoite({ altura }) {
  const x = noiteMedida(useLoja())
  if (!x.blocos.length) return <p className="z-p z-fraco">As fases desta noite não vieram nos trechos do relógio.</p>
  return <Fita blocos={x.blocos} altura={altura} />
}
const SEM_NOITE = {
  'na-cama': ['Sem fases nesta noite', 'O iPhone só sabe a hora em que você deitou e levantou. Dormindo com o relógio no pulso, as fases aparecem aqui.'],
  'nao-chegou': ['A noite ainda não chegou', 'Se você dormiu com o relógio, os horários e as fases aparecem aqui assim que ela chegar.'],
  sem: ['Noite sem medida', 'Se você dormiu com o relógio, ela pode chegar na próxima sincronização.'],
}
/** O dia não tem noite medida: diz o que falta e leva à última que tem. */
export function SemNoite({ estado }) {
  const e = useLoja()
  const ultima = ultimaMedida(e)
  const [titulo, texto] = SEM_NOITE[estado]
  return (
    <Vazio titulo={titulo} acao={ultima && <B depois="dir" onClick={() => acoes.irDia(ultima)}>Ver a noite de {dataCurta(ultima, e.real)}</B>}>
      {texto}
    </Vazio>
  )
}
/** Três linhas: o nome, o seu normal e onde esta noite ficou. */
export function OSeuNormal() {
  return (
    <ul className="z-lista b-normais">
      {normaisDaNoite(useLoja()).map(x => (
        <li key={x.id}>
          <span className="b-normais-n">{x.nome}<Info campo={x.id} nome={x.nome} /></span>
          <span className="b-normais-v"><b className="n">{x.v}</b><small>{x.nota}</small></span>
        </li>
      ))}
    </ul>
  )
}

export function Fases() {
  const { fases } = noiteMedida(useLoja())
  const maior = Math.max(0.01, ...fases.map(f => Math.max(f.h, f.normal || 0)))
  return (
    <ul className="b-fases">
      {fases.map(f => (
        <li key={f.id}>
          <span><i className={`f-${f.id}`} />{f.nome}</span>
          <u><i className={`f-${f.id}`} style={{ width: `${(f.h / maior) * 100}%` }} />{f.normal !== null && <s style={{ left: `${(f.normal / maior) * 100}%` }} />}</u>
          <b className="n">{f.txt}</b>
          <small>{f.parte !== null && `${numero(f.parte * 100)}% da noite`}{f.normal !== null && <><br />normal {duracaoH(f.normal)}</>}</small>
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------ Durmo na mesma hora? */
export function Regularidade({ altura }) {
  const e = useLoja()
  const h = horarios(e)
  return (
    <div className="b-regular">
      <SessentaNoites h={h} altura={altura} real={e.real} abrir={abrirNoite(e)} />
      <p className="b-leg">
        <span><i className="q-semana" />{aSemana(e)}</span>
        {h.janela && <span><i className="q-faixa" />o seu costume</span>}
        {h.temNaCama && <span><i className="q-cama" />só na cama (iPhone)</span>}
      </p>
      <ComoLer>{h.indice !== null && 'No índice, 100 é dormir e acordar sempre na mesma hora.'}</ComoLer>
    </div>
  )
}
export function UltimasNoites({ altura }) {
  const e = useLoja()
  const u = ultimasNoites(e)
  const tem = new Set(u.noites.flatMap(n => n.partes.map(p => p.id)))
  return (
    <div className="b-regular">
      <NoitesPorFase u={u} altura={altura} real={e.real} abrir={abrirNoite(e)} />
      <p className="b-leg">
        {[['acordado', 'Acordado'], ['rem', 'REM'], ['core', 'Essencial'], ['semfase', 'Dormindo, sem fase'], ['profundo', 'Profundo'], ['cama', 'Só na cama (iPhone)']]
          .filter(([id]) => tem.has(id)).map(([id, nome]) => <span key={id}><i className={`f-${id}`} />{nome}</span>)}
        {u.faixa && <span><i className="q-faixa" />o seu normal dormindo</span>}
      </p>
    </div>
  )
}
