// A INTERFACE DO ZAY HEALTH: onze perguntas com a resposta já escrita em letra grande; tocar numa delas mostra o porquê.
// Aqui mora só a casca: o tamanho da tela, o tema, o dia, a lista de perguntas, a resposta aberta e as teclas.
// O que cada pergunta diz e mostra é da área dela (areas/). Os dados vêm da loja (loja.js), que os lê do servidor.
import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useAgentes, useAgentesEmDia } from '../nucleo/agentes-loja.js'
import { useToqueNoAviso } from '../nucleo/toque-aviso.js'
import './estilo/base.css'
import './estilo/controles.css'
import './estilo/janelas.css'
import './estilo/graficos.css'
import './estilo/pecas.css'
import { ABAS_AJUSTES, BOTOES, PARTES } from './areas/index.js'
import Perguntar, { BotaoConversa } from './areas/conversa/perguntar.jsx'
import Barreira from './barreira.jsx'
import { B, Info } from './controles.jsx'
import { useEixosLegiveis } from './eixos.js'
import Icone from './icones.jsx'
import { Janelas, Recado, VersaoVelha } from './janelas.jsx'
import { cabecalho, colado, ultimo } from './leituras/base.js'
import { TEMAS, acoes, estado, useLoja } from './loja.js'
import Marca from './marca.jsx'
import Nome from './nome.jsx'
import { BotoesDaJanela, pintarBorda, propsDeArrasto } from './moldura/Moldura.jsx'
import { useUmGesto } from './movimento.js'
import { responder } from './respostas.js'
import { ABAS } from './rotas.js'
import { Tela, classesDa, cx, useMedidas, useMesmaParte, useTela } from './tela.js'
import { telaDeToque } from './toque.js'
import './estilo/casca.css'

/* ------------------------------------------------ o dia */
/** Setas do dia. A que não tem para onde ir só se diz desligada (`andar` não faz nada): desligada de verdade, largaria o foco na página. */
function DiaNav({ completo }) {
  const e = useLoja()
  const c = cabecalho(e)
  return (
    <div className={cx('dn', completo && 'completo')}>
      <button type="button" aria-label="Dia anterior" aria-disabled={!acoes.temVizinho(-1) || undefined} onClick={() => acoes.andar(-1)}><Icone n="esq" /></button>
      <button type="button" className="dn-d" aria-label={`${c.titulo}, ${c.quando}. Escolher o dia`} title={c.atrasado || undefined} onClick={() => acoes.abrir('calendario')}>
        <span>{completo ? c.titulo : c.curto}</span>
        {completo && <small>{c.ehHoje && c.quando !== 'hoje' ? `${c.quando}, o mais recente` : c.quando}</small>}
      </button>
      <button type="button" aria-label="Próximo dia" aria-disabled={!acoes.temVizinho(1) || undefined} onClick={() => acoes.andar(1)}><Icone n="dir" /></button>
    </div>
  )
}
const Hoje = () => { const e = useLoja(); return ultimo(e) ? null : <B className="ir-hoje" onClick={() => acoes.irHoje()}>Hoje</B> }

/* ------------------------------------------------ quem anda pelo teclado ou pelo leitor de tela não se perde quando a tela troca */
/** Foco posto por nós. Na tela de toque ele vai sem anel: quem precisa dele ali é o leitor de tela. Com o teclado, anel e à vista. */
function focar(alvo) {
  if (!alvo) return
  alvo.focus(telaDeToque() ? { preventScroll: true, focusVisible: false } : { preventScroll: true })
  if (alvo.matches(':focus-visible')) alvo.scrollIntoView({ block: 'nearest' })
}
/** Outra pergunta ou outro dia: volta ao alto, onde está a resposta. Quem abriu o dia pelo teclado, num gráfico, segue nele. */
function aoAlto(subir) {
  const a = document.activeElement
  if (a && a.matches('.prova :focus-visible')) a.scrollIntoView({ block: 'nearest' })
  else subir()
}
/** O botão que abre outro dia pode sumir com a troca (o aviso do dia aberto não é botão; o Hoje some no de hoje): quem estava nele segue de `alvo`. */
function useFocoQueSumiu(raiz, alvo, dia) {
  const com = useRef(null)
  useLayoutEffect(() => {
    if (com.current && !com.current.isConnected && document.activeElement === document.body) focar(raiz.current.querySelector(alvo))
  }, [dia])
  return { onFocus: ev => { com.current = ev.target }, onBlur: () => { com.current = null } }
}
/**
 * A tela troca inteira, e o foco iria com a que saiu: ele vai para o título da que abriu e, na volta, para a linha de onde a pessoa saiu.
 * No computador a lista não sai da tela: quem anda por ela fica nela; quem trocou de dentro da resposta segue do título.
 */
