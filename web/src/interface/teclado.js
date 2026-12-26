// O TECLADO DO IPHONE cobre a página sem encolhê-la: quem fica no pé da tela (o campo de perguntar, as janelas, o recado) precisa
// saber a altura dele. Ela vem da área visível (`visualViewport`), e só vale com um campo em edição: o iPhone às vezes devolve o
// app, depois de a pessoa digitar noutro, com a área visível encolhida do tamanho de um teclado que não está na tela e nada em
// foco (WebKit 323322), e isso não passa sozinho. Sem essa conferência o campo de perguntar ficava parado no meio da tela.
// Nem toda mudança vem com aviso da área visível: a conta é refeita também quando o foco muda e quando a pessoa volta ao app.
// Largar o campo não desce nada na hora: o botão tocado com o teclado aberto tem de continuar debaixo do dedo até o clique sair.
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

/** Quanto o pé espera para descer, em ms, quando o que mudou foi só o foco (ver `foco`, abaixo). */
export const ESPERA = 300

/** Mantém `--teclado`, `--topo-visivel` e a classe `zh-teclado` no <html>; devolve quem para de vigiar. */
export function vigiarTeclado(janela = window, doc = document) {
  const vv = janela.visualViewport
  const raiz = doc.documentElement
  if (!vv) return () => {}
  let relogio = 0
  const conta = campo => teclado({ altura: janela.innerHeight, visivel: vv.height, topo: vv.offsetTop, escala: vv.scale, campo })
  const medir = () => {
    janela.clearTimeout(relogio)
    relogio = 0
    const t = conta(chamaTeclado(doc.activeElement))
    raiz.classList.toggle('zh-teclado', t.aberto)
    raiz.style.setProperty('--teclado', `${t.coberto}px`)
    raiz.style.setProperty('--topo-visivel', `${t.topo}px`)
    return t
  }
  // Só quando a altura muda, para não brigar com quem rola a folha. Dois quadros depois: antes disso ela ainda tem a altura velha
  const mudou = () => { if (medir().aberto) janela.requestAnimationFrame(() => janela.requestAnimationFrame(() => campoAVista(doc))) }
  // O foco mudou. Subir é na hora. Descer só porque o campo foi largado espera um pouco: o toque num botão tira o foco do campo
  // antes de o clique sair, e a folha que muda de tamanho nesse intervalo tira o botão de baixo do dedo (o toque se perdia).
  // O teclado que desce de verdade avisa pela área visível, e aí a conta é na hora. De um campo para outro nada desce: a chegada
  // no outro campo mede de novo antes de a espera acabar.
  const foco = () => {
    const soOFoco = raiz.classList.contains('zh-teclado') && !chamaTeclado(doc.activeElement) && conta(true).aberto
    if (!soOFoco) { medir(); return }
    janela.clearTimeout(relogio)
    relogio = janela.setTimeout(medir, ESPERA)
  }
  // Quem sai do app com o teclado aberto larga o campo (o texto fica): na volta o teclado não está lá, e a área visível pode dizer que está
  const visto = () => {
    if (doc.visibilityState === 'hidden' && raiz.classList.contains('zh-teclado') && doc.activeElement && doc.activeElement.blur) doc.activeElement.blur()
    medir()
  }
  const ouvir = [[vv, 'resize', mudou], [vv, 'scroll', medir], [doc, 'focusin', foco], [doc, 'focusout', foco], [doc, 'visibilitychange', visto], [janela, 'pageshow', medir], [janela, 'resize', medir]]
  medir()
  for (const [quem, nome, f] of ouvir) quem.addEventListener(nome, f)
  return () => { janela.clearTimeout(relogio); for (const [quem, nome, f] of ouvir) quem.removeEventListener(nome, f); raiz.classList.remove('zh-teclado') }
}
export function useTeclado() {
  useEffect(() => vigiarTeclado(), [])
}
