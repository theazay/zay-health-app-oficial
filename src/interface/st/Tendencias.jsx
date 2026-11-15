// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// TENDÊNCIAS — qualquer medida em semanas e meses. O período termina no dia
// mostrado; quando a medida nasceu depois do começo do período, o gráfico começa
// onde ela nasceu (e diz). Medidas avulsas (VO₂ máx, peso) não viram linha.
import React, { useMemo, useState } from 'react'
import { somarDias, numero } from '../../nucleo/consultas.js'
import { Chaves, Janela, Vazio, useStatus } from './pecas.jsx'
import { GraficoSerie } from './graficos.jsx'
import { BotaoGuia, GuiaGaveta, useGuia } from '../guia-gaveta.jsx'
import { GUIA } from '../guia.js'
import { GRUPOS, baseDia, baseNoite, cobertura, diaAno, fmtValor, infoCampo, medidasAvulsas, serieDe, valorDe } from './dados.js'

const FAIXAS = [
  { id: '30', nome: '30 dias', dias: 30 },
  { id: '90', nome: '90 dias', dias: 90 },
  { id: '180', nome: '6 meses', dias: 182 },
  { id: '365', nome: '1 ano', dias: 365 },
  { id: 'tudo', nome: 'Tudo', dias: null },
]

export function Tendencias() {
  const { app } = useStatus()
  const { dados, noites, dia, dias, setDia } = app
  const [grupo, setGrupo] = useState('coracao')
  const [campo, setCampo] = useState('vfc')
  const [faixa, setFaixa] = useState('90')
  const g = GRUPOS.find(x => x.id === grupo)
  const info = infoCampo(campo)
  const avulsa = grupo === 'avulsas'
  const cob = useMemo(() => cobertura(dados, noites, campo), [dados, noites, campo])

  const { serie, de, cortado } = useMemo(() => {
    if (avulsa) return { serie: [], de: null, cortado: false }
    const f = FAIXAS.find(x => x.id === faixa)
    let ini = f.dias ? somarDias(dia, -(f.dias - 1)) : dias[0]
    let cort = false
    if (cob.desde && ini < cob.desde) { ini = cob.desde; cort = true }
    if (ini > dia) return { serie: [], de: ini, cortado: cort }
    return { serie: serieDe(dados, noites, campo, ini, dia), de: ini, cortado: cort }
  }, [avulsa, faixa, dia, dias, cob, dados, noites, campo])

  const vals = serie.map(p => p.valor).filter(Number.isFinite)
  const DA_NOITE = ['dormidoH', 'reparadorH', 'eficiencia', 'despertares', 'deitou', 'acordou']
  const base = avulsa || campo === 'nota' ? null : DA_NOITE.includes(campo) ? baseNoite(noites, campo, dia) : baseDia(dados, campo, dia)
  const faixaNormal = base ? { lo: base.mediana - 0.75 * base.desvio, hi: base.mediana + 0.75 * base.desvio } : null
  const media = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
  const modo = serie.length <= 120 ? 'pontos' : serie.length <= 400 ? 'semanas' : 'meses'
  const fmt = (v, curto) => fmtValor(campo, v, !curto)
  const escolherGrupo = id => { setGrupo(id); setCampo(GRUPOS.find(x => x.id === id).campos[0]) }
  const gv = useGuia()
  const temGuia = !!GUIA[campo]

  return (
    <div className="st-janela-area st-tendencias">
      <Janela nome="Tendências" pergunta="Para onde esta medida está indo?" sub="o período termina no dia mostrado" className="st-tend">
        <div className="st-tend-controles">
          <Chaves rotulo="Área" valor={grupo} onChange={escolherGrupo} opcoes={GRUPOS.map(x => ({ id: x.id, nome: x.nome }))} className="st-tend-grupos" />
          <div className="st-tend-campos" role="radiogroup" aria-label="Medida">
            {g.campos.map(c => (
              <button key={c} type="button" role="radio" aria-checked={c === campo} className={`st-chip ${c === campo ? 'ativo' : ''}`} onClick={() => setCampo(c)}>
                {infoCampo(c).rotulo}
              </button>
            ))}
          </div>
        </div>

        <div className="st-tend-cabeca">
          <div>
            <h2 className="st-tend-titulo">{info.rotulo}{info.unidade && info.fmt !== 'dur' ? <small> {info.unidade}</small> : null}
              {temGuia && <BotaoGuia aberto={gv.aberto} onClick={gv.alternar} controla={gv.id} />}</h2>
            <p className="st-nota">
              {cob.desde ? <>medido em <b className="num">{numero(cob.n)}</b> dias desde <b className="num">{diaAno(cob.desde)}</b></> : 'nenhuma medida no retrato'}
              {cortado ? ' · o período começa onde a medida começa' : ''}
            </p>
          </div>
          {!avulsa ? <Chaves rotulo="Período" valor={faixa} onChange={setFaixa} opcoes={FAIXAS} /> : null}
        </div>
        {temGuia && gv.aberto && <GuiaGaveta key={campo} id={gv.id} itens={[{ campo, valor: valorDe(dados, noites, campo, dia), base }]} />}

        {avulsa ? (
          <Avulsas campo={campo} />
        ) : !vals.length ? (
          <Vazio icone="tendencias">Sem medida de {info.rotulo.toLowerCase()} neste período.</Vazio>
        ) : (
          <>
            <div className="st-tend-resumo">
              <div><span>média do período</span><b className="num">{fmt(media)}</b></div>
              <div><span>menor</span><b className="num">{fmt(Math.min(...vals))}</b></div>
              <div><span>maior</span><b className="num">{fmt(Math.max(...vals))}</b></div>
              <div><span>dias com medida</span><b className="num">{numero(vals.length)} de {numero(serie.length)}</b></div>
              <div><span>{modo === 'pontos' ? 'linha' : 'pontos'}</span><b>{modo === 'pontos' ? 'média de 7 dias' : modo === 'semanas' ? 'média por semana' : 'média de 30 dias'}</b></div>
            </div>
            <p className="st-leitura">{leituraTendencia(serie, fmt, base)}</p>
            <GraficoSerie key={`${campo}-${faixa}`} serie={serie} fmt={fmt} modo={modo} marcado={dia} onEscolher={setDia}
              normal={base ? base.mediana : null} faixa={faixaNormal} rotuloNormal="faixa = seu normal hoje ·"
              altura={300} relogio={info.fmt === 'relogio'} />
            <p className="st-nota">De {diaAno(de)} a {diaAno(dia)}. {modo === 'pontos' ? 'Cada ponto é um dia; a linha é a média dos últimos 7.' : 'Com período longo, cada ponto é uma média — passe o cursor para ler.'} Clique para abrir o dia.</p>
          </>
        )}
      </Janela>
    </div>
  )
}

