// A CONVERSA: o que a pessoa escreveu, o que o app respondeu e o recado de cada agente, assinado. O rascunho de um agente
// montado pela IA aparece dentro da fala, com os campos à vista: nada existe antes de salvar.
// Texto da IA, do agente e da pessoa é dado: entra como texto puro.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAX_INSTRUCAO, agenteDoRascunho, conferir } from '../../../nucleo/agentes.js'
import { lerRascunho } from '../../../nucleo/rascunho.js'
import { B, Vazio, cx } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { acoes, estado as lerLoja } from '../../loja.js'
import { telaDeToque } from '../../toque.js'
import { enviar, escrever, useEnvio } from './envio.js'
import { abrirFormulario, salvar } from './gravacoes.js'
import { FRASES, cheio, destinosDe, falhouNaIA, paraEditar, podeEscrever, quandoFoi, resumoDe, textoDaVez, travaDaConversa } from './leituras.js'

/* ------------------------------------------------ uma fala */
/** De quem é a fala, para quem ouve: na tela, a cor e o lado já dizem. O recado de um agente traz o nome dele. */
const De = ({ quem }) => <span className="so-leitor">{quem}: </span>
const Minha = ({ children }) => <li className="z-fala eu"><De quem="Você" /><p>{children}</p></li>
/** Leva à pergunta de que a fala trata. Recado de hoje abre o dia de hoje, mesmo que a pessoa esteja vendo outro. */
function irPara(rota, m) {
  const e = lerLoja()
  const deHoje = m.fim && new Date(m.fim).toDateString() === new Date().toDateString()
  if (deHoje && e.hoje) acoes.irHoje(rota)
  else acoes.ir(rota)
}
function Destinos({ m, est }) {
  const agente = m.agente && est.agentes.find(a => a.id === m.agente)
  const consultas = m.consultas || (agente ? agente.consultas.map(c => c.id) : null)
  const lugares = destinosDe(m.telas, consultas, est.catalogo)
  if (!lugares.length && !falhouNaIA(m)) return null
  return (
    <div className="z-fala-a">
      {lugares.map(d => <B key={d.rota} tom="texto" depois="dir" aria-label={`Abrir: ${d.nome}`} onClick={() => irPara(d.rota, m)}>{d.nome}</B>)}
      {falhouNaIA(m) && <B tom="texto" depois="dir" onClick={() => acoes.ir('ia')}>Abrir Ajustes, IA</B>}
    </div>
  )
}
function Recado({ m, est, nova, agora }) {
  return (
    <li className={cx('z-fala agente', nova && 'nova', m.situacao === 'falhou' && 'falhou')}>
      <header>
        <Icone n={m.icone} t={16} />
        <b>{m.nome}</b>
        {nova && <em className="z-novo">novo</em>}
        <small>{quandoFoi(m.fim, agora)}</small>
      </header>
      {m.titulo && m.titulo !== m.nome && <h3>{m.titulo}</h3>}
      <p>{textoDaVez(m)}</p>
      <Destinos m={m} est={est} />
    </li>
  )
}
function Resposta({ m, est, verAgente }) {
  return (
    <li className="z-fala sistema">
      <De quem="Resposta" /><p>{m.texto}</p>
      <Destinos m={m} est={est} />
      {m.rascunho && <Rascunho m={m} est={est} verAgente={verAgente} />}
    </li>
  )
}

