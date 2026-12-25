// OS TRÊS DESENHOS DO CORAÇÃO: uma medida dia a dia (HRV, FC em repouso), os batimentos hora a hora e a linha dos avisos.
// Buraco é buraco: o traço não o atravessa, e a leitura diz "sem medida". As peças são as de graficos/base.jsx.
import React, { useRef, useState } from 'react'
import { Dica, Leitura, area, caminho, escala, passos, useLargura, usePonto, useSegundoToque } from '../../graficos/base.jsx'
import { asHoras, dataCurta, diaDito, h2, mesCurto, numero, plural, somarDias } from '../../leituras/base.js'
import { useToque } from '../../movimento.js'
import { cx } from '../../tela.js'
import { aoSairComMouse } from '../../toque.js'

const EIXO = 42                            // px da coluna dos números, à esquerda
const MENOR_ALTURA = 4                     // unidades (ms, bpm) que o gráfico de uma medida cobre, no mínimo
const ponta = (x, x0, W) => (x > W - 70 ? 'end' : x < x0 + 50 ? 'start' : 'middle')

/** As linhas de grade com o número de cada uma. */
function Grade({ de, ate, x0, W, Y, n = 3 }) {
  return passos(de, ate, n).map(v => (
    <g key={v}>
      <line x1={x0} x2={W} y1={Y(v)} y2={Y(v)} className="g-grade" />
      <text x={x0 - 8} y={Y(v) + 4} textAnchor="end" className="g-t">{numero(v)}</text>
    </g>
  ))
}

/* ------------------------------------------------ uma medida, dia a dia */
/** As datas do pé: a primeira, a última e as do meio que couberem. */
function DatasDoPe({ pts, X, W, H, real }) {
  const n = Math.max(2, Math.min(4, Math.floor(W / 110)))
  const quais = Array.from({ length: n }, (_, k) => Math.round((k / (n - 1)) * (pts.length - 1)))
  return quais.map((k, q) => (
    <text key={k} x={X(k)} y={H - 6} textAnchor={q === 0 ? 'start' : q === n - 1 ? 'end' : 'middle'} className="g-t">{dataCurta(pts[k].dia, real)}</text>
  ))
}
/** Sem média, a linha liga os dias; a medida cercada de buracos não faz traço e aparece como ponto. */
function TracoDoDia({ P }) {
  return (
    <>
      <path d={caminho(P)} className="g-traco" />
      {P.map((p, k) => p && !P[k - 1] && !P[k + 1] && <circle key={k} cx={p[0]} cy={p[1]} r="2.4" className="g-so" />)}
    </>
  )
}
/** Com média móvel, os dias viram pontos e quem se lê é a média. */
function PontosEMedia({ P, M }) {
  return (
    <>
      {P.map((p, k) => p && <circle key={k} cx={p[0]} cy={p[1]} r="2.2" className="g-nuvem" />)}
      <path d={caminho(M, true)} className="g-traco" />
    </>
  )
}
/**
 * pts = [{ dia, v | null }], um por dia. `mov`: a média de 7 dias (e então os dias viram pontos). `faixa`: [de, até] do seu normal.
 * `extremos` = [[índice, texto]]: o maior em cima do ponto, o menor embaixo. O último ponto é o dia aberto.
 */
export function SerieDiaria({ pts, mov, faixa, altura, un, nome, real, extremos = [], abrir }) {
  const [box, W] = useLargura()
  const ultima = pts.length - 1
  const x1 = W - 8
  const [i, liga] = usePonto(pts.length, W, EIXO, x1, k => abrir(pts[k].dia), ultima)
  const vs = [...pts.map(p => p.v).filter(v => v !== null), ...(faixa || [])]
  const [menor, maior] = [Math.min(...vs), Math.max(...vs)]
  // o eixo é escrito sem casa decimal: com menos de 4 unidades de altura ele repetiria o número (e 1 ms viraria montanha)
  const respiro = Math.max((maior - menor) * (extremos.length ? 0.2 : 0.12), (MENOR_ALTURA - (maior - menor)) / 2)
  const de = menor - respiro
  const ate = maior + respiro
  const pe = altura - 24
  const X = escala(0, ultima, EIXO, x1)
  const Y = escala(de, ate, pe, 8)
  const ligar = serie => serie.map((p, k) => (Number.isFinite(p.v) ? [X(k), Y(p.v)] : null))
  const P = ligar(pts)
  const lido = i === null ? null : pts[i]
  const media = lido && mov && Number.isFinite(mov[i].v) ? mov[i].v : null
  return (
    <div ref={box} className="g g-serie">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label={nome} {...liga} className="g-clica">
        {faixa && <rect x={EIXO} width={x1 - EIXO} y={Y(faixa[1])} height={Math.max(2, Y(faixa[0]) - Y(faixa[1]))} className="g-faixa" />}
        <Grade de={de} ate={ate} x0={EIXO} W={x1} Y={Y} />
        <DatasDoPe pts={pts} X={X} W={W} H={altura} real={real} />
        {mov ? <PontosEMedia P={P} M={ligar(mov)} /> : <TracoDoDia P={P} />}
        {extremos.map(([k, texto], q) => (
          <text key={q} x={P[k][0]} y={P[k][1] + (q ? 18 : -10)} textAnchor={ponta(P[k][0], EIXO, W)} className="g-t g-t2 g-solto">{texto}</text>
        ))}
        {P[ultima] && <circle cx={P[ultima][0]} cy={P[ultima][1]} r="4.5" className="g-atual" />}
        {i !== null && <line x1={X(i)} x2={X(i)} y1="8" y2={pe} className="g-mira" />}
        {i !== null && P[i] && <circle cx={P[i][0]} cy={P[i][1]} r="4.5" className="g-foco" />}
      </svg>
      <Leitura>
        {lido && (
          <Dica x={X(i)} W={W}>
            <b>{lido.v === null ? 'Sem medida' : `${numero(lido.v)} ${un}`}</b>
            {media !== null && <span>média de 7 dias {numero(media)} {un}</span>}
            <span>{diaDito(lido.dia, real)}</span>
          </Dica>
        )}
      </Leitura>
    </div>
  )
}

