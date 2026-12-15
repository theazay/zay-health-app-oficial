// ADMINISTRAÇÃO: só para quem cuida do servidor (o servidor confere; esconder o botão não é a proteção).
// Convites, contas, backup e estado. Nenhum dado de saúde passa por aqui.
import React, { useEffect, useRef, useState } from 'react'
import { Painel } from '../interface/pecas.jsx'
import { Icone } from '../interface/icones.jsx'
import { numero } from '../nucleo/consultas.js'
import { pegar, postar } from '../nucleo/ponte.js'
import { Apagar, Linha, quando } from './Conta.jsx'
import { Copiar } from './Iphone.jsx'
import { TelaDeSistema } from '../interface/telas/Abas.jsx'
import { useAcao } from './Entrar.jsx'

const ATRASADO = 30 * 3600                               // o backup sai todo dia às 04:15
const tamanho = mb => (mb >= 1024 ? `${numero(mb / 1024, 1)} GB` : `${numero(mb)} MB`)

function Servidor({ i, d }) {
  const v = d.servidor
  return (
    <Painel i={i} titulo="Servidor" sub={d.endereco.replace('https://', '')}>
      <dl className="sis-tabela">
        <div><dt>Versão</dt><dd className="num">{v.versao}</dd></div>
        <div><dt>No ar desde</dt><dd className="num">{quando(v.desde)}</dd></div>
        <div><dt>Contas</dt><dd className="num">{numero(d.pessoas.length)}</dd></div>
        <div><dt>Dados de todos</dt><dd className="num">{tamanho(v.dadosMb)}</dd></div>
        <div><dt>Livre no disco</dt><dd className="num">{numero(v.livreGb, 1)} <small className="fraco">de {numero(v.totalGb)} GB</small></dd></div>
        <div><dt>Envios na fila</dt><dd className="num">{numero(v.naFila)}</dd></div>
      </dl>
    </Painel>
  )
}

function Backup({ i, d, s, agir }) {
  const bom = d.backups.find(b => b.inteiro)
  const andando = d.backup.andando
  const velho = !bom || Date.now() / 1000 - bom.quando > ATRASADO
  return (
    <Painel i={i} titulo="Backup" sub="sai sozinho todo dia às 04:15; ficam os 3 últimos">
      <div className="sis-estado">
        <span className={`sis-luz ${andando || !velho ? 'ok' : ''}`} />
        <div>
          <p className="sis-grande">{andando ? 'Copiando…' : !bom ? 'Ainda não há backup' : velho ? 'O último backup está velho' : 'Em dia'}</p>
          <p className="fraco">{bom ? <>último: <b className="num">{quando(bom.quando)}</b> · <span className="num">{tamanho(bom.mb)}</span></> : 'Faça o primeiro agora.'}</p>
        </div>
      </div>
      {d.backup.erro && <p className="rc-erro" role="alert">{d.backup.erro}</p>}
      <div className="acoes-linha"><button type="button" className="bt" disabled={andando || s.indo} onClick={() => agir('/api/admin/backup')}>{andando ? 'Copiando…' : 'Fazer um agora'}</button></div>
      <p className="fraco sis-nota">Vai cifrado e sem a chave-mestra. Fica dentro do próprio servidor, então não substitui a cópia do Proxmox.</p>
    </Painel>
  )
}

function Convites({ i, d, s, agir }) {
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [saiu, setSaiu] = useState(null)                  // { para, email: 'enviado' | 'falhou' | 'desligado' }
  const campoLink = useRef(null)
  const enviar = async e => {
    e.preventDefault()
    setSaiu(null)
    const r = await agir('/api/admin/convidar', { email, tailscale: link })
    if (r) { setSaiu({ para: email.trim(), email: r.email }); setEmail(''); setLink('') }
  }
  const deNovo = c => { setSaiu(null); setEmail(c.email); campoLink.current.focus() }
  return (
    <Painel i={i} titulo="Convidar" sub={d.aberto ? 'o cadastro está aberto: qualquer e-mail pode criar conta' : 'só quem está aqui consegue criar conta'}>
      <form className="porta-form ct-form" onSubmit={enviar}>
        <label>E-mail da pessoa
          <input type="email" required autoComplete="off" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>Link de acesso da Tailscale
          <input ref={campoLink} type="url" autoComplete="off" spellCheck="false" value={link} onChange={e => setLink(e.target.value)} placeholder="https://login.tailscale.com/..." />
          <small className="fraco">Na Tailscale, em Machines, abra o menu desta máquina, escolha Share e copie o link. Sem ele a pessoa não alcança o servidor.</small>
        </label>
        <div className="acoes-linha"><button type="submit" className="bt bt-forte" disabled={s.indo || !email.trim()}>{s.indo ? 'Enviando…' : 'Convidar'}</button></div>
      </form>
      {saiu && (saiu.email === 'enviado'
        ? <p className="rc-ok ct-saiu" role="status"><Icone nome="ok" tamanho={16} /> E-mail enviado para {saiu.para}</p>
        : <p className="rc-erro" role="alert">{saiu.para} já pode entrar, mas o e-mail não saiu{saiu.email === 'desligado' ? ': o envio não está configurado neste servidor' : ''}. Mande o endereço você: {d.endereco}</p>)}
      {d.convites.length > 0 && (
        <ul className="ct-lista">
          {d.convites.map(c => (
            <Linha key={c.email} titulo={c.email} sub="ainda não entrou">
              <span className="ct-botoes">
                <button type="button" className="bt" disabled={s.indo} onClick={() => deNovo(c)}>Mandar de novo</button>
                <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/admin/convidar', { email: c.email, vale: false })}>Cancelar</button>
              </span>
            </Linha>
          ))}
        </ul>
      )}
      <p className="fraco sis-nota">A pessoa recebe os passos para entrar na rede, o endereço, o aplicativo para baixar e com qual e-mail entrar. O link da Tailscale vai no e-mail e não fica guardado aqui.</p>
    </Painel>
  )
}

