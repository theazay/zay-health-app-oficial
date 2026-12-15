// ALIMENTAÇÃO E ÁGUA (1.1): o diário que o dono lança à mão — água por copo/garrafa, refeições
// em dois níveis (rápida: o que comeu, porção, qualidade; detalhada: alimentos e gramas da tabela
// embutida ou dos dele), metas, lembretes pelo horário/sono/alerta, padrões do histórico e a IA.
// A conta é src/motor/diario.js; a gravação é a ponte (gravarDiario → /api/diario).
import React, { useEffect, useMemo, useState } from 'react'
import {
  numero, metaAgua, aguaDoDia, refeicoesDoDia, totaisDe, kcalDaRefeicao, itemDe, janelaDoDia,
  ritmoAgua, lembretes, padroes, resumoDiarioParaIA, historicoDiario, tipoPelaHora, relogioDe,
  TIPOS_REFEICAO, NOME_TIPO, PORCOES, PADROES, MEDIDAS_PADRAO, MINIMO_PADRAO, buscarAlimentos, ALIMENTOS,
} from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { diaComAno } from '../dados.js'
import { Painel, Segmentos } from '../pecas.jsx'
import { Janela, Ic } from '../st/pecas.jsx'
import { useAlerta } from './Alerta.jsx'
import { useEstadoIA, postar } from './AlertaIA.jsx'

const pad = n => String(n).padStart(2, '0')
export function hojeLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const agoraMinDe = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
const L = ml => `${numero(ml / 1000, 1)} L`
const mlOuL = ml => (ml >= 1000 ? L(ml) : `${numero(ml)} ml`)
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const ALIMENTO_POR_ID = new Map(ALIMENTOS.map(a => [a.id, a]))
/** id do alimento novo nasce aqui (o receptor aceita [a-z0-9]): assim a tela o reencontra na volta. */
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

/** O relógio da tela: atualiza a cada minuto (os lembretes dependem da hora). */
function useAgora() {
  const [m, setM] = useState(agoraMinDe)
  useEffect(() => {
    const t = setInterval(() => setM(agoraMinDe()), 60000)
    return () => clearInterval(t)
  }, [])
  return m
}

/**
 * O dia do diário e tudo que sai dele. O "hoje" dos dados é o último dia com medida do relógio;
 * se o calendário já virou e o relógio ainda não mandou nada, o diário fica no dia de VERDADE
 * (dá para lançar a água de hoje antes de chegar qualquer medida).
 */
export function useDiario() {
  const { app } = useCentral()
  const { dados, noites, dias, dia, hoje, diario, gravarDiario } = app
  const { alerta } = useAlerta()
  const agora = useAgora()
  const real = hojeLocal()
  const diaD = dia === hoje && real > hoje ? real : dia
  const ehHoje = diaD === real
  const agoraMin = ehHoje ? agora : null
  const v = useMemo(() => {
    const meta = metaAgua(diario.metas, dados, diaD, dias)
    const agua = aguaDoDia(diario, diaD)
    const refs = refeicoesDoDia(diario, diaD)
    const jan = janelaDoDia(noites, diaD)
    const ritmo = agoraMin !== null ? ritmoAgua(meta.metaMl, agua.ml, agoraMin, jan) : null
    const lem = lembretes({ diario, dados, noites, dia: diaD, dias, agoraMin, alertaNivel: alerta.nivel })
    return { meta, agua, refs, jan, ritmo, lem, totais: totaisDe(refs) }
  }, [diario, dados, noites, dias, diaD, agoraMin, alerta.nivel])
  return { ...v, app, diaD, ehHoje, agoraMin, alertaNivel: alerta.nivel, diario, gravarDiario, dados, noites, dias }
}

/** Gravar com aviso de erro na tela (o receptor recusa o que não é válido). */
function useGravar() {
  const { gravarDiario } = useCentral().app
  const [erro, setErro] = useState('')
  const gravar = async (acao, dados) => {
    setErro('')
    try { return await gravarDiario(acao, dados) } catch (e) { setErro(String(e.message || e)); return null }
  }
  return { gravar, erro, setErro }
}

