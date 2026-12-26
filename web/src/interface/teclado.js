// O TECLADO DO IPHONE cobre a página sem encolhê-la: quem fica no pé da tela (o campo de perguntar, as janelas, o recado) precisa
// saber a altura dele. Ela vem da área visível (`visualViewport`), e só vale com um campo em edição: o iPhone às vezes devolve o
// app, depois de a pessoa digitar noutro, com a área visível encolhida do tamanho de um teclado que não está na tela e nada em
// foco (WebKit 323322), e isso não passa sozinho. Sem essa conferência o campo de perguntar ficava parado no meio da tela.
// Nem toda mudança vem com aviso da área visível: a conta é refeita também quando o foco muda e quando a pessoa volta ao app.
import { useEffect } from 'react'

// a data e a hora abrem a roda do iPhone, não o teclado
const SEM_TECLADO = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week'])
/** `a` é um campo que chama o teclado da tela. */
export function chamaTeclado(a) {
  if (!a || !a.tagName) return false
  if (a.tagName === 'TEXTAREA' || a.isContentEditable) return true
  return a.tagName === 'INPUT' && !SEM_TECLADO.has(a.type)
}
/** A conta, sem navegador: a `altura` da página, a parte `visivel`, o `topo` dela, a `escala` da pinça e se há `campo` em edição. */
export function teclado({ altura, visivel, topo = 0, escala = 1, campo }) {
  const aberto = !!campo && altura - visivel > 120 && escala < 1.05
  return { aberto, coberto: aberto ? Math.max(0, Math.round(altura - visivel - topo)) : 0, topo: aberto ? Math.round(topo) : 0 }
}

/** A folha encolheu por cima do campo que a pessoa acabou de tocar: ele volta à vista. */
function campoAVista(doc) {
  const a = doc.activeElement
  if (a && a.matches && a.matches('.z-jan-j input, .z-jan-j textarea')) a.scrollIntoView({ block: 'nearest' })
}

/** Mantém `--teclado`, `--topo-visivel` e a classe `zh-teclado` no <html>; devolve quem para de vigiar. */
export function vigiarTeclado(janela = window, doc = document) {
  const vv = janela.visualViewport
  const raiz = doc.documentElement
  if (!vv) return () => {}
  const medir = () => {
    const t = teclado({ altura: janela.innerHeight, visivel: vv.height, topo: vv.offsetTop, escala: vv.scale, campo: chamaTeclado(doc.activeElement) })
    raiz.classList.toggle('zh-teclado', t.aberto)
    raiz.style.setProperty('--teclado', `${t.coberto}px`)
    raiz.style.setProperty('--topo-visivel', `${t.topo}px`)
    return t
  }
  // Só quando a altura muda, para não brigar com quem rola a folha. Dois quadros depois: antes disso ela ainda tem a altura velha
  const mudou = () => { if (medir().aberto) janela.requestAnimationFrame(() => janela.requestAnimationFrame(() => campoAVista(doc))) }
  // De um campo para outro o teclado continua aberto, e quem mede é a chegada no outro: zerar no meio encolheria a folha à toa
  const largou = ev => { if (!chamaTeclado(ev.relatedTarget)) medir() }
  // Quem sai do app com o teclado aberto larga o campo (o texto fica): na volta o teclado não está lá, e a área visível pode dizer que está
  const visto = () => {
    if (doc.visibilityState === 'hidden' && raiz.classList.contains('zh-teclado') && doc.activeElement && doc.activeElement.blur) doc.activeElement.blur()
    medir()
  }
  const ouvir = [[vv, 'resize', mudou], [vv, 'scroll', medir], [doc, 'focusin', medir], [doc, 'focusout', largou], [doc, 'visibilitychange', visto], [janela, 'pageshow', medir], [janela, 'resize', medir]]
  medir()
  for (const [quem, nome, f] of ouvir) quem.addEventListener(nome, f)
  return () => { for (const [quem, nome, f] of ouvir) quem.removeEventListener(nome, f); raiz.classList.remove('zh-teclado') }
}
export function useTeclado() {
  useEffect(() => vigiarTeclado(), [])
}
