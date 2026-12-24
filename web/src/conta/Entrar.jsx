// AS TELAS DE FORA: entrar e o cadastro do primeiro uso.
import React, { useEffect, useRef, useState } from 'react'
import Marca from '../interface/marca.jsx'
import { CampoData } from '../interface/campo-data.jsx'
import { BotoesDaJanela, propsDeArrasto } from '../interface/moldura/Moldura.jsx'
import { cadastrar, cancelarEntrada, confirmarCodigo, entrarCom, foiEmbora, noAplicativo, pedirCodigo, sair, useSessao } from '../nucleo/sessao.js'
import { postar } from '../nucleo/ponte.js'

/** A moldura das telas de fora: marca, cartão e, no aplicativo, a barra da janela. */
function Porta({ titulo, sub, larga, children }) {
  return (
    <div className="p-fusao porta" data-tema="monarca">
      <BotoesDaJanela />
      <div className="porta-topo" {...propsDeArrasto} />
      <main className={`porta-caixa ${larga ? 'larga' : ''}`}>
        <div className="porta-marca">
          <Marca tamanho={34} className="lockup-marca" />
          <span className="lockup-zay">ZAY</span>
          <small className="lockup-sub">status window</small>
        </div>
        <h1>{titulo}</h1>
        {sub && <p className="porta-sub">{sub}</p>}
        {children}
      </main>
    </div>
  )
}

/** Roda uma ação com "esperando" e mostra o erro do servidor. */
export function useAcao() {
  const [s, setS] = useState({ indo: false, erro: '' })
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  const rodar = async f => {
    setS({ indo: true, erro: '' })
    try {
      const r = await f()
      if (vivo.current) setS({ indo: false, erro: '' })
      return r
    } catch (e) {
      const erro = e instanceof TypeError ? 'Sem conexão com o servidor. Confira a Tailscale e tente de novo.' : String(e.message || e)
      if (vivo.current) setS({ indo: false, erro })
      return undefined
    }
  }
  return [s, rodar]
}

/* as marcas dos provedores, nas cores e proporções que eles pedem */
const LogoGoogle = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
    <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
  </svg>
)
const LogoApple = () => (
  <svg width="16" height="19" viewBox="0 0 384 512" aria-hidden="true">
    <path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
  </svg>
)

function Codigo({ email, voltar }) {
  const [codigo, setCodigo] = useState('')
  const [s, rodar] = useAcao()
  const [reenviado, setReenviado] = useState(false)
  const confirmar = c => rodar(() => confirmarCodigo(c))
  const mudou = v => {
    const c = v.replace(/\D/g, '').slice(0, 6)
    setCodigo(c)
    if (c.length === 6 && !s.indo) confirmar(c)
  }
  const outro = () => rodar(async () => { await pedirCodigo(email); setCodigo(''); setReenviado(true) })
  return (
    <Porta titulo="Confira o seu e-mail" sub={<>Se <b>{email}</b> puder entrar aqui, o código chega em instantes. Ele vale por 10 minutos.</>}>
      <form className="porta-form" onSubmit={e => { e.preventDefault(); confirmar(codigo) }}>
        <label>Código de 6 números
          <input className="porta-codigo num" autoFocus inputMode="numeric" autoComplete="one-time-code" value={codigo}
            onChange={e => mudou(e.target.value)} aria-invalid={!!s.erro} />
        </label>
        {s.erro && <p className="porta-erro" role="alert">{s.erro}</p>}
        <button type="submit" className="bt bt-forte porta-bt" disabled={s.indo || codigo.length < 6}>{s.indo ? 'Conferindo…' : 'Entrar'}</button>
      </form>
      <div className="porta-pe">
        <button type="button" className="bt-txt" onClick={voltar}>Usar outro e-mail</button>
        {reenviado ? <span className="fraco" role="status">Pedimos outro código.</span>
          : <button type="button" className="bt-txt" onClick={outro}>Pedir outro código</button>}
      </div>
    </Porta>
  )
}

