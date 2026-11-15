// A NOITE — o bloco da noite do capítulo Sono do Diário (app/propostas/diario/capitulos/Sono.jsx
// + graficos.jsx Hipnograma), portado para a fusão: frase que lê a noite, hipnograma no
// relógio de parede (minutos relativos à meia-noite do dia em que acordou: a noite dele,
// 03h–05h → 09h–12h, cabe sem supor "23h às 7h"), as quatro fases com a fração da noite e o
// normal, e os fatos contra o normal. Classes dn-* (as do Diário colidiam com as da Central).
import React, { useMemo } from 'react'
import { paraData, diaDe, numero, duracaoH, linhaDeBase } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { lerNoite } from '../dados.js'
import { Painel, useLargura, useEntrada } from '../pecas.jsx'

const pad = n => String(n).padStart(2, '0')
const difDias = (a, b) => Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5)
/** Minutos do texto de data relativos à meia-noite de `diaRef` (23:27 da véspera = −33). */
function minRel(texto, diaRef) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(texto || ''))
  if (!m) return null
  return Number(m[2]) * 60 + Number(m[3]) + Number(m[4] || 0) / 60 + 1440 * difDias(m[1], diaRef)
}
function relHora(min) {
  if (!Number.isFinite(min)) return '—'
  const t = ((Math.floor(min + 1e-6) % 1440) + 1440) % 1440
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}
const pct = v => (Number.isFinite(v) ? `${numero(v * 100, 0)}%` : '—')
const ESTAGIO = { Core: 'core', Deep: 'profundo', REM: 'rem', Awake: 'acordado', Asleep: 'semEstagio' }
const ROTULO = { acordado: 'Acordado', rem: 'REM', core: 'Essencial', profundo: 'Profundo' }
const FAIXAS = ['acordado', 'rem', 'core', 'profundo']
const FAIXA_DE = { acordado: 0, rem: 1, core: 2, semEstagio: 2, profundo: 3 }

function trechosDaNoite(trechos, noite) {
  if (!noite || noite.soNaCama) return []
  const ini = +paraData(noite.inicio) - 1000
  const fim = +paraData(noite.fim) + 1000
  const dias = new Set([diaDe(noite.inicio), diaDe(noite.fim)])
  const saida = []
  for (const t of trechos || []) {
    if (!dias.has(String(t.inicio).slice(0, 10))) continue
    if ((t.fonte || '') !== (noite.fonte || '')) continue
    const est = ESTAGIO[t.estagio]
    if (!est) continue
    const a = +paraData(t.inicio)
    const b = +paraData(t.fim)
    if (a < ini || b > fim || b <= a) continue
    saida.push({ a: minRel(t.inicio, noite.dia), b: minRel(t.fim, noite.dia), estagio: est })
  }
  return saida.sort((x, y) => x.a - y.a)
}

function marcasHora(ini, fim, util, minPx = 54) {
  const horas = (fim - ini) / 60
  const passo = [1, 2, 3, 4, 6].find(p => (util / horas) * p >= minPx) || 6
  const saida = []
  for (let m = Math.ceil(ini / 60) * 60; m <= fim; m += 60) if ((((m / 60) % 24) + 24) % passo === 0) saida.push(m)
  return saida
}

function Hipnograma({ trechos, altura = 190 }) {
  const anima = useEntrada()
  const [ref, w] = useLargura(760)
  const ini = trechos[0].a
  const fim = trechos[trechos.length - 1].b
  const gl = 74
  const gr = 6
  const gb = 22
  const fh = (altura - gb) / FAIXAS.length
  const x = m => gl + ((m - ini) / Math.max(1, fim - ini)) * (w - gl - gr)
  const horas = marcasHora(ini, fim, w - gl - gr)
  const t = m => ((m - ini) / Math.max(1, fim - ini)).toFixed(3)
  return (
    <div ref={ref} className="dn-hipno">
      <svg width={w} height={altura} role="img" aria-label="Fases do sono ao longo da noite"
        className={anima ? 'fu-anima' : ''} style={{ '--L': `${w - gl - gr}px` }}>
        {FAIXAS.map((f, i) => (
          <g key={f}>
            <line x1={gl} x2={w - gr} y1={i * fh + fh / 2} y2={i * fh + fh / 2} className="dn-guia" />
            <text x={0} y={i * fh + fh / 2 + 4} className="dn-rot">{ROTULO[f]}</text>
          </g>
        ))}
        {horas.map(m => (
          <g key={m}>
            <line x1={x(m)} x2={x(m)} y1={0} y2={altura - gb + 4} className="dn-grade" />
            <text x={x(m)} y={altura - 6} textAnchor="middle" className="dn-eixo">{relHora(m)}</text>
          </g>
        ))}
        {trechos.map((tr, i) => {
          const prox = trechos[i + 1]
          const y0 = (FAIXA_DE[tr.estagio] ?? 2) * fh
          return (
            <g key={i}>
              <rect x={x(tr.a)} y={y0 + 3} width={Math.max(1, x(tr.b) - x(tr.a))} height={fh - 6} rx={2}
                className={`dn-est dn-est-${tr.estagio} hipno-fase`} style={{ '--t': t(tr.a) }} />
              {prox && FAIXA_DE[prox.estagio] !== FAIXA_DE[tr.estagio] && Math.abs(prox.a - tr.b) < 2 && (
                <line x1={x(tr.b)} x2={x(tr.b)} y1={y0 + fh / 2} y2={(FAIXA_DE[prox.estagio] ?? 2) * fh + fh / 2}
                  className="dn-degrau fu-surge" />
              )}
            </g>
          )
        })}
        <line x1={gl} x2={gl} y1={0} y2={altura - gb} className="hipno-varre" />
      </svg>
    </div>
  )
}

