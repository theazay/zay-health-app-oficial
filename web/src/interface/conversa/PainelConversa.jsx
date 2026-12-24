// O PAINEL DE CONVERSA: duas abas, Conversa e Agentes, aberto por um ícone no topo (a barra de baixo do celular não muda).
// - Conversa: o que a pessoa escreve, o que o sistema responde e o recado de cada agente, assinado. O cartão de rascunho
//   (criar e editar) mora aqui dentro: cada campo se corrige com um toque e nada existe antes do Salvar.
// - Agentes: só controle. Os dela, os modelos prontos e "Criar o meu"; tocar num agente abre os detalhes.
// Este arquivo só DESENHA: recebe `estado` e `acoes` de quem o monta (a loja em nucleo/agentes-loja.js, ou a prévia com dados inventados).
// O que a pessoa escreve aqui vai à IA que ela escolheu, e a tela diz isso ao lado de cada campo de escrever. Com `estado.textoLivre`
// falso (instalação com a chave fechada), a conversa só mostra os recados, e o pedido de um agente é o do modelo pronto ou o aviso da condição. Quem garante é o servidor (agentes_app.porta); aqui é só para a tela dizer a verdade.
// Texto da IA e do agente é DADO: entra como texto puro (o React escapa), nunca como HTML. Sem opção de Discord no Health.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icone } from '../icones.jsx'
import { Segmentos } from '../pecas.jsx'
import {
  MAX_CONSULTAS, MAX_INSTRUCAO, ORDEM_DA_SEMANA, SEMANA, SITUACOES, alternarConsulta, camposComErro, conferir, diaEmTexto, escolherCondicao,
  proximaVez, quandoEmTexto, rascunhoDe, rascunhoVazio, resumoDoRascunho, tokensEmTexto, agenteDoRascunho } from '../../nucleo/agentes.js'
import './conversa.css'

const TIPOS = [{ id: 'manual', rotulo: 'Só quando eu pedir' }, { id: 'diario', rotulo: 'Todo dia' }, { id: 'semanal', rotulo: 'Na semana' }, { id: 'mensal', rotulo: 'No mês' }]
const AVISAR = [{ id: 'sempre', rotulo: 'Sempre' }, { id: 'so_se_importante', rotulo: 'Só se for importante' }]
const prontaDe = ia => !!(ia && ia.ligada && ia.configurada)
const SEM_TEXTO = 'Aqui, o que você escreve não vai para a IA.'
const PARA_ONDE = 'O que você escreve aqui vai para a IA que você escolheu.'
const proximaDe = (a, agora) => (!a.ativo ? null : a.proxima ? new Date(a.proxima) : proximaVez(a.quando, agora))

/** O botão do topo, com o contador de recados não lidos. */
export function BotaoConversa({ naoLidos = 0, aberto, aoAbrir }) {
  return (
    <button type="button" className={`bt-ic cv-botao ${aberto ? 'on' : ''}`} aria-expanded={aberto} onClick={aoAbrir}
      aria-label={naoLidos > 0 ? `Conversa e agentes: ${naoLidos} ${naoLidos === 1 ? 'recado novo' : 'recados novos'}` : 'Conversa e agentes'}>
      <Icone nome="conversa" />
      {naoLidos > 0 && <span className="cv-conta num" aria-hidden="true">{naoLidos > 9 ? '9+' : naoLidos}</span>}
    </button>
  )
}

function Chave({ ligada, rotulo, aoMudar }) {
  return (
    <button type="button" role="switch" aria-checked={ligada} aria-label={rotulo} className={`sis-chave ${ligada ? 'on' : ''}`}
      onClick={ev => { ev.stopPropagation(); aoMudar(!ligada) }}><i aria-hidden="true" /></button>
  )
}

/* ------------------------------------------------- o cartão de rascunho */

function Params({ regras, valores, aoMudar, erros, onde }) {
  const nomes = Object.keys(regras || {})
  if (!nomes.length) return null
  return (
    <div className="cv-params">
      {nomes.map(k => (
        <label key={k}>{regras[k].rotulo}
          <input type="number" inputMode="numeric" min={regras[k].min} max={regras[k].max} value={Number.isFinite(valores[k]) ? valores[k] : ''}
            aria-invalid={erros[`${onde}.${k}`] ? 'true' : undefined}
            onChange={ev => aoMudar({ ...valores, [k]: ev.target.value === '' ? null : Number(ev.target.value) })} />
          {erros[`${onde}.${k}`] && <small className="cv-erro">{erros[`${onde}.${k}`]}</small>}
        </label>
      ))}
    </div>
  )
}

