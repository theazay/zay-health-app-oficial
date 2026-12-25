import React from 'react'
import { ultimo } from '../../leituras/base.js'
import { prontidao } from '../../leituras/prontidao.js'
import { Avisos, ForaDaNota, Moveu, Outros, Principais, VerConta, avisosDoDia } from './blocos.jsx'
import janelas from './janelas.jsx'
import { hoje } from './respostas.js'
import './estilo.css'

function partesDeHoje(e) {
  const p = prontidao(e)
  const avisos = avisosDoDia(e)
  return [
    p.nota !== null
      ? { id: 'moveu', nome: 'O que moveu a nota', nota: <VerConta />, toda: true, corpo: <><Moveu p={p} /><ForaDaNota p={p} /></> }
      : { id: 'moveu', nome: 'Por que ainda não há nota', nota: <VerConta />, toda: true, corpo: <ForaDaNota p={p} /> },
    { id: 'tres', nome: 'Sono, batimentos e HRV', toda: true, corpo: <Principais /> },
    { id: 'outros', nome: 'Outros sinais', toda: true, corpo: <Outros /> },
    avisos.recados.length + avisos.relogio.length > 0
      ? { id: 'avisos', nome: 'Avisos', toda: true, corpo: <Avisos a={avisos} /> }
      : { id: 'avisos', nome: 'Avisos', toda: true, corpo: <p className="z-p z-fraco">Nenhum aviso do relógio nos {ultimo(e) ? 'últimos sete dias' : 'sete dias até este'}.</p> },
  ]
}

export default { id: 'central', respostas: { hoje }, partes: { hoje: partesDeHoje }, janelas }
