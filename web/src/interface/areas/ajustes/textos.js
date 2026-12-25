// O que as abas de Ajustes dizem sobre o que o servidor respondeu: datas, tamanhos e situações, em frase. Puro.
import { asHoras, numero } from '../../leituras/base.js'
import { comMaiuscula } from '../../leituras/texto.js'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dois = n => String(n).padStart(2, '0')
const meiaNoite = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

const data = (d, agora) => `${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() === agora.getFullYear() ? '' : ` ${d.getFullYear()}`}`

/** Segundos desde 1970 → 'hoje às 14:30', 'ontem às 21:17', '15 dez às 14:30' (com o ano, se for outro), no fuso de quem olha. */
export function quandoFoi(segundos, agora = new Date()) {
  if (!segundos) return 'nunca'
  const d = new Date(segundos * 1000)
  const hora = asHoras(`${dois(d.getHours())}:${dois(d.getMinutes())}`)
  const dias = Math.round((meiaNoite(agora) - meiaNoite(d)) / 864e5)
  if (dias === 0) return `hoje ${hora}`
  if (dias === 1) return `ontem ${hora}`
  return `${data(d, agora)} ${hora}`
}
export const diaDe = (segundos, agora = new Date()) => data(new Date(segundos * 1000), agora)
export const tamanho = mb => (mb >= 1024 ? `${numero(mb / 1024, 1)} GB` : `${numero(mb)} MB`)
export const nomeDoZip = dia => `zay-health-${dia}.zip`
/** Apagar uma conta pede o e-mail dela digitado; o espaço e a maiúscula do teclado não contam. Sem saber o e-mail, não se apaga. */
export const podeApagar = (digitado, email) => !!email && String(digitado || '').trim().toLowerCase() === email.toLowerCase()

/* ------------------------------------------------ segurança */
export const oQueAconteceu = a => comMaiuscula(a.evento) + (a.detalhe ? ` · ${a.detalhe}` : '')
/** A sessão de agora primeiro; as outras seguem na ordem do servidor (a última usada antes). */
export const sessoesEmOrdem = lista => [...lista].sort((a, b) => Number(b.esta) - Number(a.esta))

/* ------------------------------------------------ administração */
const ATRASADO = 30 * 3600                               // o backup sai todo dia às 04:15

/** Como está o backup: { nome, nota, ruim }. Só vale o que entrou inteiro. */
export function situacaoDoBackup({ backups, backup }, agora = new Date()) {
  const bom = backups.find(b => b.inteiro)
  const nota = bom ? `último: ${quandoFoi(bom.quando, agora)}, ${tamanho(bom.mb)}` : 'faça o primeiro agora'
  if (backup.andando) return { nome: 'Copiando…', nota, ruim: false }
  if (!bom) return { nome: 'Ainda não há backup', nota, ruim: true }
  const velho = agora.getTime() / 1000 - bom.quando > ATRASADO
  return { nome: velho ? 'O último backup está velho' : 'Em dia', nota, ruim: velho }
}
/** Só o que o termo do cadastro promete que quem administra vê: nada de último acesso, uso ou saúde. */
export function estadoDaPessoa(p, agora = new Date()) {
  if (p.dono) return 'administra o servidor'
  if (p.bloqueada) return 'acesso suspenso'
  if (p.estado === 'nova') return 'ainda não terminou o cadastro'
  return `desde ${diaDe(p.criada_em, agora)}`
}
/** Quem acabou de ser convidado aparece no alto. */
export const maisNovos = convites => [...convites].sort((a, b) => b.criado_em - a.criado_em)
/** O que dizer depois de convidar. `email`: 'enviado' | 'falhou' | 'desligado'. */
export function resultadoDoConvite({ para, email }, endereco) {
  if (email === 'enviado') return { bom: true, texto: `E-mail enviado para ${para}.` }
  const porque = email === 'desligado' ? ': o envio não está configurado neste servidor' : ''
  return { bom: false, texto: `${para} já pode entrar, mas o e-\u2060mail não saiu${porque}. Mande o endereço você: ${endereco}` }
}

/* ------------------------------------------------ chaves de fora (Zay Hub, site central) */
export function situacaoDaChave(c, ligado, desligado, agora = new Date()) {
  if (!c) return desligado
  return `${ligado} desde ${quandoFoi(c.criada_em, agora)}. ${c.usada_em ? `Último uso: ${quandoFoi(c.usada_em, agora)}.` : 'Ainda não usado.'}`
}
