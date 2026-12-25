// QUEM RESPONDE: a empresa de IA, a chave da pessoa nela e o modelo. A chave mora só no campo enquanto se digita: sobe uma
// vez, o campo se limpa, e dela só voltam os quatro últimos caracteres.
import React, { useRef, useState } from 'react'
import { postar } from '../../../nucleo/ponte.js'
import { B, Bloco, Campo, Confirmar, Texto } from '../../controles.jsx'
import CampoModelo from './campo-modelo.jsx'
import { TEXTOS, escolhida, estadoDaChave, exemploDeModelo } from './leituras.js'

/** As setas só andam: escolher grava no servidor, então espera o Enter, o espaço ou o toque. */
export function Empresas({ ia, g }) {
  const ref = useRef(null)
  const atual = Math.max(0, ia.perfis.findIndex(p => p.id === ia.ativo))
  const tecla = ev => {
    const anda = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]
    if (!anda) return
    ev.preventDefault()
    ev.stopPropagation()
    const botoes = [...ref.current.querySelectorAll('button')]
    botoes[(botoes.indexOf(document.activeElement) + anda + botoes.length) % botoes.length].focus()
  }
  const escolher = p => { if (p.id !== ia.ativo) g.ia('empresa', 'provedor', { provedor: p.id }, `Quem responde agora: ${p.rotulo}.`) }
  return (
    <Bloco titulo="Quem responde" texto="Uma empresa por vez. Cada uma guarda a sua própria chave.">
      <div className="ia-empresas" role="radiogroup" aria-label="Empresa de IA" ref={ref} onKeyDown={tecla}>
        {ia.perfis.map((p, k) => (
          <button key={p.id} type="button" role="radio" aria-checked={p.id === ia.ativo} aria-disabled={!!g.indo} tabIndex={k === atual ? 0 : -1} onClick={() => escolher(p)}>
            <i aria-hidden="true" /><b>{p.rotulo}</b><small className={p.final ? 'tem' : ''}>{estadoDaChave(p)}</small>
          </button>
        ))}
      </div>
      <Erro texto={g.erroDe('empresa')} />
    </Bloco>
  )
}

export const Erro = ({ texto }) => (texto ? <p className="ia-erro" role="alert">{texto}</p> : null)

function ChaveDaEmpresa({ p, modelo, g }) {
  const [chave, setChave] = useState('')
  const [funciona, setFunciona] = useState(false)
  const guardar = async () => {
    const nova = chave.trim()
    if (!nova || g.indo) return
    setFunciona(false)
    if (await g.ia('chave', 'chave', { provedor: p.id, chave: nova }, 'Chave guardada.')) setChave('')
  }
  const testar = async () => {
    setFunciona(false)
    if (await g.fazer('testar', () => postar('/api/ia/testar', {}))) setFunciona(true)
  }
  const apagar = () => { setFunciona(false); g.ia('chave', 'chave', { provedor: p.id, chave: '' }, 'Chave apagada.') }
  return (
    <>
      <Campo rotulo="Chave" dica={TEXTOS.chave} erro={g.erroDe('chave')}>
        {(id, a) => (
          <div className="z-junto">
            <Texto id={id} {...a} tipo="password" valor={chave} onChange={v => { setChave(v); g.esquecer('chave') }} placeholder={p.final ? 'cole outra para trocar' : 'cole a chave aqui'}
              autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={400} onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); guardar() } }} />
            <B onClick={guardar} disabled={!chave.trim() || !!g.indo}>{g.indo === 'chave' ? 'Guardando…' : 'Guardar'}</B>
          </div>
        )}
      </Campo>
      {p.final && (
        <div className="z-acoes ia-chave">
          <B onClick={testar} disabled={!!g.indo || !modelo}>{g.indo === 'testar' ? 'Testando…' : 'Testar a chave'}</B>
          <Confirmar pergunta="Apagar a chave desta empresa?" sim="Apagar" onSim={apagar}>
            {pedir => <B tom="texto" onClick={pedir} disabled={!!g.indo}>Apagar a chave</B>}
          </Confirmar>
          <span role="status">{funciona ? 'Funcionando.' : !modelo ? 'Para testar, diga o modelo.' : ''}</span>
          <Erro texto={g.erroDe('testar')} />
        </div>
      )}
    </>
  )
}

function ModeloDaEmpresa({ p, g }) {
  const [digitado, setDigitado] = useState(null)              // null: vale o que está guardado
  const valor = digitado ?? (p.modelo || '')
  const mudou = valor !== (p.modelo || '')
  const trocar = async () => {
    if (!mudou || g.indo) return
    const aviso = valor ? 'Modelo trocado.' : 'Voltou ao modelo de sempre.'
    if (await g.ia('modelo', 'modelo', { provedor: p.id, modelo: valor }, aviso)) setDigitado(null)
  }
  const dica = p.modeloPadrao ? 'Aceita qualquer nome. Vazio volta ao de sempre.' : 'No OpenRouter a empresa vem antes do nome: openai/gpt-5, por exemplo.'
  return (
    <Campo rotulo="Modelo" dica={dica} erro={g.erroDe('modelo')}>
      {(id, a) => (
        <div className="z-junto">
          <CampoModelo id={id} {...a} valor={valor} onChange={v => { setDigitado(v); g.esquecer('modelo') }} sugestoes={p.modelos} exemplo={exemploDeModelo(p)} aoEnviar={trocar} />
          <B onClick={trocar} disabled={!mudou || !!g.indo}>{g.indo === 'modelo' ? 'Trocando…' : 'Trocar'}</B>
        </div>
      )}
    </Campo>
  )
}

export function DaEmpresa({ ia, g }) {
  const p = escolhida(ia)
  if (!p) return <Bloco titulo="Chave e modelo" texto="Escolha a empresa primeiro: a chave e o modelo são dela." />
  // `key`: trocar de empresa esvazia os campos, para a chave de uma nunca ir parar na outra
  return (
    <Bloco titulo={p.rotulo} className="ia-da-empresa" key={p.id}>
      <ChaveDaEmpresa p={p} modelo={p.modelo} g={g} />
      <ModeloDaEmpresa p={p} g={g} />
    </Bloco>
  )
}
