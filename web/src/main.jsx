// Casca do Zay Health com conta: entrar → cadastro → ligar o iPhone → a interface (src/interface/). O endereço é o hash: #/dormi, #/conta...
import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import Interface from './interface/index.jsx'
import Barreira from './interface/barreira.jsx'
import Fora from './interface/fora.jsx'
import { Cadastro, Entrar, TermoNovo } from './interface/areas/entrada/index.jsx'
import PrimeirosPassos from './interface/areas/iphone/primeiros.jsx'
import { useEstadoPonte } from './nucleo/ponte.js'
import { conferirSessao, useSessao, vigiarVolta } from './nucleo/sessao.js'
import { registrarCasca } from './nucleo/instalado.js'
import { useToqueForaDaInterface } from './nucleo/toque-aviso.js'
import './casca-app.css'
import './interface/iphone.css'          // por último: as regras do iPhone vencem as de mesma força

const lerRota = () => window.location.hash.replace(/^#\/?/, '')
const quebrou = erro => (
  <Fora titulo="A tela quebrou ao desenhar"
    texto="Os dados estão intactos no servidor. Recarregar costuma resolver; se repetir, o erro abaixo ajuda a achar a causa.">
    <pre className="fora-erro">{String((erro && erro.message) || erro)}</pre>
    <button type="button" className="z-b z-b-cheio" onClick={() => window.location.reload()}>Recarregar</button>
  </Fora>
)

function App() {
  const [rota, setRota] = useState(lerRota)
  const s = useSessao()
  const e = useEstadoPonte()
  useEffect(() => {
    const f = () => setRota(lerRota())
    window.addEventListener('hashchange', f)
    window.addEventListener('popstate', f)
    conferirSessao()
    const largar = vigiarVolta()
    return () => { window.removeEventListener('hashchange', f); window.removeEventListener('popstate', f); largar() }
  }, [])
  useToqueForaDaInterface(s.fase !== 'dentro' || e.fase !== 'pronto' || !e.dias.length)
  const erro = s.fase === 'dentro' && e.erro
  if (s.fase === 'fora-do-ar' || (s.fase === 'dentro' && e.fase === 'erro')) {
    return (
      <Fora titulo={erro ? 'O servidor não abriu os seus dados' : 'Sem conexão com o servidor'}
        texto={erro ? 'Eles continuam guardados lá. Tente de novo daqui a pouco.'
          : 'Confira se a Tailscale está ligada neste aparelho e tente de novo. Os seus dados estão guardados no servidor.'}>
        {erro && <pre className="fora-erro">{erro}</pre>}
        <button type="button" className="z-b z-b-cheio" onClick={() => conferirSessao()}>Tentar de novo</button>
      </Fora>
    )
  }
  if (s.fase === 'entrar') return <Entrar />
  if (s.fase === 'cadastro') return <Cadastro />
  if (s.fase === 'termo') return <TermoNovo />
  if (s.fase !== 'dentro' || e.fase !== 'pronto') return <Fora titulo="Abrindo…" />
  if (!e.dias.length) return <PrimeirosPassos />
  return <Barreira quebrou={quebrou}><Interface rota={rota.split('?')[0]} /></Barreira>
}

createRoot(document.getElementById('root')).render(<App />)
if (!import.meta.env.DEV) registrarCasca()        // em `npm run dev` não há /sw.js
document.addEventListener('touchstart', () => {}, { passive: true })   // no iPhone, o :active do CSS (a resposta ao toque) só acende se a página ouvir toques
