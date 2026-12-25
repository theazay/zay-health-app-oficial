// CONTROLES da casa: nenhum controle nativo à vista, tudo com teclado e com alvo grande no toque.
import React, { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Icone from './icones.jsx'
import { GUIA } from './guia.js'
import { NIVEL, abreDia, calendario, diaCurto, mesAnterior, mesSeguinte, ultimoDia } from './leituras/base.js'
import { acoes, useLoja } from './loja.js'
import { cx } from './tela.js'
import { comDedo } from './toque.js'

/** Quando foi o último clique na página, e se este já é outro gesto: dentro do tempo do duplo clique do Windows, ainda é o mesmo. */
export let clique = 0
if (typeof document !== 'undefined') document.addEventListener('click', ev => { clique = ev.timeStamp }, { capture: true, passive: true })
export const outroGesto = (clicou, antes) => clicou - antes > 500

/** Botão. tom: 'linha' | 'cheio' (a ação da tela, uma só) | 'texto' | 'perigo'. Só ícone: passe aria-label. A lixeira é `data-some` (movimento.js). */
export function B({ tom = 'linha', icone, depois, children, className, tipo = 'button', ...p }) {
  return (
    <button type={tipo} className={cx('z-b', `z-b-${tom}`, !children && 'z-b-so', className)} data-some={icone === 'lixo' || undefined} {...p}>
      {icone && <Icone n={icone} t={18} />}
      {children && <span>{children}</span>}
      {depois && <Icone n={depois} t={16} />}
    </button>
  )
}
/** O "i" ao lado do nome de uma medida: abre "o que é isso?" por cima do que estiver aberto. */
export function Info({ campo, nome, regra }) {
  if (!GUIA[campo]) return null
  return <button type="button" className="z-info" aria-label={`O que é ${nome || 'isso'}?`} onClick={() => acoes.abrir('guia', { campo, regra, empilha: true })}><Icone n="info" t={17} /></button>
}

/** De que lado ainda há opção escondida: o CSS desfaz essa ponta, para ninguém achar que a lista acaba ali. */
function marcarPontas(c) {
  c.toggleAttribute('data-antes', c.scrollLeft > 4)
  c.toggleAttribute('data-depois', c.scrollWidth - c.clientWidth - c.scrollLeft > 4)
}
/** Escolha entre poucas opções: [{ id, nome, nota? }]. Com mouse, as que não cabem descem de linha; com o dedo, a fita corre de lado.
 *  Com `nota`, o nome falado leva vírgula: sem ela o leitor de tela diz "Todos67". */
export function Seg({ opcoes, valor, onChange, rotulo, className }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const c = ref.current
    const a = c && c.querySelector('[aria-selected=true]')
    if (a && c.scrollWidth > c.clientWidth) c.scrollLeft = a.offsetLeft - c.clientWidth / 2 + a.offsetWidth / 2
    marcarPontas(c)
  }, [valor, opcoes.length])
  // girar o iPhone muda o que cabe
  useEffect(() => {
    const vigia = new ResizeObserver(() => { if (ref.current) marcarPontas(ref.current) })
    vigia.observe(ref.current)
    return () => vigia.disconnect()
  }, [])
  const i = opcoes.findIndex(o => o.id === valor)
  const tecla = ev => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    onChange(opcoes[(Math.max(0, i) + d + opcoes.length) % opcoes.length].id)
    setTimeout(() => { const a = ref.current && ref.current.querySelector('[aria-selected=true]'); if (a) a.focus() }, 0)
  }
  return (
    <div className={cx('z-seg', className)} role="tablist" aria-label={rotulo} ref={ref} onKeyDown={tecla} onScroll={ev => marcarPontas(ev.currentTarget)}>
      {opcoes.map((o, k) => (
        <button key={o.id} type="button" role="tab" aria-selected={o.id === valor} tabIndex={k === Math.max(0, i) ? 0 : -1} onClick={() => onChange(o.id)}
          aria-label={o.nota != null ? `${o.nome}, ${o.nota}` : undefined}>
          {o.nome}{o.nota != null && <em>{o.nota}</em>}
        </button>
      ))}
    </div>
  )
}
/** Escolha entre opções que quebram a linha: [{ id, nome }]. */
export function Fichas({ opcoes, valor, onChange, rotulo }) {
  const ref = useRef(null)
  const i = opcoes.findIndex(o => o.id === valor)
  const tecla = ev => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    const bts = ref.current.querySelectorAll('button')
    const k = [...bts].indexOf(document.activeElement)
    const alvo = bts[(k + d + bts.length) % bts.length]
    alvo.focus()
    alvo.click()
  }
  return (
    <div className="z-fichas" role="radiogroup" aria-label={rotulo} ref={ref} onKeyDown={tecla}>
      {opcoes.map((o, k) => (
        <button key={o.id} type="button" role="radio" aria-checked={o.id === valor} tabIndex={k === Math.max(0, i) ? 0 : -1} onClick={() => onChange(o.id)}>
          {o.nome}{o.nota != null && <b> {o.nota}</b>}
        </button>
      ))}
    </div>
  )
}
/** O Enter que continua preso repete sozinho: abriria a pergunta e já responderia que sim, ou ligaria e desligaria sem parar. Cada
 *  resposta pede um aperto só dela. */
