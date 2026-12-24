// A INTERFACE do Zay Health (1.0, 15/11/2026): a proposta "fusão" do laboratório de UI
// (worktree ../zay-health-ui-lab, lab/briefs/rodada-3-fusao.md), agora ligada ao receptor pela
// ponte (../nucleo/ponte.js). Base: a "central" (veredito + 7 porquês + 6 áreas, faixa de dias),
// da "status" o trilho, Missões, Avisos, Treinos, Tendências e o Log do Sistema; do "diario" o
// bloco da noite. Todo o CSS mora sob .p-fusao.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/rajdhani/latin-700.css'
import '@fontsource/inter-tight/latin-400.css'
import '@fontsource/inter-tight/latin-500.css'
import '@fontsource/inter-tight/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import { usePonte } from '../nucleo/ponte.js'
import { acoesDosAgentes, useAgentes, useAgentesEmDia } from '../nucleo/agentes-loja.js'
import PainelConversa, { BotaoConversa } from './conversa/PainelConversa.jsx'
import { diaLongo, somarDias, diaDaSemana, NIVEIS, duracaoH, numero, pesoAte } from '../nucleo/consultas.js'
import Marca from './marca.jsx'
import { Icone } from './icones.jsx'
import { useFora, useLargura } from './pecas.jsx'
import { CentralCtx, temaValido, TEMAS } from './contexto.js'
import { BotoesDaJanela, propsDeArrasto, pintarBorda } from './moldura/Moldura.jsx'
import { prontidao, SEMANA_CURTA, mesLongo } from './dados.js'
import { MovCtx, useReduzido, useDeslizeDoDia, useIndicador } from './movimento.js'
import TelaCentral from './telas/Central.jsx'
import TelaSono from './telas/Sono.jsx'
import TelaCoracao from './telas/Coracao.jsx'
import TelaHabitos from './telas/Habitos.jsx'
import { Treinos as TelaTreinos } from './st/Treinos.jsx'
import { Tendencias as TelaTendencias } from './st/Tendencias.jsx'
import { Ctx as StCtx, Ic } from './st/pecas.jsx'
import TelaIA from './telas/AlertaIA.jsx'
import { TelaAparencia, TelaIphone, TelaSobre } from './telas/Sistema.jsx'
import TelaAlimentacao, { hojeLocal, useDiario } from './telas/Alimentacao.jsx'
import { useSessao } from '../nucleo/sessao.js'
import TelaConta, { TelaSeguranca } from '../conta/Conta.jsx'
import TelaPerfil from '../conta/Perfil.jsx'
import TelaAdministracao from '../conta/Administracao.jsx'
import TelaIdade, { useIdade } from './telas/Idade.jsx'
import { Gaveta } from './telas/Explicacao.jsx'
import './tema.css'
import './casca.css'
import './telas.css'
import './movimento.css'
import './st/status.css'
import './fusao.css'
import './alimentacao.css'
import './receptor.css'
import './celular.css'

const TELAS = {
  central: TelaCentral, sono: TelaSono, coracao: TelaCoracao, habitos: TelaHabitos,
  treinos: TelaTreinos, tendencias: TelaTendencias, alimentacao: TelaAlimentacao, 
  sistema: TelaIphone, iphone: TelaIphone, receptor: TelaIphone, conta: TelaConta, seguranca: TelaSeguranca, ia: TelaIA, aparencia: TelaAparencia, sobre: TelaSobre,
  perfil: TelaPerfil, administracao: TelaAdministracao, idade: TelaIdade,
}

const DO_SISTEMA = ['iphone', 'receptor', 'conta', 'seguranca', 'aparencia', 'ia', 'administracao', 'sobre']      // as abas de Sistema (telas/Abas.jsx)

