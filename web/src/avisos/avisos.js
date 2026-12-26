// AVISOS NO APARELHO (Web Push), o lado da tela. ESTE ARQUIVO É IGUAL EM TODOS OS APPS ZAY (CONTRATO-IPHONE.md, parte 3):
// copie sem alterar. O que é do app entra por `configurarAvisos` (a ponte dele com o servidor e de quem é a aba).
//
// O que este arquivo garante, seja qual for o app:
//  - NADA É PEDIDO SOZINHO: a permissão do sistema só aparece quando a pessoa toca em "Ligar avisos" (`ligar`).
//  - O APARELHO É DE UMA CONTA: o navegador lembra só a etiqueta de quem ligou (nenhum dado do app). Outra conta entrou
//    neste navegador? A assinatura antiga é desfeita e nada é religado por ela (`aoAbrir`).
//  - A MESMA CONTA ENTROU DE NOVO (a sessão venceu, trocou de login)? Religa sem perguntar: ela já tinha ligado aqui.
//  - SAIR DESLIGA: `aoSair` desfaz a assinatura deste navegador antes de a sessão acabar.
//  - ASSINATURA MORTA NÃO VOLTA: a que o serviço de avisos deu como morta (o servidor diz quais, em `mortas`) é desfeita e
//    outra entra no lugar, em `ligar` e em `aoAbrir`. Sem isso o app religava a morta a cada abertura e nada chegava.
//  - DESLIGADO PELA LISTA FICA DESLIGADO: se a pessoa desligou este aparelho de outro (o servidor diz, em `desligadas`),
//    `aoAbrir` desfaz a assinatura daqui e não religa. Só o toque em "Ligar avisos", neste aparelho, liga de novo.
//  - O TOQUE NO AVISO só leva a caminho do próprio app (`caminhoSeguro`).
//  - Endereço e chaves do aparelho só vão para o servidor do app (POST /api/avisos/aparelho) e nunca voltam de lá.

const LEMBRADO = 'zay-avisos-conta'
const ESPERA_SW = 8000
const RE_CAMINHO = /^\/(?!\/)[A-Za-z0-9_./#?=&%-]{0,200}$/

let ponte = null

/** O app entrega: `pegar(rota)` e `postar(rota, corpo)` (a ponte dele, com os cabeçalhos dele; devolvem o JSON e lançam
 *  erro com a frase do servidor) e `etiqueta()` (de quem é esta aba, como o servidor diz em /api/sessao; no app de conta
 *  única, um texto fixo). */
export function configurarAvisos({ pegar, postar, etiqueta }) { ponte = { pegar, postar, etiqueta } }

/** O erro que a tela explica: `motivo` é 'instalar' | 'sem-suporte' | 'negada' | 'adiada' | 'sem-sw'. */
export class ErroAvisos extends Error {
  constructor(motivo) { super(FRASES[motivo] || FRASES.falhou); this.motivo = motivo }
}

/** O que a tela diz em cada caso. As frases são as mesmas em todos os apps; `{app}` é o nome do app. */
export const FRASES = {
  instalar: 'No iPhone e no iPad os avisos só funcionam no app instalado: abra este endereço no Safari, toque em Compartilhar, escolha "Adicionar à Tela de Início" e abra o {app} pelo ícone novo.',
  'sem-suporte': 'Este navegador não recebe avisos. No iPhone, instale o app pela Tela de Início; no computador, use o Safari, o Chrome, o Edge ou o Firefox.',
  negada: 'Os avisos estão bloqueados para o {app} neste aparelho. No iPhone: Ajustes > Notificações > {app} > Permitir Notificações. No computador: o cadeado ao lado do endereço > Notificações > Permitir. Depois volte aqui e toque em "Ligar avisos".',
  adiada: 'O aparelho não deu a permissão. Toque em "Ligar avisos" de novo e escolha Permitir.',
  'sem-sw': 'O app ainda não terminou de se preparar neste aparelho. Feche, abra de novo e tente outra vez.',
  falhou: 'Não deu para ligar os avisos agora. Tente de novo.',
}
export const frase = (motivo, app) => (FRASES[motivo] || FRASES.falhou).replace(/\{app\}/g, app || 'app')

const nav = () => (typeof navigator === 'undefined' ? null : navigator)
const noIos = () => { const n = nav(); return !!n && (/iPhone|iPad|iPod/.test(n.userAgent || '') || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)) }
/** Aberto pela Tela de Início (ou instalado no computador), e não numa aba do navegador. */
export function instalado() {
  const n = nav()
  if (n && n.standalone === true) return true
  return typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches
}