/* ------------------------------------------------ o rascunho que a IA montou */
const LINHAS = [['nome', 'Nome'], ['instrucao', 'Pedido'], ['consultas', 'Olha'], ['quando', 'Quando'], ['condicao', 'Só se'], ['avisar', 'Avisa']]
function Rascunho({ m, est, verAgente }) {
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  const cartao = useRef(null)
  const pronto = agenteDoRascunho(m, est.agentes, est.rascunhosSalvos)
  const chave = `agente:fala:${m.id}`
  if (pronto) return <div className="z-fala-a"><B tom="texto" depois="dir" onClick={() => verAgente(pronto)}>Ver o agente</B></div>
  const r = lerRascunho(chave) || paraEditar(m.rascunho)              // o que a pessoa já corrigiu no formulário vale mais que o da IA
  const falta = Object.keys(conferir(r, est.catalogo, { textoLivre: est.textoLivre })).length > 0
  const resumo = resumoDe(r, est.catalogo)
  const limite = cheio(est)
  const mudar = () => abrirFormulario(paraEditar(m.rascunho), chave, { daIA: true, mensagem: m.id })
  const guardar = async () => {
    setIndo(true)
    setErro('')
    const x = await salvar(r, { chave, mensagem: m.id })
    setIndo(false)
    if (x.largou) return
    if (!x.salvo) { if (cartao.current) setErro(x.erro); else acoes.avisar(x.erro, { erro: true }) }
    else if (cartao.current) verAgente(x.salvo.id)                    // quem já saiu daqui continua onde está
  }
  return (
    <div className="z-rasc" ref={cartao}>
      <dl>{LINHAS.map(([k, nome]) => <React.Fragment key={k}><dt>{nome}</dt><dd>{resumo[k]}</dd></React.Fragment>)}</dl>
      {(m.avisos || []).length > 0 && <ul className="z-rasc-av">{m.avisos.map(a => <li key={a}>{a[0].toUpperCase() + a.slice(1)}.</li>)}</ul>}
      {erro && <p className="z-erro" role="alert">{erro}</p>}
      <footer>
        {falta
          ? <B tom="cheio" onClick={mudar}>Completar</B>
          : <><B tom="cheio" disabled={indo || limite} onClick={guardar}>{indo ? 'Salvando…' : 'Salvar'}</B><B disabled={indo} onClick={mudar}>Mudar</B></>}
      </footer>
      <p className="z-fraco">{limite ? 'Você chegou ao limite de agentes: apague um para salvar este.' : 'Nada existe antes de salvar. Ele nasce pausado: teste e depois ligue.'}</p>
    </div>
  )
}

/* ------------------------------------------------ escrever */
const ALTURA_MAXIMA = 148                                             // umas seis linhas; daí em diante o campo rola
function Escrever({ trava, aberta }) {
  const { texto, indo } = useEnvio()
  const ref = useRef(null)
  useLayoutEffect(() => {
    const c = ref.current
    c.style.height = 'auto'
    c.style.height = `${Math.min(ALTURA_MAXIMA, c.scrollHeight)}px`
  }, [texto])
  // no computador já se pode escrever; no telefone o teclado só sobe quando a pessoa toca no campo
  useLayoutEffect(() => { if (!trava && !telaDeToque()) ref.current.focus({ preventScroll: true }) }, [])
  const mandar = ev => { ev.preventDefault(); if (!trava) enviar() }
  const tecla = ev => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing && ev.keyCode !== 229) mandar(ev)   // 229: o acento aberto, no Safari
    if (ev.key === 'Escape' && !texto) ev.currentTarget.blur()          // sem nada escrito, um Esc só já fecha a janela
  }
  return (
    <form className="z-escrever" onSubmit={mandar}>
      <div className="z-escrever-l">
        <textarea ref={ref} className="z-texto" rows={1} aria-label="Mensagem" aria-describedby="z-conv-nota" enterKeyHint="send" maxLength={MAX_INSTRUCAO} disabled={!!trava}
          placeholder={trava ? trava.campo : 'Pergunte ou peça um agente'} value={texto} onChange={ev => escrever(ev.target.value)} onKeyDown={tecla} />
        <B tipo="submit" tom="cheio" icone="enviar" aria-label="Enviar" disabled={!!trava || indo || !texto.trim()} />
      </div>
      <p className="z-nota" id="z-conv-nota">{aberta ? FRASES.conversa : FRASES.conversaFechada}</p>
    </form>
  )
}

