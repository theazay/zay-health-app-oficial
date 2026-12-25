// A CHAVE DE UM IPHONE NOVO. O servidor a diz uma vez só: a janela é `presa` (Esc e o fundo não fecham), e quem a tira daqui
// é o "Concluir". No iPhone vêm primeiro as automações prontas; os três campos ficam para quem prefere configurar à mão.
import React, { useState } from 'react'
import { B, cx } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { acoes } from '../../loja.js'
import { noIphone } from './aparelho.js'
import { Levar } from './pecas.jsx'
import { largarVinculo, marcarAberta, useVinculo } from './vinculo.js'

/** Cada automação é um endereço do Health Auto Export: tem de ser um `<a href>`, que o iPhone entrega ao outro app. */
function Automacao({ a, aberta }) {
  return (
    <li>
      <span><b>{a.titulo}{!a.recomendada && <em> opcional</em>}</b><small>{a.descricao}</small></span>
      <a className={cx('z-b', a.recomendada && !aberta ? 'z-b-cheio' : 'z-b-linha')} href={a.link}
        aria-label={`${aberta ? 'Criar de novo' : 'Criar'}: ${a.titulo}`} onClick={() => marcarAberta(a.titulo)}>
        {aberta && <Icone n="certo" t={18} />}<span>{aberta ? 'De novo' : 'Criar'}</span>
      </a>
    </li>
  )
}
function Campos({ v }) {
  const campos = [['URL', v.url, 'a URL'], ['Cabeçalho', 'X-Zay-Token', 'o cabeçalho'], ['Valor', v.token, 'o valor']]
  return (
    <dl className="ip-campos">
      {campos.map(([nome, valor, oque]) => <div key={nome}><dt>{nome}</dt><dd><Levar texto={valor} nome={oque} /></dd></div>)}
    </dl>
  )
}

function ChaveDoIphone() {
  const v = useVinculo()
  const aqui = noIphone() && !!v && v.automacoes.length > 0
  const [aMao, setAMao] = useState(false)
  if (!v) return null
  const concluir = () => { largarVinculo(); acoes.fechar() }
  return (
    <div className="ip-chave">
      {aqui ? (
        <>
          <p className="z-p">Toque em uma de cada vez. O Health Auto Export abre com tudo preenchido: é só confirmar e voltar para cá.</p>
          <ul className="z-lista">{v.automacoes.map(a => <Automacao key={a.titulo} a={a} aberta={v.abertas.includes(a.titulo)} />)}</ul>
          <B tom="texto" icone={aMao ? 'cima' : 'baixo'} aria-expanded={aMao} onClick={() => setAMao(!aMao)}>Configurar à mão</B>
        </>
      ) : <p className="z-p">No iPhone, abra o Health Auto Export, crie uma automação do tipo REST API e cole estes três campos nela.</p>}
      {(aMao || !aqui) && <Campos v={v} />}
      <p className="z-p z-fraco">Esta chave aparece só agora. Se perder, ligue o iPhone de novo e desvincule o aparelho antigo.</p>
      <footer><B tom="cheio" onClick={concluir}>Concluir</B></footer>
    </div>
  )
}

/** A janela só existe enquanto houver chave: fechada pelo X, a chave continua à mão no bloco "Aparelhos". */
export const janelaDaChave = haChave => (haChave
  ? { titulo: noIphone() ? 'Criar as automações' : 'A chave do iPhone', corpo: <ChaveDoIphone />, classe: 'larga', presa: true }
  : null)
