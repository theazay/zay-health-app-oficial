// Agentes: as contas da tela, sem DOM. Quem valida de verdade é o servidor; aqui é só para o formulário
// avisar antes de mandar e para escrever "quando" e "próxima vez" em português.
// As formas são as do motor comum (servidor/zay/agentes.py): consultas [{ id, params }], condicao { id, params } | null,
// dias da semana 0 = domingo ... 6 = sábado (como o getDay()).
import { asHoras } from '../motor/formatar.js'

export const MAX_INSTRUCAO = 1000
export const MAX_CONSULTAS = 6
export const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const ORDEM_DA_SEMANA = [1, 2, 3, 4, 5, 6, 0]          // na tela a semana começa na segunda
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const naOrdem = dias => ORDEM_DA_SEMANA.filter(d => (dias || []).includes(d))
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

export const SITUACOES = {
  ok: 'avisou', nada: 'nada a avisar', falhou: 'falhou', pulada: 'pulada',
}

const lista = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`)

/** { tipo, dias, dia, hora } → "Toda quinta às 19:00" */
export function quandoEmTexto(q) {
  if (!q || q.tipo === 'manual') return 'Só quando você pedir'
  const hora = asHoras(q.hora)
  if (q.tipo === 'diario') return `Todo dia ${hora}`
  if (q.tipo === 'mensal') return `Todo dia ${q.dia} do mês ${hora}`
  const dias = naOrdem(q.dias)
  if (dias.length === 7) return `Todo dia ${hora}`
  if (dias.length === 1) return `${dias[0] === 0 || dias[0] === 6 ? 'Todo' : 'Toda'} ${SEMANA_LONGA[dias[0]]} ${hora}`
  return `${lista(dias.map(d => SEMANA[d]))} ${hora}`
}

const meiaNoite = d => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const ultimoDia = (ano, mes) => new Date(ano, mes + 1, 0).getDate()

/** A próxima vez depois de `agora` (Date local), ou null se for manual. Mês curto usa o último dia. */
export function proximaVez(q, agora) {
  if (!q || q.tipo === 'manual' || !RE_HORA.test(q.hora || '')) return null
  const [h, m] = q.hora.split(':').map(Number)
  for (let k = 0; k <= 62; k++) {
    const d = meiaNoite(agora)
    d.setDate(d.getDate() + k)
    d.setHours(h, m, 0, 0)
    if (d <= agora) continue
    const semana = d.getDay()
    if (q.tipo === 'diario') return d
    if (q.tipo === 'semanal' && (q.dias || []).includes(semana)) return d
    if (q.tipo === 'mensal' && d.getDate() === Math.min(q.dia, ultimoDia(d.getFullYear(), d.getMonth()))) return d
  }
  return null
}

const dois = n => String(n).padStart(2, '0')
const horaDe = d => `${dois(d.getHours())}:${dois(d.getMinutes())}`

/** Date → "hoje, 16:00" · "amanhã, 07:30" · "quinta, 19:00" · "21/12, 20:00" */
export function diaEmTexto(d, agora) {
  const dias = Math.round((meiaNoite(d) - meiaNoite(agora)) / 864e5)
  const hora = horaDe(d)
  if (dias === 0) return `hoje, ${hora}`
  if (dias === 1) return `amanhã, ${hora}`
  if (dias === -1) return `ontem, ${hora}`
  if (dias > 1 && dias < 7) return `${SEMANA_LONGA[d.getDay()]}, ${hora}`
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}, ${hora}`
}

/** 8421 → "8,4 mil" */
export function tokensEmTexto(n) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n < 1000) return String(Math.round(n))
  return `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.', ',')} mil`
}

export function rascunhoVazio() {
  return { id: null, nome: '', icone: 'sono', instrucao: '', consultas: [], quando: { tipo: 'diario', dias: [1], dia: 1, hora: '08:00' },
    condicao: null, avisar: 'sempre', ativo: false, modelo: null }
}

const padroes = regras => Object.fromEntries(Object.entries(regras || {}).map(([k, r]) => [k, r.padrao]))

/** Um modelo pronto (ou um agente, para duplicar) vira rascunho: nasce pausado e sem id. */
export function rascunhoDe(origem, { copia = false } = {}) {
  const v = rascunhoVazio()
  return { ...v, nome: copia ? `${origem.nome} (cópia)`.slice(0, 60) : origem.nome, icone: origem.icone, instrucao: origem.instrucao,
    consultas: (origem.consultas || []).map(c => ({ id: c.id, params: { ...c.params } })),
    quando: { ...v.quando, ...origem.quando, dias: [...((origem.quando || {}).dias || v.quando.dias)] },
    condicao: origem.condicao ? { id: origem.condicao.id, params: { ...origem.condicao.params } } : null,
    avisar: origem.avisar || 'sempre', modelo: copia ? origem.modelo || null : origem.id }
}