/* ------------------------------------------------ hora a hora */
/** O mínimo e o máximo de cada hora. Uma hora sozinha entre buracos não faz mancha: vira um risco de pé. */
function BandaDoDia({ C, X, Y }) {
  const ponto = f => C.map((c, h) => (c ? [X(h), Y(c[f])] : null))
  return (
    <>
      <path d={area(ponto('max'), ponto('min'))} className="g-banda" />
      <path d={caminho(ponto('med'))} className="g-traco" />
      {C.map((c, h) => c && !C[h - 1] && !C[h + 1] && (
        <g key={h}>
          <line x1={X(h)} x2={X(h)} y1={Y(c.max)} y2={Y(c.min)} className="g-risco" />
          <circle cx={X(h)} cy={Y(c.med)} r="2.6" className="g-so" />
        </g>
      ))}
    </>
  )
}
export function BatimentosPorHora({ d, altura }) {
  const { porHora: C, normal, sono } = d
  const [box, W] = useLargura()
  const XH = escala(0, 24, EIXO, W - 4)    // a hora cheia; o ponto de cada hora fica no meio dela
  const X = h => XH(h + 0.5)
  const [i, liga] = usePonto(24, W, X(0), X(23), null, 12)
  const vs = [...C.filter(Boolean).flatMap(c => [c.min, c.max]), ...normal.filter(Boolean).flatMap(n => [n.lo, n.hi])]
  const de = Math.min(...vs) - 6
  const ate = Math.max(...vs) + 6
  const pe = altura - 24
  const Y = escala(de, ate, pe, 8)
  const costume = f => normal.map((n, h) => (n ? [X(h), Y(n[f])] : null))
  const lida = i === null ? null : C[i]
  return (
    <div ref={box} className="g g-horas">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label="Batimentos em cada hora do dia" {...liga}>
        {sono && <rect x={XH(sono.de)} width={XH(sono.ate) - XH(sono.de)} y="8" height={pe - 8} className="g-dormindo" />}
        <Grade de={de} ate={ate} x0={EIXO} W={W} Y={Y} />
        <path d={area(costume('hi'), costume('lo'))} className="g-costume" />
        <path d={caminho(costume('med'))} className="g-costume-m" />
        <BandaDoDia C={C} X={X} Y={Y} />
        {sono && XH(sono.ate) - XH(sono.de) > 74 && <text x={XH(sono.de) + 8} y="23" className="g-t">{sono.nome}</text>}
        {[0, 6, 12, 18, 24].map(h => (
          <text key={h} x={XH(h)} y={altura - 6} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="g-t">{h2(h % 24)}</text>
        ))}
        {i !== null && <line x1={X(i)} x2={X(i)} y1="8" y2={pe} className="g-mira" />}
        {lida && <circle cx={X(i)} cy={Y(lida.med)} r="4.5" className="g-foco" />}
      </svg>
      <Leitura>
        {i !== null && (
          <Dica x={X(i)} W={W}>
            <b>{lida ? `${numero(lida.med)} bpm` : 'Sem medida'}</b>
            {lida && <span>de {numero(lida.min)} a {numero(lida.max)}</span>}
            {normal[i] && <span>costume do horário {numero(normal[i].med)}</span>}
            <span>{h2(i)} {asHoras(h2((i + 1) % 24))}</span>
          </Dica>
        )}
      </Leitura>
    </div>
  )
}