/** Uma frase que lê o gráfico: a média das últimas semanas contra a das primeiras. */
function leituraTendencia(serie, fmt, base) {
  const vs = serie.filter(p => Number.isFinite(p.valor))
  if (vs.length < 14) return `Só ${vs.length} dias com medida neste período — pouco para dizer para onde vai.`
  const terco = Math.max(7, Math.floor(vs.length / 3))
  const med = xs => xs.reduce((s, p) => s + p.valor, 0) / xs.length
  const ini = med(vs.slice(0, terco))
  const fim = med(vs.slice(-terco))
  const dif = fim - ini
  const perto = base ? Math.abs(dif) < 0.5 * Math.max(base.desvio, 1e-9) : Math.abs(dif) < Math.abs(ini) * 0.03
  const sentido = perto ? 'ficou estável' : dif > 0 ? 'subiu' : 'desceu'
  return `No começo do período a média era ${fmt(ini)}; no fim, ${fmt(fim)} — ${sentido}.${base ? ` O seu normal de hoje é ${fmt(base.mediana)}.` : ''}`
}

function Avulsas({ campo }) {
  const { app } = useStatus()
  const ms = medidasAvulsas(app.dados, campo)
  return (
    <div className="st-tend-avulsas">
      <p className="st-tend-aviso">
        {ms.length <= 1 ? 'Só existe uma medida desta grandeza no retrato.' : `Só existem ${ms.length} medidas desta grandeza no retrato.`}
        {' '}Com tão pouco, uma linha inventaria uma tendência que não existe — por isso aqui elas aparecem soltas, com a data.
      </p>
      <ul className="st-avulsas-linha">
        {ms.map(m => (
          <li key={m.dia}>
            <button type="button" onClick={() => app.setDia(m.dia)}>
              <span className="num">{diaAno(m.dia)}</span>
              <b className="num">{fmtValor(campo, m.valor)}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
