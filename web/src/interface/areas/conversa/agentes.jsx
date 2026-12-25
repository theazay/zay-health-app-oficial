// OS AGENTES: os da pessoa (ligar, pausar, testar, editar, duplicar, apagar, e o que cada um já disse) e os modelos prontos.
// Tocar num agente abre os detalhes ali mesmo. Criar e editar é a janela do formulário (formulario.jsx).
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { SITUACOES, quandoEmTexto, rascunhoDe, rascunhoVazio } from '../../../nucleo/agentes.js'
import { acoesDosAgentes } from '../../../nucleo/agentes-loja.js'
import { B, Chave, Confirmar, cx } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { acoes } from '../../loja.js'
import { abrirFormulario, alternar, apagar } from './gravacoes.js'
import { avisoDosAgentes, chaveDoAgente, cheio, fraseDoErro, limiteDeAgentes, linhaDoAgente, novosDoAgente, paraEditar, quandoFoi, resumoDe, textoDaVez, usoEmTexto } from './leituras.js'

/* ------------------------------------------------ o que ele já disse */
const QUANTAS = 8
/** { lista, erro, ler }: as últimas vezes deste agente, lidas quando ele abre. `lista` é null enquanto não chegou. */
function useHistorico(id) {
  const [h, setH] = useState({ lista: null, erro: '' })
  const ler = useCallback(() => acoesDosAgentes.historico(id).then(
    lista => setH({ lista: lista.slice(0, QUANTAS), erro: '' }),
    err => setH(x => ({ ...x, erro: fraseDoErro(err) })),
  ), [id])
  useEffect(() => { ler() }, [ler])
  return { ...h, ler }
}
const situacao = m => SITUACOES[m.situacao] || (m.situacao === 'rodando' ? 'rodando agora' : m.situacao)
function Historico({ h, semEste }) {
  const agora = new Date()
  const lista = (h.lista || []).filter(m => m.id !== semEste)
  if (h.lista && h.lista.length && !lista.length) return null             // só há o teste que já está à vista logo acima
  return (
    <section>
      <h4>Últimas vezes</h4>
      {h.erro && <p className="z-erro" role="alert">{h.erro} <B onClick={h.ler}>Tentar de novo</B></p>}
      {!h.erro && !h.lista && <p className="z-fraco">Lendo…</p>}
      {h.lista && !h.lista.length && <p className="z-fraco">Ainda não rodou. Use “Testar agora” para ver como ele responde.</p>}
      {lista.length > 0 && (
        <ul className="z-hist">
          {lista.map(m => (
            <li key={m.id} className={m.situacao === 'falhou' ? 'falhou' : ''}>
              <span>{[quandoFoi(m.fim || m.inicio, agora), m.origem === 'teste' && 'teste', situacao(m)].filter(Boolean).join(', ')}</span>
              {m.texto && <p>{textoDaVez(m)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ------------------------------------------------ testar */
const NADA = 'A condição não valeu agora: a IA nem foi chamada.'
function Teste({ t }) {
  return (
    <div className={cx('z-teste', t.situacao === 'falhou' && 'falhou')} role="status">
      <span>{t.recusado ? 'Não rodou' : `Teste: ${situacao(t)}`}</span>
      <p>{textoDaVez(t) || (t.situacao === 'nada' ? NADA : '')}</p>
    </div>
  )
}

/* ------------------------------------------------ um agente aberto */
function Detalhes({ a, est }) {
  const h = useHistorico(a.id)
  const [teste, setTeste] = useState(null)                  // null | { indo } | a execução que voltou
  const resumo = resumoDe(a, est.catalogo)
  const testar = async () => {
    setTeste({ indo: true })
    try {
      setTeste(await acoesDosAgentes.testar(a))
    } catch (err) {
      setTeste({ situacao: 'falhou', recusado: true, texto: fraseDoErro(err) })
    }
    h.ler()
  }
  const indo = !!(teste && teste.indo)
  const pares = [['Quando', quandoEmTexto(a.quando)], ['Olha', resumo.consultas], ['Só se', resumo.condicao], ['Avisa', resumo.avisar], ['Neste mês', usoEmTexto(a.uso)]]
  return (
    <div className="z-ag-d">
      {a.pausadoPor === 'falhas' && <p className="z-erro">Ele se pausou depois de falhar 3 vezes seguidas. Teste e, se der certo, ligue de novo.</p>}
      <p>{resumo.instrucao}</p>
      <dl className="z-pares">{pares.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>
      <div className="z-acoes">
        <B icone="testar" disabled={indo} onClick={testar}>{indo ? 'Testando…' : 'Testar agora'}</B>
        <B icone="lapis" onClick={() => abrirFormulario(paraEditar(a), chaveDoAgente(a.id))}>Editar</B>
        <B icone="copiar" disabled={cheio(est)} onClick={() => abrirFormulario(rascunhoDe(a, { copia: true }), `agente:copia:${a.id}`)}>Duplicar</B>
        <Confirmar pergunta="Apagar este agente? O histórico dele some e não volta. Os recados ficam na conversa." sim="Apagar" onSim={() => apagar(a.id)}>
          {perguntar => <B tom="texto" icone="lixo" onClick={perguntar}>Apagar</B>}
        </Confirmar>
      </div>
      {teste && !indo && <Teste t={teste} />}
      <Historico h={h} semEste={teste && teste.id} />
    </div>
  )
}

/* ------------------------------------------------ um agente na lista */
function Agente({ a, est, aberto, abrir }) {
  const [indo, setIndo] = useState(null)                    // para onde a chave vai, enquanto o servidor não responde
  const ref = useRef(null)
  const linha = linhaDoAgente(a, est, new Date())
  const novos = novosDoAgente(est.conversa, a.id)
  useEffect(() => { if (aberto) ref.current.scrollIntoView({ block: 'nearest' }) }, [aberto])
  const mudar = async ativo => {
    if (indo !== null) return
    setIndo(ativo)
    await alternar(a.id, ativo)
    setIndo(null)
  }
  return (
    <li ref={ref} className={cx(aberto && 'aberto', !a.ativo && 'pausado')}>
      <div className="z-ag-l">
        <Icone n={a.icone} />
        <button type="button" className="z-ag-n" aria-expanded={aberto} onClick={() => abrir(aberto ? null : a.id)}>
          <b>{a.nome}{novos > 0 && <em className="z-novo">{novos} {novos === 1 ? 'novo' : 'novos'}</em>}</b>
          <small className={linha.ruim ? 'ruim' : ''}>{linha.texto}</small>
        </button>
        <Chave ligado={indo === null ? a.ativo : indo} nome={`${a.nome}: ligado`} onChange={mudar} />
      </div>
      {aberto && <Detalhes a={a} est={est} />}
    </li>
  )
}

function Modelos({ est }) {
  const usados = new Set(est.agentes.map(a => a.modelo))
  return (
    <section>
      <header><h3>Modelos prontos</h3></header>
      <ul className="z-modelos">
        {est.catalogo.modelos.map(m => (
          <li key={m.id}>
            <Icone n={m.icone} />
            <div><b>{m.nome}</b><small>{m.descricao}</small></div>
            <B disabled={cheio(est)} aria-label={`Usar o modelo ${m.nome}`} onClick={() => abrirFormulario(rascunhoDe(m), `agente:modelo:${m.id}`)}>{usados.has(m.id) ? 'Usar de novo' : 'Usar'}</B>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function Agentes({ est, aberto, abrir }) {
  const aviso = avisoDosAgentes(est)
  const limite = cheio(est)
  return (
    <div className="z-agentes" role="tabpanel" aria-label="Agentes">
      {aviso && (
        <div className="z-aviso" role="status">
          <p><b>{aviso.titulo}.</b> {aviso.texto}</p>
          <B onClick={() => acoes.ir('ia')}>Abrir as opções de IA</B>
        </div>
      )}
      <section>
        <header>
          <h3>Os seus {est.agentes.length > 0 && <small>{est.agentes.length} de {limiteDeAgentes(est)}</small>}</h3>
          <B icone="mais" disabled={limite} onClick={() => abrirFormulario(rascunhoVazio(), 'agente:novo')}>Criar agente</B>
        </header>
        {limite && <p className="z-p z-fraco">Você chegou ao limite: apague um para criar outro.</p>}
        {!est.agentes.length && <p className="z-p z-fraco">Nenhum ainda. Comece por um modelo pronto ou crie o seu.</p>}
        <ul className="z-ag">{est.agentes.map(a => <Agente key={a.id} a={a} est={est} aberto={aberto === a.id} abrir={abrir} />)}</ul>
      </section>
      <Modelos est={est} />
    </div>
  )
}