function useFocoNaTroca(raiz, e) {
  const antes = useRef(null)
  useLayoutEffect(() => {
    const veio = antes.current
    antes.current = { tela: e.tela, linha: e.tela === 'pergunta' ? e.q : e.tela === 'perfil' ? 'perfil' : 'iphone' }
    if (!veio || raiz.current.querySelector('aside :focus')) return          // a página acabou de abrir: ninguém pediu nada
    const linha = e.tela === 'inicio' && raiz.current.querySelector(`[data-linha=${veio.linha}]`)
    if (linha) focar(linha)
    else if (e.tela !== 'ajustes' || veio.tela !== 'ajustes') focar(raiz.current.querySelector('h1'))   // entre assuntos, a fita deles continua ali
  }, [e.rota])
}

/* ------------------------------------------------ uma resposta aberta */
function Secoes({ partes, por = '', dia }) {
  return partes.map(p => (
    <section key={p.id} className={cx(p.toda && 'toda', `pp-${p.id}`)} data-parte={p.id}>
      <header>
        <h2>{p.nome}{p.info && <Info campo={p.info} nome={p.nome} />}</h2>
        {p.nota && (typeof p.nota === 'string' ? <small>{colado(p.nota)}</small> : p.nota)}
      </header>
      {p.frase && !por.startsWith(p.frase) && <p className="z-p">{colado(p.frase)}</p>}
      <Barreira chave={dia}>{p.corpo}</Barreira>
    </section>
  ))
}
/** As seções de uma pergunta. Montar a lista já pode falhar; por isso fica dentro da Barreira de quem chama. */
function Prova({ id, por }) {
  const e = useLoja()
  const t = useTela()
  const partes = PARTES[id] ? PARTES[id](e, t).filter(Boolean) : []
  return <div className="prova"><Secoes partes={partes} por={por} dia={e.dia} /></div>
}
function Resposta({ q, R, voltar }) {
  const e = useLoja()
  const ref = useRef(null)
  const prox = R[(R.indexOf(q) + 1) % R.length]
  const Botoes = BOTOES[q.id]
  const foco = useFocoQueSumiu(ref, 'h1', e.dia)
  useLayoutEffect(() => { if (!voltar) aoAlto(() => { ref.current.scrollTop = 0 }) }, [q.id, e.dia])
  return (
    <article className={cx('resp rola', `st-${q.tom}`)} ref={ref} data-tela={q.id} {...foco}>
      {voltar && (
        <div className="fx-t">
          <button type="button" className="fx-v" aria-label="Voltar para as perguntas" onClick={voltar}><Icone n="esq" t={24} /></button>
          <BotaoConversa />
          <Hoje />
          <DiaNav />
        </div>
      )}
      <header className="faixa">
        <h1 tabIndex={-1}><small>{q.p}</small><strong className={q.r.length > (voltar ? 9 : 11) ? 'longa' : ''}>{q.r}</strong></h1>
        <p>{colado(q.por)}</p>
        {q.fatos.length > 0 && <dl>{q.fatos.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{colado(b)}</dd></div>)}</dl>}
        {Botoes && <Barreira key={q.id} chave={e.dia} quebrou={() => null}><Botoes q={q} /></Barreira>}
        {q.rodape && <p className="fx-r">{colado(q.rodape)}</p>}
      </header>
      <Barreira key={q.id} chave={e.dia}><Prova id={q.id} por={q.por} /></Barreira>
      <button type="button" className="prox" onClick={() => acoes.ir(prox.id)}><small>Próxima pergunta</small><b>{prox.p}</b><Icone n="dir" t={22} /></button>
    </article>
  )
}

