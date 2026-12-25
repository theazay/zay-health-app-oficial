// O QUE SE GRAVA NOS AGENTES, sempre do mesmo jeito: espera o servidor, conta o que aconteceu e, na recusa, mostra a frase
// dele e relê a lista (outra tela pode ter mudado ou apagado o agente). Desfazer só onde o servidor sabe voltar: ligar e pausar.
import { acoesDosAgentes, assinarAgentes, fotoAgentes, lerAgentes, relerAgentes } from '../../../nucleo/agentes-loja.js'
import { paraGravar, quandoLimpo } from '../../../nucleo/agentes.js'
import { mesmos } from '../../../nucleo/igual.js'
import { guardarRascunho, largarRascunho, lerRascunho } from '../../../nucleo/rascunho.js'
import { CONTA_MUDOU, aoEsquecer } from '../../../nucleo/ponte.js'
import { acoes, estado } from '../../loja.js'
import { chaveDoAgente, fraseDoErro, paraEditar } from './leituras.js'

export const agenteAtual = id => { const { estado: lido } = fotoAgentes(); return (lido && lido.agentes.find(a => a.id === id)) || null }

/** Devolve o que o servidor respondeu, ou null se não gravou (e o erro aparece). */
async function gravar(fazer) {
  try {
    return (await fazer()) || true
  } catch (err) {
    if (err.status) await lerAgentes()
    acoes.avisar(fraseDoErro(err), { erro: true })
    return null
  }
}

/** Ligar ou pausar muda a revisão do agente: um formulário dele pela metade acompanha, senão salvar seria recusado à toa. */
function acompanhar(antes, novo) {
  const chave = chaveDoAgente(antes.id)
  const r = lerRascunho(chave)
  if (r && r.revisao === antes.revisao) guardarRascunho(chave, { ...r, revisao: novo.revisao, ativo: novo.ativo })
}
export async function alternar(id, ativo) {
  const antes = agenteAtual(id)
  const novo = await gravar(() => { if (!antes) throw new Error('esse agente não existe mais'); return acoesDosAgentes.alternar(id, ativo) })
  if (!novo) return
  acompanhar(antes, novo)
  acoes.avisar(`“${antes.nome}” ${ativo ? 'ligado' : 'pausado'}.`, { desfazer: () => alternar(id, !ativo) })
}
export async function apagar(id) {
  if (!await gravar(() => acoesDosAgentes.apagar(id))) return
  largarRascunho(chaveDoAgente(id))
  acoes.avisar('Agente apagado.')
}
export async function limpar() {
  if (await gravar(() => acoesDosAgentes.limpar())) acoes.avisar('Conversa apagada.')
}

const noAr = new Map()                                      // o que se mandou gravar, e de que conta → { vez: a gravação que ainda não voltou, r, de, onde }
/**
 * Cria ou muda. `mensagem`: a fala da conversa que montou o rascunho, que passa a levar ao agente. Devolve { salvo, mudou, chave }, { erro, revisao? } ou { largou }.
 * O mesmo pedido outra vez com a gravação no ar (dois toques) espera a primeira: é um agente só. Com outro texto (o cartão da conversa, depois de
 * cancelar o formulário dele) não se manda: a fala teria dois agentes.
 */
export function salvar(r, onde = {}) {
  const { de } = fotoAgentes()
  const k = JSON.stringify([de, r])
  const no = noAr.get(k)
  if (no && no.onde.largou) return no.vez.then(x => (x.largou ? salvar(r, onde) : x))      // a que está no ar foi cancelada: se não criou nada, vale esta
  if (!no && !r.id && osDaqui(onde.chave).length) return Promise.resolve({ erro: ESPERE })
  if (!no) noAr.set(k, { de, onde, r, vez: gravarAgente(r, onde).finally(() => { noAr.delete(k); soltarNascidos() }) })
  return noAr.get(k).vez
}
const osDaqui = chave => (chave ? [...noAr.values()].filter(x => x.onde.chave === chave && x.de === fotoAgentes().de) : [])
const ESPERE = 'O agente ainda está sendo salvo. Espere um instante.'
/** Abre o formulário. Com o rascunho `chave` ainda sendo gravado, não: o que se escrevesse ali não se saberia se é dele ou de outro. */
export function abrirFormulario(dados, chave, mais = {}) {
  if (osDaqui(chave).length) { acoes.avisar(ESPERE); return }
  const nasceu = soltarNascidos().get(chave)
  if (nasceu && mais.mensagem) {                              // a fala da conversa já leva a ele: não se monta outro igual
    if (!nasceu.aMais) acoes.avisar(`“${nasceu.nome}” já foi criado.`)
    return
  }
  acoes.abrir('agente', { empilha: true, dados, chave, ...mais })
}

