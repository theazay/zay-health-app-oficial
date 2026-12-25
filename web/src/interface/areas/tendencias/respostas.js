// "O que mudou em mim?": as medidas que saíram do seu normal neste dia. Sem normal formado, "nada mudou" seria chute.
import { NAO_SEI, juntar, minuscula, plural, ultimo } from '../../leituras/base.js'
import { cobertura, fora } from './leituras.js'

const PRIMEIRAS = 3
function quais(xs) {
  const nomes = xs.slice(0, PRIMEIRAS).map(x => minuscula(x.m.nome))
  return juntar(xs.length > PRIMEIRAS ? [...nomes, `mais ${xs.length - PRIMEIRAS}`] : nomes)
}
function semNada({ com, sem, abertas }) {
  if (!sem) return abertas ? 'O que já dá para comparar ficou no seu normal.' : 'Todas as medidas ficaram no seu normal.'
  return com === 1 ? 'Só uma medida já tem o seu normal formado, e ela ficou nele.' : `Só ${com} medidas já têm o seu normal formado, e elas ficaram nele.`
}
function porQueNao(e, { sem, abertas }) {
  if (abertas) return 'O dia ainda não acabou: as medidas que chegaram até agora só se comparam no fim dele.'
  return sem || e.vazio ? 'As mudanças aparecem depois de sete dias de medidas.'
    : `${ultimo(e) ? 'Ainda não' : 'Não'} chegou medida neste dia para comparar.`
}
export function mudou(e) {
  const p = 'O que mudou em mim?'
  const xs = fora(e)
  if (xs.length) {
    const por = `${xs.length === 1 ? 'Saiu' : 'Saíram'} do seu normal: ${quais(xs)}.`
    return { p, r: plural(xs.length, 'medida', 'medidas'), tom: 'normal', por, fatos: [], fora: xs }
  }
  const c = cobertura(e)
  if (!c.com) return { ...NAO_SEI, p, por: porQueNao(e, c) }
  return { p, r: 'Nada', tom: 'normal', por: semNada(c), fatos: [], fora: xs }
}
