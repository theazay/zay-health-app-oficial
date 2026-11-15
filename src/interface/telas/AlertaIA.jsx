// IA do Zay Health no app: o botão "explicar com IA" do alerta e o painel IA de Sistema.
// Regras da família (Timesheet docs/IA.md, Track ia.py) + a do Health:
// - a IA mora no RECEPTOR (porta 8810, /api/ia/*); a chave nunca chega ao navegador;
// - DESLIGADA por padrão — mesmo com chave, só funciona depois que o dono liga em Sistema
//   (dado de saúde sai da máquina; com o Ollama, não sai);
// - a IA devolve TEXTO: a chance e o nível continuam sendo os da conta local;
// - vai só o resumo (resumoParaIA): números arredondados do dia e dos 7 anteriores.
import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { resumoParaIA } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { Ic } from '../st/pecas.jsx'
import { Painel } from '../pecas.jsx'
import { useAlerta } from './Alerta.jsx'

const CAB = { 'Content-Type': 'application/json', 'X-Zay-Painel': '1' }

/* estado compartilhado (uma consulta para a tela inteira) */
let estado = null            // null = ainda não perguntou; { semReceptor } ; { configurada, ligada, ... }
const ouvintes = new Set()
const avisar = () => ouvintes.forEach(f => f())
export async function recarregarIA() {
  try {
    const r = await fetch('/api/ia/perfis', { headers: { 'X-Zay-Painel': '1' } })
    estado = r.ok ? await r.json() : { semReceptor: true, erro: `HTTP ${r.status}` }
  } catch {
    estado = { semReceptor: true }
  }
  avisar()
  return estado
}
export function useEstadoIA() {
  const e = useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => estado)
  useEffect(() => { if (estado === null) recarregarIA() }, [])
  return e
}
export async function postar(rota, corpo) {
  const r = await fetch(rota, { method: 'POST', headers: CAB, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`)
  return j
}

/* ------------------------------------------------------------ o botão do cartão */
export function BotaoIA() {
  const { ir } = useCentral()
  const e = useEstadoIA()
  const { ler, dia, modelo, marcas } = useAlerta()
  const [resp, setResp] = useState({ dia: null, texto: '', erro: '', carregando: false })
  if (!e) return null
  const pronta = e.configurada && e.ligada
  if (!pronta) {
    return (
      <p className="al-ia off">
        <Ic nome="mente" tam={14} />
        {e.semReceptor ? 'Explicar com IA: o receptor não está no ar.' : e.configurada ? 'IA desligada.' : 'IA não configurada.'}
        {!e.semReceptor && <button type="button" className="st-link" onClick={() => ir('sistema')}>Sistema <Ic nome="dir" tam={12} /></button>}
      </p>
    )
  }
  const doDia = resp.dia === dia
  const pedir = async () => {
    setResp({ dia, texto: '', erro: '', carregando: true })
    try {
      const j = await postar('/api/ia/explicar', { resumo: resumoParaIA(ler, dia, modelo, marcas) })
      setResp({ dia, texto: j.texto || '', erro: '', carregando: false })
    } catch (err) {
      setResp({ dia, texto: '', erro: String(err.message || err), carregando: false })
    }
  }
  return (
    <div className="al-ia">
      <button type="button" className="al-bt neutro" onClick={pedir} disabled={doDia && resp.carregando}>
        <Ic nome="mente" tam={14} /> {doDia && resp.carregando ? 'Pensando…' : doDia && resp.texto ? 'Explicar de novo' : 'Explicar com IA'}
      </button>
      <small className="fraco">{e.provedorRotulo || e.ativo} · {e.modelo}</small>
      {doDia && resp.erro && <p className="al-ia-erro">{resp.erro}</p>}
      {/* texto da IA é DADO: entra como texto puro (o React escapa), nunca como HTML */}
      {doDia && resp.texto && <p className="al-ia-texto">{resp.texto}</p>}
    </div>
  )
}

/* ------------------------------------------------------------ o painel de Sistema */
export function PainelIA({ i = 0 }) {
  const e = useEstadoIA()
  const [chave, setChave] = useState('')
  const [modeloTxt, setModeloTxt] = useState('')
  const [aviso, setAviso] = useState('')
  const agir = async (rota, corpo, ok) => {
    setAviso('')
    try { await postar(rota, corpo); await recarregarIA(); if (ok) setAviso(ok) } catch (err) { setAviso(String(err.message || err)) }
  }
  const ativo = e && e.perfis ? e.perfis.find(p => p.ativo) || e.perfis.find(p => p.id === e.ativo) : null
  return (
    <Painel i={i} titulo="IA" className="sis-ia"
      sub="opcional e desligada por padrão · explica o alerta do corpo em texto; a chance continua sendo a conta local">
      {!e ? <p className="fraco">Consultando o receptor…</p> : e.semReceptor ? (
        <p className="sis-ia-aviso"><Ic nome="sinal" tam={15} /> A IA mora no receptor (porta 8810), e ele não está no ar. Suba o receptor para configurar.</p>
      ) : (
        <>
          <div className="sis-ia-ligar">
            <button type="button" role="switch" aria-checked={!!e.ligada} className={`sis-chave ${e.ligada ? 'on' : ''}`}
              onClick={() => agir('/api/ia/ligar', { ligada: !e.ligada }, e.ligada ? 'IA desligada.' : 'IA ligada.')}>
              <i aria-hidden="true" />
            </button>
            <div>
              <b>{e.ligada ? 'Ligada' : 'Desligada'}</b>
              <p>Com a IA ligada, o botão "Explicar com IA" manda para o provedor escolhido só o resumo do dia:
                os 5 sinais (valor de hoje, o seu normal, quantos desvios) e a chance dos 7 dias anteriores, arredondados.
                Nada de nome, nada de medida bruta. Com o <b>Ollama</b>, nada sai deste computador.</p>
            </div>
          </div>
          <div className="sis-ia-perfis" role="radiogroup" aria-label="Provedor de IA">
            {(e.perfis || []).map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={p.ativo} className={`sis-ia-perfil ${p.ativo ? 'on' : ''}`}
                onClick={() => agir('/api/ia/selecao', { provedor: p.id })}>
                <b>{p.rotulo}</b>
                <small>{p.modelo || 'modelo a definir'}{p.host ? ` · ${p.host}` : ''}</small>
                <span className={`sis-ia-chave ${p.chaveOk ? 'ok' : ''}`}>{p.chaveOk ? (p.id === 'ollama' ? 'local, sem chave' : `chave ${p.mascara || 'guardada'}`) : 'sem chave'}</span>
              </button>
            ))}
          </div>
          {ativo && ativo.id !== 'ollama' && (
            <form className="sis-ia-form" onSubmit={ev => { ev.preventDefault(); agir('/api/ia/chave', { provedor: ativo.id, chave }, 'Chave guardada no Gerenciador de Credenciais do Windows.'); setChave('') }}>
              <label>Chave de {ativo.rotulo} <small>({ativo.chaveEnv})</small>
                <input type="password" autoComplete="off" value={chave} onChange={ev => setChave(ev.target.value)} placeholder={ativo.chaveOk ? 'guardada — cole outra para trocar' : 'cole a chave aqui'} />
              </label>
              <button type="submit" className="al-bt neutro" disabled={!chave.trim()}>Guardar</button>
              {ativo.chaveOk && <button type="button" className="al-bt neutro" onClick={() => agir('/api/ia/chave', { provedor: ativo.id, chave: '' }, 'Chave apagada.')}>Apagar</button>}
            </form>
          )}
          {ativo && (
            <form className="sis-ia-form" onSubmit={ev => { ev.preventDefault(); agir('/api/ia/modelo', { modelo: modeloTxt }, 'Modelo trocado.'); setModeloTxt('') }}>
              <label>Modelo <small>(vazio = o padrão do provedor)</small>
                <input list="sis-ia-modelos" value={modeloTxt} onChange={ev => setModeloTxt(ev.target.value)} placeholder={ativo.modelo || ''} />
                <datalist id="sis-ia-modelos">{(ativo.modelos || []).map(m => <option key={m} value={m} />)}</datalist>
              </label>
              <button type="submit" className="al-bt neutro">Trocar</button>
            </form>
          )}
          {aviso && <p className="sis-aviso" role="status">{aviso}</p>}
        </>
      )}
    </Painel>
  )
}