/** Liga ou desliga uma consulta do rascunho, com os parâmetros padrão. */
export function alternarConsulta(r, id, catalogo) {
  const tem = r.consultas.some(c => c.id === id)
  return { ...r, consultas: tem ? r.consultas.filter(c => c.id !== id)
    : [...r.consultas, { id, params: padroes(catalogo.consultas[id].params) }] }
}

export function escolherCondicao(r, id, catalogo) {
  return { ...r, condicao: id ? { id, params: padroes(catalogo.condicoes[id].params) } : null,
    avisar: id ? r.avisar : 'sempre' }
}

function errosDeParametros(regras, valores, onde, erros) {
  for (const [k, regra] of Object.entries(regras || {})) {
    const v = (valores || {})[k]
    if (!Number.isInteger(v) || v < regra.min || v > regra.max) erros[`${onde}.${k}`] = `de ${regra.min} a ${regra.max}`
  }
}

/** { campo: 'o que falta' }; vazio quer dizer que dá para salvar. O servidor confere de novo.
 *  Com `textoLivre` falso (o que a pessoa escreve não vai à IA), o pedido não é dela: é o do modelo pronto, ou o aviso da condição. */
export function conferir(r, catalogo, { textoLivre = true } = {}) {
  const erros = {}
  if (!r.nome.trim()) erros.nome = 'dê um nome'
  else if (r.nome.trim().length > 60) erros.nome = 'até 60 letras'
  if (!textoLivre) {
    if (!r.modelo && !r.condicao) erros.condicao = 'sem modelo pronto, o agente precisa de uma condição'
  } else if (!r.instrucao.trim() && !r.condicao) erros.instrucao = 'escreva o pedido'
  else if (r.instrucao.length > MAX_INSTRUCAO) erros.instrucao = `até ${MAX_INSTRUCAO} letras`
  if (!catalogo.icones.includes(r.icone)) erros.icone = 'escolha um ícone'
  if (!r.consultas.length && !r.condicao) erros.consultas = 'escolha ao menos uma consulta'
  else if (r.consultas.length > MAX_CONSULTAS) erros.consultas = `até ${MAX_CONSULTAS} consultas`
  for (const c of r.consultas) {
    if (!catalogo.consultas[c.id]) erros.consultas = 'consulta desconhecida'
    else errosDeParametros(catalogo.consultas[c.id].params, c.params, `consulta.${c.id}`, erros)
  }
  const q = r.quando || {}
  if (!['manual', 'diario', 'semanal', 'mensal'].includes(q.tipo)) erros.quando = 'escolha quando'
  if (q.tipo !== 'manual' && !RE_HORA.test(q.hora || '')) erros.hora = 'hora no formato 08:00'
  if (q.tipo === 'semanal' && !(q.dias || []).length) erros.dias = 'escolha ao menos um dia'
  if (q.tipo === 'mensal' && !(Number.isInteger(q.dia) && q.dia >= 1 && q.dia <= 31)) erros.dia = 'dia de 1 a 31'
  if (r.condicao) {
    if (!catalogo.condicoes[r.condicao.id]) erros.condicao = 'condição desconhecida'
    else errosDeParametros(catalogo.condicoes[r.condicao.id].params, r.condicao.params, 'condicao', erros)
  }
  if (!['sempre', 'so_se_importante'].includes(r.avisar)) erros.avisar = 'escolha quando avisar'
  return erros
}

/** Só o que o servidor guarda de `quando`: sem os campos dos outros tipos. */
export function quandoLimpo(q) {
  if (q.tipo === 'manual') return { tipo: 'manual' }
  if (q.tipo === 'semanal') return { tipo: 'semanal', dias: [...new Set(q.dias)].sort((a, b) => a - b), hora: q.hora }
  if (q.tipo === 'mensal') return { tipo: 'mensal', dia: q.dia, hora: q.hora }
  return { tipo: 'diario', hora: q.hora }
}

/** Mensagens de agente ainda não lidas (o servidor também manda a conta pronta, em `naoLidos`). */
export const naoLidos = mensagens => (mensagens || []).filter(m => m.de === 'agente' && !m.lida).length

