// UM SERVIDOR DE MENTIRA, na memória, com os dados inventados de agentes-exemplo.js: responde às mesmas rotas do de verdade
// (servidor/zay/agentes.py). Serve à prévia (src/previa/conversa.jsx) e ao teste (teste/conversa.test.js). Não entra no app.
//   const s = criarServidor({ ia: false }); window.fetch = s.fetch
// `s.recusar('/api/agentes/conversa', 502, 'a IA não respondeu')`: a próxima gravação nessa rota falha. `s.pedidos`: o que chegou.
import { AGENTES, CATALOGO, CONVERSA, HISTORICO, RESPOSTA, TESTE } from './agentes-exemplo.js'

const PESSOA = { nome: 'Ana Lima', email: 'ana@exemplo.com', etiqueta: 'ana', estado: 'ativa', dono: true }
const lista = porId => Object.entries(porId).map(([id, x]) => ({ id, ...x }))
const pedeAgente = texto => /\b(tod[ao]s?|sempre|me avise|crie|criar)\b/i.test(texto)
const copia = x => JSON.parse(JSON.stringify(x))

/** As mensagens de exemplo estão como a tela as lê; o servidor as manda com `papel` e `quando`. */
function comoNoServidor(m) {
  if (m.de === 'agente') return { id: m.id, papel: 'agente', agente: m.agente, nome: m.nome, icone: m.icone, quando: m.fim, situacao: m.situacao, importante: m.importante, titulo: m.titulo, telas: m.telas, texto: m.texto }
  return { id: m.id, papel: m.de === 'pessoa' ? 'pessoa' : 'assistente', texto: m.texto, telas: m.telas || [] }
}
/** Um dia só de medidas: o bastante para a interface abrir. */
function retrato() {
  const d = new Date()
  const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { marca: 'previa', dias: { [dia]: { passos: 5200, vfc: 54, fcRepouso: 55 } }, horas: {}, trechosSono: [], treinos: [], eventos: [] }
}

