// Zay Health no iPhone (versão instalada): este arquivo só guarda a CASCA pública, para o app abrir mesmo sem rede
// e dizer "Sem conexão" em vez de uma tela branca.
//
// O que ele guarda: a página (HTML sem dado nenhum) e o que mora em /assets/ (JS, CSS, letras e ícone).
// O que ele NUNCA guarda nem toca: /api/ (os dados da pessoa), /hae (os envios do Health Auto Export), /entrar/
// (o login) e qualquer pedido que não seja GET. Tudo isso passa direto para a rede, como se este arquivo não existisse.
// web/teste/sw.test.js cobra essa regra.
//
// É um pedaço de script comum, sem import nem export: o build (web/pwa.js) põe antes dele quem é o app (self.ZAY_AVISOS)
// e cola depois dele a parte dos avisos (src/avisos/sw-avisos.js). O /sw.js que o servidor entrega é essa soma.
//
// Versão nova: com rede, a página vem sempre do servidor, então a versão nova entra na abertura seguinte.
// Se algo aqui falhar, o pedido segue para a rede.
const CACHE = 'zay-health-casca-1'
const CASCA = '/'
const RE_ASSET = /^\/assets\/[A-Za-z0-9._-]+\.(?:js|css|woff2?|svg|png|ico)$/
const PRAZO_MS = 6000

/** Só a casca pública entra no cache: a página e os arquivos de /assets/. Nada com "?" e nada de outro site. */
function guardavel(url) {
  if (url.origin !== self.location.origin || url.search) return false
  return url.pathname === CASCA || RE_ASSET.test(url.pathname)
}

const assetsDe = texto => [...new Set(texto.match(/\/assets\/[A-Za-z0-9._-]+\.(?:js|css|woff2|svg|png|ico)/g) || [])]

/** Guarda a página e o que ela pede (e as letras que o CSS pede); o que era da versão anterior sai. */
async function guardarCasca(resposta) {
  const cache = await caches.open(CACHE)
  const html = await resposta.clone().text()
  const pedidos = assetsDe(html)
  for (const css of pedidos.filter(p => p.endsWith('.css'))) {
    const r = (await cache.match(css)) || (await fetch(css))
    if (r.ok) { await cache.put(css, r.clone()); pedidos.push(...assetsDe(await r.text()).filter(p => p.endsWith('.woff2'))) }
  }
  const manter = new Set([CASCA, ...pedidos])
  await Promise.all([...manter].filter(p => p !== CASCA).map(async p => {
    if (await cache.match(p)) return
    const r = await fetch(p)
    if (r.ok) await cache.put(p, r)
  }))
  await cache.put(CASCA, resposta)
  for (const pedido of await cache.keys()) if (!manter.has(new URL(pedido.url).pathname)) await cache.delete(pedido)
}

/** A casca guardada só serve se estiver inteira: página sem o JS dela é tela em branco. */
async function cascaInteira() {
  const cache = await caches.open(CACHE)
  const pagina = await cache.match(CASCA)
  if (!pagina) return null
  for (const p of assetsDe(await pagina.clone().text()).filter(x => /\.(?:js|css)$/.test(x))) if (!(await cache.match(p))) return null
  return pagina
}

function semConexao() {
  const html = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
    + '<title>Zay Health</title><style>html,body{margin:0;background:#0a090d;color:#e9eff4;font:16px/1.5 system-ui,sans-serif}'
    + 'main{min-height:100vh;min-height:100dvh;box-sizing:border-box;display:grid;place-content:center;text-align:center;'
    + 'padding:calc(24px + env(safe-area-inset-top,0px)) 24px calc(24px + env(safe-area-inset-bottom,0px))}h1{font-size:22px;margin:0 0 8px}'
    + 'p{margin:0 0 20px;color:#aab7c4}a{display:inline-block;min-height:44px;line-height:44px;padding:0 20px;border-radius:8px;'
    + 'background:#b99cff;color:#0a090d;font-weight:600;text-decoration:none}</style>'
    + '<main><h1>Sem conexão</h1><p>Confira se a Tailscale está ligada neste aparelho e tente de novo.<br>Os seus dados estão guardados no servidor.</p>'
    + '<p><a href="/">Tentar de novo</a></p></main></html>'
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } })
}

const comPrazo = (promessa, ms) => new Promise((ok, falha) => {
  const t = setTimeout(() => falha(new Error('demorou')), ms)
  promessa.then(v => { clearTimeout(t); ok(v) }, e => { clearTimeout(t); falha(e) })
})

/** Abrir o app: primeiro a rede (a versão nova entra na hora); sem rede, a casca guardada; sem casca, "Sem conexão". */
async function abrir(evento) {
  try {
    const rede = await comPrazo(fetch(evento.request), PRAZO_MS)
    if (rede.ok && rede.type === 'basic' && !rede.redirected) evento.waitUntil(guardarCasca(rede.clone()).catch(() => {}))
    return rede
  } catch {
    return (await cascaInteira().catch(() => null)) || semConexao()
  }
}

/** Arquivo público com nome próprio de cada versão: vale o guardado; se não houver, busca e guarda. */
async function publico(pedido) {
  const cache = await caches.open(CACHE)
  const guardado = await cache.match(pedido.url)
  if (guardado) return guardado
  const rede = await fetch(pedido)
  if (rede.ok && rede.type === 'basic') await cache.put(pedido.url, rede.clone())
  return rede
}

self.addEventListener('install', evento => {
  self.skipWaiting()
  evento.waitUntil(fetch(CASCA, { cache: 'no-store' }).then(r => (r.ok ? guardarCasca(r) : undefined)).catch(() => {}))
})

self.addEventListener('activate', evento => {
  evento.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes.filter(n => n.startsWith('zay-health-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', evento => {
  const pedido = evento.request
  if (pedido.method !== 'GET') return                     // gravações, login e envios: nunca passam por aqui
  let url
  try { url = new URL(pedido.url) } catch { return }
  if (!guardavel(url) && !(pedido.mode === 'navigate' && url.origin === self.location.origin && url.pathname === CASCA)) return
  if (url.pathname === CASCA) {
    if (pedido.mode !== 'navigate') return                 // só a abertura do app; um fetch('/') da página segue para a rede
    evento.respondWith(abrir(evento).catch(() => fetch(pedido)))
    return
  }
  evento.respondWith(publico(pedido).catch(() => fetch(pedido)))
})
