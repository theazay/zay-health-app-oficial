// "O que é isso?" — o botão no canto do painel e a gaveta que abre dentro dele:
// o que a medida é, uma régua com faixas e valores de exemplo, onde você está hoje
// e onde fica o seu normal. Conteúdo em guia.js.
import React, { useId, useState } from 'react'
import { GUIA, reguaDe, zonaDe } from './guia.js'
import { fmtValor, infoCampo } from './st/dados.js'
import { normalDe } from './dados.js'

/** Ícone ⓘ discreto, colado ao fim do título: "o que é isso?" só no passar do mouse (e para leitor de tela). */
export function BotaoGuia({ aberto, onClick, controla }) {
  const dica = aberto ? 'fechar a explicação' : 'o que é isso?'
  return (
    <button type="button" className={`bt-guia ${aberto ? 'on' : ''}`} aria-expanded={aberto} aria-controls={controla}
      aria-label={dica} title={dica} onClick={onClick}>
      {/* UM círculo só (o anel do botão) com o "i" no meio: ícone com círculo próprio + anel de "aberto"
          davam dois traços finos concêntricos que borravam diferente em posição de meio pixel */}
      <span className="bt-guia-anel" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 7.1v4.6" /><circle cx="8" cy="4.7" r="1.05" /></svg>
      </span>
    </button>
  )
}

/** itens = [{ campo, valor, base }] — com mais de um, chips para escolher a medida. */
export function GuiaGaveta({ itens, id }) {
  const [qual, setQual] = useState(0)
  const item = itens[Math.min(qual, itens.length - 1)]
  const g = GUIA[item.campo]
  if (!g) return null
  const regua = reguaDe(item.campo, item.base)
  return (
    <div className="guia" id={id}>
      {itens.length > 1 && (
        <div className="guia-chips" role="tablist" aria-label="Medida">
          {itens.map((it, k) => (
            <button key={it.campo} type="button" role="tab" aria-selected={k === qual} className={k === qual ? 'on' : ''} onClick={() => setQual(k)}>
              {infoCampo(it.campo).rotulo}
            </button>
          ))}
        </div>
      )}
      <p className="guia-oque"><b>{infoCampo(item.campo).rotulo}.</b> {g.oque}</p>
      {regua && <Regua campo={item.campo} regua={regua} valor={item.valor} base={item.base} />}
      <ul className="guia-ler">{g.ler.map(t => <li key={t}>{t}</li>)}</ul>
      {g.exemplo && <p className="guia-ex">{g.exemplo}</p>}
      <p className="guia-pe">
        {regua ? (regua.pessoal ? 'Faixas feitas do SEU normal (os 28 dias antes do dia mostrado), porque esta medida varia muito de pessoa para pessoa.' : 'Faixas: referência geral para adultos.') : ''}
        {' '}Orienta, não diagnostica.
      </p>
    </div>
  )
}

/** A régua: faixas coloridas no domínio da medida, valores nas divisas, você hoje e o seu normal. */
function Regua({ campo, regua, valor, base }) {
  const [a, b] = regua.dominio
  const fr = v => Math.max(0, Math.min(1, (v - a) / (b - a)))
  const pct = v => `${(fr(v) * 100).toFixed(2)}%`
  const segs = []
  let de = a
  for (const zz of regua.zonas) {
    const ate = Math.min(zz.ate, b)
    if (ate > de) segs.push({ ...zz, de, ate })
    de = Math.max(de, ate)
  }
  const fmt = v => fmtValor(campo, v, false)
  const fmtU = v => fmtValor(campo, v, true)
  const z = zonaDe(regua, valor)
  const temV = Number.isFinite(valor)
  const temN = base && Number.isFinite(base.mediana)
  return (
    <figure className="guia-regua" aria-label={temV ? `hoje ${fmtU(valor)}${z ? `, faixa ${z.nome}` : ''}` : 'régua da medida'}>
      <div className="guia-pinos">
        {temV && <span className={`guia-pino hoje tom-${z ? z.tom : 'ok'} ${fr(valor) < 0.18 ? 'esq' : fr(valor) > 0.82 ? 'dir' : ''}`} style={{ left: pct(valor) }}>hoje <b>{fmtU(valor)}</b>{z ? ` · ${z.nome}` : ''}</span>}
      </div>
      <div className="guia-trilho">
        {segs.map(s => (
          <span key={s.nome + s.de} className={`guia-seg tom-${s.tom}`} style={{ left: pct(s.de), width: `calc(${pct(s.ate)} - ${pct(s.de)})` }} />
        ))}
        {temN && <i className="guia-normal" style={{ left: pct(base.mediana) }} title="seu normal" />}
        {temV && <i className="guia-hoje" style={{ left: pct(valor) }} />}
      </div>
      <div className="guia-nomes">
        {segs.map(s => (
          <span key={s.nome + s.de} className={`tom-${s.tom}`} style={{ left: pct(s.de), width: `calc(${pct(s.ate)} - ${pct(s.de)})` }}>{s.nome}</span>
        ))}
      </div>
      <div className="guia-divisas">
        {segs.slice(1).map(s => <span key={s.de} style={{ left: pct(s.de) }}>{fmt(s.de)}</span>)}
      </div>
      {temN && <figcaption className="guia-leg"><i className="guia-normal-leg" />seu normal {fmtU(base.mediana)}</figcaption>}
    </figure>
  )
}

/** Itens do guia para medidas do dia (valor do dia + o seu normal de 28 dias). */
export function guiaDoDia(dados, dia, campos) {
  const ler = d => dados.dias[d]
  const o = dados.dias[dia] || {}
  return campos.map(campo => ({ campo, valor: o[campo], base: normalDe(ler, campo, dia) }))
}

/** Estado do botão + da gaveta, para o Painel. */
export function useGuia() {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  return { aberto, alternar: () => setAberto(x => !x), id: `guia${id.replace(/:/g, '')}` }
}
