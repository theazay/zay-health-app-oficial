// As seções de "Estou ficando doente?": os sinais do dia, os 90 dias, os períodos sem resposta e o que pesa na conta.
import React, { useLayoutEffect, useRef, useState } from 'react'
import { resumoParaIA } from '../../../nucleo/consultas.js'
import { B, cx } from '../../controles.jsx'
import ExplicarIA from '../../explicar-ia.jsx'
import Icone from '../../icones.jsx'
import { colado, dataCurta, plural, vivo } from '../../leituras/base.js'
import { acoes, derivados, estado, useLoja } from '../../loja.js'
import Curva from './curva.jsx'
import { alerta, curva, perguntas, pesos } from './leituras.js'

/* ------------------------------------------------ marcar o dia, no bloco de cor */
/** Tocar de novo na mesma tira a marca. Vale também para dia passado e para dia sem medida: a marca é do dia que se olha, e a pergunta diz qual. */
export function Marcar() {
  const e = useLoja()
  const indo = useRef(false)
  const espera = useRef(new Map())                        // dia → o último toque dado enquanto uma gravação não volta
  const [, desenhar] = useState(0)
  if (e.vazio) return null
  const { dia, pessoa } = e
  const agora = vivo(e)
  const marca = espera.current.get(dia) || e.marcas.marcas[dia]
  // uma gravação por vez: duas no ar poderiam chegar trocadas. O toque dado no meio já aparece, e vai quando ela voltar, se ainda mudar algo
  const marcar = async como => {
    if (indo.current) { espera.current.set(dia, como); desenhar(k => k + 1); return }
    indo.current = true
    await acoes.marcar(dia, como)
    for (const [d, c] of espera.current) {
      espera.current.delete(d)
      const { marcas, pessoa: quem } = estado()
      if (quem.etiqueta === pessoa.etiqueta && marcas.marcas[d] !== c) await acoes.marcar(d, c)
    }
    indo.current = false
  }
  const opcoes = [['bem', agora ? 'Estou bem' : 'Estava bem'], ['mal', agora ? 'Estou ficando mal' : 'Fiquei mal']]
  return (
    <div className="acao" role="group" aria-label={agora ? 'Como você está hoje?' : `Como você estava em ${dataCurta(e.dia, e.real)}?`}>
      {opcoes.map(([id, nome]) => <button key={id} type="button" aria-pressed={marca === id} onClick={() => marcar(id)}>{nome}</button>)}
    </div>
  )
}

/* ------------------------------------------------ os sinais do dia */
const Lista = ({ linhas }) => (
  <ul className="b-sinais">
    {linhas.map(l => (
      <li key={l.id} className={l.aceso ? 'aceso' : ''}>
        <i aria-hidden="true" />
        <span>{l.nome}{l.aceso && <em className="al-so-leitor">, fora do seu normal</em>}</span>
        <b className="n">{colado(l.txt)}</b>
      </li>
    ))}
  </ul>
)
export function Sinais() {
  const e = useLoja()
  const a = alerta(e)
  const montar = () => { const { lerDia, modelo } = derivados(e); return resumoParaIA(lerDia, e.dia, modelo, e.marcas.marcas) }
  return (
    <>
      <Lista linhas={a.linhas} />
      <div className="al-ia"><ExplicarIA tipo="alerta" dia={e.dia} montar={montar} rotulos={['Explicar com IA', 'Explicar de novo']} /></div>
    </>
  )
}
/** Sem resposta, o que ela vai olhar. A lista só aparece se algum sinal já tem com o que se comparar. */
export function OQueOlha() {
  const a = alerta(useLoja())
  return (
    <>
      <p className="z-p al-olha">
        Cinco sinais que costumam mudar juntos quando o corpo combate algo: FC em repouso, HRV, temperatura do pulso, respiração dormindo
        e oxigênio no sangue. {colado('Cada um é comparado com o seu próprio normal, a mediana dos 28 dias anteriores, com pelo menos 7 dias de medida.')}
      </p>
      {!a.uniforme && <Lista linhas={a.linhas} />}
    </>
  )
}

