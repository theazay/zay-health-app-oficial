/* A moldura própria da janela do app (porte do Zay Track 4.0, que portou do Timesheet 10.2/10.3).
 * No Health a borda de 1 px do Windows 11 segue a LUZ DO TEMA (useCorDaBorda), como nos irmãos com tema.
 * O launcher tira a legenda do Windows (launcher._Moldura) e o topo da
 * interface vira a barra de título. Tudo aqui só existe na janela nativa
 * (pywebview) DEPOIS que `janela_moldura()` diz que a troca deu certo: no
 * navegador, no --app do Chromium ou se a troca falhar, `ativa` é false, nada
 * aparece e quem manda é a barra do Windows.
 *
 * O vazio do topo arrasta: o mouse que desce ali (fora de botão, link e
 * campo) pede `janela_arrastar`, e o Windows conduz o arrasto como se fosse a
 * legenda — Snap, sacudir e o duplo clique que maximiza (decidido no Python,
 * pelo tempo de duplo clique do sistema). A faixa de 4 px no alto é a borda
 * de cima: ela é página, então pede `janela_redimensionar`. Fechar só
 * esconde — o app segue na bandeja, e Encerrar é lá.
 *
 * Como montar: LEIA-ME.md, nesta pasta. */
import { useSyncExternalStore } from 'react'
import './moldura.css'

const api = () => (typeof window !== 'undefined' && window.pywebview && window.pywebview.api) || null

function chamar(nome, ...args) {
  const a = api()
  if (!a || typeof a[nome] !== 'function') return Promise.resolve(null)
  return Promise.resolve(a[nome](...args)).catch(() => null)
}

/* a linha de 1 px que o Windows 11 desenha em volta da janela (só #rrggbb): a luz do tema */
let corDaBorda = null

/* o que se clica no topo não arrasta */
const INTERATIVO = 'a, button, input, select, textarea, label, summary, [role="button"], [role="dialog"], [role="menu"], [role="listbox"], [role="tab"], [contenteditable], [tabindex], [data-nao-arrasta]'

/* ---- o estado é um só para a página inteira (vários componentes leem) ---- */
let estado = { ativa: false, maximizada: false }
const ouvintes = new Set()
let ligado = false

function definir(novo) {
  const prox = { ...estado, ...novo }
  if (prox.ativa === estado.ativa && prox.maximizada === estado.maximizada) return
  const acendeu = prox.ativa && !estado.ativa
  estado = prox
  const raiz = document.documentElement
  raiz.classList.toggle('moldura-propria', estado.ativa)
  raiz.classList.toggle('moldura-max', estado.ativa && estado.maximizada)
  if (acendeu && corDaBorda) chamar('janela_cor', corDaBorda)
  ouvintes.forEach(f => f())
}

function checar() {
  return chamar('janela_moldura').then(r => {
    if (r) definir({ ativa: !!r.ativa, maximizada: !!r.maximizada })
  })
}

function ligar() {
  if (ligado || typeof window === 'undefined') return
  ligado = true
  let t = 0
  checar()
  window.addEventListener('pywebviewready', checar)   // a ponte chega depois da página
  window.addEventListener('zay-moldura', checar)      // o launcher avisa no `loaded`
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(checar, 80) })
}

function assinar(f) {
  ligar()
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

const foto = () => estado

/** A borda da janela acompanha o tema: chamada na abertura e a cada troca de tema. */
export function pintarBorda(hex) {
  corDaBorda = hex
  if (estado.ativa) chamar('janela_cor', hex)
}

/** `{ ativa, maximizada }` — `ativa` só na janela do app com a legenda trocada. */
export function useMoldura() {
  return useSyncExternalStore(assinar, foto, foto)
}

/* ---- arrasto ---- */
function aoDescerNoTopo(e) {
  if (!estado.ativa || e.button !== 0) return
  const alvo = e.target
  if (!alvo || !alvo.closest || alvo.closest(INTERATIVO)) return
  e.preventDefault()
  /* o Python só entrega o arrasto ao Windows se o botão AINDA estiver
     apertado (senão a janela gruda no mouse) e devolve 'alternar' quando o
     clique foi o segundo de um duplo clique — aí ele mesmo maximiza/restaura */
  chamar('janela_arrastar').then(r => {
    if (r) definir({ maximizada: !!r.maximizada })
  })
}

/** Espalhe na faixa do topo: `<header {...propsDeArrasto}>`. Fora da janela
 *  do app não faz nada (o manipulador sai na primeira linha). */
export const propsDeArrasto = { 'data-arrasta': '', onMouseDown: aoDescerNoTopo }

/** O mesmo, como componente: `<AreaDeArrasto as="header" className="topo">`. */
export function AreaDeArrasto({ as: Marca = 'div', children, ...resto }) {
  return <Marca {...resto} {...propsDeArrasto}>{children}</Marca>
}

/* ---- a borda de cima (4 px que pedem o redimensionar nativo) ---- */
const borda = lado => e => {
  if (e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  chamar('janela_redimensionar', lado)
}

function BordaDeCima() {
  return (
    <span className="janela-borda" aria-hidden="true">
      <span className="jb-canto jb-esq" onMouseDown={borda('topo-esq')} />
      <span className="jb-topo" onMouseDown={borda('topo')} />
      <span className="jb-canto jb-dir" onMouseDown={borda('topo-dir')} />
    </span>
  )
}

/* desenhados no grid de 10 px com traço de 1 px em meia coordenada: nítidos em 100% */
const ICONES = {
  minimizar: <path d="M0 5.5h10" />,
  maximizar: <rect x="0.5" y="0.5" width="9" height="9" />,
  restaurar: <><rect x="0.5" y="2.5" width="7" height="7" /><path d="M2.5 2.5v-2h7v7h-2" /></>,
  fechar: <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />,
}

function Glifo({ n }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1"
      shapeRendering={n === 'fechar' ? 'geometricPrecision' : 'crispEdges'} aria-hidden="true" focusable="false">
      {ICONES[n]}
    </svg>
  )
}

/** Minimizar, maximizar/restaurar e fechar, fixos no canto superior direito,
 *  mais a borda de cima. Devolve null fora da janela do app. Monte UMA vez,
 *  dentro da raiz `.p-fusao`. */
export function BotoesDaJanela() {
  const { ativa, maximizada } = useMoldura()
  if (!ativa) return null
  return (
    <>
      {!maximizada && <BordaDeCima />}
      <div className="janela-ctl" role="group" aria-label="Janela">
        <button type="button" className="jc" aria-label="Minimizar"
          onClick={() => chamar('janela_minimizar')}>
          <Glifo n="minimizar" />
        </button>
        <button type="button" className="jc" aria-label={maximizada ? 'Restaurar' : 'Maximizar'}
          onClick={() => chamar('janela_maximizar').then(m => { if (m != null) definir({ maximizada: !!m }) })}>
          <Glifo n={maximizada ? 'restaurar' : 'maximizar'} />
        </button>
        <button type="button" className="jc jc-fechar" aria-label="Fechar a janela (o app segue na bandeja)"
          onClick={() => chamar('janela_fechar')}>
          <Glifo n="fechar" />
        </button>
      </div>
    </>
  )
}

export default BotoesDaJanela
