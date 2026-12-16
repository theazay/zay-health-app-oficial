// SISTEMA em abas: cada uma com um assunto só. Primeiro o iPhone, que é de onde vêm os seus dados; depois de um fio, o que é do
// sistema: conta, segurança, aparência, IA, servidor e o Sobre. A rota de cada aba é a dela (#/conta, #/seguranca...), então o botão
// de voltar e os links de fora caem no lugar certo.
import React from 'react'
import { useCentral } from '../contexto.js'
import { useSessao } from '../../nucleo/sessao.js'

export const ABAS = [
  { id: 'iphone', nome: 'iPhone', fio: true },
  { id: 'conta', nome: 'Conta' },
  { id: 'seguranca', nome: 'Segurança' },
  { id: 'aparencia', nome: 'Aparência' },
  { id: 'ia', nome: 'IA' },
  { id: 'administracao', nome: 'Administração', dono: true },
  { id: 'sobre', nome: 'Sobre' },
]

export function TelaDeSistema({ aba, children }) {
  const { ir } = useCentral()
  const { pessoa } = useSessao()
  const lista = ABAS.filter(a => !a.dono || (pessoa && pessoa.dono))
  return (
    <div className="tela">
      <header className="tela-topo"><h2 className="tela-titulo">Sistema</h2></header>
      <nav className="sis-abas" aria-label="Partes do Sistema">
        {lista.map(a => (
          <button key={a.id} type="button" className={`${a.id === aba ? 'on' : ''}${a.fio ? ' com-fio' : ''}`} aria-current={a.id === aba ? 'page' : undefined} onClick={() => ir(a.id)}>{a.nome}</button>
        ))}
      </nav>
      {children}
    </div>
  )
}
