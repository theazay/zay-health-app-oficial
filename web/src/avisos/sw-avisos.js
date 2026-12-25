// AVISOS NO APARELHO, a parte do service worker. ESTE ARQUIVO É IGUAL EM TODOS OS APPS ZAY (CONTRATO-IPHONE.md, parte 3).
// É um pedaço de script comum (sem import nem export): o build do app o cola no fim do /sw.js. Antes dele, o sw.js do app
// pode dizer quem é: self.ZAY_AVISOS = { nome: 'Zay Exemplo', icone: '/assets/icone-192.png', cabecalhos: { 'X-Zay-Painel': '1' } }
//
// - TODO PUSH MOSTRA UM AVISO, mesmo que o pacote venha vazio ou torto: o Safari tira a permissão de quem recebe em silêncio.
// - O toque só abre caminho do PRÓPRIO app; qualquer outra coisa vira a entrada.
// - O número no ícone é o de não lidos que o servidor mandou.
// - Nada daqui lê, guarda ou devolve resposta de /api/: o único pedido é avisar o servidor de que o navegador trocou a assinatura.
(function (sw) {
  const eu = () => sw.ZAY_AVISOS || {}
  const RE_CAMINHO = /^\/(?!\/)[A-Za-z0-9_./#?=&%-]{0,200}$/
  const caminhoSeguro = v => (typeof v === 'string' && RE_CAMINHO.test(v) ? v : '/')
  const texto = (v, max, padrao) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : padrao)

  function ler(ev) {
    try { const d = ev.data ? ev.data.json() : null; return d && typeof d === 'object' ? d : {} } catch (e) { return {} }
  }

  async function numero(n) {
    const nav = sw.navigator
    try {
      if (!nav || !nav.setAppBadge) return
      if (Number.isInteger(n) && n > 0) await nav.setAppBadge(Math.min(n, 99)); else if (nav.clearAppBadge) await nav.clearAppBadge()
    } catch (e) { /* este aparelho não põe número no ícone */ }
  }

  sw.addEventListener('push', ev => {
    const d = ler(ev)
    const titulo = texto(d.titulo, 80, eu().nome || 'Aviso')
    const opcoes = { body: texto(d.texto, 240, 'Há um aviso novo.'), tag: texto(d.tag, 32, 'aviso'), data: { caminho: caminhoSeguro(d.caminho) } }
    if (eu().icone) { opcoes.icon = eu().icone; opcoes.badge = eu().selo || eu().icone }
    ev.waitUntil(Promise.all([sw.registration.showNotification(titulo, opcoes), numero(d.naoLidos)]))
  })

  sw.addEventListener('notificationclick', ev => {
    const caminho = caminhoSeguro(ev.notification && ev.notification.data && ev.notification.data.caminho)
    ev.notification.close()
    ev.waitUntil((async () => {
      const abertas = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const minha = abertas.find(c => { try { return new URL(c.url).origin === sw.location.origin } catch (e) { return false } })
      if (minha) {
        try { await minha.focus() } catch (e) { /* o sistema não deixou trazer para a frente */ }
        minha.postMessage({ tipo: 'zay-aviso', caminho })
        return
      }
      await sw.clients.openWindow(caminho)
    })())
  })

  // o navegador trocou a assinatura por conta própria: o servidor precisa da nova, senão os avisos param sem ninguém saber.
  // Vai junto o endereço antigo ("troca"): o servidor só aceita se era o aparelho que esta sessão tinha ligado. Sem o antigo
  // não dá para provar isso, e quem religa é o app, na próxima abertura (aoAbrir).
  sw.addEventListener('pushsubscriptionchange', ev => {
    ev.waitUntil((async () => {
      try {
        const antiga = ev.oldSubscription
        if (!antiga || !antiga.endpoint) return
        let sub = ev.newSubscription
        if (!sub) sub = await sw.registration.pushManager.subscribe(antiga.options)
        if (!sub) return
        const j = sub.toJSON()
        await sw.fetch('/api/avisos/aparelho', { method: 'POST', credentials: 'same-origin', cache: 'no-store',
          headers: Object.assign({ 'Content-Type': 'application/json' }, eu().cabecalhos || {}),
          body: JSON.stringify({ endpoint: j.endpoint, chaves: { p256dh: j.keys.p256dh, auth: j.keys.auth }, troca: antiga.endpoint }) })
      } catch (e) { /* a próxima abertura do app confere e religa */ }
    })())
  })
})(self)
