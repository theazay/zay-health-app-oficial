// O QUE A CONVERSA E OS AGENTES DIZEM, sem desenho e sem rede: para onde cada recado leva, a linha de cada agente na lista,
// o estado da IA em palavras e a frase de cada recusa. As contas do agente (quando, próxima vez, conferência) são de
// nucleo/agentes.js; aqui só se escolhe o que mostrar.
import { diaEmTexto, proximaVez, quandoEmTexto, rascunhoVazio, resumoDoRascunho, tokensEmTexto } from '../../../nucleo/agentes.js'

/* ------------------------------------------------ as frases que são obrigação (docs/seguranca.md) */
const PARA_ONDE = 'O que você escreve aqui vai para a IA que você escolheu.'
const SEM_TEXTO = 'Aqui, o que você escreve não vai para a IA.'
export const FRASES = {
  conversa: `${PARA_ONDE} Do app vão só os números de que a pergunta precisa. Não é diagnóstico.`,
  conversaFechada: `${SEM_TEXTO} Os agentes mandam só números. Não é diagnóstico.`,
  pedido: `${PARA_ONDE} Do app, ela recebe só os números do que ele olha.`,
  pedidoDoModelo: `${SEM_TEXTO} Este agente usa o pedido do modelo pronto, escrito pelo app. Você muda o que ele olha, quando trabalha e a condição.`,
  pedidoDaCondicao: `${SEM_TEXTO} Sem modelo pronto, a IA recebe só o aviso da condição e os números do que ele olha.`,
  consultas: 'Até 6, e só números. Ele não vê o que você escreveu no diário, o lugar dos treinos nem a medição minuto a minuto.',
  semDetalhe: 'As que dizem “precisa do termo novo” leem os seus números um a um. Até você aceitar, elas mandam só o resumo do assunto, e a da comida não manda nada.',
}
/** As consultas que levam uma linha por treino, noite, dia ou pesagem (`"detalhe": True` em servidor/zay/agentes_app.py; o teste compara). */
export const UM_A_UM = ['treino_a_treino', 'noite_a_noite', 'coracao_dia_a_dia', 'movimento_dia_a_dia', 'agua_dia_a_dia', 'comida_dia_a_dia', 'pesagens']

/* ------------------------------------------------ a IA desta conta */
export const iaPronta = estado => !!(estado && estado.ia.ligada && estado.ia.configurada)
const textoAberto = estado => estado.textoLivre !== false
/** Dá para mandar uma mensagem agora? */
export const podeEscrever = estado => iaPronta(estado) && textoAberto(estado)
const tituloDaIA = estado => (estado.ia.configurada ? 'A IA está desligada' : 'Falta configurar a IA')

/** Por que o campo da conversa está travado, ou null: { titulo, texto, irParaIA, campo }. `campo` é o que ele diz no lugar do exemplo. */
export function travaDaConversa(estado) {
  if (!textoAberto(estado)) {
    return { titulo: 'Os recados dos seus agentes chegam aqui', texto: `Cada agente assina o que escreve, e você abre a pergunta certa por aqui.`, irParaIA: false,
      campo: 'Escrever para a IA ainda não está liberado' }
  }
  if (iaPronta(estado)) return null
  return { titulo: tituloDaIA(estado), irParaIA: true, campo: 'A conversa precisa da IA ligada',
    texto: 'Para conversar é preciso ligar a IA, com a sua chave. Os recados de agentes com condição simples (água abaixo da meta, por exemplo) chegam aqui mesmo sem ela.' }
}
/** A frase curta ao lado de "Perguntar outra coisa", na tela inicial. */
export function notaDoCampo(estado) {
  if (!estado) return ''
  if (!textoAberto(estado)) return SEM_TEXTO
  return iaPronta(estado) ? 'Vai para a IA que você escolheu. Não é diagnóstico.' : `${tituloDaIA(estado)}. Os recados ainda chegam.`
}
/** O aviso no alto dos agentes quando algo impede que eles trabalhem no horário, ou null. */
export function avisoDosAgentes(estado) {
  if (!iaPronta(estado)) return { titulo: tituloDaIA(estado), texto: 'Só os agentes com condição simples avisam, com um texto fixo do app.' }
  if (estado.ajustes && !estado.ajustes.sozinhos) {
    return { titulo: 'Os agentes que usam IA só rodam quando você pede',
      texto: 'Para trabalharem no horário, ligue “Agentes podem trabalhar sozinhos”. Isso manda à IA os números que cada um olha, sem você estar olhando.' }
  }
  return null
}

/* ------------------------------------------------ um agente */
/** No horário combinado ele avisa mesmo? Com condição, sim (o texto é do app); sem condição, só com a IA pronta e liberada. */
const rodaSozinho = (a, estado) => !!a.condicao || (iaPronta(estado) && !!(estado.ajustes && estado.ajustes.sozinhos))

