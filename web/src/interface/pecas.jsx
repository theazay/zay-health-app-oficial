// PEÇAS que mais de uma área usa: a medida com o seu normal, a série dela, a lista de fatos.
import React, { useEffect, useRef, useState } from 'react'
import { GUIA } from './guia.js'
import { B, Info } from './controles.jsx'
import { Mini, Regua } from './graficos/base.jsx'
import { faixaDe } from './leituras/base.js'
import { formatar, medida, serieDe } from './leituras/medidas.js'
import { acoes, useLoja } from './loja.js'
import { cx } from './tela.js'

const CLASSE = { bom: 'mais', ruim: 'menos' }
/** Uma medida do dia. `normal`: escreve também o número do seu normal. `serie`: os últimos 30 dias embaixo. `regra`: ver medida(). */
export function Medida({ id, dia, regua = true, serie, info = true, estilo, normal, regra }) {
  const e = useLoja()
  const x = medida(e, id, dia, regra)
  const un = x.m.un && !x.m.fmt ? x.m.un : ''
  const guia = x.m.guia || id
  return (
    <div className={cx('b-med', `tom-${x.tom}`)}>
      <header><span>{x.m.nome}</span>{info && GUIA[guia] && <Info campo={guia} nome={x.m.nome} regra={regra} />}</header>
      <p className="b-med-v"><b className="n">{formatar(x.m, x.valor)}</b>{un && x.valor !== null && <em>{un}</em>}</p>
      <small className={CLASSE[x.tom] || ''}>{x.leitura}{normal && x.base && x.valor !== null && ` (${/seu normal$/.test(x.leitura) ? '' : 'normal '}${x.normalTxt})`}</small>
      {regua && x.base && <Regua x={x} />}
      {serie && <Mini pts={serieDe(e, id, 30)} h={34} faixa={faixaDe(x.base)} estilo={estilo} />}
    </div>
  )
}
export function Medidas({ ids, ...p }) { return <div className="b-meds">{ids.map(id => <Medida key={id} id={id} {...p} />)}</div> }

/** [{ nome, v, nota?, id? }] em colunas. `id` põe o "i" do guia. */
export function Fatos({ fatos }) {
  return (
    <dl className="b-fatos">
      {fatos.map(f => <div key={f.nome}><dt>{f.nome}{f.id && <Info campo={f.id} nome={f.nome} />}</dt><dd className="n">{f.v}</dd>{f.nota && <small>{f.nota}</small>}</div>)}
    </dl>
  )
}

/** Copia `texto`. Onde o navegador não deixa, `semCopiar` decide o que fazer (o normal é avisar). */
export function Copiar({ texto, nome, semCopiar, ...p }) {
  const [copiou, setCopiou] = useState(false)
  const espera = useRef(0)
  useEffect(() => () => clearTimeout(espera.current), [])
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      if (semCopiar) semCopiar()
      else acoes.avisar('Este navegador não deixou copiar. Selecione o texto e copie.', { erro: true })
      return
    }
    setCopiou(true)
    clearTimeout(espera.current)
    espera.current = setTimeout(() => setCopiou(false), 1800)
  }
  return <B icone={copiou ? 'certo' : 'copiar'} aria-label={copiou ? 'Copiado' : `Copiar ${nome}`} onClick={copiar} {...p}>{copiou ? 'Copiado' : 'Copiar'}</B>
}

/** As primeiras `n` linhas e um "Ver todas". `desenhar(item, k)` devolve um <Linha>. */
export function ListaCurta({ itens, n = 6, todas = 'Ver todos', desenhar }) {
  const [tudo, setTudo] = useState(false)
  const cabe = itens.length <= n + 1                      // esconder uma linha só para pôr um botão no lugar não ajuda
  return (
    <>
      <ul className="z-lista">{(tudo || cabe ? itens : itens.slice(0, n)).map(desenhar)}</ul>
      {!cabe && <B onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `${todas} (${itens.length})`}</B>}
    </>
  )
}
