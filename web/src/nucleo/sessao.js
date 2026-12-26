// SESSÃO: quem está usando. Decide a tela de fora (entrar, cadastro) e a de dentro (a interface).
// O cookie da sessão é HttpOnly: esta página nunca o vê, só pergunta ao servidor quem é.
import { useSyncExternalStore } from 'react'
import { carregar, definirConta, esquecerTudo, pegar, postar, quandoPerderSessao } from './ponte.js'
import { entrou, saindo } from './aparelho.js'

/** fase: 'abrindo' | 'fora-do-ar' | 'entrar' | 'cadastro' | 'termo' (mudou, e a pessoa ainda não respondeu) | 'dentro' */
let estado = { fase: 'abrindo', pessoa: null, logins: {}, termo: '', aviso: '' }
const ouvintes = new Set()
const mudar = m => { estado = { ...estado, ...m }; ouvintes.forEach(f => f()) }
export const assinarSessao = f => { ouvintes.add(f); return () => ouvintes.delete(f) }
/** A foto do momento, para quem não é componente (interface/loja.js). */
export const fotoSessao = () => estado
export const useSessao = () => useSyncExternalStore(assinarSessao, fotoSessao)

const AVISOS = {
  cancelado: 'Você cancelou a entrada. Quando quiser, é só tentar de novo.',
  expirou: 'Passou tempo demais, ou a entrada começou em outra janela. Tente de novo.',
  falhou: 'Não deu para confirmar quem você é. Tente de novo.',
  indisponivel: 'Essa forma de entrar não está ligada neste servidor.',
  'sem-email': 'Essa conta não tem um e-mail confirmado. Entre com o código por e-mail.',
  'sem-convite': 'Este endereço ainda não tem convite. Peça a quem cuida do servidor.',
  'entre-pelo-email': 'Já existe uma conta com esse e-mail. Entre com o código por e-mail e depois ligue o Google em Conta.',
  'ja-ligada': 'Essa conta já está ligada a outra pessoa.',
  'entre-de-novo': 'Por segurança, saia e entre de novo antes de ligar outra conta.',
  tentativas: 'Foram muitas tentativas. Espere alguns minutos.',
}

/** O aviso que o servidor deixou na volta do Google/Apple (#/entrar?aviso=...): lê e limpa o endereço. Quem já está dentro
 *  estava ligando mais uma conta: volta para Conta, que é onde o aviso aparece. */
export function lerAviso(dentro = false) {
  const m = /[?&]aviso=([a-z-]+)/.exec(window.location.hash)
  if (!m) return ''
  window.history.replaceState(null, '', dentro ? '#/conta' : window.location.hash.replace(/\?.*$/, ''))
  return AVISOS[m[1]] || AVISOS.falhou
}

/** A pessoa corrigiu o nome ou o e-mail: a tela muda sem recarregar tudo. */
export const mudarPessoa = m => mudar({ pessoa: { ...estado.pessoa, ...m } })

/* ---- o termo que mudou depois do cadastro ---- */
const CHAVE_TERMO = 'zay-termo-depois'                   // "agora não": { de quem: a qual versão }. Vale neste aparelho; não guarda mais nada
const adiados = () => { try { return JSON.parse(localStorage.getItem(CHAVE_TERMO)) || {} } catch { return {} } }
/** Falta aceitar o termo de agora? É o que a tela diz em Ajustes > IA; quem decide o que sai é o servidor. */
export const faltaAceitar = ({ pessoa, termo }) => !!pessoa && pessoa.termo !== undefined && pessoa.termo !== termo

// na pergunta do termo a tela da outra conta é igual: sem dizer isto, o segundo toque aceitaria por ela
const OUTRA_CONTA = 'Outra conta entrou neste navegador. Confira de quem é antes de aceitar.'

function comecar() {
  mudar({ fase: 'dentro', aviso: estado.aviso === OUTRA_CONTA ? '' : estado.aviso })
  carregar()
  entrou(estado.pessoa)
}
/** `versao`: a do texto que a pessoa leu (interface/termo.jsx). Se o servidor já pede outra, ele recusa e manda recarregar. */
export async function aceitarTermo(versao) {
  const { termo } = await postar('/api/conta/termo', { termoLido: versao })
  mudarPessoa({ termo })
  if (estado.fase === 'termo') comecar()                 // por Ajustes > IA o app já está aberto
}
export function adiarTermo() {
  try { localStorage.setItem(CHAVE_TERMO, JSON.stringify({ ...adiados(), [estado.pessoa.etiqueta]: estado.termo })) } catch { /* sem storage: pergunta de novo ao abrir */ }
  comecar()
}
/** Aceitou em outro aparelho? Ajustes > IA pergunta ao abrir, para não dizer daqui o que já não vale. Sem rede, fica como estava. */
export async function relerTermo() {
  if (!faltaAceitar(estado)) return
  const { etiqueta, termo } = estado.pessoa
  const { pessoa } = await pegar('/api/sessao').catch(() => ({}))
  // outra pessoa entrou, ou esta aceitou daqui enquanto a resposta vinha: o que chegou é velho
  const amesma = estado.pessoa && estado.pessoa.etiqueta === etiqueta && estado.pessoa.termo === termo
  if (pessoa && pessoa.etiqueta === etiqueta && amesma) mudarPessoa({ termo: pessoa.termo })
}

