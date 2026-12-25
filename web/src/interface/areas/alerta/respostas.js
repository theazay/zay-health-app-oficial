// "Estou ficando doente?": o nível do alerta em palavras. A resposta nunca sai sem o aviso de que é estimativa.
import { NAO_SEI, ultimo } from '../../leituras/base.js'
import { alerta } from './leituras.js'

const RESPOSTA = { calmo: 'Não parece', atencao: 'Talvez', alto: 'Parece que sim' }
const AVISO = 'É uma estimativa do app, não um diagnóstico. Cada marca sua ajusta o cálculo.'

export function doente(e) {
  const p = e.vazio || ultimo(e) ? 'Estou ficando doente?' : 'Estava ficando doente?'
  const a = alerta(e)
  if (!a.sabe) return { ...NAO_SEI, p, por: a.frase }
  return { p, r: RESPOSTA[a.nivel], tom: a.nivel === 'calmo' ? 'bom' : 'ruim', por: a.frase, fatos: [['Chance', a.chance]], rodape: AVISO }
}