/* ------------------------------------------------ 90 dias */
export function Noventa() {
  const pts = curva(useLoja())
  if (!pts.some(p => p.v !== null)) return <p className="z-p z-fraco">Até este dia ainda não havia medidas bastantes para ler o alerta.</p>
  const marcou = como => pts.some(p => p.marca === como)
  return (
    <div>
      <Curva pts={pts} />
      {(marcou('mal') || marcou('bem')) && (
        <p className="b-leg">
          {marcou('mal') && <span><i className="tri" />você marcou “ficando mal”</span>}
          {marcou('bem') && <span><i className="bol" />você marcou “bem”</span>}
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------ você ficou mal aqui? */
const POR_VEZ = 4
/** O dia mais forte do período é o que já está aberto? Então os números dele estão logo acima, e não há dia para abrir. */
function Periodo({ q, aqui }) {
  return (
    <li>
      <div>
        {aqui ? <b>Você ficou mal {q.titulo}?</b> : (
          <button type="button" className="al-periodo" aria-label={`Você ficou mal ${q.titulo}? Abrir ${q.picoTxt}, o dia mais forte`} onClick={() => acoes.irDia(q.pico)}>
            <b>Você ficou mal {q.titulo}?</b><Icone n="dir" t={16} />
          </button>
        )}
        <small>{aqui ? 'O dia mais forte é este que você está vendo.' : colado(`Chegou a ${q.chance}. ${q.sinais.join(', ')}.`)}</small>
      </div>
      <div>
        <B aria-label={`Sim, fiquei mal ${q.titulo}`} onClick={() => acoes.marcar(q.pico, 'mal')}>Sim</B>
        <B aria-label={`Não, estava bem ${q.titulo}`} onClick={() => acoes.marcar(q.pico, 'bem')}>Não</B>
        <B tom="texto" aria-label={`Não lembro, ${q.titulo}`} onClick={() => acoes.naoLembro(q.pico)}>Não lembro</B>
      </div>
    </li>
  )
}
export function Perguntas() {
  const e = useLoja()
  const lista = perguntas(e)
  const ref = useRef(null)
  const antes = useRef(lista.length)
  // o período respondido sai da lista com o botão que tinha o foco: quem usa o teclado segue daqui, não do começo da página
  useLayoutEffect(() => {
    const respondeu = lista.length < antes.current
    antes.current = lista.length
    if (respondeu && ref.current && document.activeElement === document.body) ref.current.focus({ preventScroll: true })
  }, [lista.length])
  if (!lista.length) return <p ref={ref} tabIndex={-1} className="z-p z-fraco">Nenhum período para perguntar. Quando o alerta acender de novo, ele aparece aqui.</p>
  return (
    <div ref={ref} tabIndex={-1} className="al-perguntas">
      <ul className="z-perguntas">{lista.slice(0, POR_VEZ).map(q => <Periodo key={q.id} q={q} aqui={q.pico === e.dia} />)}</ul>
      {lista.length > POR_VEZ && <p className="z-p z-fraco">Estes são os {POR_VEZ} mais fortes. Respondeu um, entra o próximo.</p>}
    </div>
  )
}

/* ------------------------------------------------ o que pesa em você */
export function Pesos() {
  const x = pesos(useLoja())
  return (
    <div className={cx('b-pesos', !x.marcas && 'padrao')}>
      <p className="z-p">Cada sinal conta um tanto. {x.marcas ? 'As suas marcas mudam esse tanto aos poucos.' : 'Este é o ponto de partida: as suas marcas mudam esse tanto aos poucos.'}</p>
      <ul>
        {x.linhas.map(l => (
          <li key={l.id}>
            <span>{l.nome}</span>
            <i role="img" aria-label={`${Math.round(l.fracao * 100)}% do que mais pesa`}><u style={{ width: `${l.fracao * 100}%` }} /></i>
            {x.marcas > 0 && <small>{l.leitura}</small>}
          </li>
        ))}
      </ul>
    </div>
  )
}
export const notaDosPesos = e => { const n = pesos(e).marcas; return n ? `calibrado com ${plural(n, 'marca sua', 'marcas suas')}` : 'pesos padrão' }
