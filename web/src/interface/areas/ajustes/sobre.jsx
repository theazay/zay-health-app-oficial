// SOBRE: o que o app é, quem faz, o que mudou em cada versão e de onde vem a nota do dia.
import React, { useState } from 'react'
import { CO_OWNERS, HISTORICO, OWNER, PROJETO, ZAY_HEALTH_VERSAO } from '../../../nucleo/versao.js'
import { B, Bloco } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { diaCurto, vivo } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import Marca from '../../marca.jsx'

const Fora = ({ href, children }) => <a className="aj-fora" href={href} target="_blank" rel="noopener noreferrer">{children}</a>

function OApp() {
  return (
    <Bloco titulo="Zay Health">
      <div className="z-sobre"><Marca tamanho={56} /><p>Lê o que o seu relógio mede e compara com o seu próprio normal. Orienta, não diagnostica.</p></div>
      <dl className="aj-ficha">
        <div><dt>Versão</dt><dd>{ZAY_HEALTH_VERSAO}</dd></div>
        <div><dt>Owner</dt><dd><Fora href={OWNER.github}>{OWNER.nome}</Fora></dd></div>
        {CO_OWNERS.length > 0 && (
          <div><dt>Co-owners e devs</dt><dd>{CO_OWNERS.map((c, k) => <React.Fragment key={c.github}>{k > 0 && ', '}<Fora href={c.github}>{c.nome}</Fora></React.Fragment>)}</dd></div>
        )}
        <div><dt>GitHub do projeto</dt><dd><Fora href={PROJETO}>{PROJETO.split('/').pop()}</Fora></dd></div>
      </dl>
    </Bloco>
  )
}

/** As mesmas quatro regras da conta que a janela "Como a nota é feita" mostra com os números do dia. */
function DeOndeVemANota() {
  const e = useLoja()
  return (
    <Bloco titulo="De onde vem a nota">
      <ul className="aj-pontos">
        <li>Compara o dia com os <b>28&nbsp;dias anteriores</b> dele mesmo (mediana e desvio robusto), não com tabela de população.</li>
        <li>Sete medidas somam ou tiram pontos a partir de 68: HRV (variabilidade da frequência cardíaca), FC em repouso, sono, sono reparador, respiração, temperatura do pulso e
          esforço de ontem.</li>
        <li>Sem pelo menos duas entre HRV, FC em repouso e sono, diz <b>que não há nota</b> em vez de inventar uma.</li>
        <li>É uma medida do app para o dia a dia, não um diagnóstico.</li>
      </ul>
      <B onClick={() => acoes.abrir('nota')}>{vivo(e) ? 'Ver a conta de hoje' : `Ver a conta de ${diaCurto(e.dia)}`}</B>
    </Bloco>
  )
}

/** O número da versão de agora já está na ficha ao lado: aqui ela é "Agora". */
function Versao({ v, aberta, alternar }) {
  return (
    <li>
      <button type="button" aria-expanded={aberta} onClick={alternar}>
        <span><b>{v.versao === ZAY_HEALTH_VERSAO ? 'Agora' : v.versao}</b> {v.titulo}<small>{v.data}</small></span>
        <Icone n={aberta ? 'cima' : 'baixo'} t={18} />
      </button>
      {aberta && <ul className="aj-pontos">{v.itens.map(t => <li key={t}>{t}</li>)}</ul>}
    </li>
  )
}
const PRIMEIRAS = 4
function OQueMudou() {
  const [aberta, setAberta] = useState(HISTORICO[0].versao)
  const [todas, setTodas] = useState(false)
  const restam = HISTORICO.length - PRIMEIRAS
  return (
    <Bloco titulo="O que mudou">
      <ul className="aj-versoes">
        {(todas ? HISTORICO : HISTORICO.slice(0, PRIMEIRAS)).map(v => (
          <Versao key={v.versao} v={v} aberta={aberta === v.versao} alternar={() => setAberta(aberta === v.versao ? '' : v.versao)} />
        ))}
      </ul>
      {restam > 0 && <B onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Ver as ${restam} versões anteriores`}</B>}
    </Bloco>
  )
}

export default function Sobre() {
  return (
    <>
      <div className="aj-coluna"><OApp /><DeOndeVemANota /></div>
      <OQueMudou />
    </>
  )
}
