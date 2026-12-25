// SONO: "Dormi bem?" e "Durmo na mesma hora?".
import React from 'react'
import { noiteDoDia } from '../../leituras/noite.js'
import { ANoite, Fases, OSeuNormal, Regularidade, SemNoite, UltimasNoites } from './blocos.jsx'
import { horarios, noiteMedida, normaisDaNoite } from './leituras.js'
import { dormi, horario } from './respostas.js'
import './estilo.css'

/** No telefone os gráficos são um pouco mais baixos. */
const altura = (t, px) => Math.round(px * (t.estreita ? 0.85 : 0.95))

function partesDeDormi(e, t) {
  const { estado } = noiteDoDia(e)
  if (estado !== 'relogio') return [{ id: 'noite', nome: 'A noite', info: 'dormidoH', toda: true, corpo: <SemNoite estado={estado} /> }]
  const x = noiteMedida(e)
  const temNormal = !!normaisDaNoite(e)
  return [
    { id: 'noite', nome: 'A noite', info: 'dormidoH', nota: t.mini ? x.horario : `${x.quando}, ${x.horario}`, frase: x.meta, toda: true, corpo: <ANoite altura={altura(t, 210)} /> },
    temNormal && { id: 'normal', nome: 'O seu normal', nota: 'das 28 noites antes', toda: !x.fases, corpo: <OSeuNormal /> },
    x.fases && { id: 'fases', nome: 'Fases', info: 'reparadorH', toda: !temNormal, corpo: <Fases /> },
  ]
}
function partesDeHorario(e, t) {
  const h = horarios(e)
  if (h.com < 2) return []
  return [
    { id: 'regularidade', nome: 'Regularidade', info: 'regularidade', nota: h.indice !== null ? `índice ${h.indice}${t.mini ? '' : ' de 100'}` : null, frase: h.semana, toda: true, corpo: <Regularidade altura={altura(t, 230)} /> },
    { id: 'recentes', nome: 'Últimas noites', toda: true, corpo: <UltimasNoites altura={altura(t, t.estreita ? 190 : 220)} /> },
  ]
}

export default { id: 'sono', respostas: { dormi, horario }, partes: { dormi: partesDeDormi, horario: partesDeHorario } }
