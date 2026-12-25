// As seções de "O que mudou em mim?": as medidas que saíram do normal, a história de uma medida por vez, e a janela com todas.
import React, { useEffect, useState } from 'react'
import { B, Fichas, Info, Seg, Vazio } from '../../controles.jsx'
import { Linha } from '../../graficos/base.jsx'
import Icone from '../../icones.jsx'
import { abreDia, cabecalho, dataCurta, juntar } from '../../leituras/base.js'
import { GRUPOS, comUnidade, formatar, medidaDe } from '../../leituras/medidas.js'
import { acoes, useLoja } from '../../loja.js'
import { useToque } from '../../movimento.js'
import { Fatos } from '../../pecas.jsx'
import { useTela } from '../../tela.js'
import {
  PERIODOS, dasDoGrupo, eixoDe, fatosDe, fora, fraseDasSoltas, lerPonto, notasDe, porGrupo, primeiraDoGrupo, rotuloDoEixo, soltas, tendencia,
} from './leituras.js'

/* ------------------------------------------------ qual medida, qual período */
const PADRAO = { medida: 'vfc', periodo: 90 }
/** `vista`: a última medida escolhida aqui dentro. Se `medida` mudou e ela não, quem pediu foi outra tela (o guia). */
function useAberta() {
  const s = useLoja().sub.tendencias || {}
  const id = medidaDe(s.medida) ? s.medida : PADRAO.medida
  return { id, periodo: s.periodo === undefined ? PADRAO.periodo : s.periodo, deFora: !!s.medida && s.medida !== s.vista }
}
const verMedida = id => acoes.sub('tendencias', { medida: id, vista: id })
function mostrarHistoria() {
  const alvo = document.querySelector('.p-perguntas [data-parte=historia]')
  if (!alvo) return
  const devagar = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  alvo.scrollIntoView({ block: 'start', behavior: devagar ? 'smooth' : 'auto' })
}
/** O dia do ponto, sem sair desta tela. Um peso pode ter sido anotado num dia em que o relógio não mediu nada. */
function abrirDia(e, dia) {
  if (abreDia(e, dia)) acoes.irDia(dia)
  else acoes.avisar('O relógio não mediu nada nesse dia.')
}

/* ------------------------------------------------ fora do seu normal */
const NO_TELEFONE = 8
export function Fora() {
  const e = useLoja()
  const tela = useTela()
  const { id } = useAberta()
  const [tudo, setTudo] = useState(false)
  const xs = fora(e)
  const corta = tela.estreita && !tudo && xs.length > NO_TELEFONE + 1
  const escolher = q => {
    verMedida(q)
    const alvo = document.querySelector('.p-perguntas [data-parte=historia]')
    // no telefone a história fica embaixo da dobra: sem rolar até ela, o toque pareceria não fazer nada
    if (alvo && alvo.getBoundingClientRect().top > window.innerHeight * 0.55) mostrarHistoria()
  }
  const opcoes = (corta ? xs.slice(0, NO_TELEFONE) : xs).map(x => ({ id: x.id, nome: x.m.nome, nota: x.quanto }))
  return (
    <>
      <Fichas rotulo="Medidas fora do seu normal" valor={id} onChange={escolher} opcoes={opcoes} />
      {corta && <B tom="texto" className="b-ten-mais" onClick={() => setTudo(true)}>Ver as outras {xs.length - NO_TELEFONE}</B>}
    </>
  )
}

