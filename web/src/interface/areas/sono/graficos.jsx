// OS TRÊS DESENHOS DO SONO: a noite numa fita, 60 noites de quando dormiu a quando acordou, e as 14 últimas por fase.
// As peças (largura, escala, leitura, dica) são as de graficos/base.jsx; o jeito de ler com mouse, dedo e teclado também.
import React, { useId, useRef, useState } from 'react'
import { Dica, Leitura, escala, useLargura, usePonto } from '../../graficos/base.jsx'
import { asHoras, dataCurta, diaDito, duracaoH, h2, hora, relogioDe } from '../../leituras/base.js'
import { cx } from '../../tela.js'
import { aoSairComMouse } from '../../toque.js'
import { FASES, NOME_FASE, horaNaFita, letraDoDia } from './leituras.js'

/* ------------------------------------------------ a noite numa fita */
const MIN_ENTRE_HORAS = 54                 // px entre um rótulo de hora e o seguinte
/** As horas cheias do eixo, de 1, 2, 3, 4 ou 6 em 6 horas, conforme a largura. */
export function horasDoEixo(de, ate, largura) {
  const horas = Math.max(1 / 60, (ate - de) / 60)
  const passo = [1, 2, 3, 4, 6].find(p => (largura / horas) * p >= MIN_ENTRE_HORAS) || 6
  const saida = []
  for (let m = Math.ceil(de / 60) * 60; m <= ate; m += 60) if ((((m / 60) % 24) + 24) % passo === 0) saida.push(m)
  return saida
}
/** O trecho que se lê: pela posição do ponteiro ou, com as setas, de fase em fase. A leitura fica quando o dedo sai. */
function useTrecho(blocos, minutoEm) {
  const ref = useRef(null)
  const [k, setK] = useState(null)
  const ler = ev => {
    const r = ref.current.getBoundingClientRect()
    const m = minutoEm((ev.clientX - r.left) / r.width)
    const achado = blocos.findIndex(b => m >= b.de && m < b.ate)
    setK(achado >= 0 ? achado : m < blocos[0].de ? 0 : blocos.length - 1)
  }
  const tecla = ev => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    ev.stopPropagation()
    setK(x => (x === null ? (d > 0 ? 0 : blocos.length - 1) : Math.max(0, Math.min(blocos.length - 1, x + d))))
  }
  return [k !== null && k < blocos.length ? k : null, {
    ref, tabIndex: 0, onPointerMove: ler, onPointerDown: ler, onPointerLeave: aoSairComMouse(() => setK(null)), onBlur: () => setK(null), onKeyDown: tecla,
  }]
}
function LegendaDasFases({ blocos }) {
  const tem = new Set(blocos.map(b => b.fase))
  const itens = [...FASES.filter(f => tem.has(f.id)).map(f => f.id), tem.has('semfase') && 'semfase', tem.has('vazio') && 'vazio'].filter(Boolean)
  return <p className="g-legf">{itens.map(id => <span key={id}><i className={`f-${id}`} />{NOME_FASE[id]}</span>)}</p>
}
export function Fita({ blocos, altura }) {
  const [box, W] = useLargura()
  const id = useId()
  const de = blocos[0].de
  const ate = Math.max(...blocos.map(b => b.ate))
  const X = escala(de, ate, 0, W)
  const pe = altura - 22
  const [k, liga] = useTrecho(blocos, fr => de + fr * (ate - de))
  const lido = k === null ? null : blocos[k]
  const meio = lido && X((lido.de + lido.ate) / 2)
  return (
    <div ref={box} className="g g-fita">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label="Fases do sono ao longo da noite. As setas leem fase por fase." {...liga}>
        <clipPath id={id}><rect width={W} height={pe} rx="6" /></clipPath>
        <g clipPath={`url(#${id})`}>
          {blocos.map((b, i) => (
            <rect key={i} x={X(b.de)} width={Math.max(1, X(b.ate) - X(b.de) + 0.6)} height={pe} className={cx(`f-${b.fase}`, k !== null && k !== i && 'apagado')} />
          ))}
        </g>
        {horasDoEixo(de, ate, W).map(m => (
          <text key={m} x={X(m)} y={altura - 4} textAnchor={X(m) > W - 16 ? 'end' : X(m) < 16 ? 'start' : 'middle'} className="g-t">{horaNaFita(blocos, m).slice(0, 2)}h</text>
        ))}
      </svg>
      <Leitura>
        {lido && <Dica x={meio} W={W} y={8}><b>{NOME_FASE[lido.fase]}, {duracaoH((lido.ate - lido.de) / 60)}</b><span>{relogioDe(lido.de + lido.virada[0])} a {relogioDe(lido.ate + lido.virada[1])}</span></Dica>}
      </Leitura>
      <LegendaDasFases blocos={blocos} />
    </div>
  )
}

