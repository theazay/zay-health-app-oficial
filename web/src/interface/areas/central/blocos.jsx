// As seções de "Como estou hoje?": o que moveu a nota, o que ficou fora dela, as três medidas principais, os outros sinais e os avisos.
import React from 'react'
import { B, Info } from '../../controles.jsx'
import { Mini } from '../../graficos/base.jsx'
import { TRILHAS, ROTA_DA_TRILHA, eventos } from '../../leituras/eventos.js'
import { comSinal, dataCurta, diaCurto, faixaDe, juntar, maiuscula, ultimo } from '../../leituras/base.js'
import { medida, serieDe } from '../../leituras/medidas.js'
import { noiteDoDia } from '../../leituras/noite.js'
import { recadosImportantes } from '../../../nucleo/agentes.js'
import { acoes, useLoja } from '../../loja.js'
import { Medida, Medidas } from '../../pecas.jsx'

/** Os pontos que cada medida deu ou tirou: quanto maior o efeito, mais largo o bloco. */
export function Moveu({ p }) {
  return (
    <ul className="moveu">
      {p.dentro.map(c => {
        const inteiro = comSinal(c.pontos, 0)
        const txt = /^[+−-]?0$/.test(inteiro) ? c.pontosTxt : inteiro          // 0,3 ponto não é "+0"
        return (
          <li key={c.id} className={c.pontos >= 0.05 ? 'sobe' : c.pontos <= -0.05 ? 'desce' : 'zero'} style={{ flexGrow: 3 + Math.abs(c.pontos) }}>
            <button type="button" onClick={() => acoes.ir(c.rota)}><b>{txt}</b><span>{c.curto}</span></button>
          </li>
        )
      })}
    </ul>
  )
}
/** O que faltou na nota, junto pelo motivo. */
export function ForaDaNota({ p }) {
  const porMotivo = new Map()
  for (const l of p.linhas) if (l.fora) porMotivo.set(l.fora, [...(porMotivo.get(l.fora) || []), l.curto])
  if (!porMotivo.size) return null
  return (
    <div className="fora-da-nota">
      {[...porMotivo].map(([motivo, quais]) => <p key={motivo} className="z-p z-fraco">{quais.length === p.linhas.length ? 'As sete medidas' : maiuscula(juntar(quais))}: {motivo}, fora da nota.</p>)}
    </div>
  )
}

/** O tempo dormido na capa. Noite só do iPhone tem hora na cama, não de sono: diz isso, em vez de "sem medida". */
function Sono() {
  const e = useLoja()
  const n = noiteDoDia(e)
  if (n.estado === 'relogio') return <Medida id="dormidoH" serie regua={false} estilo="area" normal />
  const x = medida(e, 'dormidoH')
  return (
    <div className="b-med">
      <header><span>{n.estado === 'na-cama' ? 'Na cama' : 'Tempo dormido'}</span><Info campo="dormidoH" nome="Tempo dormido" /></header>
      <p className="b-med-v"><b className="n">{n.valorTxt}</b></p>
      <small>{n.estado === 'na-cama' ? 'só na cama (iPhone), fora da nota' : n.estado === 'nao-chegou' ? 'a noite ainda não chegou' : 'sem noite neste dia'}</small>
      <Mini pts={serieDe(e, 'dormidoH', 30)} h={34} faixa={faixaDe(x.base)} estilo="area" />
    </div>
  )
}
export function Principais() {
  return <div className="b-meds tres"><Sono />{['fcRepouso', 'vfc'].map(id => <Medida key={id} id={id} serie regua={false} estilo="area" normal />)}</div>
}
export const Outros = () => <Medidas ids={['spo2', 'respiracao', 'tempPulso', 'luzDiaMin', 'ruido', 'fones']} />

/** Os recados novos dos agentes e os avisos do relógio dos sete dias até este. No dia mais novo entra também o que chegou depois dele. */
export function avisosDoDia(e) {
  const recados = recadosImportantes(e.conversa).slice(-2).reverse()
  return { recados, relogio: eventos(e, { dias: 7, ate: ultimo(e) ? e.real : e.dia }).slice(0, 4) }
}
export function Avisos({ a }) {
  const e = useLoja()
  return (
    <ul className="avs">
      {a.recados.map(m => (
        <li key={m.id} className="recado">
          <button type="button" onClick={() => acoes.abrir('conversa')}><span><b>{m.titulo || m.nome}</b><span>{m.texto}</span></span><small>{m.nome}</small></button>
        </li>
      ))}
      {a.relogio.map(x => (
        <li key={x.id}>
          <button type="button" aria-label={`${x.nome}, ${diaCurto(x.dia)}. Abrir esse dia`} onClick={() => acoes.irDia(x.dia, ROTA_DA_TRILHA[x.trilha])}>
            <span><b>{x.nome}{x.n > 1 ? ` ×${x.n}` : ''}</b><span>{x.detalhe || TRILHAS[x.trilha]}</span></span>
            <small>{dataCurta(x.dia, e.real)}{x.quando ? `, ${x.quando}` : ''}</small>
          </button>
        </li>
      ))}
    </ul>
  )
}
export const VerConta = () => <B tom="texto" depois="dir" onClick={() => acoes.abrir('nota')}>A conta inteira</B>
