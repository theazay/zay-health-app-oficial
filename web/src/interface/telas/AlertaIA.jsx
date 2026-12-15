// IA do Zay Health: o botão "explicar com IA" do alerta e a aba IA de Sistema.
// - quem fala com o provedor é o servidor (servidor/zay/ia.py); a chave sobe uma vez e nunca volta para o navegador;
// - DESLIGADA por padrão: ter chave não liga;
// - a IA devolve TEXTO: a chance e o nível continuam sendo os da conta do app;
// - vai só o resumo (resumoParaIA): números arredondados do dia e dos 7 anteriores.
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { resumoParaIA } from '../../nucleo/consultas.js'
import { pegar, postar } from '../../nucleo/ponte.js'
import { useSessao } from '../../nucleo/sessao.js'
import { useCentral } from '../contexto.js'
import { Icone } from '../icones.jsx'
import { Ic } from '../st/pecas.jsx'
import { Painel } from '../pecas.jsx'
import { TelaDeSistema } from './Abas.jsx'
import { useAlerta } from './Alerta.jsx'

/* uma consulta para a tela inteira, e só para a conta que a fez: `de` é a etiqueta dela */
let guardado = { de: '', estado: null }
const ouvintes = new Set()
const guardar = (de, estado) => { guardado = { de, estado }; ouvintes.forEach(f => f()) }

/** null enquanto não se sabe; { erro } se a leitura falhou; senão { ligada, configurada, perfis... } */
export function useEstadoIA() {
  const { pessoa } = useSessao()
  const de = (pessoa && pessoa.etiqueta) || ''
  const g = useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => guardado)
  useEffect(() => {
    if (guardado.de === de && guardado.estado) return
    guardar(de, null)
    pegar('/api/ia').then(e => guardar(de, e), e => guardar(de, { erro: String(e.message || e) }))
  }, [de])
  return g.de === de ? g.estado : null
}

/** O convite discreto de quem ainda não usa IA, ou null quando ela está pronta. */
export function FaltaIA({ e, oque }) {
  const { ir } = useCentral()
  return (
    <p className="al-ia off">
      <Ic nome="mente" tam={14} /> {oque}: {e.configurada ? 'a IA está desligada.' : 'falta configurar a IA.'}
      <button type="button" className="st-link" onClick={() => ir('ia')}>Sistema <Ic nome="dir" tam={12} /></button>
    </p>
  )
}

/** Botão + resposta, um pedido por dia mostrado. `montar` faz o resumo só na hora do clique. */
export function PedirIA({ e, dia, tipo, montar, rotulos }) {
  const [resp, setResp] = useState({ dia: null, texto: '', erro: '', carregando: false })
  const doDia = resp.dia === dia
  const pedir = async () => {
    setResp({ dia, texto: '', erro: '', carregando: true })
    try {
      const j = await postar(`/api/ia/${tipo}`, { resumo: montar() })
      setResp({ dia, texto: j.texto || '', erro: '', carregando: false })
    } catch (err) {
      setResp({ dia, texto: '', erro: String(err.message || err), carregando: false })
    }
  }
  return (
    <div className="al-ia">
      <button type="button" className="al-bt neutro" onClick={pedir} disabled={doDia && resp.carregando}>
        <Ic nome="mente" tam={14} /> {doDia && resp.carregando ? 'Pensando…' : doDia && resp.texto ? rotulos[1] : rotulos[0]}
      </button>
      <small className="fraco">{e.provedorRotulo} · {e.modelo}</small>
      {doDia && resp.erro && <p className="al-ia-erro" role="alert">{resp.erro}</p>}
      {/* texto da IA é DADO: entra como texto puro (o React escapa), nunca como HTML */}
      {doDia && resp.texto && <p className="al-ia-texto">{resp.texto}</p>}
    </div>
  )
}

export function BotaoIA() {
  const e = useEstadoIA()
  const { ler, dia, modelo, marcas } = useAlerta()
  if (!e || e.erro) return null
  if (!(e.configurada && e.ligada)) return <FaltaIA e={e} oque="Explicar com IA" />
  return <PedirIA e={e} dia={dia} tipo="alerta" montar={() => resumoParaIA(ler, dia, modelo, marcas)} rotulos={['Explicar com IA', 'Explicar de novo']} />
}