/* ------------------------------------------------ a história de uma medida */
function Menu({ id }) {
  const e = useLoja()
  const { grupo } = medidaDe(id)
  return (
    <div className="b-ten-m">
      <Seg rotulo="Grupo de medidas" valor={grupo} onChange={g => verMedida(primeiraDoGrupo(e, g))} opcoes={GRUPOS.map(g => ({ id: g, nome: g }))} />
      <Fichas rotulo={`Medidas de ${grupo}`} valor={id} onChange={verMedida} opcoes={dasDoGrupo(grupo).map(m => ({ id: m.id, nome: m.nome }))} />
    </div>
  )
}
function Historia({ id, periodo }) {
  const e = useLoja()
  const tela = useTela()
  const toque = useToque()
  const t = tendencia(e, id, periodo)
  if (t.estado === 'vazio') return <Vazio titulo="Nada para desenhar">{t.frase}</Vazio>
  const oQueAbre = t.passo === 1 ? 'dia' : 'último dia dele'
  const comoLer = toque ? `Toque num ponto para ler, toque de novo para abrir o ${oQueAbre}.` : `Passe o mouse num ponto para ler, clique para abrir o ${oQueAbre}.`
  const { vezes, rotulo, min, max } = eixoDe(t.m, t.maior.v)
  const emEscala = p => ({ ...p, v: p.v === null ? null : p.v / vezes })
  const dica = p => { const [valor, quando] = lerPonto(t, p); return <><b>{valor}</b><span>{quando}</span></> }
  return (
    <>
      <p className="z-p b-ten-f">{t.frase}</p>
      <Linha pts={t.pts.map(emEscala)} mov={t.mov && t.mov.map(emEscala)} faixa={t.faixa && t.faixa.map(v => v / vezes)} estilo="area"
        altura={tela.estreita ? 240 : 300} min={min} max={max} rotulo={rotulo} rotX={p => rotuloDoEixo(t, p.dia, e.real)} ticksX={6}
        sel={t.pts.length - 1} nome={`${t.m.nome} no período`} aoClicar={p => abrirDia(e, p.abre || p.dia)} dica={(_, i) => dica(t.pts[i])} />
      <Fatos fatos={fatosDe(t, e.real)} />
      <p className="z-p z-fraco">{notasDe(t, e.real).join(' ')} {comoLer}</p>
    </>
  )
}
const PRIMEIRAS = 12
/** Peso, VO₂ máx, gordura, massa magra: pontos soltos e a lista. Uma linha entre eles inventaria o que ninguém mediu. */
function Soltas({ id }) {
  const e = useLoja()
  const [tudo, setTudo] = useState(false)
  const m = medidaDe(id)
  const pts = soltas(e, id)
  if (!pts.length) return <Vazio titulo="Nada para desenhar">Esta medida ainda não chegou nenhuma vez.</Vazio>
  const lista = [...pts].reverse()
  const dica = p => <><b>{comUnidade(m, p.v)}</b><span>{dataCurta(p.dia, '')}</span></>
  return (
    <>
      <p className="z-p b-ten-f">{fraseDasSoltas(e, m, pts)}</p>
      {pts.length > 1 && (
        <Linha pts={pts} estilo="soltos" altura={220} fmt={v => formatar(m, v)} sel={pts.length - 1} ticksX={5} nome={`${m.nome}, medidas soltas`}
          rotX={p => dataCurta(p.dia, e.real)} aoClicar={p => abrirDia(e, p.dia)} dica={dica} />
      )}
      <ul className="b-ten-s">
        {(tudo ? lista : lista.slice(0, PRIMEIRAS)).map(p => (
          <li key={p.dia}>
            <button type="button" onClick={() => abrirDia(e, p.dia)}><span>{dataCurta(p.dia, '')}</span><b className="n">{comUnidade(m, p.v)}</b></button>
          </li>
        ))}
      </ul>
      {lista.length > PRIMEIRAS && !tudo && <B tom="texto" onClick={() => setTudo(true)}>Ver todas as {lista.length}</B>}
      <p className="z-p z-fraco">
        Esta medida é tirada de vez em quando. Os pontos ficam soltos, sem linha, porque entre um e outro ninguém mediu. Escolher uma medida abre o dia dela.
      </p>
    </>
  )
}
export function Explorar() {
  const { id, periodo, deFora } = useAberta()
  const m = medidaDe(id)
  // quem chegou aqui por "Ver o histórico" quer a história, não o topo da página. Dois quadros depois: ao trocar de endereço,
  // o Safari ainda volta a página para o topo, por cima de quem rolou antes dele.
  useEffect(() => {
    if (!deFora) return
    verMedida(id)
    requestAnimationFrame(() => requestAnimationFrame(mostrarHistoria))
  }, [deFora, id])
  return (
    <div className="b-ten">
      <Menu id={id} />
      <div className="b-ten-c">
        <header>
          <h3>{m.nome}<Info campo={m.guia || id} nome={m.nome} /></h3>
          {!m.avulsa && <Seg rotulo="Período" valor={periodo} onChange={v => acoes.sub('tendencias', { periodo: v })} opcoes={PERIODOS} />}
        </header>
        {m.avulsa ? <Soltas key={id} id={id} /> : <Historia id={id} periodo={periodo} />}
      </div>
    </div>
  )
}

/* ------------------------------------------------ a folha com todas */
const CLASSE = { bom: 'mais', ruim: 'menos' }
/** O que se lê embaixo do nome: a leitura contra o normal. A nota do dia já é feita do normal, então não tem outro. */
function leituraDe(x) {
  if (x.id === 'nota') return { texto: 'de 0 a 100, medida do app' }
  return { texto: `${x.leitura}${x.base && x.lado !== 'parcial' ? ` (${x.normalTxt})` : ''}`, classe: CLASSE[x.tom] }
}
function DoDia({ x }) {
  const { texto, classe } = leituraDe(x)
  return (
    <li>
      <button type="button" onClick={() => { acoes.fechar(); acoes.sub('tendencias', { medida: x.id, vista: null }) }}>
        <span><b>{x.m.nome}</b><small className={classe}>{texto}</small></span>
        <b className="n">{comUnidade(x.m, x.valor)}</b>
        <Icone n="dir" t={16} />
      </button>
    </li>
  )
}
export function Folha() {
  const e = useLoja()
  const grupos = porGrupo(e)
  const vazios = grupos.filter(g => !g.com.length).map(g => g.grupo.toLowerCase())
  return (
    <div className="b-folha-m">
      <p className="z-p z-fraco">{cabecalho(e).titulo}. Entre parênteses, o seu normal. Escolha uma medida para ver a história dela.</p>
      <div>
        {grupos.filter(g => g.com.length).map(g => (
          <section key={g.grupo}>
            <h3>{g.grupo}</h3>
            <ul>{g.com.map(x => <DoDia key={x.id} x={x} />)}</ul>
            {g.sem.length > 0 && <p className="z-p z-fraco">Sem medida neste dia: {juntar(g.sem)}.</p>}
          </section>
        ))}
      </div>
      {vazios.length > 0 && <p className="z-p z-fraco">Nenhuma medida neste dia: {juntar(vazios)}.</p>}
    </div>
  )
}
export const VerTodas = () => <B tom="texto" depois="dir" onClick={() => acoes.abrir('medidas')}>Todas as medidas</B>