/** A leitura ao lado da coluna, nunca por cima dela: é a coluna que se está lendo. */
function AoLado({ x, W, larga, children }) {
  const esquerda = x > W / 2
  return <div className={`g-dica g-dica-${esquerda ? 'esq' : 'dir'}`} style={{ left: x + (esquerda ? -larga / 2 : larga / 2) }}>{children}</div>
}
/* ------------------------------------------------ até 60 noites: de quando dormiu a quando acordou */
function LinhasDeHora({ de, ate, x0, W, Y }) {
  const horas = []
  for (let m = Math.ceil(de / 120) * 120; m <= ate; m += 120) horas.push(m)
  return horas.map(m => (
    <g key={m}>
      <line x1={x0} x2={W} y1={Y(m)} y2={Y(m)} className="g-grade" />
      <text x={x0 - 8} y={Y(m) + 4} textAnchor="end" className="g-t">{h2(Number(relogioDe(m).slice(0, 2)))}</text>
    </g>
  ))
}
export function SessentaNoites({ h, altura, real, abrir }) {
  const { noites, janela } = h
  const [box, W] = useLargura()
  const com = noites.filter(n => n.n)
  const x0 = 44
  const ultima = noites.length - 1
  const [i, liga] = usePonto(noites.length, W, x0 + 6, W - 8, k => abrir(noites[k].dia), ultima)
  const de = Math.min(...com.map(n => n.ini)) - 25
  const ate = Math.max(...com.map(n => n.fim)) + 25
  const pe = altura - 22
  const Y = escala(de, ate, 6, pe)
  const X = escala(0, ultima, x0 + 6, W - 8)
  const larga = Math.max(2, Math.min(12, ((W - x0) / noites.length) * 0.62))
  const lida = i === null ? null : noites[i]
  return (
    <div ref={box} className="g g-noites">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label={`Hora de dormir e de acordar em cada uma das últimas ${noites.length} noites`} {...liga} className="g-clica">
        {janela && <rect x={x0} width={W - x0} y={Y(janela.ini)} height={Math.max(1, Y(janela.fim) - Y(janela.ini))} className="g-faixa" />}
        <LinhasDeHora de={de} ate={ate} x0={x0} W={W} Y={Y} />
        {noites.map((n, k) => (n.n ? (
          <rect key={n.dia} x={X(k) - larga / 2} width={larga} y={Y(n.ini)} height={Math.max(2, Y(n.fim) - Y(n.ini))} rx={larga / 2.5}
            className={cx('g-barra', k > ultima - 7 && 'semana', n.naCama && 'cama', k === ultima && 'sel', k === i && 'foco')} />
        ) : <circle key={n.dia} cx={X(k)} cy={pe - 3} r="1.4" className={cx('g-falta', k === i && 'foco')} />))}
        {[0, Math.floor(noites.length / 2), ultima].map((k, q) => (
          <text key={k} x={X(k)} y={altura - 5} textAnchor={['start', 'middle', 'end'][q]} className="g-t">{dataCurta(noites[k].dia, real)}</text>
        ))}
      </svg>
      <Leitura>
        {lida && (
          <AoLado x={X(i)} W={W} larga={larga}>
            <b>{lida.n ? `${duracaoH(lida.h)}${lida.naCama ? ' na cama' : ''}` : lida.falta}</b>
            {lida.n && <span>{hora(lida.n.inicio)} {asHoras(hora(lida.n.fim))}</span>}
            <span>{diaDito(lida.dia, real)}</span>
          </AoLado>
        )}
      </Leitura>
    </div>
  )
}

