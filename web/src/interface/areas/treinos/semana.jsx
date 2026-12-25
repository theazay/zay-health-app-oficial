// As seções de "Posso treinar pesado?": o volume por semana, a carga dos últimos 7 dias e a lista dos treinos.
import React from 'react'
import { B, Seg, Vazio } from '../../controles.jsx'
import { Barras } from '../../graficos/base.jsx'
import Icone from '../../icones.jsx'
import { dataCurta, diaCurto, numero, plural, ultimo } from '../../leituras/base.js'
import { prontidao } from '../../leituras/prontidao.js'
import { acoes, useLoja } from '../../loja.js'
import { daLista, useEscolha } from './escolha.js'
import { carga, diasSemTreino, linhaDoTreino, semanas, todos } from './leituras.js'
import { DEMAIS, MUITO } from './respostas.js'

/* ------------------------------------------------ volume */
const SOMAS = [
  { id: 'min', nome: 'Minutos', escrever: v => `${numero(v)} min` },
  { id: 'km', nome: 'Distância', escrever: v => `${numero(v, 1)} km` },
  { id: 'sessoes', nome: 'Treinos', escrever: v => plural(v, 'treino', 'treinos') },
  { id: 'carga', nome: 'Carga', escrever: v => `${numero(v)} pontos` },
]
export function Volume() {
  const e = useLoja()
  const [id, setId] = useEscolha('soma', 'min')
  const soma = daLista(SOMAS, id)
  const S = semanas(e)
  const itens = S.map(s => ({ v: s[soma.id] || 0, rot: diaCurto(s.de).split(' ')[0], nome: `${diaCurto(s.de)} a ${diaCurto(s.ate)}`, treinos: s.sessoes }))
  const dica = i => <><b>{soma.escrever(i.v)}</b><span>{i.nome}</span>{soma.id !== 'sessoes' && <span>{plural(i.treinos, 'treino', 'treinos')}</span>}</>
  return (
    <div className="b-vol">
      <Seg rotulo="O que somar por semana" valor={soma.id} onChange={setId} opcoes={SOMAS} />
      {itens.some(i => i.v > 0)
        ? <Barras altura={190} itens={itens} sel={S.length - 1} fmt={soma.escrever} dica={dica} nome={`${soma.nome} por semana, 12 semanas`} />
        : <p className="g-vazio">Nada para somar nestas 12 semanas.</p>}
      <p className="z-p z-fraco">Cada barra é uma semana, de segunda a domingo, com todos os tipos somados.</p>
    </div>
  )
}

/* ------------------------------------------------ carga */
function fraseDaCarga(razao, cansado, agora) {
  if (razao > DEMAIS) return `A semana subiu demais sobre o seu costume.${agora ? ' Aliviar uns dias ajuda.' : ''}`
  if (razao > MUITO) return `A semana subiu rápido.${agora ? ' Um dia leve ajuda.' : ''}`
  if (razao >= 0.8) return `A semana ${agora ? 'está' : 'estava'} no ritmo que o corpo já ${agora ? 'conhece' : 'conhecia'}.`
  return `Você treinou menos que o seu costume${cansado ? '.' : `: ${agora ? 'há' : 'havia'} espaço para subir.`}`
}
/** Quantas vezes a carga dos últimos 7 dias é a do costume (a média das 4 semanas de antes). A régua vai de 0 a 2. */
export function Carga() {
  const e = useLoja()
  const c = carga(e)
  const pontos = `${plural(Math.round(c.aguda), 'ponto', 'pontos')} em 7 dias. Carga é minutos × esforço, de 1 a 10.`
  if (c.razao === null) return <p className="z-p z-fraco">{c.aguda > 0 && `${pontos} `}Ainda faltam semanas de treino para comparar a carga: são precisas três.</p>
  return (
    <div className="b-carga">
      <p className="b-carga-v"><b className="n">{numero(c.razao, 2)}</b><span>vezes o seu costume</span></p>
      <div className="b-carga-r" aria-hidden="true"><i style={{ left: '40%', width: '25%' }} /><b style={{ left: `${Math.min(100, c.razao * 50)}%` }} /></div>
      <p className="b-carga-l" aria-hidden="true"><span>menos</span><span style={{ left: '52.5%' }}>costume</span><span>demais</span></p>
      <p className="z-p">{fraseDaCarga(c.razao, prontidao(e).nivel === 'leve', ultimo(e))}</p>
      <p className="z-p z-fraco">{pontos} O costume é a média das quatro semanas anteriores.</p>
    </div>
  )
}

/* ------------------------------------------------ lista */
const PRIMEIROS = 8
const MAIS = 12
const COM_PERCURSO = 'M6 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 8.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17.500h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7'
const Percurso = () => (
  <svg className="b-tr-p" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" role="img" aria-label="com percurso">
    <path d={COM_PERCURSO} />
  </svg>
)
function Linha({ x, atual, ano }) {
  return (
    <li>
      <button type="button" aria-current={atual ? 'date' : undefined} onClick={() => acoes.abrir('treino', { id: x.id })}>
        <span className="n">{dataCurta(x.dia, ano)}</span>
        <span><b>{x.nome}{x.temPercurso && <Percurso />}</b><small>{linhaDoTreino(x)}</small></span>
        <Icone n="dir" t={16} />
      </button>
    </li>
  )
}
/** Todos os treinos que já chegaram, o mais novo em cima, também quando se olha um dia passado (os daquele dia ficam marcados). */
export function Lista() {
  const e = useLoja()
  const [filtro, setFiltro] = useEscolha('filtro', 'todos')
  const [quantos, setQuantos] = useEscolha('quantos', PRIMEIROS)
  const ts = todos(e)
  if (!ts.length) return <Vazio titulo="Nenhum treino registrado ainda">Os treinos do relógio aparecem aqui assim que chegam.</Vazio>
  const nomes = [...new Set(ts.map(x => x.nome))]
  const qual = nomes.includes(filtro) ? filtro : 'todos'
  const v = qual === 'todos' ? ts : ts.filter(x => x.nome === qual)
  const parado = diasSemTreino(e)
  return (
    <div className="b-treinos">
      {parado > 30 && <p className="z-p">O último treino registrado foi há {parado}&nbsp;dias.</p>}
      {nomes.length > 1 && (
        <Seg rotulo="Filtrar por tipo" valor={qual} onChange={id => { setFiltro(id); setQuantos(PRIMEIROS) }}
          opcoes={[{ id: 'todos', nome: 'Todos', nota: ts.length }, ...nomes.map(nome => ({ id: nome, nome }))]} />
      )}
      <ul>{v.slice(0, quantos).map(x => <Linha key={x.id} x={x} atual={x.dia === e.dia} ano={e.real} />)}</ul>
      {v.length > quantos && <B tom="texto" onClick={() => setQuantos(quantos + MAIS)}>Ver mais {Math.min(MAIS, v.length - quantos)}</B>}
    </div>
  )
}
/** Desde quando há treinos, para o cabeçalho da lista. */
export function desdeQuando(e) {
  const ts = todos(e)
  return ts.length ? `desde ${dataCurta(ts[ts.length - 1].dia, e.real)}` : null
}
