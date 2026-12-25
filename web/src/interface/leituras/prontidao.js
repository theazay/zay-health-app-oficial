// A NOTA DO DIA: a conta é do motor (motor/prontidao.js); aqui ela vira linhas para ler, na ordem de sempre, com o que faltou.
import { NIVEIS, comSinal, destaques, duracaoH, juntar, maiuscula, numero, ok, prontidaoCrua, somarDias, vivo } from './base.js'
import { noiteDoDia } from './noite.js'

export const PARTIDA = 68
/** Os sete componentes, sempre nesta ordem. `rota`: a pergunta que explica aquele número. */
const COMPONENTES = [
  { id: 'vfc', rotulo: 'HRV', curto: 'HRV', rota: 'coracao', un: 'ms', casas: 0 },
  { id: 'fcRepouso', rotulo: 'FC em repouso', curto: 'FC em repouso', rota: 'coracao', un: 'bpm', casas: 0 },
  { id: 'sono', rotulo: 'Sono', curto: 'tempo dormido', rota: 'dormi', un: 'h', casas: 0 },
  { id: 'reparador', rotulo: 'Sono profundo + REM', curto: 'sono profundo e REM', rota: 'dormi', un: 'h', casas: 0 },
  { id: 'respiracao', rotulo: 'Respiração dormindo', curto: 'respiração', rota: 'coracao', un: 'rpm', casas: 1 },
  { id: 'tempPulso', rotulo: 'Temperatura do pulso', curto: 'temperatura do pulso', rota: 'coracao', un: '°C', casas: 2 },
  { id: 'carga', rotulo: 'Esforço da véspera', curto: 'esforço da véspera', rota: 'treinar', un: 'kcal', casas: 0 },
]
/** No dia de hoje a véspera é ontem. */
const HOJE = { rotulo: 'Esforço de ontem', curto: 'esforço de ontem' }
const texto = (c, v) => (c.un === 'h' ? duracaoH(v) : numero(v, c.casas))
/** 0,3 ponto não é "+0": abaixo de meio décimo é zero, e o resto leva uma casa. */
export const pontosTxt = p => (Math.abs(p) < 0.05 ? '0' : comSinal(p, 1))

/** O que o motor diz do componente. Na respiração, na temperatura e no esforço ele tira pontos a partir de 1 desvio e só escreve
 *  que saiu do normal a partir de 1,5: entre um e outro a frase daqui acompanha o número. */
function leituraDe({ afastamento: z, leitura }, hoje) {
  if (leitura === 'no seu normal' && Math.abs(z) > 1) return `um pouco ${z > 0 ? 'acima' : 'abaixo'} do seu normal`
  const dita = leitura === 'ontem foi um dia comum' && z > 1 ? 'ontem foi um pouco mais puxado que o costume' : leitura.replace(/ — /g, ', ')
  // "ontem foi pesado" vira "a véspera foi pesada"; leve e "um dia comum" servem para os dois
  return hoje ? dita : dita.replace(/^ontem/, 'a véspera').replace('mais puxado', 'mais puxada').replace('pesado, recuperação conta hoje', 'pesada, e a recuperação conta neste dia')
}
/** Por que um componente ficou fora da nota. */
function motivo(e, dia, id) {
  const d = e.dados.dias[dia] || {}
  const n = e.noites[dia]
  if (id === 'sono' || id === 'reparador') {
    if (!n) return noiteDoDia(e, dia).estado === 'nao-chegou' ? 'a noite ainda não chegou' : 'sem noite'
    if (n.soNaCama) return 'só na cama, sem fases'
    if (id === 'reparador' && !(n.profundoH + n.remH) && n.semEstagioH) return 'noite sem fases'
    return 'pouco histórico para o normal'
  }
  if (id === 'carga') return ok((e.dados.dias[somarDias(dia, -1)] || {}).energiaAtiva) ? 'pouco histórico para o normal' : 'sem medida na véspera'
  return ok(d[id]) ? 'pouco histórico para o normal' : 'sem medida'
}

/** → { nota, nivel, rotulo, frase, linhas (todos os sete, os de fora com `fora` = motivo), dentro, ajudou, pesou } */
export function prontidao(e, dia = e.dia) {
  const p = prontidaoCrua(e, dia)
  const nivel = NIVEIS[p.nivel]
  const d = destaques(p)
  const hoje = vivo({ ...e, dia })
  const componentes = COMPONENTES.map(c => (hoje && c.id === 'carga' ? { ...c, ...HOJE } : c))
  let total = PARTIDA
  const linhas = componentes.map(c => {
    const x = p.componentes.find(q => q.id === c.id)
    if (!x) return { ...c, fora: motivo(e, dia, c.id) }
    total += x.pontos
    return {
      ...c, fora: null, valor: x.valor, valorTxt: texto(c, x.valor), normalTxt: texto(c, x.normal), unTxt: c.un === 'h' ? '' : c.un,
      pontos: x.pontos, pontosTxt: pontosTxt(x.pontos), total: Math.round(total * 10) / 10, leitura: leituraDe(x, hoje),
    }
  })
  const curto = c => componentes.find(q => q.id === c.id).curto
  return {
    ...p, rotulo: nivel.rotulo, frase: nivel.frase, linhas, dentro: linhas.filter(l => !l.fora),
    ajudou: maiuscula(juntar(d.aFavor.map(curto))), pesou: maiuscula(juntar(d.contra.map(curto))),
  }
}
