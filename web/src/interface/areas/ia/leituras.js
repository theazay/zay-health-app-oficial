// AJUSTES > IA, sem tela: o que cada texto diz em cada situação, os limites dos agentes e a tradução dos erros.
// Os textos sobre o que vai (e o que nunca vai) para a empresa de IA são obrigação do app: não encurtar.
// Aqui e nas outras telas, \u2060 depois do hífen é o que não deixa "e-" acabar uma linha e "mail" começar a outra.
import { tokensEmTexto } from '../../../nucleo/agentes.js'
import { comoFrase } from '../../acao.js'
import { numero, plural } from '../../leituras/base.js'
import { num } from '../../controles.jsx'
import { SO_O_RESUMO } from '../../termo.jsx'

export const TEXTOS = {
  subtitulo: 'Opcional. Explica em texto o alerta do corpo e o seu dia de alimentação e água.',
  vai: 'Quando você toca em “Explicar com IA”, o servidor manda à empresa escolhida abaixo um resumo do dia em números arredondados: os sinais do corpo e a chance dos 7\u00a0dias anteriores; ou água, horários e porções das refeições, sono e metas.',
  semChave: 'Escolha a empresa e guarde a sua chave abaixo. Depois ligue aqui.',
  nunca: 'Nunca vão o seu nome, o seu e-\u2060mail, o lugar dos treinos, o que você escreveu que comeu, nem a medição minuto a minuto.',
  conversaManda: 'A conversa e os agentes mandam só os números de que precisam: totais, médias ou, um a um, os seus treinos, noites e dias.',
  soResumo: `A conversa e os agentes mandam ${SO_O_RESUMO}. Para a IA ver cada treino, cada noite e cada dia, aceite o termo novo.`,
  chave: 'A chave é sua: fica cifrada na sua conta e só o servidor a usa.',
  agentes: 'Tarefas que você cria na conversa: olham os seus números no horário combinado e deixam um recado.',
  sozinhos: 'Ligado, cada agente roda no horário dele, mesmo com o app fechado, e manda à empresa de IA escolhida acima o pedido que você escreveu nele e os números das consultas que você marcou. Desligado, só o “Testar agora” chama a IA.',
  sozinhosSemIA: 'Para ligar, a IA precisa estar ligada e com chave. Sem ela, só os agentes com condição avisam, com um texto fixo do app.',
  conversa: 'O que você escreve na conversa ou num agente também vai a essa empresa. Nunca vão o seu nome, o seu e-\u2060mail, o lugar dos treinos, o que você escreveu que comeu, nem a medição minuto a minuto. O recado fica dentro do app: não vai para o Discord.',
}

/** Ligada e com chave: dá para chamar a empresa agora. */
export const pronta = ia => !!(ia && ia.ligada && ia.configurada)
/** O que ainda impede a IA de responder, dito junto da chave geral; null quando nada impede. */
export function oQueFalta(ia) {
  if (ia.configurada) return null
  const p = escolhida(ia)
  if (p && p.final) return 'Falta dizer o modelo da empresa escolhida, abaixo. Sem ele, nada é enviado.'
  return ia.ligada ? 'Falta a chave da empresa escolhida, abaixo. Sem ela, nada é enviado.' : TEXTOS.semChave
}
/** Desligar sempre dá; ligar, só com o que é preciso. */
export const podeUsar = ia => ia.ligada || ia.configurada
export const podeSozinhos = (ia, sozinhos) => sozinhos || pronta(ia)

/** A empresa escolhida, ou null antes da primeira escolha. */
export const escolhida = ia => ia.perfis.find(p => p.id === ia.ativo) || null
export const estadoDaChave = p => (p.final ? `chave final ${p.final}` : 'sem chave')
/** O que se escreve no campo do modelo sem escolha: o padrão da empresa. O OpenRouter não tem padrão. */
export const exemploDeModelo = p => p.modeloPadrao || 'nome do modelo'

/** O recado do servidor visto daqui: ele manda procurar "Sistema > IA", que é esta aba. A rede cai com um TypeError, em inglês. */
export function erroEmTexto(err) {
  if (err instanceof TypeError) return 'Sem conexão com o servidor. Nada foi gravado.'
  return comoFrase(String((err && err.message) || err).replace(/em (Sistema|Ajustes)\s*>\s*IA/g, 'aqui'))
}
/** O que se diz quando a leitura (e não uma gravação) falhou; as lojas guardam só o texto do erro. */
export const leituraFalhou = texto => (/fetch|load failed|network/i.test(texto) ? 'Sem conexão com o servidor.' : comoFrase(`Não deu para ler: ${texto}`))

/* ------------------------------------------------ os limites dos agentes */
/** Os três limites, com a faixa que o servidor aceita e o que já foi usado. */
export function limites(agentes) {
  const { tetos, limites: l } = agentes.ajustes
  const { hoje, tokensMes } = agentes.uso
  const criados = agentes.agentes.length
  return [
    {
      id: 'agentes', nome: 'Quantos agentes posso ter', valor: tetos.agentes, min: 1, max: l.agentes, passo: 1,
      uso: criados ? `${plural(criados, 'criado', 'criados')} até agora.` : 'Nenhum criado ainda.',
    },
    {
      id: 'porDia', nome: 'Execuções por dia, no máximo', valor: tetos.porDia, min: 1, max: l.porDia, passo: 1,
      uso: hoje ? `${plural(hoje, 'execução', 'execuções')} hoje.` : 'Nenhuma execução hoje.',
    },
    {
      id: 'tokensMes', nome: 'Tokens por mês, no máximo', valor: tetos.tokensMes, min: l.tokensMesMin, max: l.tokensMesMax, passo: 10000,
      uso: tokensMes ? `${tokensEmTexto(tokensMes)} neste mês, entre agentes e conversa.` : 'Nada gasto neste mês.',
    },
  ]
}
/** O digitado vira número inteiro, ou null se não servir. */
export function lerLimite(texto) {
  const n = num(texto)
  return Number.isInteger(n) ? n : null
}
const naFaixa = (l, n) => n !== null && n >= l.min && n <= l.max
export const erroDoLimite = (l, texto) => (naFaixa(l, lerLimite(texto)) ? null : `Vai de ${numero(l.min)} a ${numero(l.max)}.`)
/** Seta para cima ou para baixo no campo: um passo, sem sair da faixa. */
export const andarLimite = (l, texto, sentido) => numero(Math.max(l.min, Math.min(l.max, (lerLimite(texto) ?? l.valor) + sentido * l.passo)))
/** { mudou, valido, tetos }: `tetos` traz só o que mudou, que é o que se manda. */
export function mudancaDosLimites(lista, digitado) {
  const lidos = lista.filter(l => digitado[l.id] !== undefined).map(l => [l, lerLimite(digitado[l.id])])
  const mudados = lidos.filter(([l, n]) => n !== l.valor)
  return { mudou: mudados.length > 0, valido: lidos.every(([l, n]) => naFaixa(l, n)), tetos: Object.fromEntries(mudados.map(([l, n]) => [l.id, n])) }
}
