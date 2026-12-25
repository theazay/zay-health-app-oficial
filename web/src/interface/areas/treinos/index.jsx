// TREINOS: "Posso treinar pesado?", "Estou evoluindo nos treinos?" e a janela de um treino.
import React from 'react'
import { Condicionamento, Evolucao, Recordes } from './evolucao.jsx'
import { evoluindo, treinar } from './respostas.js'
import { Carga, Lista, Volume, desdeQuando } from './semana.jsx'
import { janelaDoTreino } from './treino.jsx'
import './estilo.css'

const partesDeTreinar = e => [
  { id: 'volume', nome: 'Volume', corpo: <Volume /> },
  { id: 'carga', nome: 'Carga', nota: 'últimos 7 dias', corpo: <Carga /> },
  { id: 'lista', nome: 'Treinos', nota: desdeQuando(e), toda: true, corpo: <Lista /> },
]
const partesDeEvoluindo = () => [
  { id: 'evolucao', nome: 'Evolução', toda: true, corpo: <Evolucao /> },
  { id: 'recordes', nome: 'Recordes', toda: true, corpo: <Recordes /> },
  { id: 'condicionamento', nome: 'Condicionamento', toda: true, corpo: <Condicionamento /> },
]

export default {
  id: 'treinos',
  respostas: { treinar, evoluindo },
  partes: { treinar: partesDeTreinar, evoluindo: partesDeEvoluindo },
  janelas: { treino: janelaDoTreino },
}
