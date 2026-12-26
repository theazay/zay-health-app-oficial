// O TERMO MUDOU depois que a pessoa fez a conta. Ao abrir o app ela vê o que muda e aceita, ou segue sem aceitar: o app funciona
// igual, e só o que o termo novo libera fica de fora (quem confere é o servidor). Depois, por Ajustes > IA, é uma janela (areas/ia).
import React from 'react'
import { adiarTermo, useSessao } from '../../../nucleo/sessao.js'
import Termo, { TermoMudou } from '../../termo.jsx'
import Porta from './porta.jsx'

export default function TermoNovo() {
  const { pessoa, aviso } = useSessao()
  return (
    <Porta titulo="O termo mudou" foco aoLado={<Termo />} texto={<>Você entrou como <b>{(pessoa && pessoa.email) || ''}</b>.</>}>
      {aviso && <p className="z-nota-aviso" role="alert">{aviso}</p>}
      <TermoMudou depois={adiarTermo} />
    </Porta>
  )
}
