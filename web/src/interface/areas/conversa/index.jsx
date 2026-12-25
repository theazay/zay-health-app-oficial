// CONVERSA E AGENTES. Duas janelas: a conversa (recados, perguntas e a lista de agentes) e, por cima dela, o formulário de
// um agente. Quem lê e grava no servidor é nucleo/agentes-loja.js; o campo da tela inicial é perguntar.jsx.
import React from 'react'
import Formulario from './formulario.jsx'
import Painel from './painel.jsx'
import './estilo.css'

const janelas = {
  /** `painel` (ou `aba`, como o toque num aviso pede): 'conversa' | 'agentes' */
  conversa: j => ({ titulo: 'Conversa', classe: 'larga conv', corpo: <Painel j={j} /> }),
  /** `dados`: o rascunho de partida · `chave`: onde o que se digita fica guardado · `daIA`, `mensagem`: a fala que o montou */
  agente: j => ({ titulo: j.dados.id ? 'Editar agente' : 'Novo agente', classe: 'larga conv', corpo: <Formulario key={j.chave} j={j} /> }),
}

export default { id: 'conversa', janelas }
