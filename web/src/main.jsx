// Casca do Zay Health com conta: entrar → cadastro → ligar o iPhone → a interface (src/interface/). Rota pelo hash: #/coracao, #/sistema...
import React, { Component, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Interface from './interface/index.jsx'
import Marca from './interface/marca.jsx'
import { BotoesDaJanela, propsDeArrasto } from './interface/moldura/Moldura.jsx'
import { Cadastro, Entrar } from './conta/Entrar.jsx'
import { Importar, Vincular } from './conta/Iphone.jsx'
import { useEstadoPonte } from './nucleo/ponte.js'
import { conferirSessao, sair, useSessao } from './nucleo/sessao.js'
import './casca-app.css'
import './conta/conta.css'

function lerRota() {
  return window.location.hash.replace(/^#\/?/, '')
}

class Barreira extends Component {
  state = { erro: null }
  static getDerivedStateFromError(erro) { return { erro } }
  render() {
    if (!this.state.erro) return this.props.children
    return (
      <Fora titulo="A tela quebrou ao desenhar"
        texto="Os dados estão intactos no servidor. Recarregar costuma resolver; se repetir, o erro abaixo ajuda a achar a causa.">
        <pre className="fora-erro">{String((this.state.erro && this.state.erro.message) || this.state.erro)}</pre>
        <button type="button" className="fora-bt" onClick={() => window.location.reload()}>Recarregar</button>
      </Fora>
    )
  }
}

function Fora({ titulo, texto, children }) {
  return (
    <div className="fora">
      <div className="fora-caixa">
        <Marca tamanho={44} />
        <p className="fora-marca">ZAY · <span>status window</span></p>
        <h1>{titulo}</h1>
        {texto && <p>{texto}</p>}
        {children}
      </div>
    </div>
  )
}

/** A conta existe, mas ainda não chegou medida nenhuma: vincular e importar, sem a interface vazia atrás. */
function PrimeirosPassos() {
  const { pessoa } = useSessao()
  const { recepcao } = useEstadoPonte()
  return (
    <div className="p-fusao primeiros" data-tema="monarca">
      <BotoesDaJanela />
      <div className="porta-topo" {...propsDeArrasto} />
      <div className="primeiros-topo">
        <div className="porta-marca"><Marca tamanho={30} className="lockup-marca" /><span className="lockup-zay">ZAY</span><small className="lockup-sub">status window</small></div>
        <button type="button" className="bt" onClick={() => sair()}>Sair</button>
      </div>
      <h1 className="tela-titulo">{pessoa && pessoa.nome ? `${pessoa.nome}, falta` : 'Falta'} ligar o seu iPhone</h1>
      <p className="porta-sub">{recepcao.naFila > 0 ? 'Chegou um envio e ele está sendo lido. Esta tela se abre sozinha.' : 'Assim que o primeiro envio chegar, esta tela vira o seu painel.'}</p>
      <div className="tela"><Vincular i={0} /><Importar i={1} /></div>
    </div>
  )
}

function App() {
  const [rota, setRota] = useState(lerRota)
  const s = useSessao()
  const e = useEstadoPonte()
  useEffect(() => {
    const f = () => setRota(lerRota())
    window.addEventListener('hashchange', f)
    conferirSessao()
    return () => window.removeEventListener('hashchange', f)
  }, [])
  if (s.fase === 'fora-do-ar' || (s.fase === 'dentro' && e.fase === 'erro')) {
    return (
      <Fora titulo="Sem conexão com o servidor"
        texto="Confira se a Tailscale está ligada neste aparelho e tente de novo. Os seus dados estão guardados no servidor.">
        {s.fase === 'dentro' && <pre className="fora-erro">{e.erro}</pre>}
        <button type="button" className="fora-bt" onClick={() => conferirSessao()}>Tentar de novo</button>
      </Fora>
    )
  }
  if (s.fase === 'entrar') return <Entrar />
  if (s.fase === 'cadastro') return <Cadastro />
  if (s.fase !== 'dentro' || e.fase !== 'pronto') return <Fora titulo="Abrindo…" />
  if (!e.dias.length) return <PrimeirosPassos />
  return <Barreira><Interface rota={rota.split('?')[0]} /></Barreira>
}

createRoot(document.getElementById('root')).render(<App />)
