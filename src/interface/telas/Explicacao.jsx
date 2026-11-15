// "COMO A NOTA É FEITA" — a gaveta (escolha do dono na rodada 3b): a conta do motor
// (prontidaoDoDia: base 68 + os pontos de cada componente, limitada a 0–100) passo a passo,
// com o total corrente, numa gaveta lateral por cima da tela, que não empurra o layout.
// Esc, o botão ou um clique fora fecham. As outras três formas da rodada 3 saíram.
import React, { useEffect, useRef } from 'react'
import { comSinal, numero, NIVEIS } from '../../nucleo/consultas.js'
import { Icone } from '../icones.jsx'
import { CURTO, ORDEM, valorComp } from './comum.js'

const txt = v => (v.u ? `${v.n} ${v.u}` : v.n)
export const METODO = 'A nota parte de 68. Cada medida soma ou tira pontos conforme se afasta do seu normal (a mediana dos 28 dias anteriores, com pelo menos 7 dias). 75 ou mais é Pronto; de 55 a 74, No seu normal; abaixo de 55, Pegue leve. Sem pelo menos duas entre HRV, FC em repouso e sono, o app não dá nota.'

/* ------------------------------ gaveta ------------------------------ */
export function Gaveta({ p, fechar }) {
  const ref = useRef(null)
  useEffect(() => {
    const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); fechar() } }
    document.addEventListener('keydown', tecla, true)
    if (ref.current) ref.current.focus()
    return () => document.removeEventListener('keydown', tecla, true)
  }, [fechar])
  const cs = ORDEM.map(id => ({ id, c: p.componentes.find(k => k.id === id) }))
  let corrente = 68
  const max = Math.max(1, ...p.componentes.map(c => Math.abs(c.pontos)))
  return (
    <div className="fu-gaveta-veu" onMouseDown={e => { if (e.target === e.currentTarget) fechar() }}>
      <aside className="fu-gaveta" role="dialog" aria-modal="true" aria-label="Como a nota é feita" ref={ref} tabIndex={-1}>
        <header className="fu-gaveta-topo">
          <div>
            <p className="rotulo-sis">Como a nota é feita</p>
            <h3 className="fu-gaveta-titulo">De onde veio o {p.nota ?? '—'}?</h3>
          </div>
          <button type="button" className="bt-ic" aria-label="Fechar" onClick={fechar}><Icone nome="fechar" /></button>
        </header>
        {p.nota === null ? <p className="fu-explica-txt">{METODO}</p> : (
          <ol className="fu-passos">
            <li className="fu-passo base"><span className="fu-passo-nome">Base do app</span><span className="fu-passo-pts num">68</span><span className="fu-passo-total num">68</span></li>
            {cs.map(({ id, c }, k) => {
              if (!c) return <li key={id} className="fu-passo falta"><span className="fu-passo-nome">{CURTO[id]}</span><span className="fu-passo-det">não entra hoje</span></li>
              corrente += c.pontos
              return (
                <li key={id} className={`fu-passo ${c.pontos > 0.05 ? 'a-favor' : c.pontos < -0.05 ? 'contra' : 'zero'}`} style={{ '--j': k }}>
                  <span className="fu-passo-nome">{CURTO[id]}</span>
                  <span className="fu-passo-pts num">{Math.abs(c.pontos) < 0.05 ? '0' : comSinal(c.pontos, 1)}</span>
                  <span className="fu-passo-total num">{numero(corrente, 1)}</span>
                  <span className="fu-passo-det">{txt(valorComp(id, c.valor))} · normal {txt(valorComp(id, c.normal))}</span>
                  <span className="fu-passo-barra"><i style={{ transform: `scaleX(${(Math.abs(c.pontos) / max).toFixed(3)})` }} /></span>
                </li>
              )
            })}
            <li className={`fu-passo nota nv-${p.nivel}`}><span className="fu-passo-nome">Nota do dia</span><span className="fu-passo-pts num">{p.nota}</span><span className="fu-passo-total">{NIVEIS[p.nivel].rotulo}</span></li>
          </ol>
        )}
        <p className="fu-explica-metodo">{METODO}</p>
        <p className="fu-explica-metodo fraco">Medida do app, não é diagnóstico.</p>
      </aside>
    </div>
  )
}