/** As linhas do cartão de rascunho: o que cada campo diz, em uma frase. */
export function resumoDoRascunho(r, catalogo) {
  const nomeDe = (tabela, id) => (tabela[id] || {}).nome || id
  return {
    nome: r.nome.trim() || 'sem nome',
    instrucao: r.instrucao.trim() || (r.condicao ? 'o aviso da condição, com os números dela' : 'sem pedido'),
    consultas: r.consultas.length ? lista(r.consultas.map(c => nomeDe(catalogo.consultas, c.id))) : 'nenhuma',
    quando: quandoEmTexto(r.quando),
    condicao: r.condicao ? nomeDe(catalogo.condicoes, r.condicao.id) : 'sempre (sem condição)',
    avisar: r.avisar === 'so_se_importante' ? 'Só se for importante' : 'Sempre',
  }
}

/** Os campos do cartão que têm erro: { nome: true, consultas: true... } a partir de conferir(). */
export function camposComErro(erros) {
  const de = k => (k.startsWith('consulta') ? 'consultas' : k.startsWith('condicao') ? 'condicao' : ['hora', 'dias', 'dia', 'quando'].includes(k) ? 'quando' : k)
  return Object.fromEntries(Object.keys(erros).map(k => [de(k), true]))
}

/* ------------------------------------------------ o que vem do servidor */

const porId = lista => Object.fromEntries((lista || []).map(({ id, ...resto }) => [id, resto]))

/** O `GET /api/agentes` do motor → o catálogo que o painel usa (consultas e condições por id). */
export function catalogoDe(listagem, telas = {}) {
  return { icones: listagem.icones || [], consultas: porId(listagem.consultas), condicoes: porId(listagem.condicoes), modelos: listagem.modelos || [], telas }
}

/** As mensagens da conversa do motor → as do painel. As `naoLidos` mais novas de agente são as que a pessoa ainda não viu. */
export function mensagensDe(mensagens, quantasNovas = 0) {
  const lista = mensagens || []
  const deAgente = lista.filter(m => m.papel === 'agente')
  const novas = new Set(deAgente.slice(Math.max(0, deAgente.length - quantasNovas)).map(m => m.id))
  return lista.map(m => {
    if (m.papel === 'agente') return { id: m.id, de: 'agente', agente: m.agente, nome: m.nome, icone: m.icone, fim: m.quando, titulo: m.titulo || '', texto: m.texto,
      telas: m.telas || [], situacao: m.situacao, importante: m.importante === true, lida: !novas.has(m.id) }
    if (m.papel === 'rascunho') return { id: m.id, de: 'sistema', texto: m.texto || 'Montei um rascunho com o que você pediu.', rascunho: m.rascunho, avisos: m.avisos || [] }
    return { id: m.id, de: m.papel === 'pessoa' ? 'pessoa' : 'sistema', texto: m.texto, telas: m.telas || [], ...(m.consultas ? { consultas: m.consultas } : {}) }
  })
}

/** O agente que nasceu de uma fala de rascunho, ou null. Primeiro a ligação que este aparelho guardou ao salvar (id da fala → id do
 *  agente); sem ela (outro aparelho), o agente igual ao rascunho como a IA montou. Agente apagado desfaz a ligação sozinho. */
export function agenteDoRascunho(m, agentes, ligacoes) {
  const lista = agentes || []
  const ligado = (ligacoes || {})[m.id]
  if (ligado && lista.some(a => a.id === ligado)) return ligado
  const r = m.rascunho
  if (!r || !r.nome) return null
  const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  const achado = lista.find(a => a.nome === r.nome && a.instrucao === (r.instrucao || '') && igual(a.consultas, r.consultas) && igual(a.quando, r.quando) && igual(a.condicao, r.condicao))
  return achado ? achado.id : null
}

/** O agente como o servidor recebe: só os campos dele, com a revisão de onde a tela partiu e o fuso do aparelho. */
export function paraGravar(r, fuso) {
  const corpo = { nome: r.nome.trim(), icone: r.icone, instrucao: r.instrucao, consultas: r.consultas, quando: quandoLimpo(r.quando), condicao: r.condicao || null,
    avisar: r.avisar, modelo: r.modelo || null, ativo: r.ativo === true }
  if (r.id) corpo.revisao = r.revisao
  if (fuso) corpo.fuso = fuso
  return corpo
}

/** Os recados importantes que a pessoa ainda não viu: é o que a tela inicial mostra nos avisos. */
export const recadosImportantes = mensagens => (mensagens || []).filter(m => m.de === 'agente' && m.importante && !m.lida && m.situacao === 'ok')
