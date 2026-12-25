// O MODELO DA IA: aceita qualquer nome digitado e oferece os conhecidos numa lista própria (o datalist do navegador abre
// cortado no telefone). Setas andam na lista, Enter escolhe, Esc fecha só ela.
import React, { useId, useRef, useState } from 'react'
import { cx, useFora } from '../../controles.jsx'
import Icone from '../../icones.jsx'

export default function CampoModelo({ id, valor, onChange, sugestoes, exemplo, disabled, aoEnviar, ...aria }) {
  const [aberta, setAberta] = useState(false)
  const [i, setI] = useState(-1)
  const ref = useRef(null)
  const campo = useRef(null)
  const lista = useId()
  useFora(ref, aberta, () => setAberta(false))
  const abrir = () => { setI(sugestoes.indexOf(valor)); setAberta(true) }
  const escolher = m => { onChange(m); setAberta(false); campo.current.focus({ preventScroll: true }) }
  const tecla = ev => {
    const anda = { ArrowDown: 1, ArrowUp: -1 }[ev.key]
    if (anda && sugestoes.length) {
      ev.preventDefault()
      ev.stopPropagation()
      if (!aberta) abrir()
      else setI(k => Math.max(0, Math.min(sugestoes.length - 1, k + anda)))
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      if (aberta && i >= 0) escolher(sugestoes[i])
      else aoEnviar()
    } else if (ev.key === 'Tab') setAberta(false)
  }
  return (
    <div className={cx('ia-modelo', aberta && 'aberta')} ref={ref}>
      <span className="z-texto-c">
        <input ref={campo} id={id} className="z-texto" type="text" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={aberta}
          aria-controls={aberta ? lista : undefined} aria-activedescendant={aberta && i >= 0 ? `${lista}-${i}` : undefined} {...aria}
          autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={120} placeholder={exemplo} disabled={disabled}
          value={valor} onChange={ev => { onChange(ev.target.value.replace(/\s/g, '')); setAberta(false) }} onKeyDown={tecla} />
        {sugestoes.length > 0 && (
          <button type="button" className="ia-abrir" aria-label="Ver modelos sugeridos" aria-expanded={aberta} disabled={disabled} onClick={() => (aberta ? setAberta(false) : abrir())}>
            <Icone n="baixo" t={16} />
          </button>
        )}
      </span>
      {aberta && (
        <ul role="listbox" id={lista} aria-label="Modelos sugeridos">
          {sugestoes.map((m, k) => (
            <li key={m} id={`${lista}-${k}`} role="option" aria-selected={m === valor} className={k === i ? 'foco' : ''} onPointerEnter={() => setI(k)} onClick={() => escolher(m)}>
              <span>{m}</span>{m === valor && <Icone n="certo" t={16} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