/** A linha embaixo do nome: { texto, ruim }. */
export function linhaDoAgente(a, estado, agora) {
  if (a.pausadoPor === 'falhas') return { texto: 'Pausado: falhou 3 vezes seguidas', ruim: true }
  if (!a.ativo) return { texto: 'Pausado' }
  const proxima = a.proxima ? new Date(a.proxima) : proximaVez(a.quando, agora)
  if (!proxima) return { texto: quandoEmTexto(a.quando) }
  if (!rodaSozinho(a, estado)) return { texto: 'Por enquanto, só quando você pedir' }
  return { texto: `Próxima: ${diaEmTexto(proxima, agora)}` }
}
export function usoEmTexto(uso) {
  const { execucoes = 0, tokens = 0 } = uso || {}
  return `${execucoes} ${execucoes === 1 ? 'vez' : 'vezes'}, ${tokensEmTexto(tokens)} tokens`
}
export const novosDoAgente = (conversa, id) => conversa.filter(m => m.de === 'agente' && m.agente === id && !m.lida).length
export const limiteDeAgentes = estado => (estado.ajustes && estado.ajustes.tetos.agentes) || 20
export const cheio = estado => estado.agentes.length >= limiteDeAgentes(estado)

/** Um agente (ou o que a IA montou) pronto para o formulário: `quando` vem do servidor só com os campos do tipo dele. */
export function paraEditar(origem) {
  const v = rascunhoVazio()
  const q = Object.fromEntries(Object.entries(origem.quando || {}).filter(([, x]) => x !== null && x !== undefined))
  return { ...v, ...origem, quando: { ...v.quando, ...q } }
}
/** O resumo campo a campo, com a mesma forma de escrever em todos: o do motor diz "sempre (sem condição)", em minúscula. */
export function resumoDe(r, catalogo) {
  const x = resumoDoRascunho(r, catalogo)
  return r.condicao ? x : { ...x, condicao: 'Sempre, sem condição' }
}
export const chaveDoAgente = id => `agente:${id}`

/** O nome de cada ícone, para quem ouve a tela. */
export const NOME_DO_ICONE = { sono: 'Lua', gota: 'Gota', coracao: 'Coração', treinos: 'Haltere', atividade: 'Movimento', hrv: 'Batimentos', balanca: 'Balança', habitos: 'Anéis',
  tendencias: 'Gráfico', calendario: 'Calendário' }

/* ------------------------------------------------ para onde um recado leva */
const PERGUNTA = {
  sono: { rota: 'dormi', nome: 'Dormi bem?' }, coracao: { rota: 'coracao', nome: 'Meu coração está descansado?' }, treinos: { rota: 'treinar', nome: 'Posso treinar pesado?' },
  alimentacao: { rota: 'comi', nome: 'Bebi e comi bem?' }, habitos: { rota: 'falta', nome: 'O que falta hoje?' }, tendencias: { rota: 'mudou', nome: 'O que mudou em mim?' },
}
const INICIO = { rota: 'hoje', nome: 'Como estou hoje?' }
/** O servidor manda a tela da interface antiga; dois assuntos moram hoje em outro lugar: o peso em Sobre mim, os passos em "O que falta hoje?". */
const PESO = { rota: 'perfil', nome: 'O meu peso' }
const DA_CONSULTA = { peso: PESO, pesagens: PESO, atividade: PERGUNTA.habitos, movimento_dia_a_dia: PERGUNTA.habitos }

/** As telas de uma mensagem → os botões dela, sem repetir. `consultas`: os ids que ela usou, se der para saber. */
export function destinosDe(telas, consultas, catalogo) {
  const saida = []
  const por = d => { if (!saida.some(x => x.rota === d.rota)) saida.push(d) }
  for (const tela of telas || []) {
    const daqui = (consultas || []).filter(id => (catalogo.consultas[id] || {}).tela === tela)
    if (daqui.length) daqui.forEach(id => por(DA_CONSULTA[id] || PERGUNTA[tela] || INICIO))
    else por(Object.hasOwn(PERGUNTA, tela) ? PERGUNTA[tela] : INICIO)
  }
  return saida
}

/* ------------------------------------------------ palavras */
export const contagem = n => (n > 9 ? '9+' : String(n))
export const quandoFoi = (iso, agora) => { const d = new Date(iso || NaN); return Number.isNaN(d.getTime()) ? '' : diaEmTexto(d, agora) }
/** Frase pronta do servidor: começa com maiúscula, termina com ponto, e o lugar que ele chama de "Sistema" hoje é "Ajustes". */
export function fraseDoServidor(texto) {
  const t = String(texto || '').trim().replace(/Sistema > IA/g, 'Ajustes > IA')
  if (!t) return ''
  return `${t[0].toUpperCase()}${t.slice(1)}${/[.!?…]$/.test(t) ? '' : '.'}`
}
/** O erro de rede do navegador vem em inglês, e a loja dos agentes guarda só a frase dele: cada navegador escreve de um jeito. */
const SEM_REDE = /failed to fetch|load failed|networkerror/i
export function fraseDoErro(err) {
  const texto = String((err && err.message) || err || '')
  return err instanceof TypeError || SEM_REDE.test(texto) ? 'Sem conexão com o servidor. Tente de novo.' : fraseDoServidor(texto)
}
/** O texto de uma execução ou de um recado. O que o agente escreveu entra como veio; a frase de falha é do servidor. */
export const textoDaVez = m => (m.situacao === 'falhou' || m.situacao === 'pulada' ? fraseDoServidor(m.texto) : m.texto || '')
/** A falha se resolve em Ajustes > IA (chave recusada, teto do mês)? */
export const falhouNaIA = m => m.situacao === 'falhou' && /(Sistema|Ajustes) > IA/.test(m.texto || '')