/* ------------------------------------------------ as últimas noites, por fase */
const NOMES_CURTOS = { ...NOME_FASE, semfase: 'Sem fase' }
function LeituraDaNoite({ noite: { n, naCama, h, partes, eficiencia, dia, falta }, real }) {
  return (
    <>
      <b>{!n ? falta : naCama ? `${duracaoH(h)} na cama` : `${duracaoH(h)} dormindo`}</b>
      {!naCama && [...partes].reverse().map(p => <span key={p.id}>{NOMES_CURTOS[p.id]} {duracaoH(p.h)}</span>)}
      {eficiencia && <span>Eficiência {eficiencia}</span>}
      <span>{diaDito(dia, real)}</span>
    </>
  )
}
/** Uma noite em pé: cada fase é um pedaço da coluna, com um fio entre elas. */
function Coluna({ partes, meio, larga, pe, Y }) {
  let soma = 0
  return partes.map(p => {
    const y1 = Y(soma)
    soma += p.h
    const y0 = Y(soma)
    return <rect key={p.id} x={meio - larga / 2} width={larga} y={Math.min(pe - 1, y0 + 0.75)} height={Math.max(1, y1 - y0 - 1.5)} rx={Math.min(3, (y1 - y0) / 3)} className={`f-${p.id}`} />
  })
}
export function NoitesPorFase({ u, altura, real, abrir }) {
  const { noites, faixa } = u
  const [box, W] = useLargura()
  const lp = W / noites.length
  const ultima = noites.length - 1
  const cabem = lp >= 52                   // no computador cada noite leva a duração em cima e a eficiência embaixo
  const [i, liga] = usePonto(noites.length, W, lp / 2, W - lp / 2, k => abrir(noites[k].dia), ultima)
  const pe = altura - (cabem ? 40 : 22)
  const teto = Math.max(1, ...noites.map(n => n.total || 0), faixa ? faixa[1] : 0)
  const Y = escala(0, teto, pe, cabem ? 24 : 6)
  const larga = Math.min(lp * 0.66, 44)
  return (
    <div ref={box} className="g g-pilhas">
      <svg viewBox={`0 0 ${W} ${altura}`} width="100%" height={altura} role="img" aria-label="As últimas 14 noites, com o tempo em cada fase do sono" {...liga} className="g-clica">
        {faixa && <rect width={W} y={Y(faixa[1])} height={Math.max(2, Y(faixa[0]) - Y(faixa[1]))} className="g-faixa" />}
        <line x1="0" x2={W} y1={pe} y2={pe} className="g-base" />
        {noites.map((n, k) => {
          const meio = k * lp + lp / 2
          return (
            <g key={n.dia} className={cx('noite', k === ultima && 'sel', k === i && 'foco')}>
              <Coluna partes={n.partes} meio={meio} larga={larga} pe={pe} Y={Y} />
              {!n.n && <circle cx={meio} cy={pe - 5} r="1.6" className="g-falta" />}
              {cabem && n.n && <text x={meio} y={Y(n.total) - 7} textAnchor="middle" className="g-t g-t2">{duracaoH(n.h)}</text>}
              <text x={meio} y={pe + 17} textAnchor="middle" className={cx('g-t', k === ultima && 'g-t2')}>{letraDoDia(n.dia)}</text>
              {cabem && <text x={meio} y={pe + 35} textAnchor="middle" className="g-t">{n.n ? (n.naCama ? 'na cama' : n.eficiencia) : ''}</text>}
            </g>
          )
        })}
      </svg>
      <Leitura>{i !== null && <AoLado x={i * lp + lp / 2} W={W} larga={larga}><LeituraDaNoite noite={noites[i]} real={real} /></AoLado>}</Leitura>
    </div>
  )
}
