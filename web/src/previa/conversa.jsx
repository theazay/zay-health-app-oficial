// PRÉVIA do painel de conversa, só para desenvolvimento (npm run dev → /previa-conversa.html). Não entra no build nem no app.
// Um topo de mentira com o botão de verdade, e o painel com dados inventados e ações que mexem só na memória da página.
//   ?tema=monarca|despertar|ambar|carmesim|chama   ?aba=agentes   ?vazio=1   ?ia=0   ?sozinhos=0   ?fechado=1   ?texto=0 (o que a pessoa escreve não vai à IA)
import React, { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/rajdhani/latin-700.css'
import '@fontsource/inter-tight/latin-400.css'
import '@fontsource/inter-tight/latin-500.css'
import '@fontsource/inter-tight/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '../casca-app.css'
import '../conta/conta.css'
import '../interface/tema.css'
import '../interface/casca.css'
import '../interface/telas.css'
import '../interface/movimento.css'
import '../interface/st/status.css'
import '../interface/fusao.css'
import '../interface/receptor.css'
import '../interface/celular.css'
import { Icone } from '../interface/icones.jsx'
import PainelConversa, { BotaoConversa } from '../interface/conversa/PainelConversa.jsx'
import { naoLidos, rascunhoDe } from '../nucleo/agentes.js'
import { AGENTES, AGORA, CATALOGO, CONVERSA, HISTORICO, RESPOSTA, TESTE } from './agentes-exemplo.js'

const q = new URLSearchParams(window.location.search)
const espera = ms => new Promise(f => setTimeout(f, ms))
let serie = 100

function Previa() {
  const [agentes, setAgentes] = useState(q.get('vazio') ? [] : AGENTES)
  const [conversa, setConversa] = useState(q.get('vazio') ? [] : CONVERSA)
  const [aberto, setAberto] = useState(!q.get('fechado'))
  const ia = { ligada: q.get('ia') !== '0', configurada: q.get('ia') !== '0' }
  const estado = { previa: true, catalogo: CATALOGO, agentes, conversa, naoLidos: naoLidos(conversa), ia,
    textoLivre: q.get('texto') !== '0', uso: { hoje: 2, tokensMes: 13021 }, ajustes: { sozinhos: q.get('sozinhos') !== '0', tetos: { agentes: 20 } } }
  const acoes = useMemo(() => ({
    irParaIA: () => {}, abrirTela: () => {}, historico: async id => (id === 'a1' ? HISTORICO : []),
    alternar: (id, ativo) => setAgentes(l => l.map(a => (a.id === id ? { ...a, ativo, pausadoPor: null } : a))),
    apagar: id => { setAgentes(l => l.filter(a => a.id !== id)); setConversa(l => l.filter(m => m.agente !== id)) },
    ler: () => setConversa(l => (l.some(m => m.de === 'agente' && !m.lida) ? l.map(m => (m.de === 'agente' ? { ...m, lida: true } : m)) : l)),
    limpar: () => setConversa([]),
    salvar: async r => {
      await espera(300)
      const salvo = r.id ? { ...r, revisao: (r.revisao || 1) + 1 } : { ...r, id: `n${++serie}`, ativo: false, revisao: 1, pausadoPor: null, uso: { execucoes: 0, tokens: 0 } }
      setAgentes(l => (r.id ? l.map(a => (a.id === r.id ? { ...a, ...salvo } : a)) : [...l, salvo]))
      return salvo
    },
    testar: async () => { await espera(500); return TESTE },
    enviar: async texto => {
      setConversa(l => [...l, { id: `p${++serie}`, de: 'pessoa', texto }])
      await espera(700)
      const pedeAgente = /\b(tod[ao]s?|sempre|me avise|crie|criar)\b/i.test(texto)
      setConversa(l => [...l, { id: `s${++serie}`, de: 'sistema', texto: pedeAgente ? 'Montei um rascunho com o que você pediu. Confira os campos abaixo e salve se estiver certo.' : RESPOSTA }])
      return pedeAgente ? { rascunho: { ...rascunhoDe(CATALOGO.modelos[0]), modelo: null, nome: 'Sono da semana', instrucao: texto } } : {}
    },
  }), [])
  return (
    <div className="p-fusao" data-tema={q.get('tema') || 'monarca'}>
      <div className="casca">
        <nav className="trilho fu-trilho" aria-label="Áreas (prévia)" />
        <div className="palco">
          <header className="topo">
            <div className="topo-dia"><h1 className="topo-titulo">Quinta, 17 de dezembro</h1><p className="topo-sub">hoje · o dia mais recente que chegou</p></div>
            <div className="topo-faixa" />
            <div className="topo-acoes">
              <BotaoConversa naoLidos={estado.naoLidos} aberto={aberto} aoAbrir={() => setAberto(true)} />
              <button type="button" className="bt-ic" aria-label="Escolher outro dia"><Icone nome="calendario" /></button>
            </div>
          </header>
          <main className="miolo fu-painel"><p className="vazio">Aqui fica a tela do dia. O painel abre por cima, sem empurrar nada.</p></main>
        </div>
      </div>
      {aberto && <PainelConversa estado={estado} acoes={acoes} agora={AGORA} fechar={() => setAberto(false)} abaInicial={q.get('aba') || 'conversa'} />}
    </div>
  )
}

createRoot(document.getElementById('root')).render(<Previa />)
