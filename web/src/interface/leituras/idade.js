// A IDADE BIOLÓGICA E O PESO QUE ENTRA NELA, para quem precisar: a pergunta "Que idade tem o meu corpo?" e "Sobre mim".
// A conta é do motor (motor/idade.js); aqui se decide com que peso ela é feita, uma vez só, para as duas telas concordarem.
import { diasDe, guardar, idadeBiologica, ok, pesoAte, ultimo } from './base.js'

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
/**
 * Até quando se conta a idade das medidas raras (VO₂ máx, peso) na conta de `dia`. No presente é o dia do calendário: o "hoje"
 * do app é o último dia com HRV ou FC em repouso, e a medida que chegou depois dele (um VO₂ máx de hoje cedo) já vale.
 * Num dia passado que a pessoa abriu, é ele mesmo. As janelas dos outros fatores terminam em `baseDaIdade`.
 */
export const agoraDe = (e, dia = e.dia) => (ultimo(e) && dia === e.dia && e.real > dia ? e.real : dia)
/**
 * O dia em que terminam as janelas dos fatores de todo dia (sono, coração, passos): `dia`, sem passar do último com HRV ou FC em
 * repouso. O iPhone segue mandando passos com o relógio parado; sem esta trava, abrir o dia de hoje pela seta punha semanas
 * sem medida na janela, e a idade subia sozinha ou sumia.
 */
export const baseDaIdade = (e, dia = e.dia) => (dia > e.hoje ? e.hoje : dia)
/** O que o motor responde para `dia`, sem texto: { estado, bio, idade, dif, margem, fatores, faltam, parcial }. */
export function idadeCrua(e, dia = e.dia) {
  const [base, agora] = [baseDaIdade(e, dia), agoraDe(e, dia)]
  return guardar(e, `idade-crua-${base}-${agora}`,
    () => idadeBiologica(e.dados, e.noites, base, e.perfil, pesoEm(e, agora), agora), e.perfil, e.diario.metas.pesoKg)
}
