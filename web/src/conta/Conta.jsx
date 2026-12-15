// CONTA: quem sou, como entro, e os direitos sobre os dados (baixar e apagar). SEGURANÇA: onde estou dentro e o que
// aconteceu na conta. `Aparelhos` aparece na aba do iPhone.
import React, { useEffect, useState } from 'react'
import { Painel } from '../interface/pecas.jsx'
import { Icone } from '../interface/icones.jsx'
import { TelaDeSistema } from '../interface/telas/Abas.jsx'
import { pegar, pegarArquivo, postar } from '../nucleo/ponte.js'
import { foiEmbora, lerAviso, mudarPessoa, noAplicativo, sair, useSessao } from '../nucleo/sessao.js'
import { useAcao } from './Entrar.jsx'
import { Copiar } from './Iphone.jsx'

const FORMATO = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
/** segundos desde 1970 → '15/12/2026, 14:30' no fuso de quem olha */
export const quando = s => (s ? new Date(s * 1000).toLocaleString('pt-BR', FORMATO) : 'nunca')
const NOMES = { google: 'Google', apple: 'Apple' }

async function baixarTudo() {
  const arquivo = await pegarArquivo('/api/conta/exportar')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(arquivo)
  a.download = `zay-health-${new Date().toISOString().slice(0, 10)}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

export function Linha({ titulo, sub, children }) {
  return <li><div><b>{titulo}</b><small>{sub}</small></div>{children}</li>
}

/** Apagar pede o e-mail digitado: o mesmo cuidado para a própria conta e, em Administração, para a de outra pessoa. */
export function Apagar({ email, s, texto, confirmar }) {
  const [digitado, setDigitado] = useState('')
  const enviar = e => { e.preventDefault(); confirmar(digitado) }
  return (
    <form className="ct-apagar" onSubmit={enviar}>
      <p className="sis-texto">{texto} <b>Não dá para desfazer.</b> As cópias de segurança vencem depois, no prazo de quem administra o servidor.</p>
      <label><span>Digite <b>{email}</b> para confirmar</span>
        <input type="email" autoComplete="off" value={digitado} onChange={e => setDigitado(e.target.value)} />
      </label>
      <button type="submit" className="bt ct-perigo" disabled={s.indo || digitado.trim().toLowerCase() !== email}>Apagar para sempre</button>
    </form>
  )
}

/** Trocar o e-mail de entrada. `aoTrocar` relê a conta, que mostra o endereço em outros lugares. */
function Email({ recente, aoTrocar, fechar }) {
  const [novo, setNovo] = useState('')
  const [pedido, setPedido] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [s, rodar] = useAcao()
  const pedir = e => {
    e.preventDefault()
    rodar(async () => { await postar('/api/conta/email', { email: novo }); setCodigo(''); setPedido(true) })
  }
  const confirmar = e => {
    e.preventDefault()
    rodar(async () => {
      const r = await postar('/api/conta/email/confirmar', { codigo })
      mudarPessoa({ email: r.email })
      await aoTrocar()
      fechar(true)
    })
  }
  return (
    <div className="ct-abrir">
      {!recente && <p className="sis-texto">Para trocar, saia e entre de novo: é a prova de que é você, e não alguém no seu aparelho.</p>}
      {recente && !pedido && (
        <form className="porta-form ct-form" onSubmit={pedir}>
          <label>E-mail novo
            <input type="email" required autoFocus autoComplete="email" value={novo} onChange={e => setNovo(e.target.value)} />
          </label>
          <div className="acoes-linha"><button type="submit" className="bt" disabled={s.indo || !novo.trim()}>{s.indo ? 'Enviando…' : 'Enviar um código para ele'}</button></div>
        </form>
      )}
      {pedido && (
        <form className="porta-form ct-form" onSubmit={confirmar}>
          <label><span>Código de 6 números que chegou em <b>{novo.trim()}</b></span>
            <input className="num" autoFocus inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
          <div className="acoes-linha">
            <button type="submit" className="bt bt-forte" disabled={s.indo || codigo.length < 6}>{s.indo ? 'Conferindo…' : 'Trocar o e-mail'}</button>
            <button type="button" className="bt" onClick={() => fechar(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {s.erro && <p className="rc-erro" role="alert">{s.erro}</p>}
    </div>
  )
}

/** A conta lida do servidor e as ações sobre ela, para as três abas que a mostram. */
export function useConta() {
  const [c, setC] = useState(null)
  const [s, rodar] = useAcao()
  const ler = async () => setC(await pegar('/api/conta'))
  useEffect(() => { rodar(ler) }, [])
  const agir = (rota, corpo) => rodar(async () => { await postar(rota, corpo); await ler() })
  return { c, s, rodar, ler, agir }
}

const Erro = ({ s }) => (s.erro ? <p className="rc-erro" role="alert">{s.erro}</p> : null)

export function Aparelhos({ i, conta, vinculando, vincular }) {
  const { c, s, agir } = conta
  return (
    <Painel i={i} titulo="Aparelhos que enviam" sub="cada um tem a sua chave, e ela só envia">
      <Erro s={s} />
      {!c && !s.erro && <p className="fraco">Lendo…</p>}
      {c && (c.aparelhos.length ? (
        <ul className="ct-lista">
          {c.aparelhos.map(a => (
            <Linha key={a.id} titulo={a.nome} sub={`vinculado em ${quando(a.criado_em)} · último envio: ${quando(a.usado_em)}`}>
              <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/aparelhos/revogar', { id: a.id })}>Desvincular</button>
            </Linha>
          ))}
        </ul>
      ) : <p className="sis-texto">Nenhum iPhone vinculado ainda.</p>)}
      {c && !vinculando && <div className="acoes-linha ct-mais"><button type="button" className="bt" onClick={vincular}>Vincular outro iPhone</button></div>}
    </Painel>
  )
}

/** A chave que liga o bot do Discord à água desta conta. */
function Hub({ i, c, s, rodar, ler }) {
  const [chave, setChave] = useState('')
  const mudar = corpo => rodar(async () => { setChave((await postar('/api/conta/hub', corpo)).chave || ''); await ler() })
  return (
    <Painel i={i} titulo="Zay Hub (Discord)" sub="avisa a hora de beber água e anota o copo pelo celular">
      {chave ? (
        <>
          <p className="sis-texto">Cole esta chave no site central, em Hub. Ela aparece só agora.</p>
          <div className="rc-linha"><code>{chave}</code><Copiar texto={chave} nome="a chave" /></div>
        </>
      ) : <p className="sis-texto">{c.hub ? `Ligado desde ${quando(c.hub.criada_em)} · ${c.hub.usada_em ? `último uso: ${quando(c.hub.usada_em)}` : 'ainda não usado'}` : 'Desligado.'}</p>}
      <div className="acoes-linha">
        <button type="button" className="bt" disabled={s.indo || !c.recente} onClick={() => mudar({})}>{c.hub ? 'Criar outra chave' : 'Criar a chave'}</button>
        {c.hub && <button type="button" className="bt ct-perigo" disabled={s.indo} onClick={() => mudar({ vale: false })}>Desligar</button>}
      </div>
      <p className="fraco sis-nota">Com ela o Hub lê, anota e desfaz só a sua água: os copos, a meta e quanto falta. Essas mensagens passam pelo Discord. Peso, sono, treinos e o resto não saem daqui.
        {c.recente ? '' : ' Para criar a chave, saia e entre de novo.'}</p>
    </Painel>
  )
}

export default function TelaConta() {
  const { logins } = useSessao()
  const { c, s, rodar, ler } = useConta()
  const [aviso] = useState(lerAviso)
  const [aberto, setAberto] = useState('')              // 'email' | 'apagar'
  const [trocado, setTrocado] = useState(false)
  if (!c) return <TelaDeSistema aba="conta">{s.erro ? <Erro s={s} /> : <p className="fraco">Lendo a sua conta…</p>}</TelaDeSistema>
  const ligados = c.logins.map(l => l.provedor)
  const ligaveis = noAplicativo() ? [] : ['google', 'apple'].filter(p => logins[p] && !ligados.includes(p))
  const abrir = qual => { setTrocado(false); setAberto(aberto === qual ? '' : qual) }
  return (
    <TelaDeSistema aba="conta">
      {aviso && <p className="porta-aviso" role="status">{aviso}</p>}
      <Erro s={s} />
      <section className="painel fu-bloco ct-quem" style={{ '--i': 0 }} aria-label="Quem está aqui">
        <div className="pf-quem">
          <span className="pf-sigilo" aria-hidden="true">{[...c.pessoa.nome.trim()][0].toUpperCase()}</span>
          <div><h3 className="pf-nome">{c.pessoa.nome}</h3><p className="fraco">{c.pessoa.email}</p></div>
        </div>
        <div className="acoes-linha"><a className="bt" href="#/perfil">Abrir o Perfil</a><button type="button" className="bt" onClick={() => rodar(sair)}>Sair</button></div>
      </section>
      <div className="duas">
        <Painel i={1} titulo="Como você entra" sub="qualquer uma destas formas abre a mesma conta">
          <ul className="ct-lista">
            {logins.email && (
              <Linha titulo="Código por e-mail" sub={c.pessoa.email}>
                <button type="button" className="bt" aria-expanded={aberto === 'email'} onClick={() => abrir('email')}>{aberto === 'email' ? 'Fechar' : 'Trocar'}</button>
              </Linha>
            )}
            {c.logins.map(l => <Linha key={l.provedor} titulo={NOMES[l.provedor]} sub={l.email || 'ligada'} />)}
            {ligaveis.map(p => (
              <Linha key={p} titulo={NOMES[p]} sub="ainda não ligada">
                {c.recente ? <a className="bt" href={`/entrar/${p}?vincular=1`}>Ligar</a> : <span className="fraco">saia e entre de novo para ligar</span>}
              </Linha>
            ))}
          </ul>
          {trocado && <p className="rc-ok ct-feito" role="status"><Icone nome="ok" tamanho={16} /> E-mail trocado. Na próxima vez, entre com o novo.</p>}
          {aberto === 'email' && <Email recente={c.recente} aoTrocar={ler} fechar={ok => { setAberto(''); setTrocado(ok) }} />}
        </Painel>
        <Painel i={2} titulo="Os seus dados" sub="são seus: leve ou apague quando quiser">
          <ul className="ct-lista">
            <Linha titulo="Baixar tudo" sub="um .zip com as medidas, o diário e os envios originais">
              <button type="button" className="bt" disabled={!c.recente || s.indo} onClick={() => rodar(baixarTudo)}>Baixar</button>
            </Linha>
            <Linha titulo="Apagar a conta" sub="as medidas, o diário e a chave que abre tudo">
              <button type="button" className="bt ct-perigo" disabled={!c.recente || s.indo} aria-expanded={aberto === 'apagar'} onClick={() => abrir('apagar')}>{aberto === 'apagar' ? 'Fechar' : 'Apagar'}</button>
            </Linha>
          </ul>
          {!c.recente && <p className="fraco sis-nota">Para baixar ou apagar, saia e entre de novo: é a prova de que é você, e não alguém no seu aparelho.</p>}
          {aberto === 'apagar' && <Apagar email={c.pessoa.email} s={s} texto="Isto apaga a conta, as medidas, o diário e a chave que abre tudo."
            confirmar={email => rodar(async () => {
              await postar('/api/conta/apagar', { email })
              foiEmbora('A sua conta e os seus dados foram apagados.')
            })} />}
        </Painel>
      </div>
      <Hub i={3} c={c} s={s} rodar={rodar} ler={ler} />
    </TelaDeSistema>
  )
}

export function TelaSeguranca() {
  const { c, s, agir } = useConta()
  return (
    <TelaDeSistema aba="seguranca">
      <Erro s={s} />
      {!c && !s.erro && <p className="fraco">Lendo a sua conta…</p>}
      {c && (
        <div className="duas">
          <Painel i={0} titulo="Onde você está dentro" sub="uma sessão parada por 30 dias cai sozinha"
            acao={c.sessoes.length > 1 && <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/sessoes/encerrar', { todas: true })}>Encerrar as outras</button>}>
            <ul className="ct-lista">
              {c.sessoes.map(x => (
                <Linha key={x.id} titulo={x.onde} sub={x.esta ? 'esta aqui' : `último uso: ${quando(x.usada_em)}`}>
                  {!x.esta && <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/sessoes/encerrar', { id: x.id })}>Encerrar</button>}
                </Linha>
              ))}
            </ul>
          </Painel>
          <Painel i={1} titulo="O que aconteceu na conta" sub="não reconhece algo? encerre as outras sessões">
            <ul className="ct-lista ct-acessos">
              {c.acessos.slice(0, 12).map((a, k) => <Linha key={k} titulo={a.detalhe ? `${a.evento} · ${a.detalhe}` : a.evento} sub={quando(a.quando)} />)}
            </ul>
          </Painel>
        </div>
      )}
    </TelaDeSistema>
  )
}