/** O que abre quando a pessoa toca numa linha do cartão: só o campo daquela linha. */
function Campo({ campo, r, mudar, catalogo, e, textoLivre }) {
  const q = r.quando
  if (campo === 'instrucao' && !textoLivre) return (
    <div className="cv-campo">
      <p className="cv-dica">{SEM_TEXTO} {r.modelo
        ? 'Este agente usa o pedido do modelo pronto, escrito pelo app. Você muda o que ele consulta, quando trabalha e a condição.'
        : 'Sem modelo pronto, a IA recebe só o aviso da condição e os números das consultas.'}</p>
      {r.modelo && r.instrucao && <p className="cv-fixo">{r.instrucao}</p>}
    </div>
  )
  if (campo === 'nome') return (
    <div className="cv-campo">
      <input type="text" aria-label="Nome" maxLength={60} value={r.nome} autoFocus aria-invalid={e.nome ? 'true' : undefined} onChange={ev => mudar({ ...r, nome: ev.target.value })} placeholder="Ex.: Resumo da semana" />
      <div className="cv-icones" role="radiogroup" aria-label="Ícone">
        {catalogo.icones.map(ic => (
          <button key={ic} type="button" role="radio" aria-checked={r.icone === ic} aria-label={ic} className={r.icone === ic ? 'on' : ''} onClick={() => mudar({ ...r, icone: ic })}><Icone nome={ic} tamanho={18} /></button>
        ))}
      </div>
    </div>
  )
  if (campo === 'instrucao') return (
    <div className="cv-campo">
      <textarea aria-label="O pedido, com as suas palavras" rows={3} maxLength={MAX_INSTRUCAO} value={r.instrucao} autoFocus aria-invalid={e.instrucao ? 'true' : undefined}
        onChange={ev => mudar({ ...r, instrucao: ev.target.value })} placeholder="Ex.: diga quanto de água falta para a minha meta de hoje" />
      <small className="cv-contagem num">{r.instrucao.length}/{MAX_INSTRUCAO}</small>
      <p className="cv-dica">{PARA_ONDE} Do app, ela recebe só resumos em números.</p>
    </div>
  )
  if (campo === 'consultas') return (
    <div className="cv-campo">
      <p className="cv-dica">Só resumos em números, até {MAX_CONSULTAS}. Ele não vê o que você escreveu no diário nem as medidas completas.</p>
      <ul className="cv-consultas">
        {Object.entries(catalogo.consultas).map(([id, c]) => {
          const minha = r.consultas.find(x => x.id === id)
          return (
            <li key={id} className={minha ? 'on' : ''}>
              <label className="cv-marca">
                <input type="checkbox" checked={!!minha} disabled={!minha && r.consultas.length >= MAX_CONSULTAS} onChange={() => mudar(alternarConsulta(r, id, catalogo))} />
                <span><b>{c.nome}</b><small>{c.descricao}</small></span>
              </label>
              {minha && <Params regras={c.params} valores={minha.params} erros={e} onde={`consulta.${id}`}
                aoMudar={p => mudar({ ...r, consultas: r.consultas.map(x => (x.id === id ? { ...x, params: p } : x)) })} />}
            </li>
          )
        })}
      </ul>
    </div>
  )
  if (campo === 'quando') return (
    <div className="cv-campo">
      <Segmentos miudo rotulo="Quando ele trabalha" opcoes={TIPOS} valor={q.tipo} aoMudar={tipo => mudar({ ...r, quando: { ...q, tipo } })} />
      {q.tipo === 'semanal' && (
        <div className="cv-dias" role="group" aria-label="Dias da semana">
          {ORDEM_DA_SEMANA.map(d => (
            <button key={d} type="button" aria-pressed={q.dias.includes(d)} className={q.dias.includes(d) ? 'on' : ''}
              onClick={() => mudar({ ...r, quando: { ...q, dias: q.dias.includes(d) ? q.dias.filter(x => x !== d) : [...q.dias, d] } })}>{SEMANA[d]}</button>
          ))}
        </div>
      )}
      {q.tipo !== 'manual' && (
        <div className="cv-params">
          {q.tipo === 'mensal' && (
            <label>Dia do mês
              <input type="number" inputMode="numeric" min={1} max={31} value={Number.isFinite(q.dia) ? q.dia : ''} aria-invalid={e.dia ? 'true' : undefined}
                onChange={ev => mudar({ ...r, quando: { ...q, dia: ev.target.value === '' ? null : Number(ev.target.value) } })} />
              <small className={e.dia ? 'cv-erro' : ''}>{e.dia || 'mês curto usa o último dia'}</small>
            </label>
          )}
          <label>Hora
            <input type="time" value={q.hora} aria-invalid={e.hora ? 'true' : undefined} onChange={ev => mudar({ ...r, quando: { ...q, hora: ev.target.value } })} />
          </label>
        </div>
      )}
      {(e.dias || e.hora) && <small className="cv-erro">{e.dias || e.hora}</small>}
    </div>
  )
  if (campo === 'condicao') return (
    <div className="cv-campo">
      <p className="cv-dica">Uma conta do app, sem IA. Se não valer, a IA nem é chamada.</p>
      <select aria-label="Só trabalhar se" value={r.condicao ? r.condicao.id : ''} onChange={ev => mudar(escolherCondicao(r, ev.target.value, catalogo))}>
        <option value="">sempre (sem condição)</option>
        {Object.entries(catalogo.condicoes).map(([id, c]) => <option key={id} value={id}>{c.nome}</option>)}
      </select>
      {r.condicao && catalogo.condicoes[r.condicao.id] && (
        <>
          <p className="cv-dica">{catalogo.condicoes[r.condicao.id].descricao}</p>
          <Params regras={catalogo.condicoes[r.condicao.id].params} valores={r.condicao.params} erros={e} onde="condicao" aoMudar={p => mudar({ ...r, condicao: { ...r.condicao, params: p } })} />
        </>
      )}
    </div>
  )
  return (
    <div className="cv-campo">
      <Segmentos miudo rotulo="Quando avisar" opcoes={AVISAR} valor={r.avisar} aoMudar={avisar => mudar({ ...r, avisar })} />
      <p className="cv-dica">O recado fica aqui na conversa. "Só se for importante" também aparece nos avisos da tela inicial.</p>
    </div>
  )
}

