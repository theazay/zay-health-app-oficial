// APARÊNCIA: a cor do app. A escolha mora na conta (a preferência continua se chamando `fusaoTema`), então o aplicativo do
// PC e o site abrem iguais.
import React from 'react'
import { Bloco } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { TEMAS, acoes, useLoja } from '../../loja.js'

const LEGENDA = { monarca: 'violeta, o padrão', prata: 'luz fria', despertar: 'ciano', ambar: 'dourado', carmesim: 'vermelho', chama: 'laranja' }
const PASSO = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

export default function Aparencia() {
  const { tema } = useLoja()
  const teclas = ev => {
    const d = PASSO[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    const i = (TEMAS.findIndex(t => t.id === tema.id) + d + TEMAS.length) % TEMAS.length
    ev.currentTarget.children[i].focus()
    acoes.tema(TEMAS[i].id)
  }
  return (
    <Bloco titulo="Cor do sistema" texto="Muda a luz do app inteiro, na hora, em todos os lugares em que você entra.">
      <div className="z-temas" role="radiogroup" aria-label="Cor do sistema" onKeyDown={teclas}>
        {TEMAS.map(t => (
          <button key={t.id} type="button" role="radio" aria-checked={t.id === tema.id} tabIndex={t.id === tema.id ? 0 : -1} onClick={() => acoes.tema(t.id)}
            style={{ '--t': t.acento, '--t2': t.cor2 }}>
            <i aria-hidden="true"><u /><u /></i>
            <span><b>{t.nome}</b><small>{LEGENDA[t.id]}</small></span>
            {t.id === tema.id && <Icone n="certo" t={18} />}
          </button>
        ))}
      </div>
    </Bloco>
  )
}
