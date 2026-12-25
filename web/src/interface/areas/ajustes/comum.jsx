// As peças que as abas de Ajustes dividem: esperar a leitura, a ligação por chave e apagar com o e-mail digitado.
import React, { useState } from 'react'
import { B, Bloco, Campo, Confirmar, Texto, Vazio } from '../../controles.jsx'
import { useAcao } from '../../acao.js'
import { loginAntigo } from './lidos.js'
import { podeApagar } from './textos.js'

/** No lugar da aba enquanto o servidor não respondeu, ou quando não deu para ler. */
export function Esperando({ oque, erro, reler }) {
  if (!erro) return <p className="z-p z-fraco" role="status">Lendo {oque}…</p>
  return <Vazio titulo={`Não deu para ler ${oque}`} acao={<B onClick={reler}>Tentar de novo</B>}>{erro}</Vazio>
}

/**
 * Outro sistema que entra aqui com uma chave (o Zay Hub, o site central). A chave aparece uma vez, numa janela que não
 * fecha sem querer; criar outra ou desligar faz a de agora parar, e por isso pergunta antes.
 */
export function LigacaoPorChave({ titulo, texto, situacao, ligada, indo, criar, desligar, desligarNome, desligarPergunta, children }) {
  return (
    <Bloco titulo={titulo} texto={texto}>
      <p className="z-p">{situacao}</p>
      <div className="z-acoes">
        {ligada ? (
          <Confirmar pergunta="A chave de agora para de funcionar. Criar outra?" sim="Criar outra" onSim={criar}>
            {perguntar => <B disabled={indo} onClick={perguntar}>Criar outra chave</B>}
          </Confirmar>
        ) : <B disabled={indo} onClick={criar}>Criar a chave</B>}
        {ligada && (
          <Confirmar pergunta={desligarPergunta} sim={desligarNome} onSim={desligar}>
            {perguntar => <B tom="texto" disabled={indo} onClick={perguntar}>{desligarNome}</B>}
          </Confirmar>
        )}
      </div>
      <p className="z-p z-fraco">{children}</p>
    </Bloco>
  )
}

/** Apagar uma conta, a própria ou a de outra pessoa: o mesmo cuidado, digitar o e-mail dela. `apagar(digitado)`;
 *  `para`: como a janela "Entre de novo" chama isto; `n`: a janela onde este formulário está, se está em uma. */
export function ApagarConta({ email, nome, apagar, para, n }) {
  const [digitado, setDigitado] = useState('')
  const [s, rodar, limpar] = useAcao()
  const confere = podeApagar(digitado, email)
  const enviar = ev => { ev.preventDefault(); if (confere && !s.indo) rodar(() => apagar(digitado).catch(loginAntigo(para, n))) }
  return (
    <form className="z-form" onSubmit={enviar} noValidate>
      <Campo rotulo={<>Digite <b className="aj-email">{email}</b> para confirmar</>} erro={s.erro}>
        {(id, a) => (
          <Texto id={id} {...a} tipo="email" valor={digitado} onChange={v => { setDigitado(v); limpar() }} inputMode="email" autoCapitalize="none" autoCorrect="off"
            spellCheck={false} enterKeyHint="done" />
        )}
      </Campo>
      <div className="z-acoes"><B tipo="submit" tom="perigo" disabled={!confere || s.indo}>{s.indo ? 'Apagando…' : nome}</B></div>
      <p className="z-p z-fraco">As cópias de segurança vencem depois, no prazo de quem administra o servidor.</p>
    </form>
  )
}