/* ------------------------------------------------------------ a aba */
function Ligar({ i, e, indo, agir }) {
  return (
    <Painel i={i} titulo="IA" sub="opcional: explica em texto o alerta do corpo e o seu dia de alimentação e água">
      <div className="sis-ia-ligar">
        <button type="button" role="switch" aria-checked={e.ligada} aria-label="Usar IA" disabled={indo || (!e.ligada && !e.configurada)}
          className={`sis-chave ${e.ligada ? 'on' : ''}`} onClick={() => agir('ligar', { ligada: !e.ligada })}><i aria-hidden="true" /></button>
        <div>
          <b>{e.ligada ? 'Ligada' : 'Desligada'}</b>
          <p>{e.ligada || e.configurada
            ? 'Quando você toca em "Explicar com IA", o servidor manda à empresa escolhida abaixo um resumo do dia em números arredondados: os sinais do corpo e a chance dos 7 dias anteriores; ou água, horários e porções das refeições, sono e metas.'
            : 'Escolha a empresa e guarde a sua chave abaixo. Depois ligue aqui.'}</p>
          <p>Nunca vão o seu nome, o seu e-mail, o que você escreveu que comeu, nem as medidas completas.</p>
        </div>
      </div>
    </Painel>
  )
}

function Provedor({ i, e, indo, agir, testar, teste }) {
  const p = e.perfis.find(x => x.ativo)
  const [chave, setChave] = useState('')
  const [modelo, setModelo] = useState(p ? p.modelo : '')
  useEffect(() => { setChave(''); setModelo(p ? p.modelo : '') }, [p && p.id, p && p.modelo])
  return (
    <Painel i={i} titulo="Empresa e chave" sub="a chave é sua: fica cifrada na sua conta e só o servidor a usa">
      <div className="sis-ia-perfis" role="radiogroup" aria-label="Empresa de IA">
        {e.perfis.map(x => (
          <button key={x.id} type="button" role="radio" aria-checked={x.ativo} disabled={indo} className={`sis-ia-perfil ${x.ativo ? 'on' : ''}`}
            onClick={() => agir('provedor', { provedor: x.id })}>
            <b>{x.rotulo}</b>
            <span className={`sis-ia-chave ${x.final ? 'ok' : ''}`}>{x.final ? `chave final ${x.final}` : 'sem chave'}</span>
          </button>
        ))}
      </div>
      {p && (
        <div className="ia-campos">
          <form className="porta-form ct-form" onSubmit={ev => { ev.preventDefault(); agir('chave', { provedor: p.id, chave }).then(ok => ok && setChave('')) }}>
            <label>Chave da {p.rotulo}
              <input type="password" autoComplete="off" spellCheck="false" value={chave} onChange={ev => setChave(ev.target.value)} placeholder={p.final ? 'guardada: cole outra para trocar' : 'cole a chave aqui'} />
            </label>
            <div className="acoes-linha">
              <button type="submit" className="bt bt-forte" disabled={indo || !chave.trim()}>Guardar</button>
              {p.final && <button type="button" className="bt" disabled={indo || !p.modelo} onClick={testar}>Testar</button>}
              {p.final && <button type="button" className="bt ct-perigo" disabled={indo} onClick={() => agir('chave', { provedor: p.id, chave: '' })}>Apagar</button>}
              {teste && <span className="rc-ok" role="status"><Icone nome="ok" tamanho={16} /> Funcionando</span>}
            </div>
          </form>
          <form className="porta-form ct-form" onSubmit={ev => { ev.preventDefault(); agir('modelo', { provedor: p.id, modelo }) }}>
            <label>Modelo
              <input list="ia-modelos" autoComplete="off" spellCheck="false" value={modelo} onChange={ev => setModelo(ev.target.value)} placeholder={p.modeloPadrao || 'nome do modelo'} />
              <datalist id="ia-modelos">{p.modelos.map(m => <option key={m} value={m} />)}</datalist>
            </label>
            <div className="acoes-linha"><button type="submit" className="bt" disabled={indo || modelo.trim() === p.modelo}>Trocar o modelo</button></div>
          </form>
        </div>
      )}
    </Painel>
  )
}

export default function TelaIA() {
  const { pessoa } = useSessao()
  const e = useEstadoIA()
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const [teste, setTeste] = useState(false)
  const rodar = async f => {
    setErro(''); setTeste(false); setIndo(true)
    try { await f(); return true } catch (err) { setErro(String(err.message || err)); return false } finally { setIndo(false) }
  }
  const agir = (acao, corpo) => rodar(async () => guardar(pessoa.etiqueta, await postar(`/api/ia/${acao}`, corpo)))
  const testar = () => rodar(async () => { await postar('/api/ia/testar', {}); setTeste(true) })
  return (
    <TelaDeSistema aba="ia">
      {(erro || (e && e.erro)) && <p className="rc-erro" role="alert">{erro || e.erro}</p>}
      {!e && <p className="fraco">Lendo…</p>}
      {e && !e.erro && <><Ligar i={0} e={e} indo={indo} agir={agir} /><Provedor i={1} e={e} indo={indo} agir={agir} testar={testar} teste={teste} /></>}
    </TelaDeSistema>
  )
}
