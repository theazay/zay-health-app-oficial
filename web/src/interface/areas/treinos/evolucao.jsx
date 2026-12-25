// As seções de "Estou evoluindo nos treinos?": a evolução de cada tipo, os recordes e o condicionamento.
import React from 'react'
import { B, Info, Seg, Vazio } from '../../controles.jsx'
import { Linha } from '../../graficos/base.jsx'
import { abreDia, dataCurta, minuscula, numero, plural } from '../../leituras/base.js'
import { medida, medidaDe } from '../../leituras/medidas.js'
import { acoes, useLoja } from '../../loja.js'
import { Medida } from '../../pecas.jsx'
import { useTela } from '../../tela.js'
import { daLista, useEscolha } from './escolha.js'
import { evolucao, recordes, soltas, tipos, tiposDeRecorde } from './leituras.js'
import Tabela from './tabela.jsx'

const opcoesDe = (T, comConta) => T.map(t => ({ id: t.chave, nome: t.nome, nota: comConta ? t.n : null }))
const abrirTreino = p => acoes.abrir('treino', { id: p.id })

/* ------------------------------------------------ evolução */
/** Um ponto por treino da fase; clicar abre o treino. */
function PorTreino({ series }) {
  const e = useLoja()
  const t = useTela()
  const [id, setId] = useEscolha('medida', 'eficiencia')
  const s = daLista(series, id)
  if (!s) return null
  const muitos = s.pts.length > (t.estreita ? 36 : 90)
  return (
    <div className="b-evo-g">
      <Seg rotulo="Medida de cada treino" valor={s.id} onChange={setId} opcoes={series} />
      <Linha pts={s.pts} estilo={muitos ? 'linha' : 'pontos'} altura={200} fmt={s.fmt} rotulo={s.eixo} nome={`${s.nome} em cada treino`}
        rotX={p => dataCurta(p.dia, e.real)} aoClicar={abrirTreino} dica={p => <><b>{s.fmt(p.v)}</b><span>{dataCurta(p.dia, e.real)}, abrir o treino</span></>} />
      <p className="z-p z-fraco">{s.sobre}</p>
    </div>
  )
}
/** O começo contra o fim desta fase; quem voltou de uma pausa também compara com o que era antes dela. */
function Comparar({ quadros }) {
  const [id, setId] = useEscolha('comparar', 'fase')
  const q = daLista(quadros, id)
  if (!q) return null
  return (
    <div className="b-evo-g">
      {quadros.length > 1 && <Seg rotulo="Comparar com" valor={q.id} onChange={setId} opcoes={quadros} />}
      <Tabela medidas={q.medidas} antes={q.antes} agora={q.agora} nome={`${q.nome} contra agora`} />
    </div>
  )
}
export function Evolucao() {
  const e = useLoja()
  const T = tipos(e)
  const [chave, setChave] = useEscolha('tipo', null)
  const t = daLista(T, chave, 'chave')
  if (!t) return <Vazio titulo="Ainda sem treinos para comparar">Com 6 treinos do mesmo tipo, de 8 minutos ou mais, a comparação aparece.</Vazio>
  const x = evolucao(e, t.chave)
  const desde = dataCurta(x.desde, e.real)
  const semPausa = x.n === 1 ? `O primeiro foi em ${desde}.` : `Desde ${desde}, sem pausa.`
  const fase = x.n === t.n ? semPausa : `Nesta fase: ${plural(x.n, 'treino', 'treinos')} desde ${desde}.`
  // com um tipo só e pouco treino, a resposta lá em cima já disse quantos faltam
  const repetida = x.estado === 'cedo' && T.length === 1
  return (
    <div className="b-evo">
      <Seg rotulo="Tipo de treino" valor={t.chave} onChange={setChave} opcoes={opcoesDe(T, true)} />
      <div className="b-evo-t">
        <b className={`tom-t-${x.tom}`}>{x.nome}</b>
        {!repetida && <p className="z-p">{x.frase} {x.volta}</p>}
        {x.desde && <p className="z-p z-fraco">{fase} Só entram treinos iguais: {minuscula(t.tipo)}{t.ambiente ? ` ${t.ambiente}` : ''}.</p>}
      </div>
      <PorTreino series={x.series} />
      <Comparar quadros={x.comparar} />
    </div>
  )
}