const semRepetir = ev => { if (ev.key === 'Enter' && ev.repeat) ev.preventDefault() }
/** Liga e desliga. Sem `rotulo` visível, passe `nome` (o leitor de tela precisa). Enquanto grava só se diz desligada: desligada de
 *  verdade, ela largaria o foco na página, e a seta seguinte trocaria o dia do app. */
export function Chave({ ligado, onChange, rotulo, nota, nome, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={!!ligado} aria-label={rotulo ? undefined : nome} aria-disabled={disabled || undefined}
      className={cx('z-chave', !rotulo && 'so')} onClick={() => { if (!disabled) onChange(!ligado) }} onKeyDown={semRepetir}>
      {rotulo && <span><b>{rotulo}</b>{nota && <small>{nota}</small>}</span>}
      <i aria-hidden="true" />
    </button>
  )
}

/**
 * Um campo com rótulo, dica e erro. `children` como função: recebe o id e os aria para pôr no controle, e o rótulo é dele.
 * Sem função, são vários controles (ícones, dias, uma lista de marcar): o rótulo e o erro são do grupo inteiro.
 */
export function Campo({ rotulo, dica, erro, children, className }) {
  const id = useId()
  const nota = erro || dica
  const um = typeof children === 'function'
  const dito = nota ? `${id}n` : undefined
  return (
    <div className={cx('z-campo', erro && 'erro', className)} {...(um ? null : { role: 'group', 'aria-labelledby': id, 'aria-describedby': dito })}>
      {um ? <label htmlFor={id}>{rotulo}</label> : <span id={id} className="z-rot">{rotulo}</span>}
      {um ? children(id, { 'aria-describedby': dito, 'aria-invalid': erro ? true : undefined }) : children}
      {nota && <small id={dito} role={erro ? 'alert' : undefined}>{nota}</small>}
    </div>
  )
}
/** Texto de uma linha (ou de várias, com `linhas`). `numerico`: teclado de número e só dígitos, vírgula e ponto. */
export function Texto({ valor, onChange, un, numerico, linhas, tipo = 'text', ...p }) {
  if (linhas) return <textarea className="z-texto" rows={linhas} value={valor} onChange={e => onChange(e.target.value)} {...p} />
  return (
    <span className="z-texto-c">
      <input className="z-texto" type={tipo} inputMode={numerico ? 'decimal' : undefined} autoComplete="off" value={valor}
        onChange={e => onChange(numerico ? e.target.value.replace(/[^\d.,]/g, '') : e.target.value)} {...p} />
      {un && <em>{un}</em>}
    </span>
  )
}
/** '1.900' → 1900 · '1.900,5' → 1900.5 · '78,4' e '78.4' → 78.4 · o que não for número → null */
export function num(v) {
  let t = String(v ?? '').trim()
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
/**
 * '1230' → '12:30' enquanto se digita (o teclado de números do iPhone não tem dois-pontos). `antes`: o que estava no campo.
 * Com os dois-pontos no lugar, mexer num lado não empurra os números do outro: trocar o 16 de 16:00 por 12 dá 12:00.
 * Nunca inventa hora. Três números que começam por 30 ou mais são hora de um algarismo: 930 é 9:30, e o zero entra ao sair do
 * campo. Com o quarto número a hora está inteira: 24:00, 2530 e 3015 ficam como foram escritas, e a tela diz que não valem.
 */
export function mascaraHora(v, antes = '') {
  const t = String(v || '')
  if (/^(?![3-9]\d:\d$)(\d{1,2}:\d{0,2}|:\d{1,2})$/.test(t)) return antes === '' && /^\d:\d\d$/.test(t) ? `0${t}` : t        // '9:30' colado de uma vez
  const n = t.replace(/\D/g, '').slice(0, 4)
  const h = n.length < 4 && Number(n.slice(0, 2)) > 29 ? 1 : 2
  if (n.length <= h) return n
  return `${h === 1 && n.length === 3 ? '0' : ''}${n.slice(0, h)}:${n.slice(h)}`
}
export const horaValida = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(h)
/** O Ctrl+Z do navegador não sabe das barras e dos dois-pontos que o app põe, e escreveria outro número. Aqui ele devolve o que estava no
 *  campo quando a pessoa chegou nele. */
export function useDesfazer(valor, por) {
  const chegou = useRef(valor)
  return {
    onFocus: () => { chegou.current = valor },
    onKeyDown: ev => { if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z') { ev.preventDefault(); por(chegou.current) } },
  }
}
/** Já dá para saber que não é hora: está inteira e não vale, ou começa por 24 ou mais. */
const horaErrada = v => !horaValida(v) && (v.length >= 5 || Number(v.slice(0, 2)) > 23)
export function CampoHora({ rotulo = 'Hora', valor, onChange, erro }) {
  // '9:30' ganha o zero ao sair do campo, ou no Enter
  const completar = () => { if (/^\d:\d\d$/.test(valor)) onChange(`0${valor}`) }
  const desfazer = useDesfazer(valor, onChange)
  return (
    <Campo rotulo={rotulo} erro={erro || (horaErrada(valor) ? 'Use o formato 13:30.' : null)}>
      {(id, a) => (
        <Texto id={id} {...a} valor={valor} onChange={v => onChange(mascaraHora(v, valor))} onFocus={desfazer.onFocus} onBlur={completar}
          onKeyDown={ev => { desfazer.onKeyDown(ev); if (ev.key === 'Enter') completar() }} inputMode="numeric" placeholder="13:30" maxLength={5} />
      )}
    </Campo>
  )
}
/** Fecha o que está aberto quando se toca fora ou se aperta Esc (antes da janela de baixo ouvir). */
export function useFora(ref, aberto, fechar) {
  useEffect(() => {
    if (!aberto) return undefined
    const fora = e => { if (ref.current && !ref.current.contains(e.target)) fechar() }
    const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar() } }
    document.addEventListener('pointerdown', fora, true)
    document.addEventListener('keydown', tecla, true)
    return () => { document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true) }
  }, [aberto])
}
/** Lista que abre: para muitas opções. [{ id, nome }]. O resto (os aria do Campo) vai para o botão. */
export function Escolha({ opcoes, valor, onChange, rotulo, ...p }) {
  const [ab, setAb] = useState(false)
  const [i, setI] = useState(0)
  const ref = useRef(null)
  const lista = useId()
  useFora(ref, ab, () => setAb(false))
  useLayoutEffect(() => { if (ab) { const f = ref.current.querySelector('li.foco'); if (f) f.scrollIntoView({ block: 'nearest' }) } }, [ab, i])
  const atual = opcoes.find(o => o.id === valor)
  const abrir = () => { setI(Math.max(0, opcoes.findIndex(o => o.id === valor))); setAb(true) }
  // escolhida com o mouse ou com o dedo, o foco volta ao botão: o Tab segue dele para o próximo campo
  const escolher = o => { onChange(o.id); setAb(false); ref.current.querySelector('button').focus({ preventScroll: true, ...(comDedo() ? { focusVisible: false } : {}) }) }
  const tecla = ev => {
    if (!ab) { if (['ArrowDown', 'Enter', ' '].includes(ev.key)) { ev.preventDefault(); abrir() } return }
    if (ev.key === 'Tab') { setAb(false); return }
    const fim = opcoes.length - 1
    const alvo = { ArrowDown: Math.min(fim, i + 1), ArrowUp: Math.max(0, i - 1), Home: 0, End: fim }[ev.key]
    if (alvo === undefined && !['Enter', ' '].includes(ev.key)) return
    ev.preventDefault()
    ev.stopPropagation()
    if (alvo !== undefined) setI(alvo)
    else escolher(opcoes[i])
  }
  return (
    <div className={cx('z-escolha', ab && 'aberta')} ref={ref}>
      <button {...p} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={ab} aria-controls={ab ? lista : undefined} aria-label={rotulo}
        aria-activedescendant={ab ? `${lista}-${i}` : undefined} onClick={() => (ab ? setAb(false) : abrir())} onKeyDown={tecla}>
        <span>{atual ? atual.nome : 'Escolher'}</span><Icone n="baixo" t={16} />
      </button>
      {ab && (
        <ul role="listbox" id={lista} aria-label={rotulo}>
          {opcoes.map((o, k) => (
            <li key={o.id} id={`${lista}-${k}`} role="option" aria-selected={o.id === valor} className={k === i ? 'foco' : ''} onPointerEnter={() => setI(k)} onClick={() => escolher(o)}>
              {o.nome}{o.id === valor && <Icone n="certo" t={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Um mês de dias para escolher. Dia sem dado fica apagado: não há o que abrir. A seta que chega ao fim só se diz desligada:
 *  desligada de verdade, ela largaria o foco na página. */
export function Mes({ mes, setMes, valor, onDia }) {
  const e = useLoja()
  const c = calendario(e, mes)
  const primeiro = (e.dias[0] || e.hoje).slice(0, 7)
  const hoje = abreDia(e, e.real) ? e.real : e.hoje          // o do calendário, se ele já mandou alguma medida
  const [noComeco, noFim] = [mes <= primeiro, mes >= ultimoDia(e).slice(0, 7)]
  const ref = useRef(null)
  // setas andam de dia em dia dentro do mês
  const tecla = ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    const bts = [...ref.current.querySelectorAll('.z-mes-g button')]
    let k = bts.indexOf(document.activeElement)
    do k += d; while (bts[k] && bts[k].disabled)
    if (bts[k]) bts[k].focus()
  }
  return (
    <div className="z-mes com-nivel" ref={ref} onKeyDown={tecla}>
      <header>
        <B tom="texto" icone="esq" aria-label="Mês anterior" aria-disabled={noComeco || undefined} onClick={() => { if (!noComeco) setMes(mesAnterior(mes)) }} />
        <b aria-live="polite">{c.titulo}</b>
        <B tom="texto" icone="dir" aria-label="Mês seguinte" aria-disabled={noFim || undefined} onClick={() => { if (!noFim) setMes(mesSeguinte(mes)) }} />
      </header>
      <div className="z-mes-sem" aria-hidden="true">{'DSTQQSS'.split('').map((s, i) => <span key={i}>{s}</span>)}</div>
      <div className="z-mes-g">
        {Array.from({ length: c.vazios }, (_, i) => <i key={i} />)}
        {c.dias.map(d => (
          <button key={d.dia} type="button" disabled={!d.tem} className={cx(`nv-${d.nivel}`, d.dia === valor && 'sel', d.dia === hoje && 'hoje')}
            aria-current={d.dia === valor ? 'date' : undefined}
            aria-label={`${diaCurto(d.dia)}, ${d.tem ? `${NIVEL[d.nivel]}${d.nota !== null ? `, nota ${d.nota}` : ''}` : 'sem dado'}`} onClick={() => onDia(d.dia)}>
            <span>{d.num}</span><em>{d.nota ?? ''}</em>
          </button>
        ))}
      </div>
    </div>
  )
}

export function Vazio({ titulo, children, acao }) { return <div className="z-vazio"><b>{titulo}</b>{children && <p>{children}</p>}{acao}</div> }
/** As perguntas abertas, da mais velha à mais nova. */
const abertas = []
function Pergunta({ texto, sim, fazer, largar }) {
  const ref = useRef(null)
  const abriuCom = useRef(clique)
  // Esc desiste só da pergunta em que o foco está ou, com ele fora de todas (o clique ao lado o tira daqui), da mais nova: sem isto ele
  // fecharia a tela inteira por trás. Com uma janela aberta por cima, o Esc é da janela.
  useEffect(() => {
    abertas.push(ref)
    const tecla = ev => {
      const jan = document.querySelector('.z-jan-j')
      if (ev.key !== 'Escape' || ev.defaultPrevented || (jan && !jan.contains(ref.current))) return
      if (ref !== (abertas.find(p => p.current.contains(document.activeElement)) || abertas.at(-1))) return
      ev.preventDefault()
      ev.stopPropagation()
      largar()
    }
    document.addEventListener('keydown', tecla, true)
    return () => { abertas.splice(abertas.indexOf(ref), 1); document.removeEventListener('keydown', tecla, true) }
  }, [])
  // o segundo toque de quem tocou duas vezes para perguntar cai no sim. O do teclado (`detail` 0) vale: do Enter preso cuida `semRepetir`
  const responder = ev => { if (!ev.detail || outroGesto(ev.timeStamp, abriuCom.current)) fazer() }
  return (
    <span className="z-confirma" role="group" aria-label={texto} ref={ref} onKeyDown={semRepetir}>
      <span>{texto}</span>
      <B tom="perigo" autoFocus onClick={responder}>{sim}</B>
      <B tom="texto" onClick={largar}>Cancelar</B>
    </span>
  )
}
/** Pergunta antes do que não tem volta. `children` recebe quem abre a pergunta e devolve o botão dela. */
export function Confirmar({ pergunta, sim, onSim, children }) {
  const [q, setQ] = useState(null)                          // null: ainda não perguntou
  if (q) return <Pergunta texto={pergunta} sim={sim} fazer={() => { setQ(false); onSim() }} largar={() => setQ(false)} />
  // respondida, o foco volta ao botão que a abriu: caído na página, as setas mexeriam no app por trás
  return cloneElement(children(() => setQ(true)), { autoFocus: q === false, onKeyDown: semRepetir })
}
/** Um assunto dentro de Ajustes: título, explicação e o conteúdo. */
export function Bloco({ titulo, texto, acao, children, className, id }) {
  return (
    <section className={cx('z-bloco', className)} id={id}>
      {(titulo || acao) && <header><div>{titulo && <h2>{titulo}</h2>}{texto && <p>{texto}</p>}</div>{acao}</header>}
      {children}
    </section>
  )
}
export { cx }
/** Uma linha de `<ul className="z-lista">`: nome, detalhe embaixo e o que se faz com ela à direita. */
export function Linha({ nome, nota, children }) {
  return <li><span><b>{nome}</b>{nota && <small>{nota}</small>}</span>{children}</li>
}
