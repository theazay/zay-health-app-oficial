import React from 'react'
import { AneisBloco, Botoes, Marcha, Movimento, Passos, Plena, Som } from './blocos.jsx'
import janelas from './janelas.jsx'
import { ultimo } from '../../leituras/base.js'
import { passos } from './leituras.js'
import { falta } from './respostas.js'
import './estilo.css'

const partesDeFalta = e => [
  { id: 'aneis', nome: 'Anéis', corpo: <AneisBloco /> },
  { id: 'passos', nome: 'Passos', info: 'passos', frase: passos(e).frase, corpo: <Passos /> },
  { id: 'movimento', nome: 'Movimento', nota: ultimo(e) ? 'últimos 30 dias' : '30 dias até este', toda: true, corpo: <Movimento /> },
  { id: 'marcha', nome: 'Jeito de andar', nota: 'medido pelo iPhone no bolso', toda: true, corpo: <Marcha /> },
  { id: 'ambiente', nome: 'Som', corpo: <Som /> },
  { id: 'plena', nome: 'Atenção plena', corpo: <Plena /> },
]

export default { id: 'habitos', respostas: { falta }, partes: { falta: partesDeFalta }, botoes: { falta: Botoes }, janelas }
