// OS ALIMENTOS DE UMA REFEIÇÃO, sem tela: somar, mudar as gramas, conferir. A conta por 100 g é do motor (itemDe).
// No rascunho cada item leva `txt`, o que está escrito no campo de gramas: apagar o número para digitar outro não pode
// virar "0 g" no meio do caminho. `txt` nunca vai para o servidor.
import { ALIMENTOS, buscarAlimentos, itemDe, numero } from '../../leituras/base.js'
import { num } from '../../controles.jsx'

/** Os limites do servidor (motor/diario.py). */
export const MAX_ITENS = 40
export const MAX_GRAMAS = 5000
const ACHADOS = 8
const MEUS_A_VISTA = 4
const CEM = 100
const MACROS = ['kcal', 'prot', 'carb', 'gord']

export const gramasTxt = g => numero(g, g % 1 ? 1 : 0).replace('.', '')
/** Sem termo, os alimentos que a pessoa cadastrou: são os que ela mais repete. */
export function achar(termo, meus) {
  if (termo.trim()) return buscarAlimentos(termo, meus, ACHADOS)
  return meus.slice(-MEUS_A_VISTA).reverse().map(a => ({ ...a, meu: true }))
}
export const alimentoDe = (id, meus) => meus.find(a => a.id === id) || ALIMENTOS.find(a => a.id === id) || null

/** A mesma comida outra vez soma nas gramas dela, em vez de repetir a linha. */
export function somarItem(itens, alimento, gramas) {
  const k = itens.findIndex(i => i.alimento === alimento.id)
  if (k < 0) return [...itens, { ...itemDe(alimento, gramas), txt: gramasTxt(gramas) }]
  const total = Math.min(MAX_GRAMAS, itens[k].gramas + gramas)
  return itens.map((i, q) => (q === k ? { ...itemDe(alimento, total), txt: gramasTxt(total) } : i))
}
/** Refaz a conta com as gramas novas. O alimento sumiu dos cadastrados? Vale a proporção do que já estava gravado (`de`). */
function comGramas(item, gramas, meus) {
  const a = alimentoDe(item.alimento, meus)
  if (a) return itemDe(a, gramas)
  const de = item.de || item
  const f = de.gramas ? gramas / de.gramas : 0
  const macros = Object.fromEntries(MACROS.map(k => [k, Math.round((Number(de[k]) || 0) * f * 10) / 10]))
  return { nome: item.nome, alimento: item.alimento, gramas, ...macros, de }
}
export const gramasValem = g => g !== null && g >= 0.1 && g <= MAX_GRAMAS
/** O que se digitou no campo de gramas. O que ainda não vale fica escrito, e a conta espera. */
export function escreverGramas(itens, k, txt, meus) {
  const g = num(txt)
  return itens.map((i, q) => (q !== k ? i : { ...(gramasValem(g) ? comGramas(i, g, meus) : i), txt }))
}
/** Tocar na porção põe uma; tocar de novo põe mais uma. */
export function porPorcao(itens, k, gramas, meus) {
  const atual = itens[k].gramas
  const vezes = atual / gramas
  const nova = Number.isInteger(vezes) ? Math.min(MAX_GRAMAS, atual + gramas) : gramas
  return escreverGramas(itens, k, gramasTxt(nova), meus)
}
/** O nome do primeiro item cujas gramas não valem, ou null. */
export const itemRuim = itens => { const i = itens.find(x => x.txt !== undefined && !gramasValem(num(x.txt))); return i ? i.nome : null }
/** As gramas vão com duas casas, como o servidor as guarda: com mais, o que volta pareceria outra coisa. */
export const paraServidor = itens => itens.map(({ txt, de, ...i }) => ({ ...i, gramas: Math.round(i.gramas * 100) / 100 }))

/* ------------------------------------------------ cadastrar um alimento */
export const NOVO = Object.freeze({ nome: '', kcal: '', prot: '', carb: '', gord: '', porcao: '', porcaoG: '' })
export function doAlimento(a) {
  const p = (a.porcoes || [])[0]
  return { id: a.id, nome: a.nome, ...Object.fromEntries(MACROS.map(k => [k, gramasTxt(a[k])])), porcao: p ? p.rotulo : '', porcaoG: p ? gramasTxt(p.gramas) : '' }
}
/** { erro: { campo, texto } } ou { alimento, gramas } (quanto entra na refeição: a porção dela, ou 100 g). */
export function lerAlimento(f) {
  const falta = (campo, texto) => ({ erro: { campo, texto } })
  const nome = f.nome.trim()
  if (!nome) return falta('nome', 'Escreva o nome do alimento.')
  const kcal = num(f.kcal)
  if (kcal === null || kcal > 1000) return falta('kcal', 'As calorias por 100 g vão de 0 a 1.000.')
  const macros = {}
  for (const k of ['prot', 'carb', 'gord']) {
    macros[k] = num(f[k]) ?? 0
    if (macros[k] > CEM) return falta(k, 'Em 100 g não cabem mais de 100 g.')
  }
  const rotulo = f.porcao.trim()
  const g = num(f.porcaoG)
  if (g !== null && !rotulo) return falta('porcao', 'Dê um nome à porção, como “fatia”.')
  if (rotulo && !(g >= 1 && g <= 2000)) return falta('porcaoG', 'Quantas gramas tem a porção? De 1 a 2.000.')
  const alimento = { nome, kcal, ...macros, porcoes: rotulo ? [{ rotulo, gramas: g }] : [] }
  if (f.id) alimento.id = f.id
  return { alimento, gramas: rotulo ? g : CEM }
}
