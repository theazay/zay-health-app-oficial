// IDADE BIOLÓGICA (1.5): o número, a margem de erro, a conta inteira e o que ficou de fora. A conta é
// de src/motor/idade.js; aqui só se mostra. É estimativa a partir de estudos de população, e a tela
// diz isso onde o número aparece, não numa letra miúda escondida.
import React, { useMemo, useRef, useState } from 'react'
import { CAMPOS, DE_FORA, FONTES, diaCurto, historicoDaIdade, idadeBiologica, mediana, numero, pesoAte, somarDias } from '../../nucleo/consultas.js'
import { Janela, Vazio, useStatus } from '../st/pecas.jsx'
import { LeituraGrafico, useLargura } from '../pecas.jsx'
import { diaAno, fmtValor } from '../st/dados.js'
import './idade.css'

const ok = Number.isFinite
const anos = (v, casas = 1) => `${numero(Math.abs(v), casas)} ${Math.abs(v) >= 0.95 && Math.abs(v) < 1.05 ? 'ano' : 'anos'}`

/** O peso que vale em `dia`: o medido há até 90 dias; senão o digitado em Alimentação; senão o velho. */
export function pesoEm(app, dia) {
  const medido = pesoAte(app.dados, dia, app.dias)
  const ha = medido ? Math.round((Date.parse(dia) - Date.parse(medido.dia)) / 864e5) : null
  if (medido && ha <= 90) return { valor: medido.kg, dia: medido.dia, ha }
  const digitado = app.diario && app.diario.metas && app.diario.metas.pesoKg
  if (ok(digitado)) return { valor: digitado, dia: null, ha: 0 }
  return medido ? { valor: medido.kg, dia: medido.dia, ha } : null
}

export function useIdade(app) {
  const { dados, noites, dia } = app
  const perfil = app.diario && app.diario.perfil
  return useMemo(() => idadeBiologica(dados, noites, dia, perfil, pesoEm(app, dia)), [app, dados, noites, dia, perfil])
}

