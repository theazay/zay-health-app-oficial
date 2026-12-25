// O QUE MAIS DE UMA ÁREA CONFERE OU ESCREVE EM TEXTO: o e-mail e os números que se digitam, e o nome de um aparelho. Puro.
import { maiuscula } from './base.js'

/** Só o que o servidor também recusaria: uma arroba, algo antes dela e um ponto depois. */
export const emailInteiro = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim())
export const soDigitos = (v, n) => String(v || '').replace(/\D/g, '').slice(0, n)

/** O servidor escreve em minúsculas; iPhone, iPad e iMac já vêm como se escrevem. */
export const comMaiuscula = t => (/^i[A-Z]/.test(t) ? t : maiuscula(t))
/** 'site · iPhone' → { nome: 'iPhone', por: 'pelo site' }. O que vier de outro jeito aparece como veio. */
export function ondeEsta(onde) {
  const [por, aparelho] = String(onde || '').split(' · ')
  if (!aparelho) return { nome: comMaiuscula(por) || 'Aparelho desconhecido', por: '' }
  return { nome: comMaiuscula(aparelho), por: por === 'aplicativo' ? 'pelo aplicativo' : `pelo ${por}` }
}