/* ------------------------------------------------ recordes */
export function Recordes() {
  const e = useLoja()
  const T = tiposDeRecorde(e)
  const [doTipo] = useEscolha('tipo', null)
  const [chave, setChave] = useEscolha('tipoDosRecordes', doTipo)
  const t = daLista(T, chave, 'chave')
  if (!t) return <Vazio titulo="Os recordes aparecem com os primeiros treinos" />
  return (
    <div className="b-rec">
      {T.length > 1 && <Seg rotulo="Recordes de qual tipo" valor={t.chave} onChange={setChave} opcoes={opcoesDe(T)} />}
      <ul>
        {recordes(e, t.chave).map(r => (
          <li key={r.nome}>
            <button type="button" onClick={() => abrirTreino(r)}><span>{r.nome}</span><b className="n">{r.valor}</b><small>{dataCurta(r.dia, e.real)}</small></button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------ condicionamento */
const ANTERIORES = 5
/** Um peso pode ter sido anotado num dia em que o relógio não mediu nada: esse dia não abre, e a pessoa fica sabendo. */
function abrirDia(e, dia) {
  if (abreDia(e, dia)) acoes.irDia(dia)
  else acoes.avisar('O relógio não mediu nada nesse dia.')
}
/** Uma medida tirada de vez em quando: a última em letra grande, os pontos soltos (nunca ligados) e as cinco de antes. */
function Solta({ id, aviso, vazio, acao }) {
  const e = useLoja()
  const m = medidaDe(id)
  const pts = soltas(e, id)
  const u = pts[pts.length - 1]
  const data = d => dataCurta(d, e.real)
  const valor = v => numero(v, m.casas)
  return (
    <section>
      <header><span>{m.nome}</span><Info campo={id} nome={m.nome} /></header>
      {!u ? <p className="z-p z-fraco">{vazio}</p> : (
        <>
          <p className="b-med-v"><b className="n">{valor(u.v)}</b><em>{m.un}</em></p>
          <small>{data(u.dia)}{pts.length > 1 ? `, a última de ${plural(pts.length, 'medida', 'medidas')}` : ', a única medida'}</small>
          {pts.length > 1 && (
            <Linha pts={pts} estilo="soltos" altura={140} fmt={valor} sel={pts.length - 1} ticksX={3} nome={`${m.nome}, ${plural(pts.length, 'medida', 'medidas')}`}
              rotX={p => data(p.dia)} aoClicar={p => abrirDia(e, p.dia)} dica={p => <><b>{valor(p.v)} {m.un}</b><span>{data(p.dia)}, abrir o dia</span></>} />
          )}
          {pts.length > 1 && (
            <ul>
              {pts.slice(-1 - ANTERIORES, -1).reverse().map(p => <li key={p.dia}><span>{data(p.dia)}</span><b className="n">{valor(p.v)}</b></li>)}
            </ul>
          )}
        </>
      )}
      {aviso && <p className="z-p z-fraco">{aviso(pts.length)}</p>}
      {acao}
    </section>
  )
}
const ESTEIRA = 'O relógio só estima o VO₂ máx em caminhada, trilha ou corrida ao ar livre de 20 minutos. Esteira não gera medida.'
const avisoDoVo2 = n => (n > 0 && n < 6 ? `Ainda é pouco para falar em tendência. ${ESTEIRA}` : ESTEIRA)

function EsforcoDoDia() {
  const { base, normalTxt } = medida(useLoja(), 'esforco')
  return (
    <section>
      <Medida id="esforco" serie />
      <p className="z-p z-fraco">Média de MET do dia, medida pelo relógio.{base && ` O seu normal é ${normalTxt}.`}</p>
    </section>
  )
}

export const Condicionamento = () => (
  <div className="b-fol">
    <Solta id="vo2max" vazio="Nenhuma medida ainda." aviso={avisoDoVo2} />
    <Solta id="pesoKg" vazio="Nenhum peso registrado ainda." acao={<B tom="texto" onClick={() => acoes.abrir('peso')}>Registrar peso</B>} />
    <EsforcoDoDia />
  </div>
)
