// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// TREINOS — a lista real (FC, energia, distância), o detalhe do escolhido com a
// rota desenhada como linha (sem mapa) e o condicionamento: VO₂ máx e peso
// aparecem como MEDIDAS AVULSAS, nunca como série.
import React, { useMemo, useState } from 'react'
import { TREINOS, afastamento, duracaoH, hora, numero } from '../../nucleo/consultas.js'
import { Ic, Janela, LinhaStatus, Vazio, useStatus } from './pecas.jsx'
import { Rota } from './graficos.jsx'
import { baseDia, diaAno, diasDeDistancia, fmtValor, medidasAvulsas, semanaCurta } from './dados.js'

const nomeDe = t => TREINOS[Number(t.tipoCodigo)] || t.nome || 'Treino'
const LOCAL = { Indoor: 'em ambiente fechado', Outdoor: 'ao ar livre' }

function ritmo(t) {
  if (!Number.isFinite(t.distancia) || t.distancia <= 0 || t.distanciaUnid !== 'km') return null
  const minKm = t.duracaoS / 60 / t.distancia
  const m = Math.floor(minKm)
  return `${m}:${String(Math.round((minKm - m) * 60)).padStart(2, '0')} /km`
}

function Detalhe({ t }) {
  const { app } = useStatus()
  const temRota = Array.isArray(t.rota) && t.rota.length > 1
  const d = t.inicio.slice(0, 10)
  const nums = [
    { r: 'Duração', v: duracaoH(t.duracaoS / 3600) },
    { r: 'FC média', v: Number.isFinite(t.fcMedia) ? `${numero(t.fcMedia)} bpm` : '—' },
    { r: 'FC máxima', v: Number.isFinite(t.fcMax) ? `${numero(t.fcMax)} bpm` : '—' },
    { r: 'Energia', v: Number.isFinite(t.energiaKcal) ? `${numero(t.energiaKcal)} kcal` : '—' },
    { r: 'Distância', v: Number.isFinite(t.distancia) ? `${numero(t.distancia, 2)} ${t.distanciaUnid || 'km'}` : '—' },
    { r: 'Ritmo', v: ritmo(t) || '—' },
  ]
  return (
    <Janela nome={nomeDe(t)} sub={`${semanaCurta(d)}, ${diaAno(d)} · ${hora(t.inicio)} · ${LOCAL[t.local] || ''}`} className="st-treino-det" ordem={1}
      acao={<button type="button" className="st-link" onClick={() => app.setDia(d)}>abrir o dia <Ic nome="dir" tam={13} /></button>}>
      <div className="st-treino-nums">
        {nums.map(n => (
          <div key={n.r} className="st-treino-num">
            <span>{n.r}</span>
            <b className="num">{n.v}</b>
          </div>
        ))}
      </div>
      {temRota ? (
        <div className="st-treino-rota">
          <Rota key={t.id} pontos={t.rota} />
          <p className="st-nota"><i className="st-rota-leg-ini" /> início · <i className="st-rota-leg-fim" /> fim · {t.rota.length} pontos de GPS, desenhados sem mapa (nada sai da máquina).</p>
        </div>
      ) : (
        <Vazio icone="rota">Sem rota de GPS neste treino{t.local === 'Indoor' ? ' — foi em ambiente fechado' : ''}.</Vazio>
      )}
    </Janela>
  )
}

function Condicionamento() {
  const { app } = useStatus()
  const { dados, dia } = app
  const vo2 = medidasAvulsas(dados, 'vo2max')
  const peso = medidasAvulsas(dados, 'pesoKg')
  const v = (dados.dias[dia] || {}).esforco
  const base = baseDia(dados, 'esforco', dia)
  return (
    <Janela nome="Condicionamento" sub="medidas avulsas" className="st-condic" ordem={2}>
      <LinhaStatus rotulo="Esforço físico do dia" valor={fmtValor('esforco', v)} normal={base ? fmtValor('esforco', base.mediana) : null}
        z={base ? afastamento(v, base) : null} leitura="média de MET do dia, medida pelo relógio" />
      <div className="st-avulsas">
        <div className="st-avulsa">
          <span className="st-avulsa-nome">VO₂ máx</span>
          <span className="st-avulsa-qtd">{vo2.length} {vo2.length === 1 ? 'medida' : 'medidas'} — não forma tendência</span>
          <ul>{vo2.map(m => <li key={m.dia}><span className="num">{diaAno(m.dia)}</span><b className="num">{numero(m.valor, 1)}</b><small>ml/kg·min</small></li>)}</ul>
        </div>
        <div className="st-avulsa">
          <span className="st-avulsa-nome">Peso</span>
          <span className="st-avulsa-qtd">{peso.length} {peso.length === 1 ? 'medida' : 'medidas'}</span>
          <ul>{peso.map(m => <li key={m.dia}><span className="num">{diaAno(m.dia)}</span><b className="num">{numero(m.valor, 1)}</b><small>kg</small></li>)}</ul>
        </div>
      </div>
    </Janela>
  )
}

export function Treinos() {
  const { app } = useStatus()
  const { dados, dia, hoje } = app
  const lista = useMemo(() => [...(dados.treinos || [])].sort((a, b) => (a.inicio < b.inicio ? 1 : -1)), [dados])
  const padrao = Math.max(0, lista.findIndex(t => t.inicio.slice(0, 10) <= dia))
  const [escolhido, setEscolhido] = useState(null)
  const i = escolhido ?? padrao
  const t = lista[i]
  const ultimo = lista[0]
  const resumo = lista.length
    ? `${lista.length} treinos, de ${diaAno(lista[lista.length - 1].inicio.slice(0, 10))} a ${diaAno(ultimo.inicio.slice(0, 10))}`
    : 'nenhum treino no retrato'
  const parado = ultimo ? diasDeDistancia(ultimo.inicio.slice(0, 10), hoje) : 0
  return (
    <div className="st-janela-area st-treinos">
      <Janela nome="Treinos" sub={resumo} className="st-treinos-lista" corpo={false} ordem={0}>
        {parado > 30 ? <p className="st-nota st-treinos-aviso">O último treino registrado foi há {parado} dias.</p> : null}
        <ul className="st-lista-treinos">
          {lista.map((x, k) => {
            const d = x.inicio.slice(0, 10)
            return (
              <li key={x.id || k}>
                <button type="button" className={k === i ? 'ativo' : ''} onClick={() => setEscolhido(k)} aria-pressed={k === i}>
                  <span className="st-lt-data num">{diaAno(d)}</span>
                  <span className="st-lt-nome">{nomeDe(x)}{Array.isArray(x.rota) && x.rota.length > 1 ? <Ic nome="rota" tam={14} className="st-lt-rota" /> : null}</span>
                  <span className="st-lt-dados num">
                    {duracaoH(x.duracaoS / 3600)}
                    {Number.isFinite(x.distancia) ? ` · ${numero(x.distancia, 1)} km` : ''}
                    {Number.isFinite(x.fcMedia) ? ` · ${numero(x.fcMedia)} bpm` : ''}
                  </span>
                  <span className="st-lt-kcal num">{Number.isFinite(x.energiaKcal) ? `${numero(x.energiaKcal)} kcal` : ''}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </Janela>
      <div className="st-treinos-lado">
        {t ? <Detalhe t={t} /> : <Janela nome="Treino"><Vazio>Nenhum treino registrado.</Vazio></Janela>}
        <Condicionamento />
      </div>
    </div>
  )
}
