// As janelas de Ajustes: por que é preciso entrar de novo, trocar o e-mail, a chave que só aparece uma vez e apagar a
// conta de outra pessoa.
import React, { useState } from 'react'
import { postar } from '../../../nucleo/ponte.js'
import { useRascunho } from '../../../nucleo/rascunho.js'
import { mudarPessoa, sair } from '../../../nucleo/sessao.js'
import { B, Campo, Texto } from '../../controles.jsx'
import { acoes } from '../../loja.js'
import { fecharEsta, useAcao } from '../../acao.js'
import { emailInteiro, soDigitos } from '../../leituras/texto.js'
import { Copiar } from '../../pecas.jsx'
import { ApagarConta } from './comum.jsx'
import { lerConta, lerServidor, loginAntigo } from './lidos.js'

/** O que é delicado só vale com login de menos de 10 minutos. `para`: 'baixar tudo', 'apagar a conta'… */
function EntrarDeNovo({ para = 'continuar' }) {
  const [s, rodar] = useAcao()
  return (
    <div className="z-form">
      <p className="z-p">Para {para}, saia e entre de novo: é a prova de que é você, e não alguém no seu aparelho.</p>
      <p className="z-p z-fraco">Depois de entrar, você tem 10&nbsp;minutos para voltar aqui e fazer isto.</p>
      {s.erro && <p className="z-erro" role="alert">{s.erro}</p>}
      <footer>
        <B tom="texto" onClick={acoes.fechar}>Agora não</B>
        <B tom="cheio" icone="sair" disabled={s.indo} onClick={() => rodar(sair)}>{s.indo ? 'Saindo…' : 'Sair agora'}</B>
      </footer>
    </div>
  )
}

/** Dois passos: o endereço novo recebe um código, e o código prova que ele é da pessoa. Fechar no meio não perde o passo. */
function TrocarEmail({ n }) {
  const [r, por, largar] = useRascunho('trocar-email', { novo: '', pediu: false })
  const [codigo, setCodigo] = useState('')
  const [falta, setFalta] = useState('')
  const [s, rodar, limpar] = useAcao()
  const novo = r.novo.trim()
  const pedir = async ev => {
    ev.preventDefault()
    if (!emailInteiro(novo)) { setFalta('Confira o e-mail: ele precisa ser inteiro.'); return }
    if (await rodar(() => postar('/api/conta/email', { email: novo }).catch(loginAntigo('trocar o e-mail', n)))) { setCodigo(''); por({ novo, pediu: true }) }
  }
  const confirmar = async ev => {
    ev.preventDefault()
    const j = await rodar(() => postar('/api/conta/email/confirmar', { codigo }))
    if (!j) return
    mudarPessoa({ email: j.email })
    largar()
    lerConta().catch(() => {})
    fecharEsta(n)
    acoes.avisar('E-mail trocado. Na próxima vez, entre com o novo.')
  }
  const cancelar = () => { largar(); acoes.fechar() }
  if (!r.pediu) {
    return (
      <form className="z-form" onSubmit={pedir} noValidate>
        <Campo rotulo="E-mail novo" erro={falta || s.erro}>
          {(id, a) => (
            <Texto id={id} {...a} tipo="email" valor={r.novo} onChange={v => { por({ ...r, novo: v }); setFalta(''); limpar() }} autoFocus autoComplete="email"
              inputMode="email" enterKeyHint="send" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          )}
        </Campo>
        <footer>
          <B tom="texto" onClick={cancelar}>Cancelar</B>
          <B tipo="submit" tom="cheio" disabled={s.indo || !novo}>{s.indo ? 'Enviando…' : 'Enviar um código para ele'}</B>
        </footer>
      </form>
    )
  }
  return (
    <form className="z-form" onSubmit={confirmar} noValidate>
      <p className="z-p aj-quebra">O código foi para <b>{novo}</b> e vale por 10&nbsp;minutos.</p>
      <Campo rotulo="Código de 6 números" erro={s.erro}>
        {(id, a) => (
          <Texto id={id} {...a} className="z-texto z-codigo" valor={codigo} onChange={v => { setCodigo(soDigitos(v, 6)); limpar() }} autoFocus inputMode="numeric"
            pattern="[0-9]*" autoComplete="one-time-code" enterKeyHint="done" />
        )}
      </Campo>
      <footer>
        <B tom="texto" icone="esq" disabled={s.indo} onClick={() => { limpar(); por({ novo, pediu: false }) }}>Usar outro e-mail</B>
        <B tom="texto" onClick={cancelar}>Cancelar</B>
        <B tipo="submit" tom="cheio" disabled={s.indo || codigo.length < 6}>{s.indo ? 'Conferindo…' : 'Trocar o e-mail'}</B>
      </footer>
    </form>
  )
}

function ChaveUnica({ onde, chave }) {
  return (
    <div className="z-form">
      <p className="z-p">Cole esta chave {onde}. Ela aparece só agora: se perder, crie outra.</p>
      <code className="aj-chave">{chave}</code>
      <footer>
        <Copiar texto={chave} nome="a chave" />
        <B tom="cheio" onClick={acoes.fechar}>Já guardei</B>
      </footer>
    </div>
  )
}

function ApagarPessoa({ n, nome, email }) {
  const apagar = async confirma => {
    await postar('/api/admin/apagar', { email, confirma })
    fecharEsta(n)
    acoes.avisar('Conta apagada.')
    lerServidor().catch(() => {})
  }
  return (
    <div className="z-form">
      <p className="z-p">Isto apaga a conta desta pessoa, as medidas, o diário e a chave que abre tudo. <b>Não dá para desfazer.</b></p>
      <ApagarConta email={email} nome="Apagar para sempre" apagar={apagar} para={`apagar a conta de ${nome}`} n={n} />
    </div>
  )
}

export default {
  entrarDeNovo: j => ({ titulo: 'Entre de novo antes', corpo: <EntrarDeNovo para={j.para} /> }),
  trocarEmail: j => ({ titulo: 'Trocar o e-mail', corpo: <TrocarEmail n={j.n} /> }),
  chaveUnica: j => ({ titulo: j.titulo, corpo: <ChaveUnica onde={j.onde} chave={j.chave} />, presa: true }),
  apagarPessoa: j => ({ titulo: `Apagar a conta de ${j.nome}`, corpo: <ApagarPessoa n={j.n} nome={j.nome} email={j.email} /> }),
}
