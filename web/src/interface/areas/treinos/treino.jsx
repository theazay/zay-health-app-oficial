// A janela de um treino: os números, a curva minuto a minuto, as zonas, a recuperação, os quilômetros, o percurso e a
// comparação com os anteriores iguais. Cada parte só existe quando o relógio mandou o dado dela.
import React, { useState } from 'react'
import { B, Seg } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { abreDia, numero } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { daLista } from './escolha.js'
import { Curva, Percurso } from './graficos.jsx'
import { treino } from './leituras.js'
import Tabela from './tabela.jsx'

const Parte = ({ nome, children }) => <section><h4>{nome}</h4>{children}</section>

function Numeros({ lista, classe = '' }) {
  return (
    <dl className={`z-nums ${classe}`}>
      {lista.map(n => <div key={n.nome}><dt>{n.nome}</dt><dd>{n.v}</dd>{n.nota && <small>{n.nota}</small>}</div>)}
    </dl>
  )
}

const SO_RESUMO = 'Este treino veio do histórico do app Saúde, que só traz o resumo: sem curva por minuto.'
const SEM_CURVA = 'O relógio não mandou a curva deste treino.'
function Curvas({ x }) {
  const [id, setId] = useState('fc')
  const c = daLista(x.curvas, id)
  if (!c) return <p className="z-p z-fraco">{x.doHistorico ? SO_RESUMO : SEM_CURVA}</p>
  const zonas = c.id === 'fc' && x.zonasFc ? x.zonasFc.zonas : null
  const media = c.media !== null && `Média de ${numero(c.media, c.casas)} ${c.un}.`
  const faixa = c.id === 'fc' && 'A faixa clara vai da menor à maior batida de cada minuto.'
  const nota = [media, faixa].filter(Boolean).join(' ')
  return (
    <div className="z-curva">
      {x.curvas.length > 1 && <Seg rotulo="Curva do treino" valor={c.id} onChange={setId} opcoes={x.curvas} />}
      <Curva key={c.id} curva={c} zonas={zonas} segundos={x.segundos} />
      {nota && <p className="z-p z-fraco">{nota}</p>}
    </div>
  )
}

function Zonas({ x }) {
  const { nascimento } = useLoja().perfil
  const z = x.zonasFc
  return (
    <>
      <ul className="z-zonas">
        {x.zonas.map(k => (
          <li key={k.n} className={`zn-${k.n}`}>
            <span>{k.n} {k.nome}</span>
            <i aria-hidden="true"><u style={{ width: `${k.fracao * 100}%` }} /></i>
            <b className={k.tempo ? undefined : 'nada'}>{k.tempo || '—'}</b>
            <small>{k.limites}</small>
          </li>
        ))}
      </ul>
      <p className="z-p z-fraco">
        FC máxima {numero(z.fcMax)}, {z.origem === 'idade' ? 'pela sua idade' : 'a maior já vista em treino'}. Repouso {numero(z.fcRepouso)}.
        {!nascimento && ' Com a data de nascimento em Sobre mim, as zonas ficam mais certas.'}
      </p>
    </>
  )
}

const PRIMEIROS_KM = 12
function Quilometros({ lista }) {
  const [tudo, setTudo] = useState(lista.length <= PRIMEIROS_KM + 1)
  const melhor = lista.find(p => p.melhor)
  const resto = lista.find(p => p.tempo)
  const temFc = lista.some(p => p.fc || p.kcal)
  return (
    <>
      <ul className={`z-parciais ${temFc ? '' : 'so-ritmo'}`}>
        {(tudo ? lista : lista.slice(0, PRIMEIROS_KM)).map(p => (
          <li key={p.n}>
            <span>{p.rotulo}</span>
            <i aria-hidden="true"><u style={{ width: `${p.barra}%` }} className={p.melhor ? 'melhor' : ''} /></i>
            <b>{p.ritmo || '—'}</b>
            {temFc && <small>{[p.fc, p.kcal].filter(Boolean).join(' · ')}</small>}
          </li>
        ))}
      </ul>
      {!tudo && <B tom="texto" onClick={() => setTudo(true)}>Ver todos os {lista.length}</B>}
      <p className="z-p z-fraco">
        Minutos por quilômetro.{melhor && ` O mais rápido foi o ${melhor.rotulo}.`}{resto && ` O pedaço final levou ${resto.tempo}.`}
      </p>
    </>
  )
}

function Cabecalho({ x }) {
  const e = useLoja()
  const temDia = x.dia !== e.dia && abreDia(e, x.dia)
  const ir = id => acoes.abrir('treino', { id })
  return (
    <header>
      <div><h3>{x.nome} {x.ambiente && <small>{x.ambiente}</small>}</h3><p>{x.quando}</p></div>
      <div className="z-treino-a">
        {temDia && <B onClick={() => acoes.irDia(x.dia)}>Abrir o dia</B>}
        <button type="button" className="z-treino-v" aria-label="Treino anterior" disabled={!x.anterior} onClick={() => ir(x.anterior)}><Icone n="esq" /></button>
        <button type="button" className="z-treino-v" aria-label="Próximo treino" disabled={!x.proximo} onClick={() => ir(x.proximo)}><Icone n="dir" /></button>
      </div>
    </header>
  )
}

function Aberto({ id }) {
  const x = treino(useLoja(), id)
  if (!x) return null
  return (
    <article className="z-treino">
      <Cabecalho x={x} />
      <Numeros lista={x.numeros} />
      <Parte nome={x.curvas.length ? 'Como foi, minuto a minuto' : 'Minuto a minuto'}><Curvas key={x.id} x={x} /></Parte>
      {(x.zonas || x.recuperacao) && (
        <div className="z-t-2">
          {x.zonas && <Parte nome="Tempo em cada zona"><Zonas x={x} /></Parte>}
          {x.recuperacao && (
            <Parte nome="Recuperação da FC">
              <Numeros lista={x.recuperacao.medidas} classe="z-nums-2" />
              <p className="z-p z-fraco">{x.recuperacao.nota}</p>
            </Parte>
          )}
        </div>
      )}
      {(x.quilometros.length > 0 || x.percurso) && (
        <div className="z-t-2">
          {x.quilometros.length > 0 && <Parte nome="Quilômetro a quilômetro"><Quilometros key={x.id} lista={x.quilometros} /></Parte>}
          {x.percurso && <Parte nome="O percurso"><Percurso percurso={x.percurso} /></Parte>}
        </div>
      )}
      {x.contra && (
        <Parte nome={`Contra os ${x.contra.n} anteriores iguais`}>
          <Tabela medidas={x.contra.medidas} antes="Normal" agora="Este" nome="Este treino contra os anteriores iguais" />
        </Parte>
      )}
    </article>
  )
}

/** Com o treino apagado ou desconhecido, a janela se fecha sozinha. */
export const janelaDoTreino = (j, e) => (treino(e, j.id) ? { titulo: 'Treino', classe: 'extra', corpo: <Aberto id={j.id} /> } : null)
