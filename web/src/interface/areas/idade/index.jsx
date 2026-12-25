import React from 'react'
import { Botoes, Como, DeFora, Fatores, GanharMais, Historico, OQueFalta, PorQuePerfil } from './blocos.jsx'
import { MESES, historico, idadeBio } from './leituras.js'
import { idade } from './respostas.js'
import './estilo.css'

const DE_FORA = { id: 'fora', nome: 'Medido, mas fora da conta', nota: 'valor típico de 28 dias', toda: true, corpo: <DeFora /> }
const como = (perfil, toda) => ({ id: 'como', nome: 'Como é feita', toda, corpo: <Como perfil={perfil} /> })

function partesDaIdade(e) {
  const i = idadeBio(e)
  if (i.estado === 'menor') return [como(false, true), DE_FORA]
  if (i.estado === 'sem-perfil') return [{ id: 'sem', nome: 'Para que serve o perfil', toda: true, corpo: <PorQuePerfil /> }, como(false, true), DE_FORA]
  if (i.estado === 'sem-dados') return [{ id: 'sem', nome: 'O que falta medir', corpo: <OQueFalta i={i} /> }, como(true), DE_FORA]
  const temGrafico = historico(e).length >= MESES
  return [
    i.ganhar.length > 0 && { id: 'ganhar', nome: 'Onde ganhar mais', nota: 'o que hoje soma anos', toda: true, corpo: <GanharMais i={i} /> },
    { id: 'historico', nome: 'Mês a mês', nota: temGrafico && 'a linha tracejada é a idade do calendário', toda: true, corpo: <Historico /> },
    { id: 'fatores', nome: 'Fatores', nota: 'em anos', toda: true, corpo: <Fatores i={i} /> },
    como(true, true),
    DE_FORA,
  ]
}

export default { id: 'idade', respostas: { idade }, partes: { idade: partesDaIdade }, botoes: { idade: Botoes }, janelas: {} }
