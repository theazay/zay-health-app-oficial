// A TABELA "antes e agora" de treinos iguais. "Melhor" e "pior" vão sempre escritos: a cor sozinha não basta.
import React from 'react'

const TOM = s => (s > 0 ? 'mais' : s < 0 ? 'menos' : undefined)

/** medidas = [{ id, nome, antes, agora, mudanca, sinal }]; `antes` e `agora` são os títulos das colunas. */
export default function Tabela({ medidas, antes, agora, nome }) {
  return (
    <div className="z-tab" role="table" aria-label={nome}>
      <div role="row" className="cab">
        {['Medida', antes, agora, 'Mudança'].map(titulo => <span key={titulo} role="columnheader">{titulo}</span>)}
      </div>
      {medidas.map(m => (
        <div role="row" key={m.id}>
          <span role="cell">{m.nome}</span>
          <span role="cell">{m.antes}</span>
          <b role="cell">{m.agora}</b>
          <span role="cell" className={TOM(m.sinal)}>{m.mudanca}{m.sinal ? <em>{m.sinal > 0 ? ' melhor' : ' pior'}</em> : null}</span>
        </div>
      ))}
    </div>
  )
}