/** 'pronto' (dá para ligar) | 'instalar' (iPhone fora da Tela de Início) | 'sem-suporte' | 'negada' (bloqueado nos ajustes). */
export function situacao() {
  const n = nav()
  if (noIos() && !instalado()) return 'instalar'
  if (!n || !n.serviceWorker || typeof PushManager === 'undefined' || typeof Notification === 'undefined') return 'sem-suporte'
  return Notification.permission === 'denied' ? 'negada' : 'pronto'
}

/** O caminho que um aviso pede para abrir, se for do próprio app; senão a entrada. */
export const caminhoSeguro = v => (typeof v === 'string' && RE_CAMINHO.test(v) ? v : '/')

// ---- o que o navegador lembra: só de quem é a assinatura dele ----
const guardado = () => { try { return globalThis.localStorage || null } catch { return null } }
const lembrado = () => { try { return (guardado() && guardado().getItem(LEMBRADO)) || '' } catch { return '' } }
function lembrar(etiqueta) { try { if (etiqueta) guardado().setItem(LEMBRADO, etiqueta); else guardado().removeItem(LEMBRADO) } catch { /* sem armazenamento: só não religa sozinho */ } }

// ---- contas com bytes ----
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
function deB64u(texto) {
  const s = atob(String(texto).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, c => c.charCodeAt(0))
}
async function resumo(texto) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}
/** O aparelho na lista do servidor: os 16 primeiros dígitos do SHA-256 do endereço (o servidor faz a mesma conta). */
export const idDoAparelho = endereco => resumo(endereco)
/** A assinatura na lista `mortas` do servidor: o mesmo resumo, do endereço e da chave pública dela (o servidor faz a mesma
 *  conta). Assinatura nova tem chave nova: mesmo que o endereço se repita, a marca é outra. */
export async function marcaDaAssinatura(sub) {
  const j = sub.toJSON()
  return resumo(`${j.endpoint}\n${String(j.keys.p256dh).replace(/=+$/, '')}`)
}

// ---- o navegador ----
async function registro() {
  let t
  const espera = new Promise((_, nao) => { t = setTimeout(() => nao(new ErroAvisos('sem-sw')), ESPERA_SW) })
  try { return await Promise.race([nav().serviceWorker.ready, espera]) } finally { clearTimeout(t) }
}
async function assinatura() {
  if (situacao() === 'sem-suporte' || situacao() === 'instalar') return null
  const reg = await nav().serviceWorker.getRegistration()
  return reg && reg.pushManager ? reg.pushManager.getSubscription() : null
}
const daChave = (sub, chave) => { try { return b64u(sub.options.applicationServerKey) === chave } catch { return false } }
function corpoDe(sub) {
  const j = sub.toJSON()
  let fuso
  try { fuso = Intl.DateTimeFormat().resolvedOptions().timeZone } catch { fuso = undefined }
  return { endpoint: j.endpoint, chaves: { p256dh: j.keys.p256dh, auth: j.keys.auth }, ...(fuso ? { fuso } : {}) }
}
const assinar = (reg, chave) => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deB64u(chave) })
/** A assinatura deste navegador que ainda serve, ou null. A que foi feita com a chave de outro servidor e a que o serviço de
 *  avisos deu como morta são desfeitas aqui: quem chama assina outra. Se a morta não sair, o servidor a recusa. */