/* ------------------------------------------------------------- água: botões rápidos */
function BotoesAgua({ miudo }) {
  const { diaD, ehHoje, agoraMin } = useDiario()
  const { gravar, erro } = useGravar()
  const [outro, setOutro] = useState('')
  const hora = ehHoje ? relogioDe(agoraMin) : '12:00'
  const somar = ml => gravar('agua', { dia: diaD, hora, ml })
  const ml = Number(outro)
  return (
    <div className="ali-agua-bts">
      <button type="button" className="al-bt neutro" onClick={() => somar(250)}><Ic nome="gota" tam={14} /> Copo · 250 ml</button>
      <button type="button" className="al-bt neutro" onClick={() => somar(500)}><Ic nome="gota" tam={14} /> Garrafa · 500 ml</button>
      {!miudo && (
        <form className="ali-outro" onSubmit={e => { e.preventDefault(); if (ml >= 10 && ml <= 3000) { somar(Math.round(ml)); setOutro('') } }}>
          <input inputMode="numeric" aria-label="Outra quantidade em ml" placeholder="outro (ml)" value={outro}
            onChange={e => setOutro(e.target.value.replace(/\D/g, '').slice(0, 4))} />
          <button type="submit" className="al-bt neutro" disabled={!(ml >= 10 && ml <= 3000)}>Somar</button>
        </form>
      )}
      {erro && <p className="ali-erro" role="alert">{erro}</p>}
    </div>
  )
}

