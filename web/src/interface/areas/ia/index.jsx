import React from 'react'
import { fecharEsta } from '../../acao.js'
import { acoes } from '../../loja.js'
import Termo, { TermoMudou } from '../../termo.jsx'
import AbaIA from './aba.jsx'
import './estilo.css'

const aceitou = n => { fecharEsta(n); acoes.avisar('Termo aceito.') }
const janelas = {
  /** O termo que ficou para depois: abre daqui e do formulário de um agente. */
  termo: j => ({ titulo: 'O termo mudou', classe: 'larga', corpo: <div className="ia-termo"><TermoMudou aceitou={() => aceitou(j.n)} depois={() => fecharEsta(j.n)} /><Termo /></div> }),
}
export default { id: 'ia', partes: {}, janelas, abas: { ia: AbaIA } }