const LINHAS = [['nome', 'Nome'], ['instrucao', 'Pedido'], ['consultas', 'Pode consultar'], ['quando', 'Quando'], ['condicao', 'Só se'], ['avisar', 'Avisar']]

export function CartaoRascunho({ inicial, daIA, catalogo, acoes, fechar, textoLivre = true }) {
  const [r, setR] = useState(inicial)
  const [aberto, setAberto] = useState(inicial.nome ? null : 'nome')
  const [mostrar, setMostrar] = useState(false)
  const [estado, setEstado] = useState({ indo: '', erro: '' })
  const erros = conferir(r, catalogo, { textoLivre })
  const comErro = mostrar ? camposComErro(erros) : {}
  const resumo = resumoDoRascunho(r, catalogo)
  const salvar = async () => {
    setMostrar(true)
    if (Object.keys(erros).length) { setAberto(Object.keys(camposComErro(erros))[0]); return }
    setEstado({ indo: 'salvar', erro: '' })
    try { fechar(await acoes.salvar({ ...r, nome: r.nome.trim() })) } catch (err) { setEstado({ indo: '', erro: String(err.message || err) }) }
  }
  return (
    <section className="cv-cartao" aria-label={r.id ? `Editar o agente ${inicial.nome}` : 'Rascunho de agente'}>
      <header className="cv-cartao-topo">
        <span className="cv-quadro"><Icone nome={r.icone} tamanho={18} /></span>
        <div>
          <p className="cv-rotulo">{r.id ? 'Editando' : daIA ? 'Rascunho montado pela IA' : 'Rascunho'}</p>
          <p className="cv-cartao-aviso">Toque num campo para corrigir. Nada existe antes de salvar.</p>
        </div>
      </header>
      <ul className="cv-linhas">
        {LINHAS.map(([campo, rotulo]) => (
          <li key={campo} className={`${aberto === campo ? 'aberta' : ''} ${comErro[campo] ? 'com-erro' : ''}`}>
            <button type="button" className="cv-linha" aria-expanded={aberto === campo} onClick={() => setAberto(aberto === campo ? null : campo)}>
              <span className="cv-linha-rotulo">{rotulo}</span>
              <span className="cv-linha-valor">{resumo[campo]}</span>
              <Icone nome="seta-baixo" tamanho={14} />
            </button>
            {aberto === campo && <Campo campo={campo} r={r} mudar={setR} catalogo={catalogo} e={mostrar ? erros : {}} textoLivre={textoLivre} />}
            {comErro[campo] && <small className="cv-erro" role="alert">{erros[campo] || 'falta acertar'}</small>}
          </li>
        ))}
      </ul>
      {estado.erro && <p className="rc-erro" role="alert">{estado.erro}</p>}
      <div className="cv-cartao-acoes">
        <button type="button" className="bt bt-forte" disabled={!!estado.indo} onClick={salvar}>{estado.indo === 'salvar' ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="bt-txt" onClick={() => fechar(null)}>Descartar</button>
      </div>
      {!r.id && <p className="cv-dica">Nasce pausado: depois de salvar, use "Testar agora" e ligue a chave dele.</p>}
    </section>
  )
}

function Teste({ t }) {
  return (
    <div className={`cv-teste sit-${t.situacao}`} role="status">
      <span className="cv-rotulo">Teste · {SITUACOES[t.situacao] || t.situacao}</span>
      <p>{t.texto || (t.situacao === 'nada' ? 'A condição não valeu agora: a IA nem foi chamada.' : '')}</p>
    </div>
  )
}

/* ------------------------------------------------------------ a conversa */

function Telas({ telas, catalogo, acoes }) {
  if (!(telas || []).length) return null
  return (
    <div className="cv-msg-acoes">
      {telas.map(t => <button key={t} type="button" className="bt" onClick={() => acoes.abrirTela(t)}>Abrir {(catalogo.telas || {})[t] || t} <Icone nome="seta-dir" tamanho={14} /></button>)}
    </div>
  )
}

function Mensagem({ m, agora, catalogo, acoes, nova, abrirRascunho, salvoComo, verAgente }) {
  if (m.de === 'pessoa') return <li className="cv-msg da-pessoa"><p>{m.texto}</p></li>
  if (m.de === 'agente') return (
    <li className={`cv-msg do-agente sit-${m.situacao} ${nova ? 'nova' : ''}`}>
      <header className="cv-assinatura">
        <span className="cv-quadro"><Icone nome={m.icone} tamanho={16} /></span>
        <b>{m.nome}</b>
        {nova && <i className="cv-ponto" aria-label="novo" />}
        <time className="num">{diaEmTexto(new Date(m.fim), agora)}</time>
      </header>
      {m.titulo && m.titulo !== m.nome && <b className="cv-titulo">{m.titulo}</b>}
      <p>{m.texto}</p>
      <Telas telas={m.telas} catalogo={catalogo} acoes={acoes} />
    </li>
  )
  return (
    <li className={`cv-msg do-sistema ${m.erro ? 'com-erro' : ''}`}>
      <p>{m.texto}</p>
      <Telas telas={m.telas} catalogo={catalogo} acoes={acoes} />
      {m.rascunho && salvoComo && <div className="cv-msg-acoes"><button type="button" className="bt" onClick={() => verAgente(salvoComo)}>Ver o agente <Icone nome="seta-dir" tamanho={14} /></button></div>}
      {m.rascunho && !salvoComo && abrirRascunho && <div className="cv-msg-acoes"><button type="button" className="bt" onClick={() => abrirRascunho(m)}>Abrir o rascunho</button></div>}
    </li>
  )
}

function Conversa({ estado, acoes, agora, rascunho, setRascunho, irParaAgentes, aoSalvar, novas, verAgente }) {
  const { conversa, catalogo, ia } = estado
  const aberta = estado.textoLivre !== false
  const pronta = prontaDe(ia) && aberta
  const [erro, setErro] = useState('')
  const [texto, setTexto] = useState('')
  const [indo, setIndo] = useState(false)
  const [limpando, setLimpando] = useState(false)
  const fim = useRef(null)
  useLayoutEffect(() => { if (fim.current) fim.current.scrollIntoView({ block: 'end' }) }, [conversa.length, rascunho, indo])
  const enviar = async ev => {
    ev.preventDefault()
    const t = texto.trim()
    if (!t || indo) return
    setTexto(''); setIndo(true); setErro('')
    try { const r = await acoes.enviar(t); if (r && r.rascunho) setRascunho({ dados: { ...rascunhoVazio(), ...r.rascunho }, daIA: true, mensagem: r.mensagem }) }
    catch (err) { setErro(String(err.message || err)); setTexto(t) } finally { setIndo(false) }
  }
  return (
    <div className="cv-aba" role="tabpanel" aria-label="Conversa">
      <div className="cv-rolo">
        {conversa.length === 0 && !rascunho && (
          <div className="cv-vazio">
            <Icone nome="conversa" tamanho={26} />
            <b>{!aberta ? 'Os recados dos seus agentes chegam aqui' : pronta ? 'Pergunte sobre os seus números' : ia.configurada ? 'A IA está desligada' : 'Falta configurar a IA'}</b>
            <p>{!aberta
              ? `Cada agente assina o que escreve, e você abre a tela certa por aqui. ${SEM_TEXTO}`
              : pronta
                ? 'Sono, treinos, água, recuperação, peso e movimento. A conversa só lê: não grava nem apaga nada. Os recados dos seus agentes também chegam aqui.'
                : 'Para conversar é preciso ligar a IA, com a sua chave. Os recados de agentes com condição simples (água abaixo da meta, por exemplo) chegam aqui mesmo sem ela.'}</p>
            {aberta && !pronta && <button type="button" className="bt" onClick={acoes.irParaIA}>Sistema · IA</button>}
            <button type="button" className="bt-txt" onClick={irParaAgentes}>Ver os agentes</button>
          </div>
        )}
        <ol className="cv-msgs">
          {conversa.map(m => <Mensagem key={m.id} m={m} agora={agora} catalogo={catalogo} acoes={acoes} nova={!m.lida || (novas && novas.has(m.id))}
            salvoComo={m.rascunho ? agenteDoRascunho(m, estado.agentes, estado.rascunhosSalvos) : null} verAgente={verAgente}
            abrirRascunho={rascunho ? null : fala => setRascunho({ dados: { ...rascunhoVazio(), ...fala.rascunho }, daIA: true, mensagem: fala.id })} />)}
          {indo && <li className="cv-msg do-sistema pensando" role="status"><p>Pensando…</p></li>}
        </ol>
        {rascunho && <CartaoRascunho key={rascunho.dados.id || rascunho.dados.modelo || rascunho.dados.nome || 'novo'} inicial={rascunho.dados} daIA={rascunho.daIA} catalogo={catalogo} acoes={acoes} textoLivre={aberta}
          fechar={salvo => { if (salvo && salvo.id && rascunho.mensagem && acoes.ligarRascunho) acoes.ligarRascunho(rascunho.mensagem, salvo.id); setRascunho(null); if (salvo) aoSalvar(salvo) }} />}
        {erro && <p className="rc-erro" role="alert">{erro}</p>}
        <span ref={fim} className="cv-fim" />
      </div>
      <form className="cv-escrever" onSubmit={enviar}>
        {conversa.length > 0 && (limpando ? (
          <div className="cv-limpar" role="group" aria-label="Limpar a conversa">
            <span>Apagar a conversa inteira? Os agentes ficam.</span>
            <button type="button" className="bt-txt ct-perigo" onClick={() => { acoes.limpar(); setLimpando(false) }}>Apagar</button>
            <button type="button" className="bt-txt" onClick={() => setLimpando(false)}>Não</button>
          </div>
        ) : <button type="button" className="bt-txt cv-limpar-bt" onClick={() => setLimpando(true)}>Limpar conversa</button>)}
        <div className="cv-escrever-linha">
          <textarea rows={1} aria-label="Escreva para o sistema" value={texto} disabled={!pronta} maxLength={MAX_INSTRUCAO} onChange={ev => setTexto(ev.target.value)}
            onKeyDown={ev => { if (ev.key === 'Enter' && !ev.shiftKey) enviar(ev) }}
            placeholder={pronta ? 'Pergunte, ou peça um agente: "toda sexta às 18h, veja como dormi na semana"' : aberta ? 'A conversa precisa da IA ligada' : 'Escrever para a IA ainda não está liberado'} />
          <button type="submit" className="bt-ic cv-enviar" aria-label="Enviar" disabled={!pronta || indo || !texto.trim()}><Icone nome="enviar" /></button>
        </div>
        <p className="cv-pe">{aberta ? `${PARA_ONDE} Do app vão só resumos em números. Não é diagnóstico.` : `${SEM_TEXTO} Os agentes mandam só resumos em números. Não é diagnóstico.`}</p>
      </form>
    </div>
  )
}

/* ------------------------------------------------------------ os agentes */

function Detalhes({ a, estado, acoes, agora, voltar, editar, tentar }) {
  const { catalogo } = estado
  const [apagando, setApagando] = useState(false)
  const [teste, setTeste] = useState(null)
  const [historico, setHistorico] = useState(null)
  const uso = a.uso || { execucoes: 0, tokens: 0 }
  const proxima = proximaDe(a, agora)
  const lerHistorico = () => Promise.resolve(acoes.historico(a.id)).then(l => setHistorico((l || []).slice(0, 8)), () => setHistorico([]))
  useEffect(() => { lerHistorico() }, [a.id])
  const testar = async () => {
    setTeste({ indo: true })
    try { setTeste(await acoes.testar(a)) } catch (err) { setTeste({ situacao: 'falhou', texto: String(err.message || err) }) }
    lerHistorico()
  }
  return (
    <div className="cv-aba cv-detalhes" role="tabpanel" aria-label={`Agente ${a.nome}`}>
      <div className="cv-rolo">
        <button type="button" className="bt-txt cv-voltar" onClick={voltar}><Icone nome="seta-esq" tamanho={14} /> Agentes</button>
        <header className="cv-det-topo">
          <span className="cv-quadro grande"><Icone nome={a.icone} tamanho={22} /></span>
          <div>
            <h3>{a.nome}</h3>
            <p className="cv-quando">{quandoEmTexto(a.quando)}{proxima ? <span> · próxima: <b className="num">{diaEmTexto(proxima, agora)}</b></span> : null}</p>
          </div>
          <Chave ligada={a.ativo} rotulo={`${a.nome}: ligado`} aoMudar={v => tentar(() => acoes.alternar(a.id, v))} />
        </header>
        {a.pausadoPor === 'falhas' && <p className="cv-pena">Pausado: falhou 3 vezes seguidas. Ligue de novo depois de testar.</p>}
        <dl className="cv-ficha">
          <dt>Pedido</dt><dd>{a.instrucao || 'o aviso da condição, com os números dela'}</dd>
          <dt>Pode consultar</dt>
          <dd className="cv-chips">{a.consultas.map(c => <span key={c.id} className="cv-chip">{(catalogo.consultas[c.id] || {}).nome || c.id}</span>)}</dd>
          <dt>Só se</dt><dd>{a.condicao ? (catalogo.condicoes[a.condicao.id] || {}).nome || a.condicao.id : 'sempre (sem condição)'}</dd>
          <dt>Avisar</dt><dd>{a.avisar === 'so_se_importante' ? 'Só se for importante' : 'Sempre'}</dd>
          <dt>Neste mês</dt><dd><span className="num">{uso.execucoes}</span> {uso.execucoes === 1 ? 'execução' : 'execuções'} · <span className="num">{tokensEmTexto(uso.tokens)}</span> tokens</dd>
        </dl>
        {apagando ? (
          <div className="cv-det-acoes" role="group" aria-label={`Apagar ${a.nome}`}>
            <span className="cv-pergunta">Apagar este agente e os recados dele?</span>
            <button type="button" className="bt ct-perigo" onClick={() => { tentar(() => acoes.apagar(a.id)); voltar() }}>Apagar</button>
            <button type="button" className="bt" onClick={() => setApagando(false)}>Não</button>
          </div>
        ) : (
          <div className="cv-det-acoes">
            <button type="button" className="bt bt-forte" disabled={!!(teste && teste.indo)} onClick={testar}>{teste && teste.indo ? 'Testando…' : 'Testar agora'}</button>
            <button type="button" className="bt" onClick={() => editar({ dados: a })}>Editar</button>
            <button type="button" className="bt" onClick={() => editar({ dados: rascunhoDe(a, { copia: true }) })}>Duplicar</button>
            <button type="button" className="bt-txt ct-perigo" onClick={() => setApagando(true)}>Apagar</button>
          </div>
        )}
        {teste && !teste.indo && <Teste t={teste} />}
        <h4 className="cv-sub">Histórico</h4>
        {historico && historico.length === 0 && <p className="cv-dica">Ainda não rodou. Use "Testar agora" para ver como ele responde.</p>}
        <ul className="cv-historico">
          {(historico || []).map(m => (
            <li key={m.id} className={`sit-${m.situacao}`}>
              <span className="cv-hist-topo"><time className="num">{diaEmTexto(new Date(m.fim || m.inicio), agora)}</time>
                <span>{m.origem === 'teste' ? 'teste · ' : ''}{SITUACOES[m.situacao] || m.situacao}</span></span>
              {m.texto && <p>{m.texto}</p>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function Agentes({ estado, acoes, agora, abrir, editar, tentar }) {
  const { catalogo, agentes, ia, ajustes, conversa } = estado
  const cheio = agentes.length >= ajustes.tetos.agentes
  const novosDe = id => conversa.filter(m => m.de === 'agente' && m.agente === id && !m.lida).length
  const pronta = prontaDe(ia)
  return (
    <div className="cv-aba" role="tabpanel" aria-label="Agentes">
      <div className="cv-rolo">
        {(!pronta || !ajustes.sozinhos) && (
          <div className="cv-aviso" role="status">
            <b>{!pronta ? (ia.configurada ? 'A IA está desligada' : 'Falta configurar a IA') : 'Os agentes só rodam quando você pede'}</b>
            <p>{!pronta
              ? 'Só os agentes com condição simples avisam, com um texto fixo do app.'
              : 'Para trabalharem no horário, ligue "Agentes podem trabalhar sozinhos". Isso manda um resumo em números à IA sem você estar olhando.'}</p>
            <button type="button" className="bt" onClick={acoes.irParaIA}>Sistema · IA</button>
          </div>
        )}
        <h4 className="cv-sub">Os seus <span className="num">{agentes.length}/{ajustes.tetos.agentes}</span></h4>
        {agentes.length === 0 && <p className="cv-dica">Você ainda não tem agente. Comece por um modelo pronto ou crie o seu.</p>}
        <ul className="cv-agentes">
          {agentes.map(a => {
            const proxima = proximaDe(a, agora)
            const novos = novosDe(a.id)
            return (
              <li key={a.id} className={a.ativo ? '' : 'pausado'}>
                <button type="button" className="cv-agente" onClick={() => abrir(a.id)} aria-label={`${a.nome}: ver detalhes`}>
                  <span className="cv-quadro"><Icone nome={a.icone} tamanho={18} /></span>
                  <span className="cv-agente-txt">
                    <b>{a.nome}{novos > 0 && <span className="cv-novo num">{novos} {novos === 1 ? 'novo' : 'novos'}</span>}</b>
                    <small>{a.pausadoPor === 'falhas' ? <span className="cv-pena">pausado: falhou 3 vezes</span>
                      : proxima ? <>próxima: <span className="num">{diaEmTexto(proxima, agora)}</span></> : a.ativo ? quandoEmTexto(a.quando) : 'pausado'}</small>
                  </span>
                </button>
                <Chave ligada={a.ativo} rotulo={`${a.nome}: ligado`} aoMudar={v => tentar(() => acoes.alternar(a.id, v))} />
              </li>
            )
          })}
        </ul>
        <button type="button" className="bt cv-criar" disabled={cheio} onClick={() => editar({ dados: rascunhoVazio() })}>Criar o meu</button>
        {cheio && <p className="cv-dica">Você chegou ao limite: apague um para criar outro.</p>}
        <h4 className="cv-sub">Modelos prontos</h4>
        <ul className="cv-modelos">
          {catalogo.modelos.map(m => (
            <li key={m.id}>
              <span className="cv-quadro"><Icone nome={m.icone} tamanho={18} /></span>
              <span className="cv-agente-txt"><b>{m.nome}</b><small>{m.descricao}</small></span>
              <button type="button" className="bt" disabled={cheio} onClick={() => editar({ dados: rascunhoDe(m) })}>Usar</button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- o painel */

/** No celular o teclado encolhe a área visível: a altura do painel segue a visualViewport, e o campo de escrever fica à vista. */
function useAlturaVisivel(ref) {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    const medir = () => { if (ref.current) ref.current.style.setProperty('--cv-altura', `${vv.height}px`); }
    medir()
    vv.addEventListener('resize', medir)
    return () => vv.removeEventListener('resize', medir)
  }, [ref])
}

export default function PainelConversa({ estado, acoes, agora = new Date(), fechar, abaInicial = 'conversa' }) {
  const [aba, setAba] = useState(abaInicial)
  const [detalhe, setDetalhe] = useState(null)
  const [rascunho, setRascunho] = useState(null)
  const [erro, setErro] = useState('')
  // os recados que estavam por ler quando o painel abriu: continuam marcados como novos enquanto ele estiver aberto
  const [novas] = useState(() => new Set(estado.conversa.filter(m => m.de === 'agente' && !m.lida).map(m => m.id)))
  const tentar = async f => { setErro(''); try { await f() } catch (err) { setErro(String(err.message || err)) } }
  const ref = useRef(null)
  useAlturaVisivel(ref)
  useEffect(() => {
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); fechar() } }
    document.addEventListener('keydown', tecla, true)
    if (ref.current) ref.current.focus()
    return () => document.removeEventListener('keydown', tecla, true)
  }, [fechar])
  // abrir a conversa é ler os recados
  useEffect(() => { if (aba === 'conversa' && estado.naoLidos > 0) Promise.resolve(acoes.ler('todos')).catch(() => {}) }, [aba, estado.naoLidos, acoes])
  const editar = r => { setRascunho(r); setDetalhe(null); setAba('conversa') }
  const agente = detalhe && estado.agentes.find(a => a.id === detalhe)
  return (
    <div className="cv-veu" onMouseDown={e => { if (e.target === e.currentTarget) fechar() }}>
      <aside className="cv-painel" role="dialog" aria-modal="true" aria-label="Conversa e agentes" ref={ref} tabIndex={-1}>
        <header className="cv-topo">
          <div className="cv-abas" role="tablist" aria-label="Partes do painel">
            <button type="button" role="tab" aria-selected={aba === 'conversa'} className={aba === 'conversa' ? 'on' : ''} onClick={() => setAba('conversa')}>Conversa</button>
            <button type="button" role="tab" aria-selected={aba === 'agentes'} className={aba === 'agentes' ? 'on' : ''} onClick={() => { setAba('agentes'); setDetalhe(null) }}>
              Agentes{estado.agentes.length > 0 && <span className="num">{estado.agentes.length}</span>}
            </button>
          </div>
          <button type="button" className="bt-ic" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
        </header>
        {estado.previa && <p className="cv-previa" role="note">Prévia do desenho: tudo aqui é inventado e nada é gravado.</p>}
        {erro && <p className="rc-erro cv-erro-geral" role="alert">{erro}</p>}
        {aba === 'conversa' && <Conversa estado={estado} acoes={acoes} agora={agora} rascunho={rascunho} setRascunho={setRascunho} irParaAgentes={() => setAba('agentes')}
          novas={novas} aoSalvar={salvo => { setAba('agentes'); setDetalhe(salvo.id || null) }} verAgente={id => { setAba('agentes'); setDetalhe(id) }} />}
        {aba === 'agentes' && agente && <Detalhes a={agente} estado={estado} acoes={acoes} agora={agora} voltar={() => setDetalhe(null)} editar={editar} tentar={tentar} />}
        {aba === 'agentes' && !agente && <Agentes estado={estado} acoes={acoes} agora={agora} abrir={setDetalhe} editar={editar} tentar={tentar} />}
      </aside>
    </div>
  )
}
