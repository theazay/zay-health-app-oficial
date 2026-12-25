import React from 'react'
import { Marcar, Noventa, OQueOlha, Perguntas, Pesos, Sinais, notaDosPesos } from './blocos.jsx'
import { alerta, curva, perguntas, placar, temHistorico } from './leituras.js'
import { doente } from './respostas.js'
import './estilo.css'

function partesDoAlerta(e) {
  const primeira = alerta(e).sabe
    ? { id: 'alerta', nome: 'Alerta do corpo', nota: 'diferença do seu normal', corpo: <Sinais /> }
    : { id: 'alerta', nome: 'O que esta resposta olha', corpo: <OQueOlha /> }
  if (!temHistorico(e)) return [{ ...primeira, toda: true }]
  const n = perguntas(e).length
  const dias = curva(e)
  return [
    primeira,
    { id: 'alerta90', nome: `${dias.some(p => p.v !== null) ? dias.length : 90} dias de alerta`, frase: placar(e), corpo: <Noventa /> },
    { id: 'perguntas', nome: 'Você ficou mal aqui?', nota: n ? `${n} para responder` : null, corpo: <Perguntas /> },
    { id: 'pesos', nome: 'O que pesa em você', nota: notaDosPesos(e), corpo: <Pesos /> },
  ]
}

export default { id: 'alerta', respostas: { doente }, partes: { doente: partesDoAlerta }, botoes: { doente: Marcar } }