/* ------------------------------------------------ a criação cuja resposta se perdeu: o servidor pode ter criado */
/** chave do rascunho → { mandei: cada versão que foi, antes: os ids que havia, mensagem, id: quem nasceu, quando a lista mostrar, vista: a revisão dele de que a pessoa já soube } */
const perdidas = new Map()
aoEsquecer(() => perdidas.clear())
const agentesDaqui = () => (fotoAgentes().estado || {}).agentes || []
/* o servidor troca por espaço os caracteres de controle; no pedido, a quebra de linha e a tabulação ficam (servidor/zay/agentes.py) */
const nomeLimpo = t => t.replace(/[\x00-\x1f\x7f]/g, ' ').trim()
const pedidoLimpo = t => t.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ').trim()
const semId = r => ({ ...paraGravar({ ...r, id: null, ativo: false }), nome: nomeLimpo(r.nome), instrucao: pedidoLimpo(r.instrucao) })
const iguais = (a, b) => mesmos(semId(a), semId(b))
/** O que o servidor guarda como foi. Os parâmetros das consultas e da condição se comparam à parte: ele completa os que faltam. */
const comoNasce = r => ({ nome: nomeLimpo(r.nome), instrucao: pedidoLimpo(r.instrucao), icone: r.icone, avisar: r.avisar, quando: quandoLimpo(r.quando),
  consultas: r.consultas.map(c => c.id), condicao: (r.condicao || {}).id })
const valeIgual = (foi, esta) => foi === null || foi === undefined || foi === ''
  || (typeof foi === 'number' ? Math.abs(foi - esta) < 0.01 : nomeLimpo(String(foi)) === nomeLimpo(String(esta)))      // ele guarda duas casas
const mesmosParametros = (foi, esta) => Object.entries((foi || {}).params || {}).every(([k, v]) => valeIgual(v, ((esta || {}).params || {})[k]))
/** O agente `x`, como acabou de nascer, é o que se mandou em `r`? */
const nasceuDe = (r, x) => mesmos(comoNasce(r), comoNasce(x)) && mesmosParametros(r.condicao, x.condicao)
  && r.consultas.every((c, i) => mesmosParametros(c, x.consultas[i]))
const nomeEPedido = (a, b) => nomeLimpo(a.nome) === nomeLimpo(b.nome) && pedidoLimpo(a.instrucao) === pedidoLimpo(b.instrucao)
/**
 * O agente que nasceu, se a lista daqui já o mostra, ou null. Quem ainda está como nasceu (revisão 1) e não é igual ao que foi mandado é outro, com o
 * mesmo nome e o mesmo pedido, e não volta a ser olhado. Reconhecido uma vez, continua sendo ele mesmo que mude de nome.
 */
function nascidoDe(p) {
  if (!p.id) {
    for (const x of agentesDaqui()) if (x.revisao === 1 && !p.mandei.some(r => nasceuDe(r, x))) p.antes.add(x.id)
    p.id = (agentesDaqui().find(x => !p.antes.has(x.id) && p.mandei.some(r => nomeEPedido(r, x))) || {}).id
  }
  return (p.id && agenteAtual(p.id)) || null
}
/** O agente que nasceu foi mudado depois (na lista, ou em outro aparelho) sem que a pessoa saiba, daqui, que vai passar por cima? */
const mudouLa = (p, a) => ![1, p.vista].includes(a.revisao) && !p.mandei.some(x => iguais(x, paraEditar(a)))
/** Lê a lista e procura. Sem conseguir ler não dá para saber: é erro de rede, e não um segundo agente. */
async function acharPerdida(p) {
  const { de } = fotoAgentes()
  await relerAgentes()
  const { de: agora, estado: lido, erro } = fotoAgentes()
  if (agora !== de) throw Object.assign(new Error(CONTA_MUDOU), { motivo: CONTA_MUDOU })
  if (erro || !lido) throw new TypeError('Failed to fetch')
  return nascidoDe(p)
}
/**
 * Cancelou: o que foi sem resposta deixa de ser deste rascunho. O próximo com a mesma chave é outro agente, e nunca passa por cima. Menos a fala
 * da conversa: o cartão dela continua lá, com o seu Salvar, e é sempre o mesmo agente.
 */
export function desistir(chave) {
  if (!(perdidas.get(chave) || {}).mensagem) perdidas.delete(chave)
  osDaqui(chave).forEach(x => { x.onde.largou = true })
}
const aberto = chave => estado().janelas.some(j => j.tipo === 'agente' && j.chave === chave)
const comoEdicao = (r, a) => ({ ...r, id: a.id, revisao: a.revisao, ativo: a.ativo })
/**
 * Assim que a lista mostra quem nasceu, e com o formulário fechado, a chave volta a ser de um agente novo: a fala que o montou leva a ele, e o
 * que se escreveu depois do pedido vai para a edição dele. Resolvido na hora, antes que alguém edite o agente. → Map chave → { nome, aMais }
 */