export function Entrar() {
  const { logins, aviso } = useSessao()
  const [email, setEmail] = useState('')
  const [pedido, setPedido] = useState(false)
  const [s, rodar] = useAcao()
  const [pelo, setPelo] = useState('')
  if (pedido) return <Codigo email={email.trim()} voltar={() => setPedido(false)} />
  const com = p => { setPelo(p); rodar(() => entrarCom(p)) }
  const algum = logins.google || logins.apple
  const porEmail = e => {
    e.preventDefault()
    setPelo('')
    rodar(async () => { await pedirCodigo(email.trim()); setPedido(true) })
  }
  return (
    <Porta titulo="Entre no Zay Health" sub="Na primeira vez, a sua conta é criada aqui mesmo. Não existe senha para lembrar.">
      {aviso && <p className="porta-aviso" role="status">{aviso}</p>}
      {algum && (
        <div className="porta-logins">
          {logins.google && <button type="button" className="porta-p google" disabled={s.indo} onClick={() => com('google')}><LogoGoogle />Continuar com o Google</button>}
          {logins.apple && <button type="button" className="porta-p apple" disabled={s.indo} onClick={() => com('apple')}><LogoApple />Continuar com a Apple</button>}
        </div>
      )}
      {s.indo && pelo && noAplicativo() && <p className="porta-aviso" role="status">Termine a entrada na janela do navegador que se abriu. Esta tela continua sozinha. <button type="button" className="bt-txt" onClick={cancelarEntrada}>Cancelar</button></p>}
      {algum && logins.email && <p className="porta-ou"><span>ou por e-mail</span></p>}
      {logins.email && (
        <form className="porta-form" onSubmit={porEmail}>
          <label>E-mail
            <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <button type="submit" className={`bt porta-bt ${algum ? '' : 'bt-forte'}`} disabled={s.indo}>{s.indo && !pelo ? 'Enviando…' : 'Receber um código'}</button>
        </form>
      )}
      {!algum && !logins.email && <p className="porta-erro">Este servidor ainda não tem nenhuma forma de entrar ligada.</p>}
      {s.erro && <p className="porta-erro" role="alert">{s.erro}</p>}
    </Porta>
  )
}

const HOJE = new Date().toISOString().slice(0, 10)

/* Os campos do cadastro, os mesmos no Perfil. f = { nome, nascimento, sexo, alturaCm } */
export const faltaNoPerfil = f => (!f.nome.trim() ? 'Preencha o seu nome.' : !f.nascimento ? 'Preencha a data de nascimento.'
  : !f.sexo ? 'Escolha a tabela de referência.' : '')
