// OS AGENTES em Ajustes: se trabalham sozinhos e até onde podem ir. Criar, mudar e testar agente é na janela da conversa.
import React, { useState } from 'react'
import { acoesDosAgentes, lerAgentes } from '../../../nucleo/agentes-loja.js'
import { B, Bloco, Campo, Chave, Texto } from '../../controles.jsx'
import { numero } from '../../leituras/base.js'
import { Erro } from './empresa.jsx'
import { TEXTOS, andarLimite, erroDoLimite, leituraFalhou, limites, mudancaDosLimites, podeSozinhos, pronta } from './leituras.js'

export function Sozinhos({ ia, agentes, g }) {
  const ligado = agentes.ajustes.sozinhos
  const mudar = v => g.fazer('sozinhos', () => acoesDosAgentes.ajustar({ sozinhos: v }),
    v ? 'Os agentes trabalham sozinhos.' : 'Os agentes pararam de trabalhar sozinhos.')
  return (
    <Bloco titulo="Agentes" texto={TEXTOS.agentes}>
      <Chave rotulo="Agentes podem trabalhar sozinhos" ligado={ligado} onChange={mudar} disabled={!!g.indo || !podeSozinhos(ia, ligado)} />
      <Erro texto={g.erroDe('sozinhos')} />
      <p className="ia-p">{ligado || pronta(ia) ? TEXTOS.sozinhos : TEXTOS.sozinhosSemIA}</p>
      <p className="ia-p">{TEXTOS.conversa}</p>
      <B icone="conversa" onClick={() => acoesDosAgentes.abrir('agentes')}>Ver os agentes</B>
    </Bloco>
  )
}

function Limite({ l, texto, onChange, aoEnviar }) {
  const tecla = ev => {
    const sentido = { ArrowUp: 1, ArrowDown: -1 }[ev.key]
    if (sentido) { ev.preventDefault(); onChange(andarLimite(l, texto, sentido)) }
    if (ev.key === 'Enter') { ev.preventDefault(); aoEnviar() }
  }
  return (
    <Campo rotulo={l.nome} dica={l.uso} erro={erroDoLimite(l, texto)}>
      {(id, a) => <Texto id={id} {...a} numerico inputMode="numeric" valor={texto} maxLength={9} onChange={onChange} onKeyDown={tecla} />}
    </Campo>
  )
}
export function Limites({ agentes, g }) {
  const [digitado, setDigitado] = useState({})                // só o que se mexeu: o resto segue o servidor
  const lista = limites(agentes)
  const { mudou, valido, tetos } = mudancaDosLimites(lista, digitado)
  const guardar = async () => {
    if (!mudou || !valido || g.indo) return
    if (await g.fazer('limites', () => acoesDosAgentes.ajustar({ tetos }), 'Limites guardados.')) setDigitado({})
  }
  return (
    <Bloco titulo="Limites e uso" texto="O que os agentes e a conversa podem gastar. Os botões de explicar não entram nesta conta." className="ia-limites">
      {lista.map(l => <Limite key={l.id} l={l} texto={digitado[l.id] ?? numero(l.valor)} aoEnviar={guardar} onChange={v => { setDigitado(d => ({ ...d, [l.id]: v })); g.esquecer('limites') }} />)}
      <B onClick={guardar} disabled={!mudou || !valido || !!g.indo}>{g.indo === 'limites' ? 'Guardando…' : 'Guardar os limites'}</B>
      <Erro texto={g.erroDe('limites')} />
    </Bloco>
  )
}

/** Os agentes ainda não chegaram, ou não deu para ler. */
export function SemAgentes({ erro }) {
  return (
    <Bloco titulo="Agentes" texto={TEXTOS.agentes}>
      {erro ? <><Erro texto={leituraFalhou(erro)} /><B onClick={() => lerAgentes()}>Tentar de novo</B></> : <p className="ia-p" role="status">Lendo os agentes…</p>}
    </Bloco>
  )
}