function soltarNascidos() {
  const soltos = new Map()
  const criando = [...noAr.values()].filter(x => !x.r.id && x.de === fotoAgentes().de)
  for (const [chave, p] of [...perdidas]) {
    if (criando.some(x => p.mandei.some(r => nomeEPedido(r, x.r)))) continue      // o que aparecer agora pode ser dela: espera a resposta
    const nasceu = nascidoDe(p)
    if (!nasceu || osDaqui(chave).length || aberto(chave)) continue
    const r = lerRascunho(chave)
    const dele = chaveDoAgente(nasceu.id)
    const foiAssim = p.mandei.length === 1 && !!r && iguais(r, p.mandei[0])
    const aMais = !!r && !foiAssim && !iguais(r, paraEditar(nasceu))
    if (aMais && lerRascunho(dele)) continue                   // a edição dele já tem outra coisa escrita: nenhuma das duas some
    perdidas.delete(chave)
    largarRascunho(chave)
    if (aMais) {
      guardarRascunho(dele, { ...comoEdicao(r, nasceu), revisao: mudouLa(p, nasceu) ? 1 : nasceu.revisao })      // com a 1 o servidor recusa, e a tela avisa
      acoes.avisar(`“${nasceu.nome}” já foi criado. O que você escreveu depois está na edição dele.`)
    }
    if (p.mensagem) acoesDosAgentes.ligarRascunho(p.mensagem, nasceu.id)
    soltos.set(chave, { nome: nasceu.nome, aMais })
  }
  return soltos
}
assinarAgentes(soltarNascidos)

const semResposta = err => err.motivo !== CONTA_MUDOU && (!err.status || [200, 502, 503, 504].includes(err.status))
/** Cria ou muda no servidor. A conexão pode cair depois de ele gravar: antes de criar de novo, procura o que nasceu. */
async function mandarAgente(r, onde) {
  const { chave, mensagem } = onde
  const p = !r.id && perdidas.get(chave)
  const nasceu = p && await acharPerdida(p)
  if (p && onde.largou) throw Object.assign(new Error('cancelado'), { cancelado: true })
  if (nasceu) {
    if (mudouLa(p, nasceu)) {                                 // por cima, só na segunda vez, com a pessoa sabendo
      p.vista = nasceu.revisao
      throw Object.assign(new Error('mudou'), { mudouLa: true })
    }
    p.mandei.push(r)                                          // se esta resposta também se perder, ele já pode estar assim
    const salvo = await acoesDosAgentes.salvar(comoEdicao(r, nasceu))
    perdidas.delete(chave)
    return salvo
  }
  if (p) perdidas.delete(chave)
  const antes = new Set(agentesDaqui().map(a => a.id))
  try {
    return await acoesDosAgentes.salvar(r)
  } catch (err) {
    if (r.id || !chave || !semResposta(err)) throw err
    const nova = { mandei: [r], antes, mensagem }
    if (!onde.largou || mensagem) perdidas.set(chave, nova)      // cancelou enquanto ia: procura agora, e só a fala da conversa continua procurando
    const achado = await acharPerdida(nova).catch(() => null)
    if (!achado) throw err
    perdidas.delete(chave)
    return achado
  }
}
const MUDOU = 'Este agente mudou em outra tela enquanto você editava. O que você escreveu continua aqui: salvar de novo vale por cima.'
async function gravarAgente(r, onde) {
  const { chave, mensagem } = onde
  try {
    const salvo = await mandarAgente(r, onde)
    if (!r.id) perdidas.forEach(p => p.antes.add(salvo.id))    // este é deste rascunho: nenhum outro que se perdeu pode ser ele
    // o que se escreveu enquanto gravava não foi, e fica no rascunho, que é deste agente: salvar de novo muda este em vez de criar outro
    const sobra = chave && lerRascunho(chave)
    const mudou = !!sobra && JSON.stringify(sobra) !== JSON.stringify(r)
    const dele = chaveDoAgente(salvo.id)
    if (chave) largarRascunho(chave)
    if (mudou) guardarRascunho(dele, comoEdicao(sobra, salvo))
    if (mensagem) acoesDosAgentes.ligarRascunho(mensagem, salvo.id)
    acoes.avisar(r.id || salvo.ativo ? 'Agente salvo.' : 'Agente criado, pausado.')
    return { salvo, mudou, chave: dele }
  } catch (err) {
    if (err.cancelado) return { largou: true }
    if (err.mudouLa) return { erro: MUDOU }
    if (err.status) await lerAgentes()
    const atual = err.motivo === 'atrasada' ? agenteAtual(r.id) : null
    if (!atual) return { erro: fraseDoErro(err) }
    return { revisao: atual.revisao, ativo: atual.ativo, erro: MUDOU }
  }
}
