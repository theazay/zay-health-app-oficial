// "Como estou hoje?": a nota do dia em uma palavra.
import { NAO_SEI, ultimo } from '../../leituras/base.js'
import { prontidao } from '../../leituras/prontidao.js'
import { noiteDoDia } from '../../leituras/noite.js'

const TOM = { pronto: 'bom', normal: 'normal', leve: 'ruim' }
const PASSADO = { pronto: 'O corpo estava recuperado.', normal: 'Nada fora do comum neste dia.', leve: 'Havia sinais de cansaço neste dia.' }
export const RODAPE = 'Medida do app, contra os seus 28 dias anteriores. Não é diagnóstico.'

export function hoje(e) {
  const agora = ultimo(e)
  const p = agora ? 'Como estou hoje?' : 'Como eu estava?'
  const n = prontidao(e)
  if (n.nota === null) {
    const noite = noiteDoDia(e)
    const espera = agora && noite.estado === 'nao-chegou' ? ` ${noite.frase}` : ''
    return { ...NAO_SEI, p, por: `${n.frase}${espera}` }
  }
  const nota = ['Nota', `${n.nota} de 100`]
  return {
    p, tom: TOM[n.nivel], por: agora ? n.frase : PASSADO[n.nivel], rodape: RODAPE, fatos: [nota],
    r: { pronto: 'Pronto', normal: 'No normal', leve: agora ? 'Pegue leve' : 'Com cansaço' }[n.nivel],
    capa: [nota, n.ajudou && ['Ajudou', n.ajudou], n.pesou && ['Pesou', n.pesou]].filter(Boolean),
  }
}