async function aindaServe(sub, estado) {
  if (!sub) return null
  if (!daChave(sub, estado.chave)) { await sub.unsubscribe(); return null }
  const marca = await marcaDaAssinatura(sub).catch(() => '')
  if (!(estado.mortas || []).includes(marca)) return sub
  try { await sub.unsubscribe() } catch { /* fica para a próxima abertura */ }
  return null
}

async function montar(estado, sub) {
  const meu = sub ? await idDoAparelho(sub.endpoint) : ''
  const aparelhos = (estado.aparelhos || []).map(a => ({ ...a, este: a.id === meu }))
  return { ...estado, aparelhos, situacao: situacao(), instalado: instalado(), esteLigado: aparelhos.some(a => a.este) }
}

// ---- o que a tela usa ----

/** Tudo o que a tela Avisos mostra: o estado do servidor, mais `situacao`, `instalado` e `esteLigado` (este aparelho). */
export async function ler() {
  const estado = await ponte.pegar('/api/avisos')
  return montar(estado, await assinatura().catch(() => null))
}

/** "Ligar avisos" neste aparelho. Chame DIRETO do toque: o iPhone só mostra o pedido de permissão dentro de um gesto. */
export async function ligar() {
  const s = situacao()
  if (s !== 'pronto') throw new ErroAvisos(s)
  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') throw new ErroAvisos(permissao === 'denied' ? 'negada' : 'adiada')
  const reg = await registro()
  const antes = await ponte.pegar('/api/avisos')
  let sub = await aindaServe(await reg.pushManager.getSubscription(), antes)
  if (!sub) sub = await assinar(reg, antes.chave)
  const estado = await ponte.postar('/api/avisos/aparelho', corpoDe(sub))
  lembrar(ponte.etiqueta())
  return montar(estado, sub)
}

/** Desligar ESTE aparelho: desfaz a assinatura no navegador e avisa o servidor. */
export async function desligar() {
  const sub = await assinatura().catch(() => null)
  lembrar('')
  if (!sub) return ler()
  const endpoint = sub.endpoint
  try { await sub.unsubscribe() } catch { /* o servidor desliga do mesmo jeito */ }
  return montar(await ponte.postar('/api/avisos/aparelho/desligar', { endpoint }), null)
}

/** Desligar OUTRO aparelho da lista, pelo id. */
export async function desligarOutro(id) {
  return montar(await ponte.postar('/api/avisos/aparelho/desligar', { id }), await assinatura().catch(() => null))
}

/** { tipos?: {id: bool}, silencio?: {ligado?, de?, ate?}, detalhes?: bool } */
export async function mudar(preferencias) {
  return montar(await ponte.postar('/api/avisos/preferencias', preferencias), await assinatura().catch(() => null))
}

/** "Mandar um teste": { enviados, falhas, motivo, estado }. `motivo` é por que não chegou a ESTE aparelho ('' se chegou). */
export async function testar() {
  const r = await ponte.postar('/api/avisos/teste', {})
  let sub = await assinatura().catch(() => null)
  const motivo = r.motivo || (r.enviados ? '' : 'falhou')
  const meu = sub && motivo === 'sumiu' ? await idDoAparelho(sub.endpoint) : ''
  if (meu && !r.estado.aparelhos.some(a => a.id === meu)) {      // a assinatura morreu no serviço: guardada, "Ligar avisos" religaria a morta
    try { await sub.unsubscribe() } catch { /* o servidor já a tirou */ }
    lembrar('')
    sub = null
  }
  return { enviados: r.enviados, falhas: r.falhas, motivo, estado: await montar(r.estado, sub) }
}

/** O que a tela diz depois do teste: { recado } se saiu para este aparelho, { erro } se não. Falha nunca é recado, que sai em
 *  verde e com um certo do lado. */