export default function Interface({ rota = '' }) {
  const app = usePonte()
  const area = TELAS[String(rota).split('/')[0]] ? String(rota).split('/')[0] : 'central'
  const tema = temaValido(app.pref.fusaoTema)
  // a borda da janela do app (Windows 11) acende na luz do tema, como nos irmãos com tema
  useEffect(() => {
    const luz = (TEMAS.find(t => t.id === tema) || TEMAS[0]).cor
    pintarBorda(luz)
    // a barra de rolagem da página mora no <html>, fora do .p-fusao: a luz do tema vai para lá
    document.documentElement.style.setProperty('--zh-luz', luz)
  }, [tema])
  const ir = useCallback(id => {
    window.location.hash = id === 'central' ? '#/' : `#/${id}`
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [area])

  // ← → trocam o dia (fora de campos e com nada aberto)
  const { dias, dia, setDia } = app
  useEffect(() => {
    const tecla = e => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return
      const i = dias.indexOf(dia)
      if (e.key === 'ArrowLeft' && i > 0) { setDia(dias[i - 1]); e.preventDefault() }
      if (e.key === 'ArrowRight' && i >= 0 && i < dias.length - 1) { setDia(dias[i + 1]); e.preventDefault() }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [dias, dia, setDia])

  // abertura: a tela acabou de entrar (≤ 1,25 s) — só aí os blocos chegam em sequência e os
  // gráficos se desenham; depois, troca de dia só desliza (nada se redesenha em loop)
  const entrada = useRef({ area: null, t: 0 })
  const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  if (entrada.current.area !== area) entrada.current = { area, t: agora() }
  const [, refazer] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => refazer(x => x + 1), 1300)
    return () => clearTimeout(t)
  }, [area])
  const reduzido = useReduzido()
  const abertura = !reduzido && agora() - entrada.current.t < 1250
  const mov = useMemo(() => ({ abertura, reduzido }), [abertura, reduzido])

  // trocar de tema: as cores atravessam ~400 ms (classe temporária na raiz)
  const raiz = useRef(null)
  const trocarTema = useCallback(id => {
    const el = raiz.current
    if (el) {
      el.classList.add('fu-trocando-tema')
      clearTimeout(el.__ceTema)
      el.__ceTema = setTimeout(() => el.classList.remove('fu-trocando-tema'), 480)
    }
    app.setPref({ fusaoTema: id })
  }, [app])

  const deslize = useDeslizeDoDia(dia)
  // a gaveta "Como a nota é feita" mora na raiz: fica por cima de tudo e não empurra a tela
  const [gaveta, setGaveta] = useState(false)
  const abrirGaveta = useCallback(() => setGaveta(true), [])
  const fecharGaveta = useCallback(() => setGaveta(false), [])
  useEffect(() => { setGaveta(false) }, [area])
  const ctx = useMemo(() => ({ app, area, ir, trocarTema, abrirGaveta }), [app, area, ir, trocarTema, abrirGaveta])
  // o painel de conversa e agentes: mora na raiz, por cima de tudo, e abre pelo ícone do topo (a barra de baixo do celular não muda)
  const agentes = useAgentes()
  useAgentesEmDia()
  const acoesDoPainel = useMemo(() => ({ ...acoesDosAgentes,
    abrirTela: tela => { acoesDosAgentes.fechar(); ir(TELAS[tela] ? tela : 'central') },
    irParaIA: () => { acoesDosAgentes.fechar(); ir('ia') } }), [ir])
  const p = useMemo(() => prontidao(app.dados, app.noites, dia), [app, dia])
  const stCtx = useMemo(() => ({ app, p, abrir: ir, ontem: somarDias(dia, -1) }), [app, p, ir, dia])
  const Tela = TELAS[area]
  return (
    <CentralCtx.Provider value={ctx}>
      <StCtx.Provider value={stCtx}>
      <MovCtx.Provider value={mov}>
        <div className="p-fusao" data-tema={tema} ref={raiz}>
          <BotoesDaJanela />
          <div className="casca">
            <Trilho area={area} ir={ir} p={p} />
            <div className="palco">
              <Topo tema={tema} />
              {app.velha && (
                <div className="fu-velha" role="status">
                  <span>O Zay Health foi atualizado. Recarregue para usar a versão nova.</span>
                  <button type="button" className="bt" onClick={() => window.location.reload()}>Recarregar</button>
                </div>
              )}
              <main className={`miolo fu-painel ${abertura ? 'abertura' : ''}`} key={area}>
                <div className="fu-dia" ref={deslize}>
                  <Tela />
                </div>
              </main>
            </div>
          </div>
          {gaveta && <Gaveta p={p} fechar={fecharGaveta} />}
          {agentes.painel && agentes.estado && <PainelConversa estado={agentes.estado} acoes={acoesDoPainel} fechar={acoesDosAgentes.fechar} abaInicial={agentes.painel.aba} />}
        </div>
      </MovCtx.Provider>
      </StCtx.Provider>
    </CentralCtx.Provider>
  )
}

