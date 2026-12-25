// A VERSÃO INSTALADA (o site posto na Tela de Início do iPhone). Aqui só duas coisas: saber se a tela está aberta
// assim, e registrar o /sw.js (src/sw.js mais a parte dos avisos, somados no build), que guarda a casca pública para o app
// abrir sem rede e mostra os avisos de quem ligou.
// O sw.js nunca toca em /api/, /hae nem /entrar/. Se o registro falhar, nada muda: o app abre pela rede, como sempre.

/** Aberto pela Tela de Início (sem as barras do Safari)? */
export function instalado(janela = typeof window === 'undefined' ? null : window) {
  try {
    return !!janela && (janela.navigator.standalone === true || janela.matchMedia('(display-mode: standalone)').matches)
  } catch { return false }
}

/** Registra o /sw.js depois que a página carregou. Na janela do aplicativo do PC não registra: lá não há o que instalar. */
export function registrarCasca(janela = typeof window === 'undefined' ? null : window) {
  const nav = janela && janela.navigator
  if (!nav || !nav.serviceWorker || /ZayHealthApp\//.test(nav.userAgent || '')) return false
  const registrar = () => {
    try { Promise.resolve(nav.serviceWorker.register('/sw.js', { scope: '/' })).catch(() => {}) } catch { /* sem sw: abre pela rede */ }
  }
  if (janela.document && janela.document.readyState === 'complete') registrar()
  else janela.addEventListener('load', registrar, { once: true })
  return true
}
