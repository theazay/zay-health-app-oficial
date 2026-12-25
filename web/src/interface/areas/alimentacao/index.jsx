// ALIMENTAÇÃO: "Bebi e comi bem?". A água do dia contra a meta e o ritmo, o que foi comido, e o que o diário já mostrou.
import React from 'react'
import { acoes } from '../../loja.js'
import { Agua, BotoesAgua } from './agua.jsx'
import { Catorze, Lembretes, Padroes, Refeicoes } from './blocos.jsx'
import janelas from './janelas.jsx'
import { diaPassado } from './leituras.js'
import { comi } from './respostas.js'
import './estilo.css'

const umCopo = () => acoes.agua(250)
const comBotao = q => (q.rapido ? { ...q, rapido: { ...q.rapido, fazer: umCopo } } : q)

function partesDeComi(e, t) {
  return [
    { id: 'agua', nome: 'Água', corpo: <Agua /> },
    { id: 'refeicoes', nome: 'Refeições', corpo: <Refeicoes /> },
    { id: 'lembretes', nome: diaPassado(e) ? 'Balanço do dia' : 'Lembretes', corpo: <Lembretes /> },
    { id: 'padroes', nome: 'O que o seu diário mostra', corpo: <Padroes /> },
    { id: 'catorze', nome: 'Últimos 14 dias', toda: true, corpo: <Catorze estreita={t.estreita} /> },
  ]
}

export default {
  id: 'alimentacao',
  respostas: { comi: e => comBotao(comi(e)) },
  partes: { comi: partesDeComi },
  botoes: { comi: BotoesAgua },
  janelas,
}
