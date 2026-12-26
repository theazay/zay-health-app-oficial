// JANELAS por cima da tela: uma só casca (foco, Esc, fundo, saída visível). No computador ficam no centro; no telefone
// são uma folha que sobe, com o botão de fechar ao alcance. O que cada uma mostra vem das áreas (areas/index.js).
import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { JANELAS } from './areas/index.js'
import { clique, outroGesto } from './controles.jsx'
import Icone from './icones.jsx'
import { acoes, estado, useLoja } from './loja.js'
import { cx, useTela } from './tela.js'
import { comDedo } from './toque.js'

/** Com janela aberta, a página de trás não rola (no telefone quem rola é a página). */
let travas = 0
export function useTravaFundo(ativa = true) {
  useEffect(() => {
    if (!ativa) return undefined
    const raiz = document.documentElement
    travas += 1
    raiz.classList.add('zh-janela-aberta')
    return () => { travas -= 1; if (travas <= 0) { travas = 0; raiz.classList.remove('zh-janela-aberta') } }
  }, [ativa])
}

const FOCAVEIS = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
const digitando = el => !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName)
const noRecado = el => !!(el.closest && el.closest('.z-recado'))
/** Onde o Tab para, na ordem da tela. O recado fica por cima da janela: o Desfazer dele também entra na volta. */
const paradas = jan => [...jan.querySelectorAll(FOCAVEIS), ...document.querySelectorAll('.z-recado button')]
  .filter(k => k.tabIndex >= 0 && k.getClientRects().length)
/** `b` vem depois de `a` na tela, ou está dentro dele. */
const vemDepois = (a, b) => !!(a.compareDocumentPosition(b) & 4)
/** Quem rola nesta janela: o corpo dela ou, na conversa e no formulário de um agente, a parte do meio. */
const quemRola = corpo => [corpo, ...corpo.querySelectorAll('*')].find(k => k.scrollHeight > k.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(k).overflowY))
const ROLAR = { ArrowDown: () => 40, ArrowUp: () => -40, PageDown: a => a * 0.9, PageUp: a => a * -0.9, Home: () => -1e6, End: () => 1e6 }

/**
 * Prende o teclado na janela `jan`, cujo conteúdo é `corpo`, e devolve quem solta. Ouve no documento: o botão que se desliga
 * (Salvando…) ou some (apagado) deixa o foco na página, e nem por isso a janela pode ficar sem o Esc.
 */
export function prenderTeclado(jan, corpo, { presa, fechar }) {
  const tecla = ev => {
    if (ev.defaultPrevented) return
    const a = document.activeElement || document.body
    if (ev.key === 'Escape') {
      ev.preventDefault()
      // o primeiro Esc larga o campo; o segundo fecha (o que foi digitado fica no rascunho)
      if (digitando(a)) jan.focus({ preventScroll: true })
      else if (!presa) fechar()
      return
    }
    if (ev.key === 'Tab') {
      if (!jan.contains(a) && !noRecado(a)) return        // o navegador segue de onde o foco sumiu; `segurar` cuida do resto
      const f = paradas(jan)
      const acabou = ev.shiftKey ? !f.some(k => vemDepois(k, a)) : !f.some(k => vemDepois(a, k))
      if (acabou) { ev.preventDefault(); f[ev.shiftKey ? f.length - 1 : 0].focus() }
      return
    }
    // o navegador só rola a caixa em que o foco está: com ele no X, ou em lugar nenhum, o texto ficaria parado
    const rolo = ROLAR[ev.key] && !digitando(a) && quemRola(corpo)
    if (rolo && !rolo.contains(a)) { ev.preventDefault(); rolo.scrollBy(0, ROLAR[ev.key](rolo.clientHeight)) }
  }
  // o foco que cair atrás da janela volta para ela
  const segurar = ev => { if (!jan.contains(ev.target) && !noRecado(ev.target)) paradas(jan)[0].focus() }
  document.addEventListener('keydown', tecla)
  document.addEventListener('focusin', segurar)
  return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('focusin', segurar) }
}

/** O botão que abriu outra janela por cima desta: a de baixo sai da tela e, ao voltar, é montada de novo. */
let deixado = null
const nomeDe = k => k.getAttribute('aria-label') || k.textContent
/** Devolve o foco. Com o dedo ele vai sem anel: quem precisa dele ali é o leitor de tela. */
const devolver = el => el.focus({ preventScroll: true, ...(comDedo() ? { focusVisible: false } : {}) })

/** O fundo fecha, menos numa janela presa e no segundo clique de quem clicou duas vezes para abrir: esse ainda é o de abrir. */
export const fundoFecha = (presa, clicou, abriuCom) => !presa && outroGesto(clicou, abriuCom)

/**
 * A casca de uma janela. `presa`: o conteúdo não pode sumir por engano (uma chave que só aparece uma vez): o fundo e o
 * Esc não fecham; só o X e os botões dela.
 */
