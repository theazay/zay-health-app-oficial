// O campo de data da casa, no lugar do calendário do navegador. Digitar é o caminho curto (as barras entram sozinhas);
// o calendário começa pelo ANO quando ainda não há data, porque nascimento é sempre longe.
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { diasNoMes, digitar, isoDe, isoDoTexto, mascarar, textoDe } from '../nucleo/data-campo.js'
import Icone from './icones.jsx'
import { useDesfazer, useFora } from './controles.jsx'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const COLUNAS = { ano: 4, mes: 3, dia: 7 }

function Calendario({ valor, min, max, escolher }) {
  const ref = useRef(null)
  const molde = useRef(null)
  const alvo = valor || max
  const [vendo, setVendo] = useState(valor ? 'dia' : 'ano')
  const [a, setA] = useState(Number(alvo.slice(0, 4)))
  const [m, setM] = useState(Number(alvo.slice(5, 7)))
  const [a0, a1] = [Number(min.slice(0, 4)), Number(max.slice(0, 4))]
  const chave = isoDe(a, m, 1).slice(0, 7)
  // cabe em quem o corta (a janela, ou a página): alinhado ao começo do campo; se passar, ao fim dele; e nunca para fora da borda
  useLayoutEffect(() => {
    const el = ref.current
    const encaixar = () => {
      const campo = el.parentElement.getBoundingClientRect()
      const caixa = (el.closest('.z-jan-c, main') || document.documentElement).getBoundingClientRect()
      const larg = el.getBoundingClientRect().width
      const folga = Math.max(0, Math.min(8, (caixa.width - larg) / 2))
      const x = campo.left + larg <= caixa.right - folga ? campo.left : Math.max(caixa.left + folga, campo.right - larg)
      el.style.left = `${(x - campo.left) * el.offsetWidth / larg}px`          // em monitor grande a interface cresce, e o `left` cresce junto
    }
    encaixar()
    window.addEventListener('resize', encaixar)
    return () => window.removeEventListener('resize', encaixar)
  }, [])
  // Inteiro à vista, ao abrir e a cada troca, já com o lugar das seis semanas que um mês pode ter: quem volta de mês em mês não perde os
  // últimos dias nem vê as setas fugirem de baixo do dedo. O `molde` é esse lugar: não se vê, só faz a janela rolar até caber.
  useLayoutEffect(() => {
    const dias = [...ref.current.querySelectorAll('.dt-dias button')].map(d => d.offsetTop)
    const semanas = new Set(dias).size
    const faltam = semanas ? (6 - semanas) * (dias[dias.length - 1] - dias[dias.length - 8]) : 0
    molde.current.style.height = `calc(${ref.current.offsetHeight + faltam}px + var(--sab) + 8px)`
    molde.current.scrollIntoView({ block: 'nearest' })
  }, [vendo, chave])
  // O foco mora na grade. Trocar o ano, ou chegar ao último mês, tira ou desliga o botão que o tinha; solto na página, as setas
  // trocariam o dia do app e o Esc não fecharia nada.
  useLayoutEffect(() => {
    const el = ref.current
    // a lista de anos abre no escolhido, ou num adulto de uns 35 anos
    const ano = el.querySelector(`[data-ano="${valor ? a : Math.max(a0, a1 - 35)}"]`)
    if (ano) ano.parentElement.scrollTop = ano.offsetTop - ano.parentElement.offsetTop - ano.parentElement.clientHeight / 2 + ano.offsetHeight / 2
    const f = document.activeElement
    if (el.contains(f) && !f.disabled) return
    const alvo = el.querySelector('.dt-grade .on:not(:disabled)') || ano || el.querySelector('.dt-grade button:not(:disabled)')
    if (alvo) alvo.focus({ preventScroll: true })
  }, [vendo, chave])
  const andar = k => { const d = new Date(Date.UTC(a, m - 1 + k, 1)); setA(d.getUTCFullYear()); setM(d.getUTCMonth() + 1) }
  // setas andam na grade (e não trocam o dia do app por baixo)
  const teclas = e => {
    const salto = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUNAS[vendo], ArrowDown: COLUNAS[vendo] }[e.key]
    if (!salto) return
    e.preventDefault()
    e.stopPropagation()
    const bts = [...ref.current.querySelectorAll('.dt-grade button')]
    const i = bts.indexOf(document.activeElement)
    const novo = bts[i < 0 ? 0 : i + salto]
    if (novo && !novo.disabled) novo.focus()
  }
  const op = (id, rot, on, parado, acao, nome, mais) => (
    <button key={id} type="button" className={`dt-op ${on ? 'on' : ''}`} aria-pressed={on} disabled={parado} aria-label={nome} onClick={acao} {...mais}>{rot}</button>
  )
  return (
    <div className="dt-pop" ref={ref} role="dialog" aria-label="Escolher a data" onKeyDown={teclas}>
      <i ref={molde} aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, width: 1, pointerEvents: 'none' }} />
      <div className="dt-topo">
        {vendo === 'dia' && <button type="button" aria-label="Mês anterior" disabled={chave <= min.slice(0, 7)} onClick={() => andar(-1)}><Icone n="esq" /></button>}
        {vendo === 'ano' ? <b>Escolha o ano</b> : (
          <button type="button" className="dt-titulo" aria-label="Trocar o ano" onClick={() => setVendo('ano')}>
            {vendo === 'dia' ? `${MESES[m - 1]} ${a}` : a}<Icone n="baixo" t={15} />
          </button>
        )}
        {vendo === 'dia' && <button type="button" aria-label="Mês seguinte" disabled={chave >= max.slice(0, 7)} onClick={() => andar(1)}><Icone n="dir" /></button>}
      </div>
      {vendo === 'ano' && (
        <div className="dt-grade dt-anos">
          {Array.from({ length: a1 - a0 + 1 }, (_, k) => a0 + k)
            .map(x => op(x, x, !!valor && x === a, false, () => { setA(x); setVendo('mes') }, undefined, { 'data-ano': x }))}
        </div>
      )}
      {vendo === 'mes' && (
        <div className="dt-grade dt-meses">
          {MESES.map((nome, k) => {
            const c = isoDe(a, k + 1, 1).slice(0, 7)
            return op(k, nome.slice(0, 3), (valor || '').slice(0, 7) === c, c < min.slice(0, 7) || c > max.slice(0, 7), () => { setM(k + 1); setVendo('dia') }, nome)
          })}
        </div>
      )}
      {vendo === 'dia' && (
        <>
          <div className="dt-grade dt-dias dt-sem" aria-hidden="true">{'DSTQQSS'.split('').map((s, k) => <span key={k}>{s}</span>)}</div>
          <div className="dt-grade dt-dias">
            {Array.from({ length: diasNoMes(a, m) }, (_, k) => isoDe(a, m, k + 1)).map((iso, k) => op(iso, k + 1, iso === valor, iso < min || iso > max,
              () => escolher(iso), `${k + 1} de ${MESES[m - 1]} de ${a}`, k ? undefined : { style: { gridColumnStart: new Date(`${iso}T12:00:00Z`).getUTCDay() + 1 } }))}
          </div>
        </>
      )}
    </div>
  )
}