function Pessoas({ i, d, s, agir, recente }) {
  const [apagando, setApagando] = useState('')
  const estado = p => (p.dono ? 'administra o servidor' : p.bloqueada ? 'acesso suspenso' : p.estado === 'nova' ? 'ainda não terminou o cadastro' : `desde ${quando(p.criada_em)}`)
  const alvo = d.pessoas.find(p => p.email === apagando && p.bloqueada)
  return (
    <Painel i={i} titulo="Pessoas" sub="quem tem conta neste servidor">
      <ul className="ct-lista">
        {d.pessoas.map(p => (
          <Linha key={p.email} titulo={p.nome || p.email} sub={p.nome ? `${p.email} · ${estado(p)}` : estado(p)}>
            {!p.dono && (
              <span className="ct-botoes">
                <button type="button" className="bt" disabled={s.indo} onClick={() => agir('/api/admin/suspender', { email: p.email, sim: !p.bloqueada })}>{p.bloqueada ? 'Devolver o acesso' : 'Suspender'}</button>
                {p.bloqueada && <button type="button" className="bt ct-perigo" disabled={s.indo || !recente} aria-expanded={apagando === p.email}
                  onClick={() => setApagando(apagando === p.email ? '' : p.email)}>Apagar</button>}
              </span>
            )}
          </Linha>
        ))}
      </ul>
      {alvo && <Apagar key={alvo.email} email={alvo.email} s={s} texto="Isto apaga a conta desta pessoa, as medidas, o diário e a chave que abre tudo."
        confirmar={confirma => agir('/api/admin/apagar', { email: alvo.email, confirma })} />}
      <p className="fraco sis-nota">Suspender tira a pessoa na hora e guarda os dados dela. Só depois disso aparece o Apagar, que não tem volta
        {recente ? '.' : ' e pede que você saia e entre de novo.'} Daqui você não vê a saúde de ninguém.</p>
    </Painel>
  )
}

function Central({ i, d, s, rodar, ler, recente }) {
  const [chave, setChave] = useState('')
  const mudar = corpo => rodar(async () => { setChave((await postar('/api/admin/central', corpo)).chave || ''); await ler() })
  const c = d.central
  return (
    <Painel i={i} titulo="Site central" sub="um lugar só para administrar todos os seus apps Zay">
      {chave ? (
        <>
          <p className="sis-texto">Cole esta chave no site central. Ela aparece só agora.</p>
          <div className="rc-linha"><code>{chave}</code><Copiar texto={chave} nome="a chave" /></div>
        </>
      ) : <p className="sis-texto">{c ? `Vinculado desde ${quando(c.criada_em)}${c.usada_em ? ` · último uso ${quando(c.usada_em)}` : ' · ainda não usado'}` : 'Nenhum site central vinculado.'}</p>}
      <div className="acoes-linha">
        <button type="button" className="bt" disabled={s.indo || !recente} onClick={() => mudar({})}>{c ? 'Criar outra chave' : 'Criar a chave'}</button>
        {c && <button type="button" className="bt ct-perigo" disabled={s.indo || !recente} onClick={() => mudar({ vale: false })}>Desvincular</button>}
      </div>
      <p className="fraco sis-nota">Com ela o site central vê estas mesmas informações, convida, suspende e pede backup. Não abre a saúde de ninguém nem apaga contas.
        {recente ? '' : ' Para mexer aqui, saia e entre de novo.'}</p>
    </Painel>
  )
}

export default function TelaAdministracao() {
  const [d, setD] = useState(null)
  const [recente, setRecente] = useState(false)
  const [s, rodar] = useAcao()
  const ler = async () => setD(await pegar('/api/admin'))
  useEffect(() => { rodar(async () => { await ler(); setRecente((await pegar('/api/conta')).recente) }) }, [])
  const andando = !!d && d.backup.andando
  useEffect(() => {
    if (!andando) return undefined
    const t = setInterval(() => ler().catch(() => {}), 2000)
    return () => clearInterval(t)
  }, [andando])
  const agir = (rota, corpo) => rodar(async () => { const r = await postar(rota, corpo); await ler(); return r })
  return (
    <TelaDeSistema aba="administracao">
      {s.erro && <p className="rc-erro" role="alert">{s.erro}</p>}
      {!d && !s.erro && <p className="fraco">Lendo o servidor…</p>}
      {d && (
        <>
          <div className="duas">
            <Servidor i={0} d={d} />
            <Backup i={1} d={d} s={s} agir={agir} />
          </div>
          <div className="duas">
            <Pessoas i={2} d={d} s={s} agir={agir} recente={recente} />
            <Convites i={3} d={d} s={s} agir={agir} />
          </div>
          <Central i={4} d={d} s={s} rodar={rodar} ler={ler} recente={recente} />
        </>
      )}
    </TelaDeSistema>
  )
}