/* ------------------------------------------------ a lista */
/** Fica no fim enquanto a pessoa estiver no fim. Quem subiu para reler não é puxado de volta, a não ser que mande algo. */
function useFimDaLista(ref, quantas, indo) {
  const noFim = useRef(true)
  const descer = () => { const l = ref.current; if (l) l.scrollTop = l.scrollHeight }
  useLayoutEffect(() => { if (indo) noFim.current = true; if (noFim.current) descer() }, [quantas, indo])
  useEffect(() => {
    const l = ref.current
    if (!l || typeof ResizeObserver === 'undefined') return undefined
    // o teclado subiu, a janela mudou de tamanho: a última fala continua à vista
    const ro = new ResizeObserver(() => { if (noFim.current) descer() })
    ro.observe(l)
    return () => ro.disconnect()
  }, [])
  return () => { const l = ref.current; noFim.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60 }
}
function Comeco({ trava, irParaAgentes }) {
  if (trava) {
    return (
      <Vazio titulo={trava.titulo} acao={<div className="z-acoes">
        {trava.irParaIA && <B tom="cheio" onClick={() => acoes.ir('ia')}>Abrir as opções de IA</B>}
        <B onClick={irParaAgentes}>Ver os agentes</B>
      </div>}>{trava.texto}</Vazio>
    )
  }
  return (
    <Vazio titulo="Pergunte sobre os seus números" acao={<B onClick={irParaAgentes}>Ver os agentes</B>}>
      Sono, treinos, água, recuperação, peso e movimento. Ou peça um agente: “me avise quando eu dormir pouco três noites seguidas”. A conversa só lê: não grava nem apaga nada.
      Os recados dos seus agentes também chegam aqui.
    </Vazio>
  )
}

/** O campo está travado mas há recados: o motivo vem depois deles, na própria lista, para não tomar o lugar de ninguém em tela pequena. */
const Travada = ({ trava }) => (
  <li className="z-aviso">
    <p><b>{trava.titulo}.</b> {trava.irParaIA ? 'Os recados continuam chegando; para perguntar, ligue a IA.' : trava.texto}</p>
    {trava.irParaIA && <B onClick={() => acoes.ir('ia')}>Abrir as opções de IA</B>}
  </li>
)

export default function Conversa({ est, novas, verAgente, irParaAgentes }) {
  const { fala, indo, erro } = useEnvio()
  const lista = useRef(null)
  const trava = travaDaConversa(est)
  const { conversa } = est
  const vazia = !conversa.length && !indo
  const aoRolar = useFimDaLista(lista, conversa.length, indo)
  const agora = new Date()
  return (
    <section className="z-conv-p" role="tabpanel" aria-label="Conversa">
      {/* quem rola e anuncia a fala nova é a caixa; a lista fica com o papel dela (o Safari o tira de lista sem marcador, daí o role) */}
      <div className="z-falas" ref={lista} onScroll={aoRolar} role="log" aria-label="Mensagens" tabIndex={vazia ? undefined : 0}>
        {vazia ? <Comeco trava={trava} irParaAgentes={irParaAgentes} /> : (
          <ol role="list">
            {conversa.map(m => (m.de === 'pessoa' ? <Minha key={m.id}>{m.texto}</Minha>
              : m.de === 'agente' ? <Recado key={m.id} m={m} est={est} agora={agora} nova={novas.has(m.id)} />
                : <Resposta key={m.id} m={m} est={est} verAgente={verAgente} />))}
            {fala && <Minha>{fala}</Minha>}
            {indo && <li className="z-fala sistema pensando"><De quem="Resposta" />Pensando</li>}
            {trava && <Travada trava={trava} />}
          </ol>
        )}
      </div>
      {erro && <p className="z-erro" role="alert">{erro}</p>}
      <Escrever trava={podeEscrever(est) ? null : trava} aberta={est.textoLivre !== false} />
    </section>
  )
}
