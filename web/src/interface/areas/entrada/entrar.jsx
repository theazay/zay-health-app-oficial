// ENTRAR: o e-mail recebe um código; Google e Apple aparecem só quando o servidor os tem. Não existe senha, e a conta
// nasce na primeira entrada (de quem tem convite, ou de qualquer um, se o servidor estiver aberto).
import React, { useEffect, useState } from 'react'
import { cancelarEntrada, entrarCom, noAplicativo, pedirCodigo, useSessao } from '../../../nucleo/sessao.js'
import { B, Campo, Texto } from '../../controles.jsx'
import { useAcao } from '../../acao.js'
import { emailInteiro } from '../../leituras/texto.js'
import Codigo from './codigo.jsx'
import { LogoApple, LogoGoogle } from './logos.jsx'
import Porta from './porta.jsx'

const CASAS = [
  { id: 'google', nome: 'Continuar com o Google', dita: 'o Google', Logo: LogoGoogle },
  { id: 'apple', nome: 'Continuar com a Apple', dita: 'a Apple', Logo: LogoApple },
]

/** No app instalado no iPhone, o Google pode abrir numa folha por cima. Quem volta e continua aqui não terminou a entrada
 *  (se tivesse terminado, nucleo/sessao.js já teria entrado): a tela diz isso, um instante depois. */
function useNaoTerminou(pelo) {
  const [voltou, setVoltou] = useState(false)
  useEffect(() => {
    if (!pelo || noAplicativo()) return undefined
    let t = 0
    const olhar = () => { clearTimeout(t); if (!document.hidden) t = setTimeout(() => setVoltou(true), 1500) }
    document.addEventListener('visibilitychange', olhar)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', olhar) }
  }, [pelo])
  return [voltou, setVoltou]
}

function PorEmail({ email, setEmail, indo, enviar }) {
  const [falta, setFalta] = useState('')
  const mandar = ev => {
    ev.preventDefault()
    if (!emailInteiro(email)) { setFalta('Confira o e-mail: ele precisa ser inteiro, como ana@exemplo.com.'); return }
    setFalta('')
    enviar()
  }
  return (
    <form className="z-form" onSubmit={mandar} noValidate>
      <Campo rotulo="E-mail" erro={falta}>
        {(id, a) => (
          <Texto id={id} {...a} tipo="email" valor={email} onChange={v => { setEmail(v); setFalta('') }} autoComplete="email" inputMode="email"
            enterKeyHint="send" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="ana@exemplo.com" />
        )}
      </Campo>
      <B tipo="submit" tom="cheio" disabled={indo}>{indo ? 'Enviando…' : 'Receber um código'}</B>
    </form>
  )
}

export default function Entrar() {
  const { logins, aviso } = useSessao()
  const [email, setEmail] = useState('')
  const [pediu, setPediu] = useState(false)
  const [pelo, setPelo] = useState('')
  const [s, rodar, limpar] = useAcao()
  const [casa, comCasa, limparCasa] = useAcao()              // o Google ou a Apple, à parte: esperar por eles não impede de pedir o código
  const [naoTerminou, setNaoTerminou] = useNaoTerminou(pelo)
  const casas = CASAS.filter(c => logins[c.id])

  if (pediu) return <Codigo email={email.trim()} voltar={() => setPediu(false)} />

  const com = id => { setPelo(id); setNaoTerminou(false); limpar(); comCasa(() => entrarCom(id)) }
  const porEmail = async () => {
    if (!casa.indo) setPelo('')                               // no aplicativo a janela do navegador ainda espera, e o Cancelar dela fica à vista
    setNaoTerminou(false)
    limparCasa()
    if (await rodar(() => pedirCodigo(email.trim()))) setPediu(true)
  }
  const naJanela = casa.indo && !!pelo && noAplicativo()
  const qual = CASAS.find(c => c.id === pelo)
  return (
    <Porta titulo="Entre no Zay Health" texto="Na primeira vez, a sua conta é criada aqui mesmo. Não existe senha para lembrar.">
      {aviso && <p className="z-nota-aviso" role="status">{aviso}</p>}
      {naoTerminou && (
        <p className="z-nota-aviso" role="status">
          A entrada com {qual.dita} não terminou. Tente de novo{logins.email ? ' ou receba um código por e-\u2060mail, que funciona sem sair do app' : ''}.
        </p>
      )}
      {naJanela && (
        <div className="z-nota-aviso" role="status">
          <p>Termine a entrada na janela do navegador que se abriu. Esta tela continua sozinha.</p>
          <B onClick={cancelarEntrada}>Cancelar</B>
        </div>
      )}
      {logins.email && <PorEmail email={email} setEmail={v => { setEmail(v); limpar(); limparCasa() }} indo={s.indo} enviar={porEmail} />}
      {logins.email && casas.length > 0 && <p className="z-ou"><span>ou</span></p>}
      {casas.length > 0 && (
        <div className="z-casas">
          {casas.map(({ id, nome, Logo }) => (
            <button key={id} type="button" className={`z-casa z-casa-${id}`} disabled={s.indo || casa.indo} onClick={() => com(id)}><Logo />{nome}</button>
          ))}
        </div>
      )}
      {!logins.email && !casas.length && <p className="z-erro">Este servidor ainda não tem nenhuma forma de entrar ligada.</p>}
      {(s.erro || casa.erro) && <p className="z-erro" role="alert">{s.erro || casa.erro}</p>}
      {(logins.email || casas.length > 0) && <p className="z-p z-fraco">Recebeu um convite? Entre com o e-&#8288;mail em que ele chegou.</p>}
    </Porta>
  )
}
