// OS AVISOS NO APARELHO, do lado do Health: liga o motor comum (src/avisos, igual em todos os apps Zay) à ponte e à
// sessão daqui. Quem chama é nucleo/sessao.js. A tela mora em interface/areas/iphone/avisos.jsx; o toque no aviso, em nucleo/toque-aviso.js.
// Na janela do aplicativo do PC e em `npm run dev` não há service worker: lá nada disto acontece.
import { aoAbrir, aoSair, configurarAvisos } from '../avisos/avisos.js'
import { registrarCasca } from './instalado.js'
import { pegar, postar } from './ponte.js'

let etiqueta = ''
configurarAvisos({ pegar, postar, etiqueta: () => etiqueta })

const temSw = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !/ZayHealthApp\//.test(navigator.userAgent || '') && !import.meta.env.DEV

/** A pessoa está dentro: confere de quem são os avisos deste navegador e zera o número do ícone. Nada é pedido a ela aqui.
 *  Sair da conta apaga o registro do /sw.js (o servidor manda limpar o que o site guardou): entrar de novo o refaz. */
export function entrou(pessoa) {
  etiqueta = (pessoa && pessoa.etiqueta) || ''
  if (!temSw()) return
  registrarCasca()
  aoAbrir().catch(() => {})
}

/** Antes de sair da conta: este aparelho deixa de receber avisos dela. */
export const saindo = () => (temSw() && etiqueta ? aoSair() : Promise.resolve())

/* voltou para o app (trocou de aplicativo e voltou): o número do ícone zera de novo */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (!document.hidden && etiqueta && temSw()) aoAbrir().catch(() => {}) })
}
