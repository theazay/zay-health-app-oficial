// Casca do Zay Health: carrega os dados pela ponte, mostra "abrindo" / "receptor fora do ar"
// e, com tudo pronto, a interface (src/interface/). Rota pelo hash: #/coracao, #/sistema...
import React, { Component, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Interface from './interface/index.jsx'
import Marca from './interface/marca.jsx'
import { carregar, reconectar, useEstadoPonte } from './nucleo/ponte.js'
import './casca-app.css'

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
        texto="Os dados estão intactos no receptor. Recarregar costuma resolver; se repetir, o erro abaixo ajuda a achar a causa.">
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

/** A tela de "encerrado" da família: o servidor foi embora, esta página não grava mais nada. */
function Encerrado({ por }) {
  const [tentando, setTentando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  return (
    <Fora titulo={por === 'bandeja' ? 'O Zay Health foi encerrado' : 'O Zay Health parou de responder'}
      texto="O servidor local foi encerrado ou está reiniciando. Esta janela não grava mais nada até reconectar.">
      <div className="fora-acoes">
        <button type="button" className="fora-bt" disabled={tentando}
          onClick={async () => { setTentando(true); setFalhou(!(await reconectar())); setTentando(false) }}>
          {tentando ? 'Tentando…' : 'Tentar reconectar'}
        </button>
        <button type="button" className="fora-bt fora-bt-2" onClick={() => window.close()}>Fechar esta janela</button>
      </div>
      {falhou && <p className="fora-nota">Ainda não respondeu. Abra o Zay Health pelo atalho e tente de novo.</p>}
    </Fora>
  )
}

function App() {
  const [rota, setRota] = useState(lerRota)
  const e = useEstadoPonte()
  useEffect(() => {
    const f = () => setRota(lerRota())
    window.addEventListener('hashchange', f)
    carregar()
    return () => window.removeEventListener('hashchange', f)
  }, [])
  if (e.fase === 'encerrado') {
    return <Encerrado por={e.encerradoPor} />
  }
  if (e.fase === 'erro') {
    return (
      <Fora titulo="Não consegui ler os dados do receptor"
        texto="A interface lê o receptor do Zay Health (porta 8810), que roda dentro do próprio app. Se você encerrou pela bandeja, abra o Zay Health de novo; se não, tente outra vez.">
        <pre className="fora-erro">{e.erro}</pre>
        <button type="button" className="fora-bt" onClick={() => carregar()}>Tentar de novo</button>
      </Fora>
    )
  }
  if (e.fase !== 'pronto') return <Fora titulo="Abrindo os seus dados…" />
  if (!e.dias.length) {
    return (
      <Fora titulo="Ainda não chegou nada do relógio"
        texto="Vincule o iPhone no painel do receptor (Health Auto Export → automação REST API) ou importe o export do app Saúde. Assim que o primeiro envio chegar, esta tela se abre sozinha.">
        <a className="fora-bt" href="/painel">Abrir o painel do receptor</a>
      </Fora>
    )
  }
  return <Barreira><Interface rota={rota} /></Barreira>
}

createRoot(document.getElementById('root')).render(<App />)
