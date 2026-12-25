// Os três anéis, um dentro do outro. Cada volta é a fração da meta, de 0 a 1; anel sem meta ou sem medida fica só com o trilho.
import React from 'react'

const falado = a => `${a.nome}: ${a.estado === 'sem-medida' ? 'sem medida' : a.meta ? `${a.valorTxt} de ${a.meta} ${a.un}` : `${a.valorTxt} ${a.un}, sem meta`}`

export default function Aneis({ lista, tamanho, traco = 11, vao = 3 }) {
  const e = (traco * 100) / tamanho                             // tudo em centésimos do tamanho
  const passo = e + (vao * 100) / tamanho
  return (
    <svg className="g-aneis" viewBox="0 0 100 100" width={tamanho} height={tamanho} role="img" aria-label={lista.map(falado).join('; ')}>
      {lista.map((a, k) => {
        const r = 50 - e / 2 - k * passo
        const volta = 2 * Math.PI * r
        const f = Math.max(0, Math.min(1, a.fracao || 0))
        return (
          <g key={a.id} className={`an-${a.id}`} transform="rotate(-90 50 50)">
            <circle cx="50" cy="50" r={r} strokeWidth={e} className="an-trilho" />
            {f > 0 && <circle cx="50" cy="50" r={r} strokeWidth={e} className="an-valor" strokeDasharray={`${volta * f} ${volta}`} strokeLinecap="round" />}
          </g>
        )
      })}
    </svg>
  )
}
