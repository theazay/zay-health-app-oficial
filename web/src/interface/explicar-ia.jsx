// "EXPLICAR COM IA": o botão e a resposta, um pedido por dia mostrado. Quem fala com a empresa é o servidor (servidor/zay/ia.py);
// vai só o resumo em números que `montar` faz na hora do toque. O que volta é TEXTO: entra puro, nunca como HTML, e não
// muda nenhuma conta do app. A resposta mora em nucleo/explicacoes.js: a casca remonta as seções ao trocar de pergunta.
import React, { useSyncExternalStore } from 'react'
import { postar } from '../nucleo/ponte.js'
import { assinarExplicacoes, explicacaoDe, porExplicacao } from '../nucleo/explicacoes.js'
import { useEstadoIA } from '../nucleo/ia-loja.js'
import { mensagemDe } from './acao.js'
import { B } from './controles.jsx'
import { acoes, useLoja } from './loja.js'

async function pedir(chave, tipo, montar) {
  if (explicacaoDe(chave).indo) return
  porExplicacao(chave, { indo: true })
  try {
    const j = await postar(`/api/ia/${tipo}`, { resumo: montar() })
    porExplicacao(chave, { texto: j.texto || '' })
  } catch (err) {
    porExplicacao(chave, { erro: mensagemDe(err) })
  }
}

/** tipo: 'alerta' | 'diario' · rotulos: ['Explicar com IA', 'Explicar de novo'] · dia: a que dia a resposta pertence */
export default function ExplicarIA({ tipo, montar, rotulos, dia }) {
  const e = useLoja()
  const ia = useEstadoIA()
  const chave = `${(e.pessoa && e.pessoa.etiqueta) || ''}|${tipo}|${dia || e.dia}`
  const r = useSyncExternalStore(assinarExplicacoes, () => explicacaoDe(chave), () => explicacaoDe(chave))
  if (!ia || ia.erro) return null
  if (!(ia.configurada && ia.ligada)) {
    return <B tom="texto" icone="faisca" onClick={() => acoes.ir('ia')}>{ia.configurada ? 'Ligar a IA para explicar' : 'Configurar a IA para explicar'}</B>
  }
  return (
    <div className="z-ia" aria-live="polite">
      {r.texto && <p>{r.texto}</p>}
      {r.erro && <p role="alert" className="z-ia-erro">{r.erro}</p>}
      <B icone="faisca" onClick={() => pedir(chave, tipo, montar)} disabled={r.indo}>{r.indo ? 'Lendo os números do dia…' : r.texto ? rotulos[1] : rotulos[0]}</B>
      <small>{ia.provedorRotulo}, {ia.modelo}. Vai só o resumo em números, nunca o que você escreveu.</small>
    </div>
  )
}
