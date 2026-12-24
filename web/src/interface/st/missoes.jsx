// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// Missões do dia (anéis contra as metas) e Avisos do Sistema, de janelas/Status.jsx.
import React, { useMemo } from 'react'
import { aneisDe, diaCurto, numero } from '../../nucleo/consultas.js'
import { Ic, Janela, useStatus } from './pecas.jsx'
import { Aneis } from './graficos.jsx'
import { diaAno, eventosAgrupados, haQuanto } from './dados.js'
import { acoesDosAgentes, useAgentes } from '../../nucleo/agentes-loja.js'
import { recadosImportantes } from '../../nucleo/agentes.js'
import { Icone } from '../icones.jsx'

const IC_EVENTO = { coracao: 'pulso', som: 'som', mente: 'mente', outro: 'sinal' }

export function Missoes() {
  const { app, abrir } = useStatus()
  const d = app.dados.dias[app.dia]
  const an = aneisDe(app.dados, app.dia, app.diario && app.diario.metasAneis)
  const linhas = [
    { id: 'mover', nome: 'Mover', un: 'kcal', casas: 0 },
    { id: 'exercicio', nome: 'Exercício', un: 'min', casas: 0 },
    { id: 'emPe', nome: 'Em pé', un: 'h', casas: 0 },
  ]
  const temMeta = linhas.some(l => an[l.id].meta)
  const feitas = linhas.filter(l => an[l.id].fracao >= 1).length
  return (
    <Janela nome="Missões do dia" sub={temMeta ? `${feitas} de 3 cumpridas${an.origem === 'voce' ? ' · suas metas' : an.herdada ? ` · metas de ${diaCurto(an.herdada)}` : ''}` : 'sem metas neste dia'} className="st-missoes" ordem={1}
      acao={<button type="button" className="st-link" onClick={() => abrir('habitos')}>Hábitos <Ic nome="dir" tam={13} /></button>}>
      {!d ? <p className="st-nota">Sem medidas neste dia.</p> : (
        <div className="st-missoes-grade">
          <Aneis aneis={an} tam={132} />
          <ul className="st-missoes-lista">
            {linhas.map(l => {
              const a = an[l.id]
              const feita = a.fracao >= 1
              const falta = a.meta && Number.isFinite(a.valor) ? Math.max(0, a.meta - a.valor) : null
              return (
                <li key={l.id} className={`anel-${l.id} ${feita ? 'feita luz-ouro' : ''}`}>
                  <i className="st-missao-cor" aria-hidden="true" />
                  <span className="st-missao-nome">{l.nome}</span>
                  <span className="st-missao-val num">
                    {numero(a.valor, l.casas)}{a.meta ? <small> / {numero(a.meta)} {l.un}</small> : <small> {l.un}</small>}
                  </span>
                  <span className="st-missao-estado">
                    {!a.meta ? 'sem meta registrada' : feita ? 'cumprida' : `faltam ${numero(falta, l.casas)} ${l.un}`}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Janela>
  )
}

export function Avisos() {
  const { app, abrir } = useStatus()
  const { dados, dia, setDia } = app
  const grupos = useMemo(() => eventosAgrupados(dados, dia), [dados, dia])
  const lista = grupos.slice(0, 4)
  // os recados importantes dos agentes que a pessoa ainda não viu: abrem a conversa
  const agentes = useAgentes()
  const recados = agentes.estado ? recadosImportantes(agentes.estado.conversa).slice(-2).reverse() : []
  return (
    <Janela nome="Avisos do Sistema" sub={grupos.length ? `${grupos.length} ${grupos.length === 1 ? 'registro' : 'registros'} até este dia` : null} className="st-avisos" ordem={3}
      acao={<button type="button" className="st-link" onClick={() => abrir('coracao')}>todos <Ic nome="dir" tam={13} /></button>}>
      {recados.length > 0 && (
        <ul className="st-avisos-lista st-avisos-agentes" aria-label="Recados dos seus agentes">
          {recados.map(m => (
            <li key={m.id}>
              <button type="button" onClick={() => acoesDosAgentes.abrir('conversa')} aria-label={`${m.nome}: abrir a conversa`}>
                <Icone nome={m.icone} tamanho={16} />
                <span className="st-aviso-txt">
                  <span className="st-aviso-nome">{m.titulo || m.nome}{m.titulo && m.titulo !== m.nome ? <b> · {m.nome}</b> : null}</span>
                  <span className="st-aviso-det">{m.texto}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!lista.length ? (recados.length ? null : <p className="st-nota">Nenhum aviso do relógio até este dia.</p>) : (
        <ul className="st-avisos-lista">
          {lista.map(g => (
            <li key={g.chave} className={g.categoria === 'coracao' && g.secao !== 'ecg' ? 'luz-pena' : ''}>
              <button type="button" onClick={() => setDia(g.dia)} aria-label={`Ir para ${diaAno(g.dia)}`}>
                <Ic nome={IC_EVENTO[g.categoria]} tam={16} />
                <span className="st-aviso-txt">
                  <span className="st-aviso-nome">{g.rotulo}{g.n > 1 ? <b className="num"> ×{g.n}</b> : null}</span>
                  <span className="st-aviso-det">{g.detalhe}</span>
                </span>
                <span className="st-aviso-quando">
                  <span className="num">{diaAno(g.dia)}</span>
                  <small>{g.faixa} · {haQuanto(g.dia, dia)}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Janela>
  )
}

