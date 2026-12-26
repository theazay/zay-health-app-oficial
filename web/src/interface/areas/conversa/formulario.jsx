// O FORMULÁRIO DE UM AGENTE: do zero, de um modelo, de uma cópia, do que a IA montou, ou editando. Abre por cima da conversa.
// O que se digita fica guardado sob `j.chave`: fechar por engano não perde nada; Cancelar e Salvar largam.
// Quem confere é `conferir` (nucleo/agentes.js), e o servidor confere de novo.
import React, { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { MAX_CONSULTAS, MAX_INSTRUCAO, ORDEM_DA_SEMANA, SEMANA, alternarConsulta, conferir, diaEmTexto, escolherCondicao, proximaVez, quandoEmTexto } from '../../../nucleo/agentes.js'
import { lerRascunho, useRascunho } from '../../../nucleo/rascunho.js'
import { useSessao } from '../../../nucleo/sessao.js'
import { B, Campo, CampoHora, Chave, Escolha, Fichas, Seg, Texto } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { fecharEsta } from '../../acao.js'
import { acoes, useLoja } from '../../loja.js'
import { useTela } from '../../tela.js'
import { semDetalhe } from '../../termo.jsx'
import { desistir, salvar } from './gravacoes.js'
import { FRASES, NOME_DO_ICONE, UM_A_UM, fraseDoServidor } from './leituras.js'

/* ------------------------------------------------ peças dos campos */
/** Um número inteiro: menos e mais para acertar, ou digitar direto. Vazio vira null, e a conferência diz a faixa. No fim da faixa o botão se diz desligado e guarda o foco. */
function Numero({ rotulo, regra, valor, onChange, erro, dica }) {
  const { min, max } = regra
  const passo = max > 200 ? 10 : max > 50 ? 5 : 1
  const tem = Number.isInteger(valor)
  const andar = d => onChange(Math.max(min, Math.min(max, (tem ? valor : min) + d)))
  return (
    <Campo rotulo={rotulo} erro={erro} dica={dica || `De ${min} a ${max}.`}>
      {(id, a) => (
        <div className="z-passo z-num">
          <button type="button" aria-label={`Menos: ${rotulo}`} aria-disabled={(tem && valor <= min) || undefined} onClick={() => andar(-passo)}><Icone n="menos" t={16} /></button>
          <input id={id} {...a} inputMode="numeric" autoComplete="off" maxLength={4} value={tem ? valor : ''}
            onChange={ev => { const n = ev.target.value.replace(/\D/g, ''); onChange(n === '' ? null : Number(n)) }} />
          <button type="button" aria-label={`Mais: ${rotulo}`} aria-disabled={(tem && valor >= max) || undefined} onClick={() => andar(passo)}><Icone n="mais" t={16} /></button>
        </div>
      )}
    </Campo>
  )
}
function Parametros({ regras, valores, onChange, erros, onde }) {
  return Object.entries(regras || {}).map(([k, regra]) => (
    <Numero key={k} rotulo={regra.rotulo} regra={regra} valor={(valores || {})[k]} erro={erros[`${onde}.${k}`]} onChange={v => onChange({ ...valores, [k]: v })} />
  ))
}
function Icones({ nomes, valor, onChange }) {
  const ref = useRef(null)
  const tecla = ev => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    const k = (Math.max(0, nomes.indexOf(valor)) + d + nomes.length) % nomes.length
    onChange(nomes[k])
    ref.current.children[k].focus()
  }
  return (
    <div className="z-icones" role="radiogroup" aria-label="Ícone" ref={ref} onKeyDown={tecla}>
      {nomes.map((n, k) => (
        <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={NOME_DO_ICONE[n] || n} tabIndex={k === Math.max(0, nomes.indexOf(valor)) ? 0 : -1} onClick={() => onChange(n)}>
          <Icone n={n} />
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------ os campos, na ordem da tela */
function Pedido({ r, mudar, erros, aberto }) {
  if (!aberto) {
    return (
      <Campo rotulo="O que ele deve dizer">
        {r.modelo && r.instrucao && <p className="z-fixo">{r.instrucao}</p>}
        <p className="z-nota">{r.modelo ? FRASES.pedidoDoModelo : FRASES.pedidoDaCondicao}</p>
      </Campo>
    )
  }
  return (
    <Campo rotulo="O que ele deve dizer" erro={erros.instrucao}>
      {(id, a) => (
        <>
          <Texto id={id} {...a} linhas={4} maxLength={MAX_INSTRUCAO} valor={r.instrucao} onChange={instrucao => mudar({ instrucao })}
            placeholder="Resuma o meu sono da semana e diga se a hora de deitar foi regular." />
          <p className="z-nota z-nota-n"><span>{FRASES.pedido}</span><span>{r.instrucao.length} de {MAX_INSTRUCAO}</span></p>
        </>
      )}
    </Campo>
  )
}
function Consultas({ r, por, mudar, erros, catalogo, indo }) {
  const cheias = r.consultas.length >= MAX_CONSULTAS
  const falta = semDetalhe(useSessao().pessoa)
  return (
    <Campo rotulo="O que ele pode olhar" erro={erros.consultas}>
      <p className="z-nota">{FRASES.consultas}</p>
      {falta && (
        <div className="z-nota-aviso">
          <span>{FRASES.semDetalhe}</span>
          {/* salvando: com o termo por cima, o formulário não se fecharia, e salvar de novo criaria outro agente igual */}
          <B disabled={indo} onClick={() => acoes.abrir('termo', { empilha: true })}>Ler o termo novo</B>
        </div>
      )}
      <ul className="z-marcar">
        {Object.entries(catalogo.consultas).map(([id, c]) => {
          const minha = r.consultas.find(x => x.id === id)
          const params = v => mudar({ consultas: r.consultas.map(x => (x.id === id ? { ...x, params: v } : x)) })
          return (
            <li key={id}>
              <button type="button" role="checkbox" aria-checked={!!minha} disabled={!minha && cheias} onClick={() => por(alternarConsulta(r, id, catalogo))}>
                <i aria-hidden="true">{minha && <Icone n="certo" t={16} e={2.6} />}</i><span><b>{c.nome}</b><small>{c.descricao}</small>{falta && UM_A_UM.includes(id) && <small className="z-falta">Precisa do termo novo</small>}</span>
              </button>
              {minha && <Parametros regras={c.params} valores={minha.params} erros={erros} onde={`consulta.${id}`} onChange={params} />}
            </li>
          )
        })}
      </ul>
    </Campo>
  )
}

const TIPOS = [{ id: 'manual', nome: 'Quando eu pedir' }, { id: 'diario', nome: 'Todo dia' }, { id: 'semanal', nome: 'Por semana' }, { id: 'mensal', nome: 'Por mês' }]
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
function Quando({ q, onChange, erros }) {
  const t = useTela()
  const mudar = m => onChange({ ...q, ...m })
  const Tipos = t.estreita ? Fichas : Seg                     // no telefone as quatro opções quebram a linha, sem esconder nenhuma
  const certo = !['quando', 'hora', 'dias', 'dia'].some(k => erros[k]) && (q.tipo !== 'semanal' || q.dias.length > 0)
  const proxima = certo ? proximaVez(q, new Date()) : null
  return (
    <Campo rotulo="Quando" erro={erros.quando || erros.dias} className="z-quando">
      <Tipos rotulo="Quando ele trabalha" opcoes={TIPOS} valor={q.tipo} onChange={tipo => mudar({ tipo })} />
      {q.tipo === 'semanal' && (
        <div className="z-fichas z-sem" role="group" aria-label="Dias da semana">
          {ORDEM_DA_SEMANA.map(d => (
            <button key={d} type="button" role="checkbox" aria-checked={q.dias.includes(d)} aria-label={DIAS[d]}
              onClick={() => mudar({ dias: q.dias.includes(d) ? q.dias.filter(x => x !== d) : [...q.dias, d] })}>{SEMANA[d]}</button>
          ))}
        </div>
      )}
      {q.tipo !== 'manual' && (
        <div className="z-hora">
          {q.tipo === 'mensal' && <Numero rotulo="Dia do mês" regra={{ min: 1, max: 31 }} valor={q.dia} erro={erros.dia} dica="Mês curto usa o último dia." onChange={dia => mudar({ dia })} />}
          <CampoHora valor={q.hora || ''} erro={erros.hora} onChange={hora => mudar({ hora })} />
        </div>
      )}
      {proxima && <p className="z-nota">{quandoEmTexto(q)}. Próxima vez: {diaEmTexto(proxima, new Date())}.</p>}
    </Campo>
  )
}
function Condicao({ r, por, mudar, erros, catalogo }) {
  const c = r.condicao ? catalogo.condicoes[r.condicao.id] : null
  const opcoes = [{ id: '', nome: 'Sempre, sem condição' }, ...Object.entries(catalogo.condicoes).map(([id, x]) => ({ id, nome: x.nome }))]
  return (
    <Campo rotulo="Só se" erro={erros.condicao} className="z-cond">
      {(id, a) => (
        <>
          <Escolha id={id} {...a} rotulo="Só se" opcoes={opcoes} valor={r.condicao ? r.condicao.id : ''} onChange={x => por(escolherCondicao(r, x, catalogo))} />
          <p className="z-nota">{c ? `${c.descricao} É uma conta do app, sem IA: se não valer, a IA nem é chamada.` : 'Sem condição, ele fala sempre que chegar a hora.'}</p>
          {c && <Parametros regras={c.params} valores={r.condicao.params} erros={erros} onde="condicao" onChange={params => mudar({ condicao: { ...r.condicao, params } })} />}
        </>
      )}
    </Campo>
  )
}

/* ------------------------------------------------ o formulário */
const deOndeVeio = (j, continuou) => (continuou ? 'Continuando de onde você parou.' : j.daIA ? 'Montado pela IA. Confira cada campo.' : '')

export default function Formulario({ j }) {
  const e = useLoja()
  const t = useTela()
  const est = e.agentes
  const ref = useRef(null)
  const [continuou] = useState(() => lerRascunho(j.chave) !== undefined)
  const [chave, setChave] = useState(j.chave)               // o agente que nasce com o formulário aberto continua nele, já como edição
  const [r, por, largar] = useRascunho(chave, j.dados)
  const [tentou, setTentou] = useState(0)                   // só depois de tentar salvar os campos dizem o que falta
  const [envio, setEnvio] = useState({ indo: false, erro: '' })
  // tentou salvar com algo faltando: leva ao primeiro campo que falta
  useEffect(() => {
    const falta = tentou > 0 && ref.current && ref.current.querySelector('.z-campo.erro')
    if (!falta) return
    falta.scrollIntoView({ block: 'center' })
    const c = falta.querySelector('input, textarea, button')
    if (c) c.focus({ preventScroll: true })
  }, [tentou])
  if (!est) return <p className="z-p z-fraco" role="status">Lendo os agentes…</p>

  const aberto = est.textoLivre !== false
  const mudar = m => por(v => ({ ...v, ...m }))             // sobre o que está no campo agora: a resposta do servidor pode chegar no meio da digitação
  const faltas = conferir(r, est.catalogo, { textoLivre: aberto })
  const erros = tentou ? Object.fromEntries(Object.entries(faltas).map(([k, x]) => [k, fraseDoServidor(x)])) : {}
  const campo = { r, por, mudar, erros, catalogo: est.catalogo, indo: envio.indo }
  const cancelar = () => { largar(); desistir(chave); acoes.fechar() }
  const guardar = async () => {
    if (envio.indo) return
    setTentou(n => n + 1)
    if (Object.keys(faltas).length) return
    setEnvio({ indo: true, erro: '' })
    acoes.limparRecado()                                    // um recado de antes não pode cobrir a resposta desta gravação
    const x = await salvar(r, { chave, mensagem: j.mensagem })
    if (x.mudou && ref.current) {                            // escreveu mais enquanto gravava: salvar de novo muda este mesmo agente
      flushSync(() => setChave(x.chave))                      // já: a letra digitada entre a troca e o desenho iria para a chave velha
      if (x.chave === chave) mudar({ revisao: x.salvo.revisao, ativo: x.salvo.ativo })
      setEnvio({ indo: false, erro: '' })
      acoes.avisar('O agente foi salvo. Salve de novo para incluir o que você mudou depois.')
      return
    }
    if (x.salvo) {
      // quem já saiu daqui, com a gravação no ar, continua onde está: nem a janela fecha nem a aba muda debaixo do dedo
      if (fecharEsta(j.n)) acoes.sub('conversa', { aba: 'agentes', aberto: x.salvo.id })
      return
    }
    if (x.largou) return                                      // cancelou antes de o pedido sair
    if (x.revisao) mudar({ revisao: x.revisao, ativo: x.ativo })
    if (ref.current) setEnvio({ indo: false, erro: x.erro })
    else acoes.avisar(x.erro, { erro: true })                 // o formulário já fechou: o rascunho ficou guardado, e a recusa vai no recado
  }
  const veio = deOndeVeio(j, continuou)
  const nota = r.id ? 'Nada muda antes de salvar.' : 'Nasce pausado: depois de salvar, teste e ligue.'       // em 320 px ela rola com os campos
  return (
    <div className="z-form-ag" ref={ref}>
      <div className="z-form z-form-rolo">
        {veio && <p className="z-p z-fraco">{veio}</p>}
        {t.mini && <p className="z-p z-fraco">{nota}</p>}
        <Campo rotulo="Nome" erro={erros.nome}>
          {(id, a) => <Texto id={id} {...a} maxLength={60} valor={r.nome} onChange={nome => mudar({ nome })} placeholder="Resumo da semana" />}
        </Campo>
        <Campo rotulo="Ícone" erro={erros.icone}><Icones nomes={est.catalogo.icones} valor={r.icone} onChange={icone => mudar({ icone })} /></Campo>
        <Pedido {...campo} aberto={aberto} />
        <Consultas {...campo} />
        <Quando q={r.quando} erros={erros} onChange={quando => mudar({ quando })} />
        <Condicao {...campo} />
        <Chave rotulo="Avisar só se for importante" nota="Sem nada a dizer, ele fica quieto. O recado importante também aparece em “Como estou hoje?”."
          ligado={r.avisar === 'so_se_importante'} onChange={v => mudar({ avisar: v ? 'so_se_importante' : 'sempre' })} />
      </div>
      <footer className="z-form-pe">
        {envio.erro && <p className="z-erro" role="alert">{envio.erro}</p>}
        {!t.mini && <p className="z-fraco">{nota}</p>}
        <B onClick={cancelar}>Cancelar</B>
        <B tom="cheio" disabled={envio.indo} onClick={guardar}>{envio.indo ? 'Salvando…' : 'Salvar'}</B>
      </footer>
    </div>
  )
}