export async function conferirSessao() {
  try {
    const r = await fetch('/api/sessao', { cache: 'no-store' })
    if (!r.ok) throw new Error()
    const s = await r.json()
    const fase = !s.pessoa ? 'entrar' : s.pessoa.estado === 'nova' ? 'cadastro'
      : faltaAceitar(s) && adiados()[s.pessoa.etiqueta] !== s.termo ? 'termo' : 'dentro'
    definirConta(s.pessoa && s.pessoa.etiqueta)
    // o recado de antes só segue se ainda vale: "a sua sessão terminou" é de quem não entrou, e o da outra conta é da pergunta do termo
    const vale = estado.aviso === OUTRA_CONTA ? fase === 'termo' : !(s.pessoa && estado.fase === 'entrar')
    const antes = vale ? estado.aviso : ''
    mudar({ fase, pessoa: s.pessoa, logins: s.logins, termo: s.termo, aviso: lerAviso(fase === 'dentro') || antes })
    if (fase === 'dentro') comecar()
  } catch {
    mudar({ fase: 'fora-do-ar' })
  }
}

quandoPerderSessao(motivo => {
  if (estado.fase !== 'dentro' && estado.fase !== 'termo') return
  esquecerTudo()
  mudar({ fase: 'abrindo', pessoa: null, aviso: motivo === 'outra-conta' ? OUTRA_CONTA : 'A sua sessão terminou. Entre de novo.' })
  conferirSessao()
})

/** No app instalado no iPhone, o Google pode abrir numa folha por cima desta tela. Quando a pessoa volta para cá e a
 *  tela ainda é a de entrar, pergunta de novo ao servidor quem está usando: se o login terminou lá, o app entra sozinho. */
export function vigiarVolta() {
  const olhar = async () => {
    if (document.hidden || estado.fase !== 'entrar') return
    try {                                                // em silêncio: sem rede, a tela de entrar (e o que foi digitado nela) fica como está
      const r = await fetch('/api/sessao', { cache: 'no-store' })
      if (r.ok && (await r.json()).pessoa) conferirSessao()
    } catch { /* fica na tela de entrar */ }
  }
  document.addEventListener('visibilitychange', olhar)
  window.addEventListener('pageshow', olhar)
  return () => { document.removeEventListener('visibilitychange', olhar); window.removeEventListener('pageshow', olhar) }
}

/** A janela do aplicativo do PC se identifica no User-Agent; a ponte dela (pywebview) chega depois da página. */
export const noAplicativo = () => /ZayHealthApp\//.test(navigator.userAgent)
const ponteDoApp = () => new Promise(ok => (window.pywebview && window.pywebview.api && window.pywebview.api.entrar
  ? ok(window.pywebview.api) : window.addEventListener('pywebviewready', () => ok(window.pywebview.api), { once: true })))
export const cancelarEntrada = async () => (await ponteDoApp()).cancelar_entrada()

/** No site, o navegador vai e volta. No aplicativo, o login abre no navegador do sistema (o Google não
 *  aceita login dentro de janela de aplicativo) e o código volta para cá, com a prova de quem pediu. */
export async function entrarCom(provedor) {
  mudar({ aviso: '' })
  if (!noAplicativo()) { window.location.assign(`/entrar/${provedor}`); return }
  const r = await (await ponteDoApp()).entrar(provedor)
  if (!r || r.erro) throw new Error(AVISOS[r && r.erro] || AVISOS.falhou)
  await postar('/api/entrar/app', r)
  await conferirSessao()
}

export const pedirCodigo = email => { mudar({ aviso: '' }); return postar('/api/entrar/email', { email }) }

export async function confirmarCodigo(codigo) {
  await postar('/api/entrar/codigo', { codigo })
  await conferirSessao()
}

export async function cadastrar(dados) {
  await postar('/api/cadastro', dados)
  window.location.hash = '#/'
  await conferirSessao()
}

/** Depois de sair ou apagar: some tudo o que esta página sabia. */
export function foiEmbora(aviso = '') {
  esquecerTudo()
  window.location.hash = '#/'
  mudar({ fase: 'entrar', pessoa: null, aviso })
}

export async function sair() {
  await saindo()                       // este aparelho deixa de receber os avisos da conta
  await postar('/api/sair')
  foiEmbora()
}
