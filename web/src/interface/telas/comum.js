import { comSinal, numero, duracaoH } from '../../nucleo/consultas.js'

/** '+2,8 do normal (4,6)' ; quando a diferença some no arredondamento: 'no seu normal (95)' */
export function diferenca(v, normal, casas = 0) {
  const d = v - normal
  if (Math.abs(d) < 0.5 * 10 ** -casas) return `no seu normal (${numero(normal, casas)})`
  return `${comSinal(d, casas)} do normal (${numero(normal, casas)})`
}

// os 7 componentes da prontidão: ordem, nome curto e formato (compartilhados pela Central e pela explicação)
export const ORDEM = ['vfc', 'fcRepouso', 'sono', 'reparador', 'respiracao', 'tempPulso', 'carga']
export const CURTO = {
  vfc: 'HRV', fcRepouso: 'FC em repouso', sono: 'Sono', reparador: 'Sono reparador',
  respiracao: 'Respiração', tempPulso: 'Temp. do pulso', carga: 'Esforço de ontem',
}
export function valorComp(id, v) {
  if (!Number.isFinite(v)) return { n: '—', u: '' }
  switch (id) {
    case 'vfc': return { n: numero(v, 0), u: 'ms' }
    case 'fcRepouso': return { n: numero(v, 0), u: 'bpm' }
    case 'sono': case 'reparador': return { n: duracaoH(v), u: '' }
    case 'respiracao': return { n: numero(v, 1), u: 'rpm' }
    case 'tempPulso': return { n: numero(v, 2), u: '°C' }
    case 'carga': return { n: numero(v, 0), u: 'kcal' }
    default: return { n: numero(v, 1), u: '' }
  }
}
