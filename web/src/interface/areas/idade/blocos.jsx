// As seções de "Que idade tem o meu corpo?": o que falta medir, onde ganhar mais, o histórico, os fatores, como a conta é
// feita e o que ficou de fora dela.
import React, { useId, useState } from 'react'
import { B } from '../../controles.jsx'
import { FONTES, VO2, juntar } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { cx } from '../../tela.js'
import MesAMes from './grafico.jsx'
import { MESES, deFora, diaParaAbrir, historico, idadeBio } from './leituras.js'

const abrirPerfil = () => acoes.abrir('perfil')
const Fonte = ({ url, children }) => <a href={url} target="_blank" rel="noreferrer">{children}</a>

/* ------------------------------------------------ quando ainda não dá para estimar */
const REGISTRAR = { peso: 'Registrar o peso', perfil: 'Pôr a altura' }
/** Os fatores sem medida e o que cada um pede. O do IMC dá para resolver aqui mesmo. */
export function SemMedida({ faltam }) {
  return (
    <ul className="id-falta">
      {faltam.map(f => (
        <li key={f.id}>
          <span><b>{f.nome}</b><small>{f.pede}</small></span>
          {f.abrir && <B onClick={() => acoes.abrir(f.abrir)}>{REGISTRAR[f.abrir]}</B>}
        </li>
      ))}
    </ul>
  )
}
export function OQueFalta({ i }) {
  return <>{i.medidos.length > 0 && <p className="z-p">Já {i.medidos.length === 1 ? 'medido' : 'medidos'}: {juntar(i.medidos)}.</p>}<SemMedida faltam={i.faltam} /></>
}
export const PorQuePerfil = () => (
  <p className="z-p">Junto os seus dados do relógio, comparo com estudos de população e traduzo em anos. O nascimento e a tabela de referência dizem com quem comparar.</p>
)

/* ------------------------------------------------ a conta pronta */
export const GanharMais = ({ i }) => <ol className="b-gan">{i.ganhar.map(f => <li key={f.id}><b>{f.nome}</b><span>{f.dicaTxt}</span></li>)}</ol>

export function Historico() {
  const e = useLoja()
  const pts = historico(e)
  if (pts.length < MESES) return <p className="z-p z-fraco">A evolução mês a mês aparece com {MESES}&nbsp;meses de dados.</p>
  return (
    <>
      <MesAMes pts={pts} aoAbrir={d => { const dia = diaParaAbrir(e, d); if (dia) acoes.irDia(dia) }} />
      <p className="z-p id-largo">
        O que vale acompanhar é a direção da linha, mais que o número de um dia. Quando um fator passa a ser medido, ou deixa de ser,
        a linha dá um salto que não é mudança do corpo. O VO₂ máx também mexe nela sozinho: depois de {VO2.janela}&nbsp;dias sem medida
        nova ele conta cada vez menos, e a linha se move sem o corpo ter mudado.
      </p>
    </>
  )
}

function Fator({ f, maior }) {
  const [aberto, setAberto] = useState(false)
  const id = useId()
  const lado = f.anos > 0 ? 'left' : 'right'
  return (
    <li>
      <button type="button" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={() => setAberto(!aberto)}>
        <span>
          <b>{f.nome}</b><small>{f.valorTxt}, {f.refTxt}</small>
          {f.quandoTxt && <small className={cx('id-quando', f.aviso && 'aviso')}>{f.quandoTxt}</small>}
        </span>
        <i aria-hidden="true"><u className={f.lado} style={{ width: `${(Math.abs(f.anos) / maior) * 50}%`, [lado]: '50%' }} /></i>
        <b className={cx('n', f.lado === 'velho' && 'menos', f.lado === 'novo' && 'mais')}>{f.anosTxt}</b>
      </button>
      {aberto && (
        <p id={id} className="z-p">
          {f.baseTxt} {f.dicaTxt} Fonte: <Fonte url={f.fonteUrl}>{f.fonteTxt}</Fonte>
          {f.refFonteUrl && <>; a referência vem de <Fonte url={f.refFonteUrl}>{f.refFonteTxt}</Fonte></>}.
          {f.chegouTxt && <> {f.chegouTxt}</>}
        </p>
      )}
    </li>
  )
}
export function Fatores({ i }) {
  const maior = Math.max(1, ...i.fatores.map(f => Math.abs(f.anos)))
  return (
    <>
      <ul className="b-fat">{i.fatores.map(f => <Fator key={f.id} f={f} maior={maior} />)}</ul>
      {i.faltam.length > 0 && <div className="id-sem"><h3>Sem dado suficiente</h3><SemMedida faltam={i.faltam} /></div>}
    </>
  )
}

/* ------------------------------------------------ a conta explicada */
export function Como({ perfil }) {
  return (
    <div className="b-como">
      <p className="z-p">
        Estudos grandes dizem quanto o risco muda com cada medida. Como o risco de morte de um adulto dobra a cada 8&nbsp;anos, mais
        ou menos (<Fonte url={FONTES.gompertz[1]}>lei de Gompertz</Fonte>), dá para converter esse risco em anos.
      </p>
      <p className="z-p">
        Os fatores se sobrepõem: quem anda mais também tem FC menor. Por isso cada um tem peso e teto, e a soma para em 15&nbsp;anos.
        Os pesos são uma escolha deste app, não saem de um estudo.
      </p>
      <p className="z-p">
        O VO₂ máx do relógio é estimado e costuma vir abaixo do medido em laboratório. Por isso ele e a HRV da noite são comparados
        com a mediana da sua idade e sexo num <Fonte url={FONTES.ahms[1]}>estudo da Apple</Fonte>, entre participantes que usam o
        relógio e não relataram doença do coração nem do pulmão.
      </p>
      <p className="z-p">
        Do VO₂ máx vale a mediana do mês que termina na última medida. Depois de {VO2.janela}&nbsp;dias sem medida nova ela vai
        contando menos, e aos {VO2.fim} sai da conta.
      </p>
      <p className="z-p">Nada aqui é diagnóstico: se algo preocupa, leve os números a um médico.</p>
      {perfil && <footer><B onClick={abrirPerfil}>Mudar nascimento, altura ou tabela</B></footer>}
    </div>
  )
}
export function DeFora() {
  return (
    <ul className="id-fora">
      {deFora(useLoja()).map(f => <li key={f.id}><b>{f.nome}</b><b className="n">{f.valorTxt}</b><small>{f.porque}</small></li>)}
    </ul>
  )
}

/** Dentro do bloco de cor: só quando é o perfil que segura a conta. */
export function Botoes() {
  const { estado } = idadeBio(useLoja())
  if (estado !== 'sem-perfil' && estado !== 'menor') return null
  return <div className="acao"><button type="button" onClick={abrirPerfil}>{estado === 'menor' ? 'Conferir o nascimento' : 'Completar o perfil'}</button></div>
}