export const depoisDoTeste = r => (r.motivo ? { recado: '', erro: TESTE[r.motivo] || TESTE.falhou } : { recado: TESTE.saiu, erro: '' })
const TESTE = {
  saiu: 'Teste enviado. Ele chega em alguns segundos.',
  recusado: 'O teste não saiu: o serviço de avisos do aparelho recusou o pedido. Desligue e ligue os avisos neste aparelho e teste de novo. Se continuar, o registro do servidor diz o código da recusa.',
  sumiu: 'O teste não saiu: este aparelho deixou de receber os avisos. Toque em "Ligar avisos" de novo.',
  falhou: 'O teste não saiu: o servidor não conseguiu falar com o serviço de avisos do aparelho. Tente de novo daqui a pouco.',
}

/** A pessoa está com o app aberto: o número no ícone zera. */
export async function visto() {
  const n = nav()
  try { if (n && n.clearAppBadge) await n.clearAppBadge() } catch { /* sem número no ícone neste aparelho */ }
  try { await ponte.postar('/api/avisos/visto', {}) } catch { /* fica para a próxima abertura */ }
}

/** Ao abrir o app com a pessoa dentro. Confere de quem é a assinatura deste navegador e põe o servidor de acordo:
 *  - de outra conta (ou de ninguém): desfaz, e nada é ligado por esta pessoa;
 *  - desta conta, mas o servidor não a tem nesta sessão (ela entrou de novo), ou trocou de chave: religa sem perguntar;
 *  - desta conta, mas o serviço de avisos a deu como morta: desfaz e assina outra, sem perguntar (ela já tinha ligado aqui);
 *  - desta conta, mas ela desligou este aparelho pela lista, de outro: desfaz, e nada religa até ela tocar em "Ligar avisos";
 *  - zera o número do ícone se havia aviso não lido. Devolve o estado, ou null se este navegador não recebe avisos. */
export async function aoAbrir() {
  const s = situacao()
  if (s === 'sem-suporte' || s === 'instalar') return null
  const eu = ponte.etiqueta()
  let sub = await assinatura().catch(() => null)
  if (sub && lembrado() !== eu) {
    try { await sub.unsubscribe() } catch { /* some com a sessão antiga, no servidor */ }
    lembrar('')
    sub = null
  }
  let estado = await ponte.pegar('/api/avisos')
  if (sub && (estado.desligadas || []).includes(await idDoAparelho(sub.endpoint))) {
    try { await sub.unsubscribe() } catch { /* sem a etiqueta, a próxima abertura tenta de novo e nada é religado */ }
    lembrar('')
    sub = null
  }
  if (lembrado() === eu && s === 'pronto' && Notification.permission === 'granted') {
    const reg = await nav().serviceWorker.getRegistration()
    if (reg && reg.pushManager) {
      sub = await aindaServe(sub, estado)
      const nova = !sub
      if (!sub) sub = await assinar(reg, estado.chave)
      const meu = await idDoAparelho(sub.endpoint)
      const noServidor = (estado.aparelhos || []).find(a => a.id === meu)
      if (nova || !noServidor || !noServidor.este) estado = await ponte.postar('/api/avisos/aparelho', corpoDe(sub))
    }
  }
  if (estado.naoLidos) { await visto(); estado = { ...estado, naoLidos: 0 } }
  return montar(estado, sub)
}

/** Antes de sair da conta: este navegador deixa de receber. (O servidor também desliga, pela sessão que acabou.) */
export async function aoSair() {
  try {
    const sub = await assinatura()
    lembrar('')
    if (!sub) return
    const endpoint = sub.endpoint
    await sub.unsubscribe()
    await ponte.postar('/api/avisos/aparelho/desligar', { endpoint })
  } catch { /* sair não pode falhar por causa disto */ }
}

/** O toque num aviso com o app já aberto: o service worker manda o caminho, e `ir(caminho)` leva a pessoa até lá.
 *  Devolve a função que para de ouvir. */
export function ouvirToque(ir) {
  const n = nav()
  if (!n || !n.serviceWorker || !n.serviceWorker.addEventListener) return () => {}
  const ouvir = ev => { if (ev.data && ev.data.tipo === 'zay-aviso') { visto(); ir(caminhoSeguro(ev.data.caminho)) } }
  n.serviceWorker.addEventListener('message', ouvir)
  return () => n.serviceWorker.removeEventListener('message', ouvir)
}