/** valor e aoMudar falam AAAA-MM-DD; '' quer dizer "ainda não é uma data". `erro`: o que falta, dito por quem usa o campo. */
export function CampoData({ rotulo, valor, aoMudar, min = '1920-01-01', max, autoComplete = 'off', className = '', dica, erro }) {
  const id = useId()
  const [texto, setTexto] = useState(() => textoDe(valor))
  const [aberto, setAberto] = useState(false)
  const linha = useRef(null)
  const botao = useRef(null)
  const recusou = useRef(null)                               // onde ficou o cursor quando o último algarismo não coube no pedaço
  /** Quem estava no calendário volta ao botão que o abriu. */
  const fechar = useCallback(() => {
    if (document.activeElement.closest('.dt-pop')) botao.current.focus({ preventScroll: true })
    setAberto(false)
  }, [])
  useFora(linha, aberto, fechar)
  useEffect(() => { if (valor && valor !== isoDoTexto(texto)) setTexto(textoDe(valor)) }, [valor])
  const por = t => { setTexto(t); aoMudar(isoDoTexto(t, min, max)) }
  const desfazer = useDesfazer(texto, por)
  const escrever = ({ target: c }) => {
    const algarismo = /\d/.test(c.value[c.selectionStart - 1])
    const nesteLugar = recusou.current === c.selectionStart - 1
    const [t, cursor, ate = cursor] = digitar(c.value, texto, c.selectionStart, nesteLugar)
    recusou.current = t === texto && t !== c.value && (algarismo || nesteLugar) ? cursor : null
    if (t !== c.value) { c.value = t; c.setSelectionRange(cursor, ate) }          // posto pelo React, o cursor iria para o fim
    por(t)
  }
  // '1/5/1990' que sobrou de um conserto ganha os zeros ao sair do campo, ou no Enter
  const completar = () => { const t = mascarar(texto); if (t !== texto) por(t) }
  const invalida = texto.length === 10 && !isoDoTexto(texto, min, max)
  const ruim = invalida || !!erro
  return (
    <div className={`z-campo dt-campo ${ruim ? 'erro' : ''} ${className}`}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="dt-linha" ref={linha}>
        <span className="z-texto-c">
          <input id={id} className="z-texto" inputMode="numeric" placeholder="dd/mm/aaaa" autoComplete={autoComplete} value={texto} onChange={escrever}
            onFocus={() => { recusou.current = null; desfazer.onFocus(); fechar() }} onBlur={completar} onKeyDown={e => { desfazer.onKeyDown(e); if (e.key === 'Enter') completar() }}
            aria-invalid={ruim || undefined} aria-describedby={ruim || dica ? `${id}e` : undefined} />
          <button type="button" ref={botao} className="dt-abrir" aria-label={`Abrir o calendário: ${rotulo}`} aria-expanded={aberto}
            onClick={() => (aberto ? fechar() : setAberto(true))}><Icone n="calendario" t={18} /></button>
        </span>
        {aberto && <Calendario valor={valor} min={min} max={max}
          escolher={iso => { setTexto(textoDe(iso)); aoMudar(iso); fechar(); botao.current.focus() }} />}
      </div>
      {(ruim || dica) && <small id={`${id}e`} role={ruim ? 'alert' : undefined}>{invalida ? 'Essa data não vale aqui. Confira o dia, o mês e o ano.' : erro || dica}</small>}
    </div>
  )
}