function Fato({ rotulo, valor, normal, destaque }) {
  return (
    <div className={`dn-fato ${destaque ? 'destaque' : ''}`}>
      <span className="dn-fato-rot">{rotulo}</span>
      <span className="dn-fato-v">{valor}</span>
      {normal && <span className="dn-fato-n">{normal}</span>}
    </div>
  )
}

export default function NoiteDiario({ i = 0 }) {
  const { app } = useCentral()
  const { dados, noites, dia } = app
  const n = noites[dia]
  const trechos = useMemo(() => trechosDaNoite(dados.trechosSono, n), [dados, n])
  const ler = lerNoite(noites)
  const base = campo => linhaDeBase(ler, campo, dia, { janela: 28, minimo: 7 })
  const nrm = (b, f) => (b ? `normal ${f(b.mediana)}` : 'sem normal ainda')
  const meta = useMemo(() => {
    const e = (dados.eventos || []).filter(x => x.secao === 'sleep_duration_goal').pop()
    return e && Number.isFinite(Number(e.resumo)) ? Number(e.resumo) : null
  }, [dados])
  const deitou = n ? minRel(n.inicio, n.dia) : null
  const acordou = n ? minRel(n.fim, n.dia) : null
  const bDorm = base('dormidoH')
  let frase
  if (!n) frase = 'Nenhuma noite termina neste dia.'
  else if (n.soNaCama) frase = `Antes do relógio: só o horário na cama do iPhone, ${relHora(deitou)} → ${relHora(acordou)} (${duracaoH(n.naCamaH)}). Sem fases, não entra na prontidão.`
  else {
    const dif = bDorm ? n.dormidoH - bDorm.mediana : null
    frase = `Deitou às ${relHora(deitou)}, acordou às ${relHora(acordou)}: ${duracaoH(n.dormidoH)} dormindo em ${duracaoH(n.janelaH)} de noite`
      + (dif !== null ? (Math.abs(dif) < 1 / 12 ? ', igual ao seu normal' : `, ${duracaoH(Math.abs(dif))} ${dif > 0 ? 'a mais' : 'a menos'} que o seu normal (${duracaoH(bDorm.mediana)})`) : '')
      + (meta ? `. Meta do iPhone: ${meta} h.` : '.')
  }
  const est = n && !n.soNaCama ? [
    ['profundo', 'Profundo', n.profundoH, 'profundoH'], ['core', 'Essencial', n.coreH, 'coreH'],
    ['rem', 'REM', n.remH, 'remH'], ['acordado', 'Acordado', n.acordadoH, 'acordadoH'],
  ] : []
  const janela = n ? n.janelaH : 0
  return (
    <Painel className="dn-noite" i={i} titulo="Como foi a noite?" frase={frase}
      guia={n && !n.soNaCama ? ['dormidoH', 'reparadorH', 'eficiencia', 'despertares'].map(c => ({ campo: c, valor: n[c], base: base(c) })) : null}
      sub="a noite que terminou neste dia · fases no horário real do relógio">
      {n && !n.soNaCama && trechos.length > 0 && <Hipnograma trechos={trechos} />}
      {n && !n.soNaCama && trechos.length === 0 && <p className="vazio">As fases desta noite não vieram nos trechos do relógio.</p>}
      {est.length > 0 && (
        <div className="dn-fases">
          {est.map(([id, rot, h, campo]) => {
            const b = base(campo)
            const fr = h / Math.max(0.1, janela)
            return (
              <div key={id} className="dn-fase">
                <span className="dn-fase-cab"><i className={`dn-chip dn-est-${id}`} />{rot}</span>
                <span className="dn-fase-v">{duracaoH(h)}</span>
                <span className="dn-fase-barra"><i className={`dn-est-${id}`} style={{ transform: `scaleX(${Math.min(1, fr).toFixed(3)})` }} /></span>
                <span className="dn-fase-n">{numero(fr * 100)}% da noite · {nrm(b, duracaoH)}</span>
              </div>
            )
          })}
        </div>
      )}
      {n && !n.soNaCama && (
        <div className="dn-fatos">
          <Fato rotulo="Dormindo" valor={duracaoH(n.dormidoH)} normal={nrm(bDorm, duracaoH)} destaque />
          <Fato rotulo="Eficiência" valor={pct(n.eficiencia)} normal={nrm(base('eficiencia'), v => `${numero(v, 0)}%`)} />
          <Fato rotulo="Despertares" valor={numero(n.despertares)} normal={nrm(base('despertares'), v => numero(v))} />
          <Fato rotulo="Cochilos no dia" valor={numero((n.cochilos || []).length)}
            normal={(n.cochilos || []).length ? n.cochilos.map(c => `${relHora(minRel(c.inicio, dia))}–${relHora(minRel(c.fim, dia))}`).join(' · ') : 'nenhum'} />
        </div>
      )}
    </Painel>
  )
}
