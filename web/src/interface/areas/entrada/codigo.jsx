// O CÓDIGO DE 6 NÚMEROS que chegou no e-mail. O iPhone o oferece sozinho acima do teclado (one-time-code), e o sexto
// número já manda conferir.
import React, { useEffect, useRef, useState } from 'react'
import { confirmarCodigo, pedirCodigo } from '../../../nucleo/sessao.js'
import { B, Campo, Texto } from '../../controles.jsx'
import { useAcao } from '../../acao.js'
import { soDigitos } from '../../leituras/texto.js'
import Porta from './porta.jsx'

export default function Codigo({ email, voltar }) {
  const [codigo, setCodigo] = useState('')
  const [pediuOutro, setPediuOutro] = useState(false)
  const [s, rodar, limpar] = useAcao()
  const forma = useRef(null)
  const conferir = c => { if (!s.indo && c.length === 6) rodar(() => confirmarCodigo(c)) }
  const digitar = v => {
    const c = soDigitos(v, 6)
    setCodigo(c)
    limpar()
    if (c !== codigo) conferir(c)
  }
  const outro = () => rodar(async () => { await pedirCodigo(email); setCodigo(''); setPediuOutro(true) })
  // código recusado: o campo volta selecionado, e digitar o novo já o substitui
  useEffect(() => { if (s.erro) forma.current.querySelector('input').select() }, [s.erro])
  return (
    <Porta titulo="Confira o seu e-mail" texto={<>Se <b>{email}</b> puder entrar aqui, o código chega em instantes. Ele vale por 10&nbsp;minutos.</>}>
      <form className="z-form" ref={forma} onSubmit={ev => { ev.preventDefault(); conferir(codigo) }} noValidate>
        <Campo rotulo="Código de 6 números" erro={s.erro}>
          {(id, a) => (
            <Texto id={id} {...a} className="z-texto z-codigo" valor={codigo} onChange={digitar} autoFocus inputMode="numeric" pattern="[0-9]*"
              autoComplete="one-time-code" enterKeyHint="done" />
          )}
        </Campo>
        <B tipo="submit" tom="cheio" disabled={s.indo || codigo.length < 6}>{s.indo ? 'Conferindo…' : 'Entrar'}</B>
      </form>
      <div className="z-entrada-pe">
        <B tom="texto" icone="esq" onClick={voltar}>Usar outro e-mail</B>
        {pediuOutro ? <span className="z-fraco" role="status">Pedimos outro código.</span> : <B tom="texto" disabled={s.indo} onClick={outro}>Pedir outro código</B>}
      </div>
    </Porta>
  )
}