export function criarServidor({ vazio = false, ia = true, sozinhos = true, textoLivre = true, demora = 0 } = {}) {
  const s = {
    agentes: vazio ? [] : copia(AGENTES), mensagens: vazio ? [] : CONVERSA.map(comoNoServidor), naoLidos: vazio ? 0 : 1, historico: { a1: copia(HISTORICO) },
    ia: { ligada: ia, configurada: ia }, sozinhos, textoLivre, tetoDeAgentes: 20,
  }
  let serie = 100
  let recusas = []
  const pedidos = []
  const novo = letra => `${letra}${++serie}`
  const erro = (status, texto, mais = {}) => ({ status, corpo: { erro: texto, ...mais } })

  function salvarAgente(id, corpo) {
    const antes = s.agentes.find(a => a.id === id)
    if (!antes) return erro(404, 'esse agente não existe mais')
    if (corpo.revisao !== antes.revisao) return erro(409, 'este agente mudou em outra tela: releia e tente de novo', { motivo: 'atrasada', agente: antes })
    Object.assign(antes, corpo, { revisao: antes.revisao + 1, pausadoPor: null })
    return { corpo: antes }
  }
  function criarAgente(corpo) {
    if (s.agentes.length >= s.tetoDeAgentes) return erro(400, `você já tem ${s.tetoDeAgentes} agentes, que é o limite`)
    const a = { ...corpo, id: novo('a'), ativo: false, revisao: 1, pausadoPor: null, uso: { execucoes: 0, tokens: 0 } }
    s.agentes.push(a)
    return { corpo: a }
  }
  function conversar({ texto }) {
    const minha = { id: novo('m'), papel: 'pessoa', texto }
    const { descricao, id, ...modelo } = CATALOGO.modelos[0]
    const resposta = pedeAgente(texto)
      ? { id: novo('m'), papel: 'rascunho', texto: 'Montei um rascunho com o que você pediu. Confira os campos abaixo e salve se estiver certo.', avisos: [], rascunho: { ...modelo, nome: 'Sono da semana', instrucao: texto } }
      : { id: novo('m'), papel: 'assistente', texto: RESPOSTA, telas: ['sono'] }
    s.mensagens.push(minha, resposta)
    return { corpo: { mensagens: [minha, resposta] } }
  }

  /** As rotas: [método, endereço, resposta]. A primeira que casar responde. */
  const ROTAS = [
    ['GET', /^\/api\/sessao$/, () => ({ corpo: { pessoa: PESSOA, logins: {}, termo: '' } })],
    ['GET', /^\/api\/retrato$/, () => ({ corpo: retrato() })],
    ['GET', /^\/api\/marca$/, () => ({ corpo: { marca: 'previa' } })],
    ['GET', /^\/api\/marcas$/, () => ({ corpo: { marcas: {}, ignorados: {} } })],
    ['GET', /^\/api\/diario$/, () => ({ corpo: { refeicoes: [], agua: [], alimentos: [], metas: {}, perfil: null } })],
    ['GET', /^\/api\/agentes$/, () => ({ corpo: { agentes: s.agentes, modelos: CATALOGO.modelos, consultas: lista(CATALOGO.consultas), condicoes: lista(CATALOGO.condicoes), icones: CATALOGO.icones,
      naoLidos: s.naoLidos, ia: s.ia, uso: { hoje: 2, tokensMes: 13021 }, ajustes: { sozinhos: s.sozinhos, tetos: { agentes: s.tetoDeAgentes } } } })],
    ['GET', /^\/api\/agentes\/conversa$/, () => ({ corpo: { mensagens: s.mensagens } })],
    ['GET', /^\/api\/agentes\/porta$/, () => ({ corpo: { textoLivre: s.textoLivre } })],
    ['GET', /^\/api\/agentes\/resultados\?agente=(\w+)$/, id => ({ corpo: { resultados: s.historico[id] || [] } })],
    ['POST', /^\/api\/agentes\/resultados\/todos\/lido$/, () => { s.naoLidos = 0; return { corpo: {} } }],
    ['POST', /^\/api\/agentes\/conversa\/limpar$/, () => { s.mensagens = []; s.naoLidos = 0; return { corpo: {} } }],
    ['POST', /^\/api\/agentes\/conversa$/, (_, corpo) => conversar(corpo)],
    ['POST', /^\/api\/agentes\/(\w+)\/testar$/, id => { const t = { ...TESTE, id: novo('e'), origem: 'teste', fim: new Date().toISOString() }; s.historico[id] = [t, ...(s.historico[id] || [])]; return { corpo: t } }],
    ['POST', /^\/api\/agentes$/, (_, corpo) => criarAgente(corpo)],
    ['PUT', /^\/api\/agentes\/(\w+)$/, salvarAgente],
    ['DELETE', /^\/api\/agentes\/(\w+)$/, id => { s.agentes = s.agentes.filter(a => a.id !== id); return { corpo: {} } }],
  ]
  function responder(metodo, url, corpo) {
    const marcada = recusas.find(r => r.url === url && metodo !== 'GET')
    if (marcada) { recusas = recusas.filter(r => r !== marcada); return erro(marcada.status, marcada.texto) }
    for (const [m, caminho, fazer] of ROTAS) {
      const casou = m === metodo && caminho.exec(url)
      if (casou) return fazer(casou[1], corpo)
    }
    return { corpo: {} }
  }
  return {
    estado: s, pedidos,
    recusar: (url, status, texto) => { recusas.push({ url, status, texto }) },
    async fetch(url, { method = 'GET', body } = {}) {
      const corpo = body ? JSON.parse(body) : null
      pedidos.push({ metodo: method, url, corpo })
      if (demora && method !== 'GET') await new Promise(f => setTimeout(f, demora))
      const r = responder(method, url, corpo)
      return new Response(JSON.stringify(r.corpo), { status: r.status || 200, headers: { 'Content-Type': 'application/json' } })
    },
  }
}