/** Barra da água: o bebido, a meta e (hoje) o marcador de onde já devia estar. */
function BarraAgua({ ml, meta, esperado }) {
  const fr = Math.min(1, meta ? ml / meta : 0)
  return (
    <div className="ali-barra" role="img" aria-label={`${L(ml)} de ${L(meta)}`}>
      <i className="ali-barra-cheia" style={{ width: `${fr * 100}%` }} />
      {Number.isFinite(esperado) && esperado > 0 && esperado < meta && (
        <i className="ali-barra-ritmo" style={{ left: `${(esperado / meta) * 100}%` }} title={`ritmo: ${L(esperado)} até agora`} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------- o cartão da Central */
export function AguaCartao() {
  const { ir } = useCentral()
  const { meta, agua, ritmo, lem, refs, diaD, ehHoje } = useDiario()
  const proximo = lem.find(l => l.tom === 'aviso') || lem[0]
  return (
    <Janela nome="Água e refeições" className="st-agua" ordem={2}
      sub={`${refs.length} ${refs.length === 1 ? 'refeição registrada' : 'refeições registradas'}${ehHoje ? ' hoje' : ` em ${diaComAno(diaD)}`}`}
      acao={<button type="button" className="st-link" onClick={() => ir('alimentacao')}>diário <Ic nome="dir" tam={13} /></button>}>
      <div className="ali-cab">
        <span className="ali-grande num">{mlOuL(agua.ml)}</span>
        <span className="fraco num">de {L(meta.metaMl)}</span>
      </div>
      <BarraAgua ml={agua.ml} meta={meta.metaMl} esperado={ritmo?.esperadoMl} />
      <BotoesAgua miudo />
      {proximo && <p className={`ali-lembrete tom-${proximo.tom}`}>{proximo.texto}</p>}
    </Janela>
  )
}

/* ------------------------------------------------------------- painel: água */
function PainelAgua({ i }) {
  const { meta, agua, ritmo, diaD, ehHoje } = useDiario()
  const { gravar } = useGravar()
  const { ir } = useCentral()
  const [metas, setMetas] = useState(false)
  return (
    <Painel i={i} titulo="Água" className="ali-painel-agua"
      sub={meta.modo === 'fixa' ? 'meta fixa que você escolheu'
        : `${numero(meta.mlKg)} ml por kg${meta.pesoKg ? ` · ${numero(meta.pesoKg, 1)} kg${meta.pesoDia ? ` (${meta.pesoDe === 'manual' ? 'seu registro' : 'app Saúde'}, ${diaComAno(meta.pesoDia)})` : ''}` : ' · sem peso: 2,5 L de partida'}${meta.extraMl ? ` + ${mlOuL(meta.extraMl)} do treino` : ''}`}
      acao={<span className="ps-acoes">{meta.modo === 'peso' && <button type="button" className="st-link" onClick={() => ir('perfil')}>peso</button>}
        <button type="button" className="st-link" onClick={() => setMetas(x => !x)}>{metas ? 'fechar metas' : 'metas'}</button></span>}>
      {metas && <FormMetas fechar={() => setMetas(false)} />}
      <div className="ali-cab">
        <span className="ali-grande num">{mlOuL(agua.ml)}</span>
        <span className="fraco num">de {L(meta.metaMl)} · {Math.round((agua.ml / meta.metaMl) * 100)}%</span>
      </div>
      <BarraAgua ml={agua.ml} meta={meta.metaMl} esperado={ritmo?.esperadoMl} />
      {ritmo && (
        <p className="fraco ali-ritmo">
          {ritmo.faltaAgoraMl > 0 ? <>No ritmo, você já estaria em <b className="num">{L(ritmo.esperadoMl)}</b>. </> : <>Em dia com o ritmo. </>}
          A meta fecha às <b className="num">{relogioDe(ritmo.ateMin)}</b>, 2 h antes da sua hora de deitar.
        </p>
      )}
      <BotoesAgua />
      {agua.lista.length > 0 && (
        <ul className="ali-lista-agua" aria-label={`Água em ${diaComAno(diaD)}`}>
          {agua.lista.map(a => (
            <li key={a.id}>
              <span className="num">{a.hora}</span><b className="num">{mlOuL(a.ml)}</b>
              <button type="button" className="bt-ic" aria-label={`Apagar ${a.ml} ml das ${a.hora}`} onClick={() => gravar('apagar-agua', { id: a.id })}><Ic nome="lixo" tam={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {!ehHoje && <p className="fraco ali-nota">Lançando em {diaComAno(diaD)} (dia que já passou): a hora entra como 12:00.</p>}
    </Painel>
  )
}

function FormMetas({ fechar }) {
  const { diario } = useDiario()
  const { gravar, erro } = useGravar()
  const m = diario.metas || {}
  const [f, setF] = useState({
    aguaModo: m.aguaModo || 'peso', aguaMlKg: String(m.aguaMlKg ?? 35), aguaFixaMl: String(m.aguaFixaMl ?? 3000),
    pesoKg: m.pesoKg ? String(m.pesoKg).replace('.', ',') : '', extraTreinoMl: String(m.extraTreinoMl ?? 500),
    kcalMeta: m.kcalMeta ? String(m.kcalMeta) : '',
  })
  const n = s => (s === '' ? null : Number(String(s).replace(',', '.')))
  const salvar = async e => {
    e.preventDefault()
    const r = await gravar('metas', {
      aguaModo: f.aguaModo, aguaMlKg: n(f.aguaMlKg), aguaFixaMl: n(f.aguaFixaMl), pesoKg: n(f.pesoKg),
      extraTreinoMl: n(f.extraTreinoMl), kcalMeta: n(f.kcalMeta),
    })
    if (r) fechar()
  }
  const campo = (k, rot, dica) => (
    <label>{rot}{dica && <small> {dica}</small>}
      <input inputMode="decimal" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value.replace(/[^\d,.]/g, '').slice(0, 6) })} />
    </label>
  )
  return (
    <form className="ali-metas" onSubmit={salvar}>
      <Segmentos miudo rotulo="Como calcular a meta de água" valor={f.aguaModo} aoMudar={v => setF({ ...f, aguaModo: v })}
        opcoes={[{ id: 'peso', rotulo: 'Pelo peso e treino' }, { id: 'fixa', rotulo: 'Meta fixa' }]} />
      <div className="ali-metas-campos">
        {f.aguaModo === 'peso' ? (
          <>
            {campo('aguaMlKg', 'ml por kg', '(20–60; comum: 30–35)')}
            {m.pesoKg ? campo('pesoKg', 'Peso fixo (kg)', '(apague para usar o registrado)') : null}
            {campo('extraTreinoMl', 'Extra por 30 min de treino (ml)')}
          </>
        ) : campo('aguaFixaMl', 'Meta de água (ml)', '(500–8000)')}
        {campo('kcalMeta', 'Meta de calorias (kcal)', '(opcional)')}
      </div>
      <div className="acoes-linha">
        <button type="submit" className="al-bt bem on">Guardar metas</button>
        <button type="button" className="al-bt neutro" onClick={fechar}>Cancelar</button>
      </div>
      {erro && <p className="ali-erro" role="alert">{erro}</p>}
      <p className="fraco ali-nota">Referência geral para adultos, não prescrição: quem tem orientação médica (rins, coração) segue a dela.</p>
    </form>
  )
}

/* ------------------------------------------------------------- painel: lembretes + IA */
function PainelLembretes({ i }) {
  const { lem, ehHoje } = useDiario()
  return (
    <Painel i={i} titulo={ehHoje ? 'Para bater as metas hoje' : 'Balanço do dia'} sub="pelo horário, pelo seu sono e pelo alerta do corpo">
      {!lem.length ? <p className="fraco">Nada a lembrar por enquanto.</p> : (
        <ul className="ali-lembretes">
          {lem.map(l => <li key={l.id} className={`tom-${l.tom}`}>{l.texto}</li>)}
        </ul>
      )}
      <BotaoIADiario />
    </Painel>
  )
}

function BotaoIADiario() {
  const { ir } = useCentral()
  const e = useEstadoIA()
  const d = useDiario()
  const [resp, setResp] = useState({ dia: null, texto: '', erro: '', carregando: false })
  if (!e || e.semReceptor) return null
  if (!(e.configurada && e.ligada)) {
    return (
      <p className="al-ia off">
        <Ic nome="mente" tam={14} />
        {e.semReceptor ? 'Comentar com IA: o receptor não está no ar.' : e.configurada ? 'IA desligada.' : 'IA não configurada.'}
        {!e.semReceptor && <button type="button" className="st-link" onClick={() => ir('sistema')}>Sistema <Ic nome="dir" tam={12} /></button>}
      </p>
    )
  }
  const doDia = resp.dia === d.diaD
  const pedir = async () => {
    setResp({ dia: d.diaD, texto: '', erro: '', carregando: true })
    try {
      const resumo = resumoDiarioParaIA({ diario: d.diario, dados: d.dados, noites: d.noites, dia: d.diaD, dias: d.dias, agoraMin: d.agoraMin, alertaNivel: d.alertaNivel })
      const j = await postar('/api/ia/diario', { resumo })
      setResp({ dia: d.diaD, texto: j.texto || '', erro: '', carregando: false })
    } catch (err) {
      setResp({ dia: d.diaD, texto: '', erro: String(err.message || err), carregando: false })
    }
  }
  return (
    <div className="al-ia">
      <button type="button" className="al-bt neutro" onClick={pedir} disabled={doDia && resp.carregando}>
        <Ic nome="mente" tam={14} /> {doDia && resp.carregando ? 'Pensando…' : doDia && resp.texto ? 'Comentar de novo' : 'Comentar o dia com IA'}
      </button>
      <small className="fraco">{e.provedorRotulo || e.ativo} · {e.modelo} · vai só o resumo em números, nunca o que você escreveu</small>
      {doDia && resp.erro && <p className="al-ia-erro">{resp.erro}</p>}
      {doDia && resp.texto && <p className="al-ia-texto">{resp.texto}</p>}
    </div>
  )
}

/* ------------------------------------------------------------- painel: refeições */
function PainelRefeicoes({ i }) {
  const { refs, totais, diaD, diario } = useDiario()
  const [editando, setEditando] = useState(null)      // null | 'nova' | refeição
  useEffect(() => { setEditando(null) }, [diaD])
  const kcalMeta = diario.metas?.kcalMeta
  return (
    <Painel i={i} titulo="Refeições" className="ali-painel-ref"
      sub={totais ? `${numero(totais.kcal)} kcal detalhadas${kcalMeta ? ` de ${numero(kcalMeta)}` : ''} · P ${numero(totais.prot)} g · C ${numero(totais.carb)} g · G ${numero(totais.gord)} g` : 'rápida (o que comeu) ou detalhada (alimentos e gramas)'}
      acao={editando ? null : <button type="button" className="al-bt bem on" onClick={() => setEditando('nova')}><Ic nome="mais" tam={14} /> Registrar refeição</button>}>
      {editando && <FormRefeicao inicial={editando === 'nova' ? null : editando} fechar={() => setEditando(null)} />}
      {!refs.length && !editando ? <p className="fraco">Nenhuma refeição registrada em {diaComAno(diaD)}.</p> : (
        <ul className="ali-refs">
          {refs.map(r => {
            const kcal = kcalDaRefeicao(r)
            return (
              <li key={r.id} className={editando && editando.id === r.id ? 'editando' : ''}>
                <button type="button" className="ali-ref" onClick={() => setEditando(r)} aria-label={`Editar ${NOME_TIPO[r.tipo]} das ${r.hora}`}>
                  <span className="ali-ref-quando"><b>{NOME_TIPO[r.tipo]}</b><span className="num">{r.hora}</span></span>
                  <span className="ali-ref-o-que">{r.descricao || r.itens.map(it => it.nome).join(', ')}</span>
                  <span className="ali-ref-tags">
                    {r.porcao && <span className={`ali-tag porcao-${r.porcao}`}>{PORCOES.find(p => p.id === r.porcao).rotulo}</span>}
                    {r.qualidade ? <span className="ali-tag" title="qualidade que você deu">{'●'.repeat(r.qualidade)}{'○'.repeat(5 - r.qualidade)}</span> : null}
                    {kcal !== null && <span className="ali-tag num">{numero(kcal)} kcal</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Painel>
  )
}

function FormRefeicao({ inicial, fechar }) {
  const { diaD, ehHoje, agoraMin, diario } = useDiario()
  const { gravar, erro, setErro } = useGravar()
  const horaPadrao = ehHoje ? relogioDe(agoraMin) : '12:00'
  const [f, setF] = useState(() => inicial ? { ...inicial, qualidade: inicial.qualidade ?? null } : {
    dia: diaD, hora: horaPadrao, tipo: tipoPelaHora(ehHoje ? agoraMin : 12 * 60), descricao: '', porcao: 'normal', qualidade: null, itens: [],
  })
  const [detalhar, setDetalhar] = useState(() => !!(inicial && inicial.itens.length))
  const [apagar, setApagar] = useState(false)
  const horaOk = RE_HORA.test(f.hora)
  const salvar = async e => {
    e.preventDefault()
    if (!horaOk) { setErro('hora no formato 12:30'); return }
    const r = await gravar('refeicao', { ...f, dia: inicial ? inicial.dia : diaD, itens: detalhar ? f.itens : [] })
    if (r) fechar()
  }
  const tot = totaisDe([{ itens: detalhar ? f.itens : [] }])
  return (
    <form className="ali-form" onSubmit={salvar}>
      <div className="ali-form-linha">
        <Segmentos miudo rotulo="Refeição" valor={f.tipo} aoMudar={v => setF({ ...f, tipo: v })}
          opcoes={TIPOS_REFEICAO.map(t => ({ id: t.id, rotulo: t.rotulo }))} />
        <label className="ali-hora">às
          <input value={f.hora} inputMode="numeric" aria-label="Hora (HH:MM)" aria-invalid={!horaOk}
            onChange={e => {
              let v = e.target.value.replace(/[^\d:]/g, '').slice(0, 5)
              if (/^\d{3,4}$/.test(v)) v = `${v.slice(0, v.length - 2).padStart(2, '0')}:${v.slice(-2)}`
              setF({ ...f, hora: v })
            }} />
        </label>
      </div>
      <label className="ali-desc">O que você comeu
        <input value={f.descricao} maxLength={300} placeholder="ex.: arroz, feijão, frango grelhado e salada"
          onChange={e => setF({ ...f, descricao: e.target.value })} />
      </label>
      <div className="ali-form-linha">
        <div className="ali-campo"><span>Porção</span>
          <Segmentos miudo rotulo="Porção" valor={f.porcao} aoMudar={v => setF({ ...f, porcao: v })} opcoes={PORCOES} />
        </div>
        <div className="ali-campo"><span>Qualidade, para você</span>
          <div className="ali-notas" role="radiogroup" aria-label="Qualidade de 1 a 5">
            {[1, 2, 3, 4, 5].map(q => (
              <button key={q} type="button" role="radio" aria-checked={f.qualidade === q} aria-label={`${q} de 5`}
                className={f.qualidade !== null && q <= f.qualidade ? 'on' : ''}
                onClick={() => setF({ ...f, qualidade: f.qualidade === q ? null : q })}>{q}</button>
            ))}
            <small className="fraco">1 besteira · 5 caprichada</small>
          </div>
        </div>
      </div>
      <button type="button" className="st-link ali-detalhar" aria-expanded={detalhar} onClick={() => setDetalhar(x => !x)}>
        <Ic nome={detalhar ? 'baixo' : 'dir'} tam={13} /> {detalhar ? 'Detalhando alimentos e gramas' : 'Detalhar alimentos (calorias e macros)'}
      </button>
      {detalhar && <Itens itens={f.itens} mudar={itens => setF({ ...f, itens })} meus={diario.alimentos || []} />}
      {detalhar && tot && (
        <p className="ali-total num">Total: <b>{numero(tot.kcal)} kcal</b> · proteína {numero(tot.prot)} g · carboidrato {numero(tot.carb)} g · gordura {numero(tot.gord)} g</p>
      )}
      <div className="acoes-linha">
        <button type="submit" className="al-bt bem on">{inicial ? 'Guardar' : 'Registrar'}</button>
        <button type="button" className="al-bt neutro" onClick={fechar}>Cancelar</button>
        {inicial && (apagar
          ? <button type="button" className="al-bt mal on" onClick={async () => { if (await gravar('apagar-refeicao', { id: inicial.id })) fechar() }}>Confirmar: apagar</button>
          : <button type="button" className="al-bt mal" onClick={() => setApagar(true)}>Apagar</button>)}
      </div>
      {erro && <p className="ali-erro" role="alert">{erro}</p>}
    </form>
  )
}

function Itens({ itens, mudar, meus }) {
  const [q, setQ] = useState('')
  const [novo, setNovo] = useState(false)
  const achados = useMemo(() => buscarAlimentos(q, meus), [q, meus])
  const porId = id => meus.find(a => a.id === id) || ALIMENTO_POR_ID.get(id)
  const por = a => { mudar([...itens, itemDe(a, a.porcoes?.[0]?.gramas || 100)]); setQ('') }
  const gramas = (k, g) => {
    const it = itens[k]
    const a = porId(it.alimento)
    const novoItem = a ? itemDe(a, g) : { ...it, gramas: g }
    mudar(itens.map((x, j) => (j === k ? novoItem : x)))
  }
  return (
    <div className="ali-itens">
      {itens.length > 0 && (
        <ul className="ali-itens-lista">
          {itens.map((it, k) => {
            const a = porId(it.alimento)
            return (
              <li key={k}>
                <span className="ali-item-nome">{it.nome}</span>
                <label className="ali-item-g"><input inputMode="decimal" aria-label={`Gramas de ${it.nome}`} value={String(it.gramas).replace('.', ',')}
                  onChange={e => { const g = Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')); if (g > 0 && g <= 5000) gramas(k, g) }} /> g</label>
                <span className="ali-item-porcoes">
                  {(a?.porcoes || []).map(p => (
                    <button key={p.rotulo} type="button" className="ali-chip" title={`${p.rotulo} = ${p.gramas} g`}
                      onClick={() => gramas(k, it.gramas === p.gramas ? p.gramas * 2 : p.gramas)}>{p.rotulo}</button>
                  ))}
                </span>
                <span className="ali-item-kcal num">{numero(it.kcal)} kcal</span>
                <button type="button" className="bt-ic" aria-label={`Tirar ${it.nome}`} onClick={() => mudar(itens.filter((_, j) => j !== k))}><Ic nome="fechar" tam={14} /></button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="ali-busca">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="procurar alimento (ex.: feijão, pão francês, banana)" aria-label="Procurar alimento" />
        {q.trim() && (
          <ul className="ali-achados" role="listbox" aria-label="Alimentos encontrados">
            {achados.map(a => (
              <li key={a.id}><button type="button" onClick={() => por(a)}>
                <span>{a.nome}</span><small className="fraco">{a.meu ? 'meu' : a.grupo} · {numero(a.kcal)} kcal/100 g</small>
              </button></li>
            ))}
            <li><button type="button" className="ali-cadastrar" onClick={() => setNovo(true)}>
              <Ic nome="mais" tam={13} /> {achados.length ? 'Não é nenhum desses: cadastrar' : 'Não achei: cadastrar'} “{q.trim()}”
            </button></li>
          </ul>
        )}
      </div>
      {novo && <FormAlimento nome={q.trim()} fechar={a => { setNovo(false); if (a) por(a) }} />}
      <p className="fraco ali-nota">Valores aproximados por 100 g (ordem de grandeza das tabelas de composição, como a TACO); preparo e marca mudam o número. Para precisão, cadastre com o rótulo.</p>
    </div>
  )
}

function FormAlimento({ nome, fechar }) {
  const { gravar, erro } = useGravar()
  const [f, setF] = useState({ nome, kcal: '', prot: '', carb: '', gord: '', porcao: '', porcaoG: '' })
  const n = s => Number(String(s).replace(',', '.')) || 0
  const salvar = async () => {
    const porcoes = f.porcao.trim() && n(f.porcaoG) > 0 ? [{ rotulo: f.porcao.trim(), gramas: n(f.porcaoG) }] : []
    const id = novoId()
    const r = await gravar('alimento', { id, nome: f.nome, kcal: n(f.kcal), prot: n(f.prot), carb: n(f.carb), gord: n(f.gord), porcoes })
    if (r) fechar(r.alimentos.find(a => a.id === id) || null)
  }
  const campo = (k, rot, larga) => (
    <label className={larga ? 'larga' : ''}>{rot}
      <input value={f[k]} inputMode={larga ? undefined : 'decimal'} onChange={e => setF({ ...f, [k]: larga ? e.target.value : e.target.value.replace(/[^\d,.]/g, '').slice(0, 6) })} />
    </label>
  )
  // não é <form>: mora dentro do formulário da refeição (form dentro de form não vale)
  return (
    <div className="ali-novo" role="group" aria-label="Cadastrar alimento">
      <p className="ali-novo-tit">Meu alimento <small className="fraco">valores por 100 g (o rótulo traz)</small></p>
      <div className="ali-novo-campos">
        {campo('nome', 'Nome', true)}
        {campo('kcal', 'kcal')}{campo('prot', 'Proteína (g)')}{campo('carb', 'Carboidrato (g)')}{campo('gord', 'Gordura (g)')}
        {campo('porcao', 'Porção (opcional)', true)}{campo('porcaoG', 'gramas da porção')}
      </div>
      <div className="acoes-linha">
        <button type="button" className="al-bt bem on" onClick={salvar}>Cadastrar e usar</button>
        <button type="button" className="al-bt neutro" onClick={() => fechar(null)}>Cancelar</button>
      </div>
      {erro && <p className="ali-erro" role="alert">{erro}</p>}
    </div>
  )
}

/* ------------------------------------------------------------- painel: padrões */
function PainelPadroes({ i }) {
  const d = useDiario()
  const p = useMemo(() => padroes({ diario: d.diario, dados: d.dados, noites: d.noites, dias: d.dias }), [d.diario, d.dados, d.noites, d.dias])
  return (
    <Painel i={i} titulo="O que o seu histórico mostra" sub="o diário cruzado com o sono e a manhã seguinte · correlação, não causa">
      {p.padroes.length ? (
        <ul className="ali-padroes">
          {p.padroes.slice(0, 5).map(x => {
            const M = MEDIDAS_PADRAO[x.medida]
            const fmt = v => `${numero(v, M.casas)} ${M.un}`
            return (
              <li key={`${x.chave}-${x.medida}`} className={x.pior ? 'pior' : 'melhor'}>
                <b>{PADROES[x.chave].nome}</b> <small className="fraco">({PADROES[x.chave].descricao})</small>
                <span>{x.medida === 'sono' ? 'Sono da noite seguinte' : `${x.medida} na manhã seguinte`}: <b className="num">{fmt(x.comPadrao)}</b> contra <b className="num">{fmt(x.semPadrao)}</b> nos outros dias
                  <small className="fraco num"> · {x.diasCom} × {x.diasSem} dias</small></span>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="fraco">
          {p.diasComDiario < 2 * MINIMO_PADRAO
            ? `Com ${numero(p.diasComDiario)} ${p.diasComDiario === 1 ? 'dia' : 'dias'} de diário ainda não dá para ver padrão. A partir de uns ${2 * MINIMO_PADRAO} dias (e pelo menos ${MINIMO_PADRAO} de cada lado), o app compara jantar tarde, pouca água e noite pesada com o seu sono e a sua HRV.`
            : 'Ainda nenhum padrão claro: jantar tarde, pouca água e noite pesada não mudaram o seu sono nem a sua HRV além do normal.'}
        </p>
      )}
    </Painel>
  )
}

/* ------------------------------------------------------------- painel: 14 dias */
function PainelHistorico({ i }) {
  const d = useDiario()
  const { setDia } = d.app
  const h = useMemo(() => historicoDiario({ diario: d.diario, dados: d.dados, dia: d.diaD, dias: d.dias, n: 14 }), [d.diario, d.dados, d.diaD, d.dias])
  const max = Math.max(...h.map(x => Math.max(x.ml, x.metaMl)), 1)
  const batidas = h.filter(x => x.ml >= x.metaMl).length
  return (
    <Painel i={i} titulo="Últimos 14 dias" sub={`meta de água batida em ${batidas} de 14 · os pontos são as refeições registradas`}>
      <div className="ali-hist" role="list">
        {h.map(x => (
          <button key={x.dia} type="button" role="listitem" className={`ali-hist-dia ${x.dia === d.diaD ? 'atual' : ''} ${x.ml >= x.metaMl ? 'batida' : ''}`}
            onClick={() => d.dias.includes(x.dia) && setDia(x.dia)} aria-label={`${diaComAno(x.dia)}: ${L(x.ml)} de ${L(x.metaMl)}, ${x.refeicoes} refeições`}
            title={`${diaComAno(x.dia)} · ${L(x.ml)} de ${L(x.metaMl)} · ${x.refeicoes} refeições`}>
            <span className="ali-hist-col">
              <i className="ali-hist-meta" style={{ bottom: `${(x.metaMl / max) * 100}%` }} />
              <i className="ali-hist-agua" style={{ height: `${(x.ml / max) * 100}%` }} />
            </span>
            <span className="ali-hist-ref" aria-hidden="true">{'•'.repeat(Math.min(x.refeicoes, 5))}</span>
            <small className="num">{x.dia.slice(8)}</small>
          </button>
        ))}
      </div>
    </Painel>
  )
}

/* ------------------------------------------------------------- a tela */
export default function TelaAlimentacao() {
  const { diaD, ehHoje, app } = useDiario()
  return (
    <div className="tela tela-alimentacao">
      <header className="tela-topo">
        <p className="rotulo-sis">Alimentação</p>
        <h2 className="tela-titulo">Água e refeições · {ehHoje ? 'hoje' : diaComAno(diaD)}</h2>
        {diaD !== app.dia && <p className="fraco ali-nota">O relógio ainda não mandou medidas de hoje; o diário já está no dia de hoje.</p>}
      </header>
      <div className="duas">
        <PainelAgua i={0} />
        <PainelLembretes i={1} />
      </div>
      <PainelRefeicoes i={2} />
      <div className="duas">
        <PainelPadroes i={3} />
        <PainelHistorico i={4} />
      </div>
    </div>
  )
}