/* ------------------------------------------------ Sobre mim e Ajustes, sem fingir que são perguntas */
function Outra() {
  const e = useLoja()
  const t = useTela()
  const ref = useRef(null)
  const eu = e.tela === 'perfil'
  const abas = ABAS.filter(a => !a.so || e.pessoa[a.so])
  const aba = abas.some(a => a.id === e.aba) ? e.aba : abas[0].id
  const Assunto = ABAS_AJUSTES[aba]
  useLayoutEffect(() => { if (!t.estreita) ref.current.scrollTop = 0 }, [aba, eu])
  // no telefone os assuntos são uma fita que corre de lado: o que está aberto fica à vista
  useLayoutEffect(() => { const a = ref.current.querySelector('.ot-a [aria-current]'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [aba, eu])
  return (
    <article className="resp rola outra" ref={ref} data-tela={eu ? 'perfil' : aba}>
      <header className="ot-t">
        <h1 tabIndex={-1}>{eu ? 'Sobre mim' : 'Ajustes'}</h1>
        {t.estreita && <BotaoConversa />}
        <button type="button" className="z-fechar" aria-label="Fechar" onClick={() => acoes.ir('')}><Icone n="fechar" t={22} /></button>
      </header>
      {!eu && (
        <nav className="ot-a" aria-label="Assuntos">
          {abas.map(a => <button key={a.id} type="button" aria-current={a.id === aba ? 'page' : undefined} onClick={() => acoes.ir(a.id)}>{a.nome}</button>)}
        </nav>
      )}
      <Barreira key={eu ? 'eu' : aba}>
        {eu ? <Prova id="perfil" /> : Assunto ? <div className={`z-sis z-sis-${aba}`}><Assunto /></div> : null}
      </Barreira>
    </article>
  )
}

/* ------------------------------------------------ no computador: a lista ao lado, a resposta aberta */
const LUGARES = [['perfil', 'Sobre mim'], ['iphone', 'Ajustes']]
const estouEm = (e, id) => (id === 'perfil' ? e.tela === 'perfil' : e.tela === 'ajustes')
function PC({ R }) {
  const e = useLoja()
  const t = useTela()
  const raiz = useRef(null)
  const lado = useRef(null)
  const lista = useRef(null)
  const q = R.find(r => r.id === e.q) || R[0]
  const fora = e.tela === 'perfil' || e.tela === 'ajustes'
  useFocoNaTroca(raiz, e)
  const foco = useFocoQueSumiu(lado, '.dn-d', e.dia)
  // em janela baixa a lista não cabe inteira: a pergunta aberta fica sempre à vista, também quando o lugar da lista muda
  useLayoutEffect(() => {
    const ver = () => { const a = lista.current && lista.current.querySelector('[aria-current]'); if (a) a.scrollIntoView({ block: 'nearest' }) }
    ver()
    const o = new ResizeObserver(ver)
    o.observe(lista.current)
    return () => o.disconnect()
  }, [e.q, fora])
  const tecla = ev => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[ev.key]
    if (!d) return
    ev.preventDefault()
    const bts = [...lista.current.querySelectorAll('li > button')]
    const k = bts.indexOf(document.activeElement)
    const alvo = Math.max(0, Math.min(R.length - 1, (k < 0 ? R.indexOf(q) : k) + d))
    acoes.ir(R[alvo].id === 'hoje' ? '' : R[alvo].id)
    bts[alvo].focus()
  }
  // a prova é desenhada na largura do meio: a lista já ocupa o resto
  const meio = useMemo(() => ({ ...t, media: true }), [t])
  return (
    <div className="mesa-q" ref={raiz}>
      <aside ref={lado} {...foco}>
        <header {...propsDeArrasto}><div className="mk"><Marca tamanho={30} /><Nome /></div></header>
        <div className="as-d"><DiaNav completo /><Hoje /></div>
        <ul ref={lista} onKeyDown={tecla} className="rola" aria-label="Perguntas">
          {R.map(r => (
            <li key={r.id} className={`st-${r.tom}`}>
              <button type="button" aria-current={!fora && r === q ? 'page' : undefined} onClick={() => acoes.ir(r.id === 'hoje' ? '' : r.id)}><span>{r.p}</span><b>{r.r}</b></button>
            </li>
          ))}
        </ul>
        <Perguntar />
        <nav className="conta" aria-label="Conta">
          <button type="button" onClick={() => acoes.abrir('registrar')}><Icone n="mais" t={19} />Registrar</button>
          {LUGARES.map(([id, nome]) => <button key={id} type="button" aria-current={estouEm(e, id) ? 'page' : undefined} onClick={() => acoes.ir(id)}>{nome}</button>)}
        </nav>
      </aside>
      <main>
        <div className="alca" aria-hidden="true" {...propsDeArrasto} />
        <Tela.Provider value={meio}>{fora ? <Outra /> : <Resposta q={q} R={R} />}</Tela.Provider>
      </main>
    </div>
  )
}

/* ------------------------------------------------ no telefone: a lista é a tela; a resposta abre por cima dela. Quem rola é a página. */
let posicao = 0                                              // onde a lista estava quando uma pergunta abriu
function Lista({ R }) {
  const { dia } = useLoja()
  const [h, ...resto] = R
  const raiz = useRef(null)
  const foco = useFocoQueSumiu(raiz, '.dn-d', dia)
  useLayoutEffect(() => {
    window.scrollTo(0, posicao)
    const f = () => { if (!document.documentElement.classList.contains('zh-janela-aberta')) posicao = window.scrollY }
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [])
  return (
    <div className="fo-q" data-tela="inicio" ref={raiz} {...foco}>
      <div className="fo-l">
        <h1 className="so-leitor">Perguntas</h1>
        <header className="fo-t" {...propsDeArrasto}><Marca tamanho={28} /><Hoje /><DiaNav completo /></header>
        <button type="button" data-linha={h.id} className={cx('bl-h', `st-${h.tom}`)} onClick={() => acoes.ir(h.id)}>
          <span>{h.p}</span>
          <strong className={h.r.length > 8 ? 'longa' : ''}>{h.r}</strong>
          <p>{colado(h.por)}</p>
          {h.capa && <dl>{h.capa.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{colado(b)}</dd></div>)}</dl>}
          {h.rodape && <small>{colado(h.rodape)}</small>}
        </button>
        <ul className="bl">
          {resto.map(r => (
            <li key={r.id} className={`st-${r.tom}`}>
              <button type="button" data-linha={r.id} onClick={() => acoes.ir(r.id)}><span>{r.p}</span><b>{r.r}</b></button>
              {r.rapido && <button type="button" className="bl-r" aria-label={r.rapido.nome} onClick={r.rapido.fazer}>{r.rapido.rotulo}</button>}
            </li>
          ))}
        </ul>
        <nav className="fo-c" aria-label="Conta">
          {LUGARES.map(([id, nome]) => <button key={id} type="button" data-linha={id} onClick={() => acoes.ir(id)}>{nome}<Icone n="dir" t={18} /></button>)}
        </nav>
      </div>
      <footer className="fo-p">
        <Perguntar />
        <button type="button" className="fo-r" aria-label="Registrar" onClick={() => acoes.abrir('registrar')}><Icone n="mais" t={26} /></button>
      </footer>
    </div>
  )
}
function Fone({ R }) {
  const e = useLoja()
  const raiz = useRef(null)
  useLayoutEffect(() => { if (e.rota) aoAlto(() => window.scrollTo(0, 0)) }, [e.rota, e.dia])
  useFocoNaTroca(raiz, e)
  // `role`, e não <main>: o CSS de `main` é o do computador, onde a resposta é uma caixa ao lado da lista
  return (
    <div ref={raiz} role="main">
      {e.tela === 'inicio' ? <Lista R={R} />
        : e.tela === 'pergunta' ? <Resposta q={R.find(r => r.id === e.q) || R[0]} R={R} voltar={() => acoes.ir('')} />
          : <Outra />}
    </div>
  )
}

/* ------------------------------------------------ a raiz */
/** A folha encolheu por cima do campo que a pessoa acabou de tocar: ele volta à vista. */
function campoAVista() {
  const a = document.activeElement
  if (a && a.matches('.z-jan-j input, .z-jan-j textarea')) a.scrollIntoView({ block: 'nearest' })
}
/** O teclado do iPhone cobre a página sem encolhê-la: quem fica no pé da tela (o campo de perguntar, as janelas) precisa saber a altura dele. */
function useTeclado() {
  useEffect(() => {
    const vv = window.visualViewport
    const raiz = document.documentElement
    if (!vv) return undefined
    const medir = ev => {
      const coberto = Math.round(window.innerHeight - vv.height - vv.offsetTop)
      const aberto = window.innerHeight - vv.height > 120 && vv.scale < 1.05
      raiz.classList.toggle('zh-teclado', aberto)
      raiz.style.setProperty('--teclado', aberto ? `${Math.max(0, coberto)}px` : '0px')
      raiz.style.setProperty('--topo-visivel', aberto ? `${Math.round(vv.offsetTop)}px` : '0px')
      // Só quando a altura muda, para não brigar com quem rola a folha. Dois quadros depois: antes disso ela ainda tem a altura velha
      if (aberto && ev && ev.type === 'resize') requestAnimationFrame(() => requestAnimationFrame(campoAVista))
    }
    medir()
    vv.addEventListener('resize', medir)
    vv.addEventListener('scroll', medir)
    return () => { vv.removeEventListener('resize', medir); vv.removeEventListener('scroll', medir); raiz.classList.remove('zh-teclado') }
  }, [])
}
const CAMPO = 'input, textarea, [contenteditable], [role="listbox"], [role="combobox"]'
/** Setas trocam o dia; Esc volta para o começo. Com janela aberta ou campo em edição, as teclas são deles. */
function useTeclas() {
  useEffect(() => {
    const f = ev => {
      if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return
      if (estado().janela || (ev.target.closest && ev.target.closest(CAMPO))) return
      if (ev.key === 'ArrowLeft') acoes.andar(-1)
      else if (ev.key === 'ArrowRight') acoes.andar(1)
      else if (ev.key === 'Escape' && estado().rota) acoes.ir('')
    }
    document.addEventListener('keydown', f)
    return () => document.removeEventListener('keydown', f)
  }, [])
}

/** `rota`: o endereço de agora (#/…), que a casca do app observa; é por ele que o toque num aviso do aparelho chega. */
export default function Interface({ rota }) {
  const e = useLoja()
  const t = useMedidas()
  const raiz = useRef(null)
  const tema = e.tema || TEMAS[0]
  useAgentes()
  useAgentesEmDia()
  useToqueNoAviso(rota)                  // depois de useAgentes, que fecha o painel quando a conta muda
  useEixosLegiveis(raiz)
  useMesmaParte(raiz, e.rota, t.estreita)
  const umGesto = useUmGesto(e.rota)
  useTeclado()
  useTeclas()
  useEffect(() => {
    const antes = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = antes }
  }, [])
  useEffect(() => { pintarBorda(tema.acento); document.documentElement.style.setProperty('--zh-luz', tema.acento) }, [tema])
  const R = responder(e)
  return (
    <div ref={raiz} className={cx('p-perguntas', classesDa(t))} data-tema={tema.id} onClickCapture={umGesto}
      style={{ '--acento': tema.acento, '--cor2': tema.cor2, '--z': t.z, zoom: t.z === 1 ? undefined : t.z }}>
      <BotoesDaJanela />
      <Tela.Provider value={t}>
        {t.estreita && <div className="capa-topo" aria-hidden="true" {...propsDeArrasto} />}
        {t.estreita ? <Fone R={R} /> : <PC R={R} />}
        <Janelas />
        <Recado />
        <VersaoVelha />
      </Tela.Provider>
    </div>
  )
}