function Perfil({ fechar }) {
  const { app } = useStatus()
  const p = (app.diario && app.diario.perfil) || {}
  const altura = ok(p.alturaCm) ? p.alturaCm : (Object.keys(app.dados.dias).sort().reverse().map(d => app.dados.dias[d].alturaCm).find(ok))
  const [f, setF] = useState({ nascimento: p.nascimento || '', sexo: p.sexo || '', alturaCm: altura ? String(Math.round(altura)) : '' })
  const [erro, setErro] = useState('')
  const salvar = async e => {
    e.preventDefault()
    setErro('')
    if (!f.nascimento) return setErro('Preencha a data de nascimento.')
    if (!f.sexo) return setErro('Escolha qual tabela de referência usar.')
    try {
      await app.gravarDiario('perfil', { nascimento: f.nascimento, sexo: f.sexo, alturaCm: f.alturaCm ? Number(f.alturaCm) : null })
      if (fechar) fechar()
    } catch (x) { setErro(String(x.message || x)) }
    return undefined
  }
  return (
    <form className="ali-metas id-form" onSubmit={salvar}>
      <div className="ali-metas-campos">
        <label>Nascimento
          <input type="date" value={f.nascimento} min="1920-01-01" max={app.hoje} onChange={e => setF({ ...f, nascimento: e.target.value })} />
        </label>
        <div className="id-sexo" role="radiogroup" aria-label="Tabela de referência">
          <span>Tabela de referência</span>
          <div className="st-chaves">
            {[['M', 'Masculina'], ['F', 'Feminina']].map(([id, nome]) => (
              <button key={id} type="button" role="radio" aria-checked={f.sexo === id} className={f.sexo === id ? 'ativo' : ''} onClick={() => setF({ ...f, sexo: id })}>{nome}</button>
            ))}
          </div>
        </div>
        <label>Altura (cm)
          <input inputMode="numeric" value={f.alturaCm} onChange={e => setF({ ...f, alturaCm: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
        </label>
      </div>
      <div className="acoes-linha">
        <button type="submit" className="al-bt bem on">Calcular</button>
        {fechar ? <button type="button" className="al-bt neutro" onClick={fechar}>Cancelar</button> : null}
      </div>
      {erro && <p className="ali-erro" role="alert">{erro}</p>}
      <p className="fraco ali-nota">Fica só no seu diário, no mesmo lugar dos outros dados. O peso vem do app Saúde ou de Alimentação · metas.</p>
    </form>
  )
}

function Historico({ pontos, aoEscolher }) {
  const svg = useRef(null)
  const [, W] = useLargura(560, svg)
  const [mira, setMira] = useState(null)
  const H = 210
  const [L, R, T, B] = [40, 16, 12, 24]
  const vs = pontos.flatMap(p => [p.bio, p.idade])
  const lo = Math.floor(Math.min(...vs) - 1.5)
  const hi = Math.ceil(Math.max(...vs) + 1.5)
  const x = i => L + (i / (pontos.length - 1)) * (W - L - R)
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const linha = k => pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join('')
  const p = mira === null ? null : pontos[mira]
  const marcas = []
  const passo = hi - lo > 16 ? 5 : hi - lo > 7 ? 2 : 1
  for (let v = Math.ceil(lo / passo) * passo; v <= hi; v += passo) marcas.push(v)
  return (
    <div className="st-grafico">
      <LeituraGrafico className="st-grafico-leitura" ativa={!!p} svg={svg} fx={p ? x(mira) / W : 0} repouso="linha = biológica · tracejado = calendário · clique para abrir o dia">
        {p && <><b>{diaAno(p.dia)}</b><strong>{numero(p.bio, 1)} anos</strong><span>{p.fatores.length} fatores medidos</span></>}
      </LeituraGrafico>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width="100%" height={H} className="st-grafico-svg id-clicavel" role="img" aria-label="Idade biológica mês a mês" onPointerLeave={() => setMira(null)}>
        {marcas.map(v => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="st-g-grade" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="st-g-eixo">{v}</text></g>
        ))}
        <path d={linha('idade')} className="st-g-normal-curva" />
        <path d={linha('bio')} className="st-g-linha" />
        {pontos.map((q, i) => <circle key={q.dia} cx={x(i)} cy={y(q.bio)} r={i === mira ? 5 : 3.2} className="st-g-ponto-forte" />)}
        {pontos.map((q, i) => ((pontos.length - 1 - i) % (W < 620 ? 3 : 2) === 0 ? <text key={q.dia} x={x(i)} y={H - 6} textAnchor="middle" className="st-g-eixo">{diaCurto(q.dia)}</text> : null))}
        {pontos.map((q, i) => (
          <rect key={`a${q.dia}`} x={x(i) - (W - L - R) / pontos.length / 2} width={(W - L - R) / pontos.length} y="0" height={H} fill="transparent"
            onPointerEnter={() => setMira(i)} onClick={() => aoEscolher(q.dia)} />
        ))}
      </svg>
    </div>
  )
}

const valorDe = f => `${numero(f.valor, f.casas)}${f.un ? ` ${f.un}` : ''}`

function Fatores({ r }) {
  const maior = Math.max(1, ...r.fatores.map(f => Math.abs(f.anos)))
  return (
    <ul className="id-fatores">
      {r.fatores.map(f => {
        const tom = f.anos > 0.15 ? 'contra' : f.anos < -0.15 ? 'favor' : 'neutro'
        const [fonte, url] = FONTES[f.fonte]
        return (
          <li key={f.id} className={`id-${tom}`}>
            <span className="id-f-nome">{f.nome}</span>
            <span className="id-f-val num">{valorDe(f)}<small>{f.refNome} {numero(f.ref, f.casas)}</small></span>
            <span className="id-f-barra" aria-hidden="true"><i style={{ '--w': `${((Math.abs(f.anos) / maior) * 50).toFixed(1)}%` }} className={f.anos < 0 ? 'esq' : 'dir'} /></span>
            <span className="id-f-anos num">{tom === 'neutro' ? '0' : `${f.anos > 0 ? '+' : '−'}${numero(Math.abs(f.anos), 1)}`}</span>
            <span className="id-f-dica">
              {f.velho ? `Medida de ${diaAno(f.medidoEm)}: antiga, conta pela metade. ` : f.medidoEm ? `Medida de ${diaAno(f.medidoEm)}. ` : f.n ? `${f.n} ${f.unN}. ` : ''}
              {f.dica[0].toUpperCase()}{f.dica.slice(1)}. <a href={url} target="_blank" rel="noreferrer">{fonte}</a>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function DeFora() {
  const { app } = useStatus()
  const { dados, dia } = app
  const itens = DE_FORA.map(d => {
    const vs = []
    for (let i = 0; i < 28; i++) { const v = (dados.dias[somarDias(dia, -i)] || {})[d.campo]; if (ok(v)) vs.push(v) }
    return { ...d, valor: mediana(vs) }
  })
  return (
    <Janela nome="Medido, mas fora da conta" sub="valor típico dos últimos 28 dias" ordem={3}>
      <ul className="id-fora">
        {itens.map(i => (
          <li key={i.campo}><span>{(CAMPOS[i.campo] || { rotulo: i.campo }).rotulo}</span><b className="num">{ok(i.valor) ? fmtValor(i.campo, i.valor) : '—'}</b><small>{i.porque}</small></li>
        ))}
      </ul>
    </Janela>
  )
}

/** O que mais renderia: os fatores que hoje somam anos, do maior ao menor. */
function Alavancas({ r }) {
  const xs = r.fatores.filter(f => f.anos > 0.3).slice(0, 3)
  if (!xs.length) return null
  return (
    <div className="id-alavancas">
      <span className="id-rot">Onde dá para ganhar mais</span>
      <ol>{xs.map(f => <li key={f.id}><b>{f.nome}</b> soma {anos(f.anos)}</li>)}</ol>
    </div>
  )
}

export default function TelaIdade() {
  const { app } = useStatus()
  const { dados, noites, dia } = app
  const perfil = app.diario && app.diario.perfil
  const [editar, setEditar] = useState(false)
  const r = useIdade(app)
  const hist = useMemo(() => (r.estado === 'pronto' ? historicoDaIdade(dados, noites, dia, perfil, d => pesoEm(app, d)) : []), [r, app, dados, noites, dia, perfil])
  if (r.estado === 'sem-perfil') {
    return (
      <div className="st-janela-area">
        <Janela nome="Idade biológica" ordem={0}>
          <p className="id-intro">Junto os seus dados do relógio, comparo com estudos de população e traduzo em anos. Faltam três coisas que o relógio não me conta.</p>
          <Perfil />
        </Janela>
        <DeFora />
      </div>
    )
  }
  const acao = <button type="button" className="st-link" onClick={() => setEditar(!editar)}>{editar ? 'fechar' : 'editar perfil'}</button>
  if (r.estado === 'sem-dados') {
    return (
      <div className="st-janela-area">
        <Janela nome="Idade biológica" acao={acao} ordem={0}>
          {editar ? <Perfil fechar={() => setEditar(false)} /> : null}
          <Vazio icone="sinal">Ainda faltam dados neste dia: a conta pede 5 fatores, com VO₂ máx ou FC em repouso entre eles. Você tem {r.fatores.length}.</Vazio>
          <ul className="id-faltam">{r.faltam.map(f => <li key={f.id}><b>{f.nome}</b>: falta {f.falta}</li>)}</ul>
        </Janela>
      </div>
    )
  }
  const tom = r.dif > 0.5 ? 'contra' : r.dif < -0.5 ? 'favor' : 'neutro'
  const dentro = Math.abs(r.dif) < r.margem
  return (
    <div className="st-janela-area">
      <Janela nome="Idade biológica" sub="estimativa, não é exame" acao={acao} ordem={0}>
        {editar ? <Perfil fechar={() => setEditar(false)} /> : null}
        <div className="id-topo">
          <div className="id-num">
            <strong className={`num id-${tom}`}>{numero(r.bio)}</strong>
            <span className="id-un">anos</span>
            <p>{Math.abs(r.dif) < 0.5 ? 'Igual à do calendário' : <><b>{anos(r.dif)}</b> {r.dif > 0 ? 'acima' : 'abaixo'} dos seus {Math.floor(r.idade)}</>}</p>
            <p className="st-nota">Margem de erro: {numero(r.margem)} anos para mais ou para menos{dentro ? '. A diferença cabe dentro dela: leia como "perto da sua idade"' : ''}.</p>
            <Alavancas r={r} />
          </div>
          <div className="id-hist">
            {hist.length > 2 ? <Historico pontos={hist} aoEscolher={d => app.setDia(d)} /> : <Vazio icone="tendencias">A evolução mês a mês aparece com 3 meses de dados.</Vazio>}
            <p className="st-nota">O que vale acompanhar é a direção da linha, mais que o número de um dia. Quando um fator passa a ser medido (ou deixa de ser), a linha dá um salto que não é mudança do corpo.</p>
          </div>
        </div>
      </Janela>
      <Janela nome="A conta" sub="anos que cada fator soma ou tira" ordem={1}>
        <Fatores r={r} />
        {r.faltam.length ? <p className="st-nota id-sem">Sem dado suficiente hoje: {r.faltam.map(f => `${f.nome} (falta ${f.falta})`).join('; ')}.</p> : null}
      </Janela>
      <DeFora />
      <Janela nome="Como é feita" ordem={4}>
        <div className="id-como">
          <p>Estudos grandes dizem quanto o risco muda com cada medida. Como o risco de morte de um adulto dobra a cada 8 anos, mais ou menos (<a href={FONTES.gompertz[1]} target="_blank" rel="noreferrer">lei de Gompertz</a>), dá para converter esse risco em anos.</p>
          <p>Os fatores se sobrepõem: quem anda mais também tem FC menor. Por isso cada um tem peso e teto, e a soma para em 15 anos. Os pesos são uma escolha deste app, não saem de um estudo.</p>
          <p>O VO₂ máx do relógio é estimado e costuma vir abaixo do medido em laboratório. Nada aqui é diagnóstico: se algo preocupa, leve os números a um médico.</p>
        </div>
      </Janela>
    </div>
  )
}
