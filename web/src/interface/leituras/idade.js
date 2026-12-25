// A IDADE BIOLÓGICA E O PESO QUE ENTRA NELA, para quem precisar: a pergunta "Que idade tem o meu corpo?" e "Sobre mim".
// A conta é do motor (motor/idade.js); aqui se decide com que peso ela é feita, uma vez só, para as duas telas concordarem.
import { diasDe, guardar, idadeBiologica, ok, pesoAte } from './base.js'

const PESO_VELHO = 90                                           // dias

/**
 * O peso que vale em `dia`: o medido há até 90 dias; senão o peso fixo das metas de água, de quem já o tinha; senão o velho.
 * O fixo sai marcado (`fixo`, sem dia): ninguém sabe de quando ele é, então a conta o trata como peso antigo.
 */
export function pesoEm(e, dia) {
  const medido = pesoAte(e.dados, dia, e.dias)
  const ha = medido ? diasDe(medido.dia, dia) : null
  if (medido && ha <= PESO_VELHO) return { valor: medido.kg, dia: medido.dia, ha }
  const fixo = e.diario.metas.pesoKg
  if (ok(fixo)) return { valor: fixo, dia: null, ha: null, fixo: true }
  return medido ? { valor: medido.kg, dia: medido.dia, ha } : null
}
/** O que o motor responde para `dia`, sem texto: { estado, bio, idade, dif, margem, fatores, faltam, parcial }. */
export const idadeCrua = (e, dia = e.dia) => guardar(e, `idade-crua-${dia}`,
  () => idadeBiologica(e.dados, e.noites, dia, e.perfil, pesoEm(e, dia)), e.perfil, e.diario.metas.pesoKg)
