// AS JANELAS desta área: o "+" (registrar), a água, a refeição e as metas.
import React from 'react'
import { B } from '../../controles.jsx'
import { TIPOS_REFEICAO, colado, dataCurta, numero, pesoAte, vivo } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { JanelaAgua, SomarAgua } from './agua.jsx'
import { FormMetas } from './metas.jsx'
import { JanelaRefeicao } from './refeicao.jsx'

const ESTADOS = [['bem', 'Bem'], ['mal', 'Ficando mal']]
/** A marca do alerta do corpo é do dia das medidas, que pode ser ontem quando o relógio ainda não mandou nada de hoje. */
function ComoEstou() {
  const e = useLoja()
  const marca = e.marcas.marcas[e.dia]
  return (
    <section>
      <h3>{vivo(e) ? 'Como você está' : `Como você estava em ${dataCurta(e.dia, e.real)}`}</h3>
      <div className="z-acoes">
        {ESTADOS.map(([id, nome]) => (
          <B key={id} tom={marca === id ? 'cheio' : 'linha'} aria-pressed={marca === id} onClick={() => acoes.marcar(e.dia, id)}>{nome}</B>
        ))}
      </div>
    </section>
  )
}
function Registrar() {
  const e = useLoja()
  const peso = pesoAte(e.dados, e.real)
  return (
    <div className="z-form ali-reg">
      <section><h3>Água</h3><SomarAgua /></section>
      <section>
        <h3>Comida</h3>
        <div className="ali-tipos">
          {TIPOS_REFEICAO.map(t => <B key={t.id} onClick={() => acoes.abrir('refeicao', { tipoRef: t.id })}>{t.rotulo}</B>)}
        </div>
      </section>
      {e.dia && <ComoEstou />}
      <section>
        <h3>Peso</h3>
        <div className="z-acoes">
          <B icone="balanca" onClick={() => acoes.abrir('peso')}>Registrar peso</B>
          <span className="z-p z-fraco">{peso ? colado(`O último é ${numero(peso.kg, 1)} kg, de ${dataCurta(peso.dia, e.real)}.`) : 'Nenhum peso até agora.'}</span>
        </div>
      </section>
    </div>
  )
}

export default {
  registrar: () => ({ titulo: 'Registrar', corpo: <Registrar /> }),
  agua: () => ({ titulo: 'Água', corpo: <JanelaAgua /> }),
  refeicao: j => ({
    titulo: j.id ? 'Editar refeição' : 'Registrar refeição',
    classe: 'larga',
    corpo: <JanelaRefeicao key={j.id || 'nova'} n={j.n} id={j.id} tipoRef={j.tipoRef} hora={j.hora} />,
  }),
  metas: j => ({ titulo: 'Metas de água e comida', corpo: <FormMetas n={j.n} /> }),
}