export const paraEnviar = f => ({ ...f, nome: f.nome.trim(), alturaCm: f.alturaCm ? Number(f.alturaCm) : null })
export function CamposDoPerfil({ f, mudar, foco, className = 'porta-grade', children }) {
  return (
    <div className={className}>
      <label>Seu nome
        <input autoFocus={foco} autoComplete="given-name" maxLength={60} value={f.nome} onChange={e => mudar({ ...f, nome: e.target.value })} />
      </label>
      <CampoData rotulo="Nascimento" className="porta-campo" autoComplete="bday" max={HOJE} valor={f.nascimento} aoMudar={v => mudar({ ...f, nascimento: v })} />
      <div className="porta-campo" role="radiogroup" aria-label="Tabela de referência">
        <span>Tabela de referência</span>
        <div className="st-chaves" data-junto>
          {[['F', 'Feminina'], ['M', 'Masculina']].map(([id, nome]) => (
            <button key={id} type="button" role="radio" aria-checked={f.sexo === id} className={f.sexo === id ? 'ativo' : ''} onClick={() => mudar({ ...f, sexo: id })}>{nome}</button>
          ))}
        </div>
      </div>
      <label>Altura em cm (opcional)
        <input inputMode="numeric" value={f.alturaCm} onChange={e => mudar({ ...f, alturaCm: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
      </label>
      {children}
    </div>
  )
}

export function Cadastro() {
  const { pessoa, termo } = useSessao()
  const [f, setF] = useState({ nome: pessoa.nome || '', nascimento: '', sexo: '', alturaCm: '' })
  const [aceite, setAceite] = useState(false)
  const [s, rodar] = useAcao()
  const [falta, setFalta] = useState('')
  const desistir = async () => {
    await postar('/api/conta/apagar', { email: pessoa.email })
    foiEmbora('A conta foi apagada. Nada seu ficou guardado.')
  }
  const enviar = e => {
    e.preventDefault()
    const oque = faltaNoPerfil(f) || (!aceite ? 'Para guardar dado de saúde, precisamos do seu consentimento.' : '')
    setFalta(oque)
    if (!oque) rodar(() => cadastrar({ ...paraEnviar(f), aceite: termo }))
  }
  return (
    <Porta larga titulo="Crie o seu cadastro" sub={<>Você entrou como <b>{pessoa.email}</b>. Faltam estes dados para as contas do app fazerem sentido para você.</>}>
      <form className="porta-form" onSubmit={enviar} noValidate>
        <CamposDoPerfil f={f} mudar={setF} foco />
        <section className="porta-termo" aria-label="O que acontece com os seus dados">
          <h2>O que acontece com os seus dados</h2>
          <ul className="sis-lista">
            <li><b>O que guardamos:</b> as medidas que o seu iPhone enviar (coração, sono, treinos, atividade, peso), o que você anotar de comida e água, e este cadastro.</li>
            <li><b>Para quê:</b> só para mostrar a você os seus números. Nada vai para propaganda, e para outra empresa só vai o que você ligar: a IA ou o Zay Hub.</li>
            <li><b>IA:</b> nasce desligada. Se você ligar e guardar a sua própria chave, um resumo em números do dia vai à empresa de IA que você escolher, e só quando você pedir. Dá para desligar quando quiser.</li>
            <li><b>Agentes:</b> são tarefas que você cria. Só trabalham sozinhos se você ligar isso, à parte: aí, no horário de cada um, o resumo em números das consultas dele vai à mesma empresa de IA, mesmo com o app fechado. O que você escreve na conversa ou num agente (a mensagem, a descrição e o pedido dele) também vai a essa empresa, com a sua chave: não escreva ali o que não quer que ela leia. O que eles respondem fica aqui dentro.</li>
            <li><b>Zay Hub:</b> nasce desligado. Se você criar a chave, a sua água do dia, só em números, passa pelo Discord para avisar e anotar. Nenhuma outra medida vai.</li>
            <li><b>Onde:</b> em um servidor particular, cifrados com uma chave só da sua conta.</li>
            <li><b>Quem pode ver:</b> você. Quem administra o servidor guarda a chave-mestra e, tecnicamente, conseguiria abrir: entre só se confia nessa pessoa. Na tela dela aparecem só o seu nome, o e-mail e a data da conta.</li>
            <li><b>Você manda:</b> em Conta dá para baixar tudo ou apagar tudo na hora. As cópias de segurança vencem depois, no prazo de quem administra o servidor.</li>
          </ul>
          <label className="porta-aceite">
            <input type="checkbox" checked={aceite} onChange={e => setAceite(e.target.checked)} />
            <span>Li e concordo em guardar os meus dados de saúde neste servidor, para as finalidades acima.</span>
          </label>
        </section>
        {(falta || s.erro) && <p className="porta-erro" role="alert">{falta || s.erro}</p>}
        <button type="submit" className="bt bt-forte porta-bt" disabled={s.indo}>{s.indo ? 'Criando…' : 'Criar a minha conta'}</button>
      </form>
      <div className="porta-pe"><button type="button" className="bt-txt" onClick={() => rodar(sair)}>Sair e entrar com outro e-mail</button>
        <button type="button" className="bt-txt" onClick={() => rodar(desistir)}>Não concordo: apagar esta conta</button></div>
    </Porta>
  )
}
