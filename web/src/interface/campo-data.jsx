// O campo de data da casa, no lugar do calendário do navegador. Digitar é o caminho curto (as barras entram
// sozinhas); o calendário começa pelo ANO quando ainda não há data, porque nascimento é sempre longe.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { diasNoMes, isoDe, isoDoTexto, mascarar, textoDe } from '../nucleo/data-campo.js'
import { SEMANA_CURTA, mesCurto, mesLongo } from './dados.js'
import { Icone } from './icones.jsx'
import { useFora } from './pecas.jsx'
import './campo-data.css'

const COLUNAS = { ano: 4, mes: 3, dia: 7 }

function Calendario({ valor, min, max, escolher, fechar }) {
  const ref = useFora(true, fechar)
  const alvo = valor || max
  const [vendo, setVendo] = useState(valor ? 'dia' : 'ano')
  const [a, setA] = useState(Number(alvo.slice(0, 4)))
  const [m, setM] = useState(Number(alvo.slice(5, 7)))
  const [a0, a1] = [Number(min.slice(0, 4)), Number(max.slice(0, 4))]
  const chave = isoDe(a, m, 1).slice(0, 7)

  // cabe na tela: abre para a esquerda quando o campo está encostado na direita
  const [direita, setDireita] = useState(false)
  useLayoutEffect(() => {
    const r = ref.current.getBoundingClientRect()
    if (r.right > document.documentElement.clientWidth - 8) setDireita(true)
    ref.current.scrollIntoView({ block: 'nearest' })
  }, [])
  // a lista de anos abre no escolhido, ou num adulto de uns 35 anos
  useLayoutEffect(() => {
    if (vendo !== 'ano') return
    const lista = ref.current.querySelector('.dt-anos')
    const el = lista.querySelector(`[data-ano="${valor ? a : Math.max(a0, a1 - 35)}"]`)
    if (el) lista.scrollTop = el.offsetTop - lista.offsetTop - lista.clientHeight / 2 + el.offsetHeight / 2
  }, [vendo])

  const andar = k => {
    const d = new Date(Date.UTC(a, m - 1 + k, 1))
    setA(d.getUTCFullYear()); setM(d.getUTCMonth() + 1)
  }
  // setas andam na grade (e não trocam o dia do app por baixo)
  const teclas = e => {
    const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUNAS[vendo], ArrowDown: COLUNAS[vendo] }[e.key]
    if (!salto) return
    e.preventDefault()
    const bts = [...ref.current.querySelectorAll('.dt-grade button')]
    const i = bts.indexOf(document.activeElement)
    const novo = bts[i < 0 ? 0 : i + salto]
    if (novo && !novo.disabled) novo.focus()
  }
  const op = (id, rot, on, parado, acao, nome, mais) => (
    <button key={id} type="button" className={`dt-op ${on ? 'on' : ''}`} aria-pressed={on} disabled={parado} aria-label={nome} onClick={acao} {...mais}>{rot}</button>
  )
  return (
    <div className={`pop fu-pop dt-pop ${direita ? 'a-direita' : ''}`} ref={ref} role="dialog" aria-label="Escolher a data" onKeyDown={teclas}>
      <div className="cal-topo">
        {vendo === 'dia' && <button type="button" className="bt-ic" aria-label="Mês anterior" disabled={chave <= min.slice(0, 7)} onClick={() => andar(-1)}><Icone nome="seta-esq" /></button>}
        {vendo === 'ano' ? <span className="cal-mes dt-titulo">Escolha o ano</span>
          : <button type="button" className="cal-mes dt-titulo" aria-label="Trocar o ano" onClick={() => setVendo('ano')}>{vendo === 'dia' ? `${mesLongo(m - 1)} ${a}` : a}<Icone nome="seta-baixo" tamanho={14} /></button>}
        {vendo === 'dia' && <button type="button" className="bt-ic" aria-label="Mês seguinte" disabled={chave >= max.slice(0, 7)} onClick={() => andar(1)}><Icone nome="seta-dir" /></button>}
      </div>
      {vendo === 'ano' && (
        <div className="dt-grade dt-anos">
          {Array.from({ length: a1 - a0 + 1 }, (_, k) => a0 + k).map(x => op(x, x, !!valor && x === a, false, () => { setA(x); setVendo('mes') }, undefined, { 'data-ano': x }))}
        </div>
      )}
      {vendo === 'mes' && (
        <div className="dt-grade dt-meses">
          {Array.from({ length: 12 }, (_, k) => k + 1).map(x => {
            const c = isoDe(a, x, 1).slice(0, 7)
            return op(x, mesCurto(x - 1), valor.slice(0, 7) === c, c < min.slice(0, 7) || c > max.slice(0, 7), () => { setM(x); setVendo('dia') }, mesLongo(x - 1))
          })}
        </div>
      )}
      {vendo === 'dia' && (
        <>
          <div className="cal-grade" aria-hidden="true">{SEMANA_CURTA.map((s, k) => <span key={k} className="cal-sem">{s}</span>)}</div>
          <div className="dt-grade dt-dias">
            {Array.from({ length: diasNoMes(a, m) }, (_, k) => isoDe(a, m, k + 1)).map((iso, k) => op(iso, k + 1, iso === valor, iso < min || iso > max,
              () => escolher(iso), `${k + 1} de ${mesLongo(m - 1)} de ${a}`, k ? undefined : { style: { gridColumnStart: new Date(`${iso}T12:00:00Z`).getUTCDay() + 1 } }))}
          </div>
        </>
      )}
    </div>
  )
}

/** valor e aoMudar falam AAAA-MM-DD; '' quer dizer "ainda não é uma data". `className` traz o estilo do formulário. */
export function CampoData({ rotulo, valor, aoMudar, min = '1920-01-01', max, autoComplete = 'off', className = '' }) {
  const id = useId()
  const [texto, setTexto] = useState(() => textoDe(valor))
  const [aberto, setAberto] = useState(false)
  const botao = useRef(null)
  const fechar = useCallback(() => setAberto(false), [])
  useEffect(() => { if (valor && valor !== isoDoTexto(texto)) setTexto(textoDe(valor)) }, [valor])
  const digitar = e => {
    const t = mascarar(e.target.value)
    setTexto(t)
    aoMudar(isoDoTexto(t, min, max))
  }
  const ruim = texto.length === 10 && !isoDoTexto(texto, min, max)
  return (
    <div className={`dt-campo ${className}`}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="dt-linha">
        <input id={id} className="dt-texto num" inputMode="numeric" placeholder="dd/mm/aaaa" autoComplete={autoComplete}
          value={texto} onChange={digitar} aria-invalid={ruim} aria-describedby={ruim ? `${id}e` : undefined} />
        <button type="button" ref={botao} className={`bt-ic dt-abrir ${aberto ? 'on' : ''}`} aria-label={`Abrir o calendário: ${rotulo}`} aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}><Icone nome="calendario" tamanho={17} /></button>
        {aberto && <Calendario valor={valor} min={min} max={max} fechar={fechar}
          escolher={iso => { setTexto(textoDe(iso)); aoMudar(iso); fechar(); botao.current.focus() }} />}
      </div>
      {ruim && <small id={`${id}e`} className="dt-erro">Essa data não vale aqui. Confira o dia, o mês e o ano.</small>}
    </div>
  )
}
