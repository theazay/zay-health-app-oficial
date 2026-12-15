// CONTA: quem sou, como entro, o que está ligado, e os direitos sobre os dados (baixar e apagar).
import React, { useEffect, useState } from 'react'
import { Painel } from '../interface/pecas.jsx'
import { pegar, pegarArquivo, postar } from '../nucleo/ponte.js'
import { foiEmbora, lerAviso, noAplicativo, sair, useSessao } from '../nucleo/sessao.js'
import { useAcao } from './Entrar.jsx'

const FORMATO = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }
/** segundos desde 1970 → '15/12/2026, 14:30' no fuso de quem olha */
const quando = s => (s ? new Date(s * 1000).toLocaleString('pt-BR', FORMATO) : 'nunca')
const NOMES = { google: 'Google', apple: 'Apple' }

async function baixarTudo() {
  const arquivo = await pegarArquivo('/api/conta/exportar')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(arquivo)
  a.download = `zay-health-${new Date().toISOString().slice(0, 10)}.zip`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function Linha({ titulo, sub, children }) {
  return <li><div><b>{titulo}</b><small>{sub}</small></div>{children}</li>
}

function Apagar({ email, s, rodar }) {
  const [digitado, setDigitado] = useState('')
  const enviar = e => {
    e.preventDefault()
    rodar(async () => {
      await postar('/api/conta/apagar', { email: digitado })
      foiEmbora('A sua conta e os seus dados foram apagados.')
    })
  }
  return (
    <form className="ct-apagar" onSubmit={enviar}>
      <p className="sis-texto">Isto apaga a conta, as medidas, o diário e a chave que abre tudo. <b>Não dá para desfazer.</b> As cópias de segurança vencem depois, no prazo de quem administra o servidor.</p>
      <label><span>Digite <b>{email}</b> para confirmar</span>
        <input type="email" autoComplete="off" value={digitado} onChange={e => setDigitado(e.target.value)} />
      </label>
      <button type="submit" className="bt ct-perigo" disabled={s.indo || digitado.trim().toLowerCase() !== email}>Apagar para sempre</button>
    </form>
  )
}

export default function TelaConta() {
  const { logins } = useSessao()
  const [c, setC] = useState(null)
  const [aviso] = useState(lerAviso)
  const [s, rodar] = useAcao()
  const [apagando, setApagando] = useState(false)
  const ler = async () => setC(await pegar('/api/conta'))
  useEffect(() => { rodar(ler) }, [])
  const agir = (rota, corpo) => rodar(async () => { await postar(rota, corpo); await ler() })
  const topo = (
    <header className="tela-topo">
      <p className="rotulo-sis">Sistema</p>
      <h2 className="tela-titulo">Conta</h2>
    </header>
  )
  const erro = s.erro && <p className="rc-erro" role="alert">{s.erro}</p>
  if (!c) return <div className="tela">{topo}{erro || <p className="fraco">Lendo a sua conta…</p>}</div>
  const ligados = c.logins.map(l => l.provedor)
  const ligaveis = noAplicativo() ? [] : ['google', 'apple'].filter(p => logins[p] && !ligados.includes(p))
  return (
    <div className="tela">
      {topo}
      {aviso && <p className="porta-aviso" role="status">{aviso}</p>}
      {erro}
      <div className="duas">
        <Painel i={0} titulo={c.pessoa.nome} sub={c.pessoa.email}
          acao={<button type="button" className="bt" onClick={() => rodar(sair)}>Sair</button>}>
          <ul className="ct-lista">
            {logins.email && <Linha titulo="Código por e-mail" sub={c.pessoa.email} />}
            {c.logins.map(l => <Linha key={l.provedor} titulo={NOMES[l.provedor]} sub={l.email || 'ligada'} />)}
            {ligaveis.map(p => (
              <Linha key={p} titulo={NOMES[p]} sub="ainda não ligada">
                {c.recente ? <a className="bt" href={`/entrar/${p}?vincular=1`}>Ligar</a> : <span className="fraco">saia e entre de novo para ligar</span>}
              </Linha>
            ))}
          </ul>
        </Painel>
        <Painel i={1} titulo="Aparelhos que enviam" sub="cada um tem a sua chave, e ela só envia">
          {c.aparelhos.length ? (
            <ul className="ct-lista">
              {c.aparelhos.map(a => (
                <Linha key={a.id} titulo={a.nome} sub={`vinculado em ${quando(a.criado_em)} · último envio: ${quando(a.usado_em)}`}>
                  <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/aparelhos/revogar', { id: a.id })}>Desvincular</button>
                </Linha>
              ))}
            </ul>
          ) : <p className="sis-texto">Nenhum iPhone vinculado ainda.</p>}
          <div className="acoes-linha"><a className="bt" href="#/receptor">Vincular um iPhone</a></div>
        </Painel>
      </div>
      <div className="duas">
        <Painel i={2} titulo="Onde você está dentro" sub="uma sessão parada por 30 dias cai sozinha"
          acao={c.sessoes.length > 1 && <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/sessoes/encerrar', { todas: true })}>Encerrar as outras</button>}>
          <ul className="ct-lista">
            {c.sessoes.map(x => (
              <Linha key={x.id} titulo={x.onde} sub={x.esta ? 'esta aqui' : `último uso: ${quando(x.usada_em)}`}>
                {!x.esta && <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/sessoes/encerrar', { id: x.id })}>Encerrar</button>}
              </Linha>
            ))}
          </ul>
        </Painel>
        <Painel i={3} titulo="O que aconteceu na conta" sub="não reconhece algo? encerre as outras sessões">
          <ul className="ct-lista ct-acessos">
            {c.acessos.slice(0, 12).map((a, k) => <Linha key={k} titulo={a.detalhe ? `${a.evento} · ${a.detalhe}` : a.evento} sub={quando(a.quando)} />)}
          </ul>
        </Painel>
      </div>
      <Painel i={4} titulo="Os seus dados" sub="são seus: leve ou apague quando quiser">
        {!c.recente && <p className="sis-texto">Para baixar ou apagar, saia e entre de novo: é a prova de que é você, e não alguém no seu aparelho.</p>}
        <div className="acoes-linha">
          <button type="button" className="bt" disabled={!c.recente || s.indo} onClick={() => rodar(baixarTudo)}>Baixar tudo</button>
          <button type="button" className="bt ct-perigo" disabled={!c.recente || s.indo} aria-expanded={apagando} onClick={() => setApagando(!apagando)}>Apagar a conta</button>
        </div>
        {apagando && <Apagar email={c.pessoa.email} s={s} rodar={rodar} />}
      </Painel>
    </div>
  )
}