/* O trilho da status: cada área com o seu resumo vivo do dia ("87 · Pronto", "7h26"...). */
const JANELAS = [
  { id: 'central', nome: 'Central do dia', ic: 'status' },
  { id: 'sono', nome: 'Sono', ic: 'sono' },
  { id: 'coracao', nome: 'Coração', ic: 'coracao' },
  { id: 'treinos', nome: 'Treinos', ic: 'treinos' },
  { id: 'habitos', nome: 'Hábitos', ic: 'habitos' },
  { id: 'alimentacao', nome: 'Alimentação', ic: 'prato' },
  { id: 'idade', nome: 'Idade biológica', ic: 'idade' },
  { id: 'tendencias', nome: 'Tendências', ic: 'tendencias' },
]
function Trilho({ area, ir, p }) {
  const { app } = React.useContext(CentralCtx)
  const { dados, noites, dia } = app
  const n = noites[dia]
  const d = dados.dias[dia] || {}
  const di = useDiario()
  const bio = useIdade(app)
  const { pessoa } = useSessao()
  const peso = pesoAte(dados, hojeLocal())
  const resumo = {
    central: p.nota !== null ? `${p.nota} · ${NIVEIS[p.nivel].rotulo}` : 'sem nota',
    sono: n ? (n.soNaCama ? `${duracaoH(n.naCamaH)} na cama` : duracaoH(n.dormidoH)) : 'sem noite',
    coracao: Number.isFinite(d.fcRepouso) ? `${d.fcRepouso} bpm em repouso` : Number.isFinite(d.fcMed) ? `${numero(d.fcMed)} bpm média` : 'sem medida',
    treinos: `${(dados.treinos || []).filter(t => t.inicio.slice(0, 10) <= dia).length} registrados`,
    habitos: Number.isFinite(d.passos) ? `${numero(d.passos)} passos` : 'sem medida',
    alimentacao: `água ${numero(di.agua.ml / 1000, 1)} de ${numero(di.meta.metaMl / 1000, 1)} L`,
    tendencias: 'semanas e meses',
    idade: bio.estado === 'pronto' ? `${numero(bio.bio)} anos, estimativa` : bio.estado === 'sem-perfil' ? 'falta o seu perfil' : 'faltam dados',
    sistema: 'iPhone, conta, tema e IA',
    perfil: peso ? `${numero(peso.kg, 1)} kg · ${pessoa.nome}` : pessoa.nome,
  }
  const item = (j, k) => (
    <button key={j.id} type="button" style={{ '--i': k }}
      className={`st-trilho-item ${j.id === 'perfil' ? 'so-larga' : ''} ${area === j.id || (j.id === 'sistema' && DO_SISTEMA.includes(area)) ? 'ativo' : ''} ${j.id === 'central' ? 'principal' : ''}`}
      onClick={() => ir(j.id)} aria-current={area === j.id ? 'page' : undefined}>
      <Ic nome={j.ic} tam={18} />
      <span className="st-trilho-txt">
        <span className="st-trilho-nome">{j.nome}</span>
        <span className="st-trilho-res" key={resumo[j.id]}>{resumo[j.id]}</span>
      </span>
    </button>
  )
  return (
    <nav className="trilho fu-trilho" aria-label="Áreas">
      <div className="lockup" {...propsDeArrasto}>
        <Marca tamanho={30} className="lockup-marca" />
        <span className="lockup-zay">ZAY</span>
        <small className="lockup-sub">status window</small>
      </div>
      <div className="trilho-grupo">{JANELAS.map(item)}</div>
      <div className="trilho-pe">
        {item({ id: 'perfil', nome: 'Perfil', ic: 'pessoa' }, JANELAS.length)}
        {item({ id: 'sistema', nome: 'Sistema', ic: 'sistema' }, JANELAS.length + 1)}
      </div>
    </nav>
  )
}

