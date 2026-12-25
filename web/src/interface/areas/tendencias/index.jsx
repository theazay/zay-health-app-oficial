// TENDÊNCIAS: "O que mudou em mim?", a história de cada medida e a janela com todas as do dia.
import React from 'react'
import { Explorar, Folha, Fora, VerTodas } from './blocos.jsx'
import { fora } from './leituras.js'
import { mudou } from './respostas.js'
import './estilo.css'

const partesDeMudou = e => [
  fora(e).length > 0 && { id: 'fora', nome: 'Fora do seu normal', toda: true, corpo: <Fora /> },
  { id: 'historia', nome: 'Tendências', nota: <VerTodas />, toda: true, corpo: <Explorar /> },
]

export default {
  id: 'tendencias',
  respostas: { mudou },
  partes: { mudou: partesDeMudou },
  janelas: { medidas: () => ({ titulo: 'Todas as medidas', classe: 'extra', corpo: <Folha /> }) },
}
