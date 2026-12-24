// Os agentes e a conversa, lidos do servidor uma vez para a tela inteira: o botão do topo, o painel, os avisos da tela inicial e
// Sistema > IA olham o mesmo estado. Só para a conta que leu: trocar de conta esvazia. No aparelho fica só
// uma ligação entre ids (fala de rascunho → agente salvo a partir dela), para a fala levar ao agente depois de recarregar: nenhum texto.
// As rotas são as do contrato comum (servidor/zay/agentes.py). O Health não tem opção de Discord.
import { useEffect, useSyncExternalStore } from 'react'
import { catalogoDe, mensagensDe, paraGravar } from './agentes.js'
import { mandar, pegar, postar } from './ponte.js'
import { useSessao } from './sessao.js'

export const TELAS = { central: 'a Central', sono: 'Sono', coracao: 'Coração', habitos: 'Hábitos', treinos: 'Treinos', tendencias: 'Tendências', alimentacao: 'Alimentação' }
const DE_QUANTO_EM_QUANTO = 120000

const CHAVE_RASCUNHOS = 'zay-health.rascunhos-salvos'
const ligacoes = () => { try { return JSON.parse(localStorage.getItem(CHAVE_RASCUNHOS)) || {} } catch { return {} } }

let loja = { de: '', estado: null, erro: '', painel: null }       // painel: null (fechado) | { aba }
const ouvintes = new Set()
const mudar = m => { loja = { ...loja, ...m }; ouvintes.forEach(f => f()) }
const fuso = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return '' } }

function montar(listagem, conversa, porta) {
  const naoLidos = listagem.naoLidos || 0
  return { catalogo: catalogoDe(listagem, TELAS), agentes: listagem.agentes || [], conversa: mensagensDe(conversa.mensagens, naoLidos), naoLidos,
    ia: listagem.ia || { ligada: false, configurada: false }, ajustes: listagem.ajustes, uso: listagem.uso || { hoje: 0, tokensMes: 0 },
    textoLivre: porta.textoLivre === true, rascunhosSalvos: ligacoes() }
}

let lendo = null
export function lerAgentes(de = loja.de) {
  if (lendo) return lendo
  lendo = Promise.all([pegar('/api/agentes'), pegar('/api/agentes/conversa'), pegar('/api/agentes/porta')])
    .then(([a, c, p]) => { if (de === loja.de) mudar({ estado: montar(a, c, p), erro: '' }) }, e => { if (de === loja.de) mudar({ erro: String(e.message || e) }) })
    .finally(() => { lendo = null })
  return lendo
}

const depois = async feito => { const r = await feito; await lerAgentes(); return r }

export const acoesDosAgentes = {
  abrir: (aba = 'conversa') => mudar({ painel: { aba } }),
  fechar: () => mudar({ painel: null }),
  salvar: r => depois(r.id ? mandar('PUT', `/api/agentes/${r.id}`, paraGravar(r, fuso())) : postar('/api/agentes', paraGravar(r, fuso()))),
  alternar: (id, ativo) => {
    const a = loja.estado.agentes.find(x => x.id === id)
    return a ? depois(mandar('PUT', `/api/agentes/${id}`, paraGravar({ ...a, ativo }, fuso()))) : null
  },
  apagar: id => depois(mandar('DELETE', `/api/agentes/${id}`)),
  testar: a => depois(postar(`/api/agentes/${a.id}/testar`, {})),
  historico: async id => (await pegar(`/api/agentes/resultados?agente=${encodeURIComponent(id)}`)).resultados || [],
  ler: () => depois(postar('/api/agentes/resultados/todos/lido', {})),
  enviar: async texto => {
    const r = await depois(postar('/api/agentes/conversa', { texto }))
    const cartao = (r.mensagens || []).find(m => m.papel === 'rascunho')
    return cartao ? { rascunho: cartao.rascunho, mensagem: cartao.id } : {}
  },
  /** A fala `mensagem` virou o agente `agente`: guarda só os dois ids (os 50 últimos), neste aparelho. */
  ligarRascunho: (mensagem, agente) => {
    const todas = Object.entries({ ...ligacoes(), [mensagem]: agente }).slice(-50)
    try { localStorage.setItem(CHAVE_RASCUNHOS, JSON.stringify(Object.fromEntries(todas))) } catch { /* sem storage: vale até recarregar */ }
    if (loja.estado) mudar({ estado: { ...loja.estado, rascunhosSalvos: Object.fromEntries(todas) } })
  },
  limpar: () => depois(postar('/api/agentes/conversa/limpar', {})),
  ajustar: mudanca => depois(postar('/api/agentes/ajustes', { ...mudanca, fuso: fuso() })),
}

/** { estado, erro, painel }: `estado` é null enquanto não chegou. Relê ao voltar para a janela e de tempos em tempos (o contador). */
export function useAgentes() {
  const { pessoa } = useSessao()
  const de = (pessoa && pessoa.etiqueta) || ''
  const g = useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => loja)
  useEffect(() => {
    if (loja.de !== de) mudar({ de, estado: null, erro: '', painel: null })
    if (!loja.estado) lerAgentes(de)
  }, [de])
  return g
}

/** Uma vez só, na raiz: mantém o contador em dia. */
export function useAgentesEmDia() {
  useEffect(() => {
    const reler = () => { if (document.visibilityState === 'visible') lerAgentes() }
    const t = setInterval(reler, DE_QUANTO_EM_QUANTO)
    document.addEventListener('visibilitychange', reler)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', reler) }
  }, [])
}