function Topo({ tema }) {
  const { app, area, ir } = React.useContext(CentralCtx)
  const { dia, hoje, setDia, dias } = app
  const agentes = useAgentes()
  // o tema mora em Sistema · Aparência (regra da família: nada de trocar tema pelo topo)
  const [aberto, setAberto] = useState(null) // 'cal' | null
  const fechar = useCallback(() => setAberto(null), [])
  const i = dias.indexOf(dia)
  const ano = dia.slice(0, 4)
  return (
    <header className="topo" {...propsDeArrasto}>
      <div className="topo-dia">
        <h1 className="topo-titulo">{diaLongo(dia)}{ano !== hoje.slice(0, 4) ? <span className="topo-ano"> {ano}</span> : null}</h1>
        <p className="topo-sub">{dia === hoje ? 'hoje · o dia mais recente que chegou' : `${Math.round((new Date(`${hoje}T12:00:00Z`) - new Date(`${dia}T12:00:00Z`)) / 864e5)} dias atrás`}</p>
      </div>
      <div className="topo-faixa">
        <button type="button" className="bt-ic" aria-label="Dia anterior" disabled={i <= 0} onClick={() => setDia(dias[i - 1])}>
          <Icone nome="seta-esq" />
        </button>
        <FaixaDias />
        <button type="button" className="bt-ic" aria-label="Dia seguinte" disabled={i < 0 || i >= dias.length - 1} onClick={() => setDia(dias[i + 1])}>
          <Icone nome="seta-dir" />
        </button>
      </div>
      <div className="topo-acoes">
        {dia !== hoje && <button type="button" className="bt" onClick={() => setDia(hoje)}>Hoje</button>}
        {agentes.estado && <BotaoConversa naoLidos={agentes.estado.naoLidos} aberto={!!agentes.painel} aoAbrir={() => acoesDosAgentes.abrir('conversa')} />}
        <div className="ancora">
          <button type="button" className={`bt-ic ${aberto === 'cal' ? 'on' : ''}`} aria-label="Escolher outro dia"
            aria-expanded={aberto === 'cal'} onClick={() => setAberto(aberto === 'cal' ? null : 'cal')}>
            <Icone nome="calendario" />
          </button>
          {aberto === 'cal' && <Calendario fechar={fechar} />}
        </div>
        {/* no celular a barra de baixo já tem nove: o perfil abre por aqui */}
        <button type="button" className={`bt-ic so-celular ${area === 'perfil' ? 'on' : ''}`} aria-label="Perfil" onClick={() => ir('perfil')}><Icone nome="pessoa" /></button>
      </div>
    </header>
  )
}