/* ------------------------------------------------ os avisos, na linha dos meses */
const PERTO_PX = 30                        // até onde o ponteiro alcança o aviso mais perto
/** Os começos de mês que cabem no eixo, de 1, 2, 3, 4, 6 ou 12 em 12 meses. O ano aparece onde ele muda. */
export function mesesDoEixo(de, ate, X) {
  const meses = []
  for (let m = `${de.slice(0, 7)}-01`; m <= ate; m = `${somarDias(m, 32).slice(0, 7)}-01`) meses.push(m)
  const umMes = meses.length > 1 ? (X(meses[meses.length - 1]) - X(meses[0])) / (meses.length - 1) : Infinity
  const cabe = de.slice(0, 4) === ate.slice(0, 4) ? 46 : 96          // com o ano, o rótulo é mais largo
  const passo = [1, 2, 3, 4, 6].find(p => umMes * p >= cabe) || 12
  let ano = ate.slice(0, 4)
  return meses.filter((_, k) => k % passo === 0).map(m => {
    const mudou = m.slice(0, 4) !== ano
    ano = m.slice(0, 4)
    return { m, texto: mudou ? `${mesCurto(m)} ${ano}` : mesCurto(m) }
  })
}
/** Um lugar só no teclado: as setas andam de aviso em aviso, do mais velho ao mais novo, e Enter ou espaço abre. `pontos` vem nessa ordem. */
function useAviso(pontos, W, H, abrir) {
  const [tocar, apagou] = useSegundoToque()
  const ref = useRef(null)
  const [k, setK] = useState(null)
  const perto = ev => {
    const r = ref.current.getBoundingClientRect()
    const x = ((ev.clientX - r.left) / r.width) * W
    const y = ((ev.clientY - r.top) / r.height) * H
    let achado = null
    let menor = PERTO_PX
    pontos.forEach((p, q) => { const d = Math.hypot(p.x - x, p.y - y); if (d <= menor) { menor = d; achado = q } })
    setK(achado)
    return achado
  }
  const apagar = () => { apagou(); setK(null) }
  const abre = p => { apagar(); abrir(p) }
  const tecla = ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]
    if (d) {
      ev.preventDefault()
      ev.stopPropagation()
      setK(q => (q === null ? pontos.length - 1 : Math.max(0, Math.min(pontos.length - 1, q + d))))
    }
    if (['Enter', ' '].includes(ev.key) && k !== null) { ev.preventDefault(); abre(pontos[k]) }
  }
  return [k !== null && k < pontos.length ? k : null, {
    ref, tabIndex: 0, onPointerMove: perto, onPointerDown: perto, onPointerLeave: aoSairComMouse(apagar), onBlur: apagar, onKeyDown: tecla,
    onClick: ev => { const q = perto(ev); if (q !== null) tocar(pontos[q].id, () => abre(pontos[q])) },
  }]
}
/** Uma linha por tipo de aviso. O ponto cresce com a contagem do dia; o dia aberto tem um fio de cima a baixo. */
export function LinhaDosAvisos({ lista, nomes, de, ate, dia, real, abrir }) {
  const [box, W] = useLargura()
  const toque = useToque()
  const estreito = W < 520                 // no telefone o nome sobe para cima da linha
  const x0 = estreito ? 0 : 108
  const passo = estreito ? 48 : toque ? 46 : 34
  const ids = Object.keys(nomes)
  const H = ids.length * passo + 24
  const dias = escala(Date.parse(de), Date.parse(ate), x0 + 10, W - 12)
  const X = d => dias(Date.parse(d))
  const alturaDe = trilha => ids.indexOf(trilha) * passo + (estreito ? passo - 13 : passo / 2)
  const pontos = lista.filter(a => nomes[a.trilha]).map(a => ({ ...a, x: X(a.dia), y: alturaDe(a.trilha), raio: 5 + Math.min(5, 1.6 * Math.sqrt(a.n - 1)) })).reverse()
  const [k, liga] = useAviso(pontos, W, H, p => abrir(p.dia))
  const lido = k === null ? null : pontos[k]
  return (
    <div ref={box} className="g g-avisos">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Avisos do relógio ao longo dos meses. As setas leem aviso por aviso." {...liga} className="g-clica">
        {mesesDoEixo(de, ate, X).map(({ m, texto }) => (
          <g key={m}>
            <line x1={X(m)} x2={X(m)} y1="0" y2={H - 20} className="g-grade" />
            <text x={X(m)} y={H - 5} textAnchor={X(m) < 20 ? 'start' : X(m) > W - 20 ? 'end' : 'middle'} className="g-t">{texto}</text>
          </g>
        ))}
        {dia >= de && dia <= ate && <line x1={X(dia)} x2={X(dia)} y1="0" y2={H - 20} className="g-hoje" />}
        {ids.map(id => (
          <g key={id}>
            <line x1={x0} x2={W} y1={alturaDe(id)} y2={alturaDe(id)} className="g-base" />
            <text x="0" y={estreito ? alturaDe(id) - 16 : alturaDe(id) + 4} className="g-t g-t2">{nomes[id]}</text>
          </g>
        ))}
        {pontos.map((p, q) => <circle key={p.id} cx={p.x} cy={p.y} r={p.raio + (q === k ? 2 : 0)} className={cx('g-ev', `ev-${p.trilha}`, (q === k || p.dia === dia) && 'foco')} />)}
      </svg>
      <Leitura>
        {lido && (
          <Dica x={lido.x} W={W} y={Math.max(0, lido.y - 74)}>
            <b>{lido.nome}{lido.n > 1 && `, ${plural(lido.n, 'vez', 'vezes')}`}</b>
            <span>{dataCurta(lido.dia, real)}{lido.quando && `, ${lido.quando}`}</span>
          </Dica>
        )}
      </Leitura>
    </div>
  )
}
