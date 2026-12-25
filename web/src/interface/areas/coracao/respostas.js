// "Meu coração está descansado?": HRV e FC em repouso do dia, cada uma contra o seu normal. Sem normal formado não há "Sim".
import { NAO_SEI, plural, ultimo, vivo } from '../../leituras/base.js'
import { comUnidade, medida } from '../../leituras/medidas.js'
import { primeiroDia } from './leituras.js'

const RODAPE = 'Contra os seus 28 dias anteriores. Não é diagnóstico.'
const NOME = { vfc: 'HRV', fcRepouso: 'FC em repouso' }
const ONDE = { dentro: 'no seu normal', acima: 'acima do seu normal', abaixo: 'abaixo do seu normal' }

const fato = x => x.valor !== null && [NOME[x.id], `${comUnidade(x.m, x.valor)}${x.base ? `, normal ${x.normalTxt}` : ''}`]
function onde([a, b]) {
  if (!b) return `${NOME[a.id]} ${ONDE[a.lado]}.`
  if (a.lado === b.lado) return `${NOME[a.id]} e ${NOME[b.id]} ${ONDE[a.lado]}.`
  return `${NOME[a.id]} ${ONDE[a.lado]} e ${NOME[b.id]} ${ONDE[b.lado]}.`
}

export function coracao(e) {
  const agora = ultimo(e)
  const p = agora ? 'Meu coração está descansado?' : 'Meu coração estava descansado?'
  const doDia = vivo(e) ? 'de hoje' : 'deste dia'
  const duas = [medida(e, 'vfc'), medida(e, 'fcRepouso')]
  const medidas = duas.filter(x => x.valor !== null)
  // quem nunca teve o relógio não ouve que a medida de hoje está para chegar
  if (!duas.some(x => primeiroDia(e, x.id))) return { ...NAO_SEI, p, por: 'Esta resposta vem da HRV e da FC em repouso, que o relógio mede, e nenhuma das duas chegou ainda.' }
  if (!medidas.length) return { ...NAO_SEI, p, por: agora ? `A HRV e a FC em repouso ${doDia} ainda não chegaram.` : 'O relógio não mediu HRV nem FC em repouso neste dia.' }

  const fatos = duas.map(fato).filter(Boolean)
  const comparaveis = medidas.filter(x => x.base)
  if (!comparaveis.length) {
    const falta = Math.max(...medidas.map(x => x.faltam))
    return { ...NAO_SEI, p, por: `Com mais ${plural(falta, 'dia', 'dias')} de medida dá para comparar com o seu normal.`, fatos }
  }
  const ruins = comparaveis.filter(x => x.tom === 'ruim').length
  if (comparaveis.length === 1) {
    // uma só das duas: a resposta fica mais tímida e diz o que faltou
    const outra = duas.find(x => x !== comparaveis[0])
    const falta = outra.valor === null ? `A ${NOME[outra.id]} ${doDia} ${vivo(e) ? 'ainda ' : ''}não chegou.` : `A ${NOME[outra.id]} ainda não tem normal para comparar.`
    return { p, r: ruins ? 'Parece que não' : 'Parece que sim', tom: ruins ? 'ruim' : 'normal', por: `${onde(comparaveis)} ${falta}`, fatos, rodape: RODAPE }
  }
  return { p, r: ['Sim', 'Em parte', 'Não'][ruins], tom: ['bom', 'normal', 'ruim'][ruins], por: onde(duas), fatos, rodape: RODAPE }
}
