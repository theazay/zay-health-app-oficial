// CORAÇÃO: "Meu coração está descansado?".
import React from 'react'
import { Avisos, Dormindo, HoraAHora, Hrv, Repouso } from './blocos.jsx'
import { avisos, horaAHora, hrv, repouso } from './leituras.js'
import { coracao } from './respostas.js'
import './estilo.css'

/** No telefone os gráficos são um pouco mais baixos. */
const altura = (t, px) => Math.round(px * (t.estreita ? 0.85 : 0.95))

function partesDoCoracao(e, t) {
  const h = hrv(e)
  return [
    { id: 'hrv', nome: 'HRV', info: 'vfc', nota: h.dias > 1 ? `${h.dias} de ${h.de} dias medidos` : null, frase: h.frase, toda: true, corpo: <Hrv altura={altura(t, 230)} /> },
    { id: 'repouso', nome: 'FC em repouso', info: 'fcRepouso', frase: repouso(e).frase, toda: true, corpo: <Repouso altura={altura(t, 190)} /> },
    { id: 'dormindo', nome: 'Dormindo', nota: '30 dias', toda: true, corpo: <Dormindo /> },
    { id: 'hora', nome: 'Hora a hora', frase: horaAHora(e).frase, toda: true, corpo: <HoraAHora altura={altura(t, 230)} /> },
    { id: 'eventos', nome: 'Avisos do relógio', frase: avisos(e).frase, toda: true, corpo: <Avisos /> },
  ]
}

export default { id: 'coracao', respostas: { coracao }, partes: { coracao: partesDoCoracao } }
