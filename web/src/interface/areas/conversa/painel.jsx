// A JANELA DA CONVERSA: duas abas, Conversa e Agentes. O que está aberto nela (aba, agente, recados que eram novos) mora em
// `e.sub.conversa`, porque o formulário de um agente abre por cima e, ao fechar, tudo tem de estar onde estava.
import React, { useEffect, useState } from 'react'
import { acoesDosAgentes, lerAgentes, useAgentes } from '../../../nucleo/agentes-loja.js'
import { B, Confirmar, Seg, Vazio } from '../../controles.jsx'
import { acoes, estado, useLoja } from '../../loja.js'
import Agentes from './agentes.jsx'
import { useEnvio } from './envio.js'
import Conversa from './falas.jsx'
import { limpar } from './gravacoes.js'
import { contagem, fraseDoErro } from './leituras.js'

const inicioDe = j => ({ n: j.n, aba: (j.painel || j.aba) === 'agentes' ? 'agentes' : 'conversa', aberto: null, novas: [], porta: null })
/** O que está aberto nesta janela. Outra abertura (outro `j.n`) começa do zero. */
function useAberto(j) {
  const e = useLoja()
  const de = x => (x.sub.conversa && x.sub.conversa.n === j.n ? x.sub.conversa : inicioDe(j))
  return [de(e), m => acoes.sub('conversa', { ...de(estado()), ...m })]
}

/** Os recados que estavam por ler ficam marcados como novos enquanto a janela estiver aberta, mesmo depois de lidos no servidor. */
function useNovas(conversa, s, mudar) {
  const faltam = conversa.filter(m => m.de === 'agente' && !m.lida && !s.novas.includes(m.id)).map(m => m.id)
  useEffect(() => { if (faltam.length) mudar({ novas: [...s.novas, ...faltam] }) }, [faltam.join()])
  return new Set([...s.novas, ...faltam])
}
/** Ver a conversa é ler os recados. Só com ela à vista: marcar sem a pessoa ver apagaria também o aviso no aparelho. */
function useLidos(aVista, naoLidos) {
  useEffect(() => {
    if (!aVista || !naoLidos) return undefined
    const ler = () => { if (document.visibilityState === 'visible') acoesDosAgentes.ler().catch(() => {}) }
    ler()
    document.addEventListener('visibilitychange', ler)
    return () => document.removeEventListener('visibilitychange', ler)
  }, [aVista, naoLidos])
}

function TentarDeNovo() {
  const [indo, setIndo] = useState(false)
  return <B disabled={indo} onClick={() => { setIndo(true); lerAgentes().finally(() => setIndo(false)) }}>{indo ? 'Lendo…' : 'Tentar de novo'}</B>
}
/** Antes da primeira leitura chegar, ou quando ela falhou. O que foi digitado em "Perguntar outra coisa" continua guardado. */
function SemLeitura({ erro }) {
  const { texto } = useEnvio()
  if (!erro) return <p className="z-p z-fraco" role="status">Lendo a conversa…</p>
  return <Vazio titulo="Não consegui ler a conversa" acao={<TentarDeNovo />}>{fraseDoErro(erro)}{texto && ' O que você escreveu está guardado.'}</Vazio>
}

const Limpar = () => (
  <Confirmar pergunta="Apagar a conversa inteira? Os agentes ficam." sim="Apagar" onSim={limpar}>
    {perguntar => <B tom="texto" icone="lixo" aria-label="Limpar conversa" onClick={perguntar}>Limpar</B>}
  </Confirmar>
)

export default function Painel({ j }) {
  const e = useLoja()
  const [s, mudar] = useAberto(j)
  const { painel } = useAgentes()
  const est = e.agentes
  const novas = useNovas(e.conversa, s, mudar)
  useLidos(!!est && s.aba === 'conversa', e.naoLidos)
  // um aviso do aparelho tocado com a janela já aberta leva à aba que ele pede
  useEffect(() => { if (painel && painel !== s.porta) mudar({ porta: painel, aba: painel.aba }) }, [painel])
  if (!est) return <div className="z-conv"><SemLeitura erro={e.conversaErro} /></div>
  const ligados = est.agentes.filter(a => a.ativo).length
  const verAgente = id => mudar({ aba: 'agentes', aberto: id })
  return (
    <div className="z-conv">
      <div className="z-conv-t">
        <Seg rotulo="Conversa ou agentes" valor={s.aba} onChange={aba => mudar({ aba })} opcoes={[
          { id: 'conversa', nome: 'Conversa', nota: e.naoLidos ? contagem(e.naoLidos) : null },
          { id: 'agentes', nome: 'Agentes', nota: ligados || null },
        ]} />
        {s.aba === 'conversa' && est.conversa.length > 0 && <Limpar />}
      </div>
      {e.conversaErro && <div className="z-conv-erro" role="status"><p>Não consegui atualizar: isto é o que já estava aqui.</p><TentarDeNovo /></div>}
      {s.aba === 'conversa'
        ? <Conversa est={est} novas={novas} verAgente={verAgente} irParaAgentes={() => mudar({ aba: 'agentes' })} />
        : <Agentes est={est} aberto={s.aberto} abrir={aberto => mudar({ aberto })} />}
    </div>
  )
}
