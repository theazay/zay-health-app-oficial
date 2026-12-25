// A CURVA DO ALERTA: a chance de cada dia, as faixas de atenção e de alto com nome, as marcas da pessoa e o dia que se olha.
// Ler e abrir um dia é igual aos outros gráficos da casa (mouse, dois toques, setas): ver graficos/base.jsx.
import React from 'react'
import { Dica, Leitura, area, caminho, escala, useLargura, usePonto } from '../../graficos/base.jsx'
import { dataCurta } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { DITO, FAIXAS, NOME_NIVEL, chanceTxt } from './leituras.js'

const EIXO = [0, FAIXAS.atencao, FAIXAS.alto, 100]
const ZONAS = [
  { id: 'alto', de: FAIXAS.alto, ate: 100 },
  { id: 'atencao', de: FAIXAS.atencao, ate: FAIXAS.alto },
]
/** As marcas da pessoa ficam fora da curva, onde nada as cobre: "ficando mal" acima dos 100%, "bem" abaixo do 0%. */
const MARGEM = { esq: 44, dir: 8, topo: 22, pe: 34 }

/** Quatro datas (ou menos, se não couberem), sempre com a primeira e a última. */
function datas(n, largura) {
  const k = Math.max(2, Math.min(4, Math.floor(largura / 95), n))
  return [...new Set(Array.from({ length: k }, (_, i) => Math.round((i / (k - 1)) * (n - 1))))]
}
/** O que o ponto diz: a chance e o nível, o dia e o que a pessoa marcou nele. */
function Ponto({ p, ref0 }) {
  return (
    <>
      <b>{p.v === null ? 'sem medida' : `${chanceTxt(p.v / 100)}, ${NOME_NIVEL[p.nivel]}`}</b>
      <span>{dataCurta(p.dia, ref0)}</span>
      {p.marca && <span>você marcou: {DITO[p.marca]}</span>}
    </>
  )
}
function Marca({ tipo, x, y }) {
  return (
    <g className={`g-marca g-m-${tipo}`} transform={`translate(${x} ${y})`}>
      {tipo === 'mal' ? <path d="M-5.500 -4.500H5.500L0 5Z" /> : <circle r="4" />}
    </g>
  )
}

export default function Curva({ pts, altura = 228 }) {
  const e = useLoja()
  const [box, W] = useLargura()
  const x0 = MARGEM.esq
  const x1 = W - MARGEM.dir
  const y0 = MARGEM.topo
  const y1 = altura - MARGEM.pe
  const ultimo = pts.length - 1
  // só abre dia que existe: num buraco não há o que mostrar
  const abrir = k => { if (e.dados.dias[pts[k].dia]) acoes.irDia(pts[k].dia) }
  const [i, liga] = usePonto(pts.length, W, x0, x1, abrir, ultimo)
  const X = escala(0, Math.max(1, ultimo), x0, x1)
  const Y = escala(0, 100, y1, y0)
  const P = pts.map((p, k) => (p.v === null ? null : [X(k), Y(p.v)]))
  const eixoX = datas(pts.length, W)
  return (
    <div ref={box} className="g al-curva">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" className="g-clica" {...liga}
        aria-label={`Chance estimada dia a dia, de ${dataCurta(pts[0].dia, e.real)} a ${dataCurta(pts[ultimo].dia, e.real)}. A partir de 25% é atenção; a partir de 60%, alto.`}>
        {ZONAS.map(z => <rect key={z.id} x={x0} width={x1 - x0} y={Y(z.ate)} height={Y(z.de) - Y(z.ate)} className={`al-zona al-z-${z.id}`} />)}
        {EIXO.map(t => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} className="g-grade" />
            <text x={x0 - 8} y={Y(t) + 4} textAnchor="end" className="g-t">{t}%</text>
          </g>
        ))}
        {eixoX.map((k, q) => (
          <text key={k} x={X(k)} y={altura - 5} textAnchor={q === 0 ? 'start' : q === eixoX.length - 1 ? 'end' : 'middle'} className="g-t">{dataCurta(pts[k].dia, e.real)}</text>
        ))}
        <line x1={X(ultimo)} x2={X(ultimo)} y1={y0} y2={y1} className="al-dia" />
        <path d={area(P, P.map(p => p && [p[0], y1]))} className="g-area" />
        <path d={caminho(P)} className="g-traco" />
        {/* um dia medido entre dois buracos não faz traço: sem o ponto, ele sumiria */}
        {P.map((p, k) => p && !P[k - 1] && !P[k + 1] && <circle key={k} cx={p[0]} cy={p[1]} r="2" className="g-nuvem" />)}
        {/* à esquerda: a curva termina no dia que se olha, e é ali que ela sobe quando o alerta acende */}
        {ZONAS.map(z => <text key={z.id} x={x0 + 8} y={Y(z.ate) + 16} className={`g-t al-n-${z.id}`}>{NOME_NIVEL[z.id]}</text>)}
        {pts.map((p, k) => p.marca && <Marca key={p.dia} tipo={p.marca} x={X(k)} y={p.marca === 'mal' ? y0 - 10 : y1 + 9} />)}
        {P[ultimo] && <circle cx={P[ultimo][0]} cy={P[ultimo][1]} r="4.5" className="g-atual" />}
        {i !== null && (
          <g>
            <line x1={X(i)} x2={X(i)} y1={y0} y2={y1} className="g-mira" />
            {P[i] && <circle cx={P[i][0]} cy={P[i][1]} r="4.5" className="g-foco" />}
          </g>
        )}
      </svg>
      <Leitura>{i !== null && <Dica x={X(i)} W={W}><Ponto p={pts[i]} ref0={e.real} /></Dica>}</Leitura>
    </div>
  )
}
