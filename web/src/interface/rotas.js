// ONDE A PESSOA ESTÁ. O app são onze perguntas, mais "Sobre mim" e "Ajustes" (um assunto por endereço).
// Puro: do endereço (#/dormi) para o que a tela mostra, e de volta. Os endereços antigos continuam valendo:
// favorito, aviso no aparelho e recado de agente seguem levando ao lugar certo.

/** [pergunta, assunto]. O assunto é a chave dos blocos (blocos.jsx) e do resumo; várias perguntas dividem um assunto. */
export const PERGUNTAS = [
  ['hoje', 'central'], ['doente', 'coracao'], ['dormi', 'sono'], ['horario', 'sono'], ['coracao', 'coracao'], ['treinar', 'treinos'],
  ['evoluindo', 'treinos'], ['falta', 'habitos'], ['comi', 'alimentacao'], ['idade', 'idade'], ['mudou', 'tendencias'],
]
const ASSUNTO = Object.fromEntries(PERGUNTAS)

/** Os assuntos de Ajustes, na ordem em que aparecem. Administração só para quem administra. */
export const ABAS = [
  { id: 'iphone', nome: 'iPhone' }, { id: 'conta', nome: 'Conta' }, { id: 'seguranca', nome: 'Segurança' }, { id: 'avisos', nome: 'Avisos' },
  { id: 'aparencia', nome: 'Aparência' }, { id: 'ia', nome: 'IA' }, { id: 'administracao', nome: 'Administração', so: 'dono' }, { id: 'sobre', nome: 'Sobre' },
]
const DE_AJUSTES = new Set(ABAS.map(a => a.id))

/** Os endereços da interface de antes (e os nomes que os agentes usam para "abrir a tela"). */
const ANTIGOS = { central: '', sono: 'dormi', habitos: 'falta', treinos: 'treinar', alimentacao: 'comi', tendencias: 'mudou', sistema: 'iphone', receptor: 'iphone' }

/** Um nome qualquer (novo ou antigo) no nome que vale; '' é o começo. Desconhecido vai para o começo. */
export function rotaDe(nome) {
  const n = String(nome || '').replace(/^#?\/?/, '').split(/[/?]/)[0]
  if (Object.hasOwn(ANTIGOS, n)) return ANTIGOS[n]
  return Object.hasOwn(ASSUNTO, n) || DE_AJUSTES.has(n) || n === 'perfil' ? n : ''
}

/** '#/dormi' → { rota, tela: 'inicio' | 'pergunta' | 'perfil' | 'ajustes', q, area, aba } */
export function lerEndereco(hash) {
  const rota = rotaDe(hash)
  if (DE_AJUSTES.has(rota)) return { rota, tela: 'ajustes', q: null, area: 'sistema', aba: rota }
  if (rota === 'perfil') return { rota, tela: 'perfil', q: null, area: 'perfil', aba: null }
  const q = rota || 'hoje'
  return { rota, tela: rota ? 'pergunta' : 'inicio', q, area: ASSUNTO[q], aba: null }
}
export const enderecoDe = rota => `#/${rota || ''}`
