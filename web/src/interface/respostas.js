// AS ONZE RESPOSTAS. Quem responde é a área de cada pergunta (areas/*/respostas.js); aqui elas viram a lista da tela.
// Uma resposta que quebra não leva as outras dez junto: ela diz que não pôde ser feita e o resto continua.
import { NAO_SEI, atraso, guardar } from './leituras/base.js'
import { PERGUNTAS } from './rotas.js'
import { RESPOSTAS } from './areas/index.js'

const QUEBROU = { ...NAO_SEI, p: 'Esta pergunta', por: 'A conta desta resposta falhou. Os dados estão intactos; recarregar costuma resolver.' }

/** As que saem das medidas da noite. Se elas são de um dia que já passou, a resposta diz: "Melhor não" hoje, com a nota de três dias atrás, enganaria. */
const DA_NOITE = new Set(['hoje', 'doente', 'dormi', 'treinar', 'coracao'])

export function responder(e, quais = RESPOSTAS) {
  return PERGUNTAS.map(([id, area]) => guardar(e, `r-${id}-${e.dia}`, () => {
    let x
    try { x = quais[id](e) } catch { x = QUEBROU }
    const rodape = [DA_NOITE.has(id) && !e.vazio && atraso(e), x.rodape].filter(Boolean).join(' ') || null
    return { fora: null, rapido: null, capa: null, ...x, rodape, id, area, fatos: (x.fatos || []).filter(Boolean) }
  }, e.hoje, e.real, e.diaD, e.diario, e.marcas, e.perfil, e.agoraMin))
}