export function Janela({ titulo, classe, presa, fechar, children, chave }) {
  const t = useTela()
  const ref = useRef(null)
  const corpo = useRef(null)
  const abriuCom = useRef(0)
  useTravaFundo()
  useLayoutEffect(() => prenderTeclado(ref.current, corpo.current, { presa, fechar }), [presa, fechar])
  useLayoutEffect(() => {
    const jan = ref.current
    abriuCom.current = clique
    corpo.current.scrollTop = 0
    const abriu = deixado && deixado.chave === chave && paradas(jan)[deixado.i]
    if (abriu && nomeDe(abriu) === deixado.nome) { devolver(abriu); abriu.scrollIntoView({ block: 'nearest' }) }
    else if (!jan.contains(document.activeElement)) jan.focus({ preventScroll: true })
    return () => {
      const i = estado().janelas.some(j => j.n === chave) ? paradas(jan).indexOf(ultimo[0]) : -1
      if (i >= 0) deixado = { chave, i, nome: nomeDe(ultimo[0]) }
    }
  }, [chave])
  return (
    <div className={cx('z-jan', t.estreita ? 'z-jan-folha' : 'z-jan-centro')}>
      <div className="z-jan-f" onClick={ev => { if (fundoFecha(presa, ev.timeStamp, abriuCom.current)) fechar() }} />
      <div ref={ref} className={cx('z-jan-j', classe)} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1}>
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="z-fechar" aria-label="Fechar" onClick={fechar}><Icone n="fechar" /></button>
        </header>
        <div className="z-jan-c" ref={corpo}>{children}</div>
      </div>
    </div>
  )
}

/**
 * Quem abriu a janela é o último botão tocado (no Safari o toque não lhe dá o foco) ou o último que teve o foco (ele se
 * desliga enquanto o servidor cria a chave que a janela mostra). Vão junto as seções em volta, da menor para a maior.
 */
let ultimo = []
export const comAsSecoes = el => (el ? [el, ...comAsSecoes(el.parentElement && el.parentElement.closest('section'))] : [])
/** Seção sem botão nenhum (o de abrir o termo some quando ele é aceito): o título dela segura o lugar de quem usa teclado. */
function noTitulo(secao) {
  const h = secao.querySelector('h1, h2, h3')
  if (h) h.tabIndex = -1
  return h
}
/**
 * Para onde o foco volta: quem abriu ou, se ele sumiu (a refeição foi apagada), o primeiro botão da seção que ficou. Se a
 * janela levou a outra tela, que já pôs o foco no título dela (`agora`), ele fica lá.
 */
export function volta([a, ...secoes], agora) {
  if (agora !== document.body && !noRecado(agora)) return null
  if (a && a.isConnected) return a
  const secao = secoes.find(k => k.isConnected)
  return secao ? secao.querySelector('button:not(:disabled)') || noTitulo(secao) : null
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', ev => { ultimo = comAsSecoes(ev.target.closest && ev.target.closest('button, a, [tabindex]')) }, { capture: true, passive: true })
  document.addEventListener('focusin', ev => { ultimo = comAsSecoes(ev.target) }, { capture: true, passive: true })
}

/** A janela de cima. As de baixo continuam na fila: fechar volta para elas. */
export function Janelas() {
  const e = useLoja()
  const j = e.janela
  // quem abriu a primeira janela recebe o foco de volta quando a última fecha
  const antes = useRef(null)
  if (j && !antes.current) antes.current = ultimo
  useEffect(() => {
    if (j || !antes.current) return
    const alvo = volta(antes.current, document.activeElement)
    antes.current = null
    if (alvo) devolver(alvo)
  }, [j])
  const fazer = j && JANELAS[j.tipo]
  const x = fazer ? fazer(j, e) : null
  const orfa = !!j && !x                                 // o que ela mostrava não existe mais (apagado em outro aparelho)
  useEffect(() => { if (orfa) acoes.fechar() }, [orfa])
  const fechar = useCallback(() => acoes.fechar(), [])
  if (!x) return null
  return <Janela key={j.tipo} chave={j.n} titulo={x.titulo} classe={x.classe} presa={x.presa || j.presa} fechar={fechar}>{x.corpo}</Janela>
}

const Faixa = () => (
  <div className="z-velha" role="status">
    <span>O Zay Health foi atualizado. Recarregue para usar a versão nova.</span>
    <button type="button" onClick={acoes.recarregar}>Recarregar</button>
  </div>
)
/** No computador a faixa de versão nova fica no alto. No telefone o alto é do Voltar e do dia: ela vai para o pé (Recado). */
export function VersaoVelha() {
  const { velha } = useLoja()
  const t = useTela()
  return velha && !t.estreita ? <Faixa /> : null
}
/** O pé da tela: o que acabou de acontecer, com Desfazer quando há volta. A faixa fica embaixo dele, na mesma pilha: um não cobre o outro. */
export function Recado() {
  const { recado: r, velha } = useLoja()
  const t = useTela()
  return (
    <div className="z-pe">
      <div className="z-recado" role="status" aria-live="polite">
        {r && (
          <div key={r.n} className={r.erro ? 'erro' : ''}>
            <span>{r.texto}</span>
            {r.desfazer && <button type="button" onClick={() => r.desfazer()}>Desfazer</button>}
            <button type="button" className="x" aria-label="Fechar aviso" onClick={acoes.limparRecado}><Icone n="fechar" t={16} /></button>
          </div>
        )}
      </div>
      {velha && t.estreita && <Faixa />}
    </div>
  )
}
