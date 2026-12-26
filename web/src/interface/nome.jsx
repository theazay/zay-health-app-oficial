// O NOME AO LADO DA MARCA: "ZAY HEALTH" e, embaixo, "status window". As duas linhas são iguais em todos os apps Zay; muda
// só a letra, que é a de cada app. Todo lugar que escreve a marca usa este arquivo (estilo em estilo/base.css).
import React from 'react'

export default function Nome({ className = '' }) {
  return <span className={`nome-app ${className}`.trim()}><span><b>Zay</b> Health</span> <small>status window</small></span>
}