/** A faixa de dias recentes, cada um com a cor do nível de prontidão. Cabe o que a largura deixa. */
function FaixaDias() {
  const { app } = React.useContext(CentralCtx)
  const { dia, hoje, setDia, dados, noites } = app
  const [ref, largura] = useLargura(700)
  const qtd = Math.max(7, Math.min(42, Math.floor(largura / 27)))
  // a janela termina em hoje enquanto o dia couber nela; senão acompanha o dia
  const limite = somarDias(hoje, -(qtd - 1))
  const fim = dia >= limite ? hoje : (somarDias(dia, Math.floor(qtd / 3)) > hoje ? hoje : somarDias(dia, Math.floor(qtd / 3)))
  const lista = []
  for (let k = qtd - 1; k >= 0; k--) lista.push(somarDias(fim, -k))
  const [caixa, marca] = useIndicador('.faixa-dia.on', [dia, qtd, largura])
  const juntar = el => { ref.current = el; caixa.current = el }
  return (
    <div className="faixa" ref={juntar} role="listbox" aria-label="Dias recentes">
      <span className="faixa-luz" ref={marca} aria-hidden="true" />
      {lista.map(d => {
        const tem = !!dados.dias[d]
        const p = tem ? prontidao(dados, noites, d) : null
        const nv = p ? p.nivel : 'semDados'
        const n = Number(d.slice(8))
        return (
          <button key={d} type="button" role="option" aria-selected={d === dia} disabled={!tem}
            aria-label={`${diaLongo(d)}: ${NIVEIS[nv].rotulo}${p && p.nota !== null ? `, nota ${p.nota}` : ''}`}
            className={`faixa-dia nv-${nv} ${d === dia ? 'on' : ''} ${n === 1 ? 'inicio-mes' : ''}`}
            onClick={() => setDia(d)}>
            <span className="faixa-sem">{SEMANA_CURTA[diaDaSemana(d)]}</span>
            <span className="faixa-barra" />
            <span className="faixa-num">{n}</span>
          </button>
        )
      })}
    </div>
  )
}

function Calendario({ fechar }) {
  const { app } = React.useContext(CentralCtx)
  const { dia, hoje, setDia, dados, noites, dias } = app
  const ref = useFora(true, fechar)
  const [mes, setMes] = useState(dia.slice(0, 7))
  const primeiroMes = dias[0].slice(0, 7)
  const ultimoMes = hoje.slice(0, 7)
  const [a, m] = mes.split('-').map(Number)
  const andar = k => {
    const d = new Date(Date.UTC(a, m - 1 + k, 1))
    const novo = d.toISOString().slice(0, 7)
    if (novo >= primeiroMes && novo <= ultimoMes) setMes(novo)
  }
  const d1 = `${mes}-01`
  const vazio = diaDaSemana(d1)
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate()
  const celulas = []
  for (let k = 0; k < vazio; k++) celulas.push(null)
  for (let k = 1; k <= total; k++) celulas.push(`${mes}-${String(k).padStart(2, '0')}`)
  return (
    <div className="pop fu-pop pop-cal" ref={ref} role="dialog" aria-label="Escolher dia">
      <div className="cal-topo">
        <button type="button" className="bt-ic" aria-label="Mês anterior" disabled={mes <= primeiroMes} onClick={() => andar(-1)}><Icone nome="seta-esq" /></button>
        <span className="cal-mes">{mesLongo(m - 1)} {a}</span>
        <button type="button" className="bt-ic" aria-label="Mês seguinte" disabled={mes >= ultimoMes} onClick={() => andar(1)}><Icone nome="seta-dir" /></button>
      </div>
      <div className="cal-grade">
        {SEMANA_CURTA.map((s, k) => <span key={`s${k}`} className="cal-sem">{s}</span>)}
        {celulas.map((d, k) => {
          if (!d) return <span key={`v${k}`} />
          const tem = !!dados.dias[d] && d <= hoje
          const nv = tem ? prontidao(dados, noites, d).nivel : 'semDados'
          return (
            <button key={d} type="button" disabled={!tem} className={`cal-dia nv-${nv} ${d === dia ? 'on' : ''}`}
              aria-label={`${diaLongo(d)}: ${NIVEIS[nv].rotulo}`}
              onClick={() => { setDia(d); fechar() }}>
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
      <div className="cal-legenda">
        {['pronto', 'normal', 'leve', 'semDados'].map(nv => (
          <span key={nv} className={`nv-${nv}`}><i />{NIVEIS[nv].rotulo}</span>
        ))}
      </div>
    </div>
  )
}
