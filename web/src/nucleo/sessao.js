// SESSÃO: quem está usando. Decide a tela de fora (entrar, cadastro) e a de dentro (a interface).
// O cookie da sessão é HttpOnly: esta página nunca o vê, só pergunta ao servidor quem é.
import { useSyncExternalStore } from 'react'
import { carregar, definirConta, esquecerTudo, postar, quandoPerderSessao } from './ponte.js'

/** fase: 'abrindo' | 'fora-do-ar' | 'entrar' | 'cadastro' | 'dentro' */
let estado = { fase: 'abrindo', pessoa: null, logins: {}, termo: '', aviso: '' }
const ouvintes = new Set()
const mudar = m => { estado = { ...estado, ...m }; ouvintes.forEach(f => f()) }
const assinar = f => { ouvintes.add(f); return () => ouvintes.delete(f) }
export const useSessao = () => useSyncExternalStore(assinar, () => estado)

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

/** O aviso que o servidor deixou na volta do Google/Apple (#/entrar?aviso=...): lê e limpa o endereço. */
export function lerAviso() {
  const m = /[?&]aviso=([a-z-]+)/.exec(window.location.hash)
  if (!m) return ''
  window.history.replaceState(null, '', window.location.hash.replace(/\?.*$/, ''))
  return AVISOS[m[1]] || AVISOS.falhou
}

/** A pessoa corrigiu o nome ou o e-mail: a tela muda sem recarregar tudo. */
export const mudarPessoa = m => mudar({ pessoa: { ...estado.pessoa, ...m } })

export async function conferirSessao() {
  try {
    const r = await fetch('/api/sessao', { cache: 'no-store' })
    if (!r.ok) throw new Error()
    const s = await r.json()
    const fase = !s.pessoa ? 'entrar' : s.pessoa.estado === 'nova' ? 'cadastro' : 'dentro'
    definirConta(s.pessoa && s.pessoa.etiqueta)
    mudar({ fase, pessoa: s.pessoa, logins: s.logins, termo: s.termo, aviso: lerAviso() || estado.aviso })
    if (fase === 'dentro') carregar()
  } catch {
    mudar({ fase: 'fora-do-ar' })
  }
}

quandoPerderSessao(motivo => {
  if (estado.fase !== 'dentro') return
  esquecerTudo()
  mudar({ fase: 'abrindo', aviso: motivo === 'outra-conta' ? '' : 'A sua sessão terminou. Entre de novo.' })
  conferirSessao()
})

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
  await postar('/api/sair')
  foiEmbora()
}
