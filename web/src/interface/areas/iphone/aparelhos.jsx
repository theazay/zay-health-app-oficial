// OS IPHONES QUE MANDAM AS MEDIDAS: a lista, desvincular, e ligar mais um. Ligar cria uma chave que só envia; ela abre numa
// janela que não fecha por engano (chave.jsx). No próprio iPhone cada automação se cria com um toque; no PC, são três passos.
import React, { useEffect, useState } from 'react'
import { conferir, pegar, postar } from '../../../nucleo/ponte.js'
import { B, Bloco, Confirmar, Linha } from '../../controles.jsx'
import { acoes, useLoja } from '../../loja.js'
import { mensagemDe, useAcao } from '../../acao.js'
import { noIphone } from './aparelho.js'
import { notaDoAparelho } from './leituras.js'
import { ListaCurta } from '../../pecas.jsx'
import { Erro, Levar, PassoDe } from './pecas.jsx'
import { criarVinculo, useVinculo } from './vinculo.js'

/** Os aparelhos da conta, relidos quando chega envio novo: o "último envio" da lista acompanha. */
function useAparelhos(aoLer) {
  const { recepcao } = useLoja()
  const ultimo = recepcao && recepcao.ultimoEnvio
  const [lista, setLista] = useState(null)
  const [s, rodar] = useAcao()
  const ler = async () => {
    // sem rede aqui, "O que chegou", ao lado, não pode dizer que o servidor está no ar até a próxima conferida
    const { aparelhos = [] } = await pegar('/api/conta').catch(err => { if (err instanceof TypeError) conferir(); throw err })
    setLista(aparelhos)
    if (aoLer) aoLer(aparelhos)
  }
  const reler = () => rodar(ler, { junto: true })
  useEffect(() => { reler() }, [ultimo])
  return { lista, s, rodar, ler, reler }
}

/** Os três passos para quem está no computador. */
function PassosNoPC({ indo, criar }) {
  return (
    <ol className="z-passos">
      <PassoDe titulo="Instale os dois apps no iPhone">
        Tailscale, entrando na rede que convidou você, e Health Auto Export, que lê o app Saúde.
      </PassoDe>
      <PassoDe titulo="Abra este endereço no Safari do iPhone"><Levar texto={window.location.origin} nome="o endereço" /></PassoDe>
      <PassoDe titulo="Entre com a mesma conta e vincule por lá">
        Cada automação se cria com um toque. Se preferir, copie os três campos daqui para o Health Auto Export.
        <B disabled={indo} onClick={criar}>{indo ? 'Gerando…' : 'Configurar à mão'}</B>
      </PassoDe>
    </ol>
  )
}
/** Para quem já está no iPhone que vai enviar. */
function NesteIphone({ indo, criar }) {
  return (
    <div className="ip-aqui">
      <p className="z-p">
        O Zay Health vai gerar uma chave que só serve para este iPhone enviar dados. Ela não consegue ler nada. O app Health Auto Export precisa estar
        instalado aqui.
      </p>
      <B tom="cheio" icone="celular" disabled={indo} onClick={criar}>{indo ? 'Gerando…' : 'Vincular agora'}</B>
    </div>
  )
}

function Aparelho({ a, real, comEnvio, parado, desvincular }) {
  return (
    <Linha nome={a.nome} nota={notaDoAparelho(a, real, comEnvio)}>
      <Confirmar pergunta="Parar de receber deste aparelho?" sim="Desvincular" onSim={desvincular}>
        {perguntar => <B disabled={parado} aria-label={`Desvincular ${a.nome}`} onClick={perguntar}>Desvincular</B>}
      </Confirmar>
    </Linha>
  )
}

/** `sozinho`: sem "O que chegou" ao lado. Com ele, e um aparelho só, o último envio já está lá e não se repete aqui. */
export function Aparelhos({ titulo = 'Aparelhos', sozinho = false, aoLer }) {
  const e = useLoja()
  const v = useVinculo()
  const { lista, s, rodar, ler, reler } = useAparelhos(aoLer)
  const [escolha, setEscolha] = useState(null)               // null: a pessoa ainda não abriu nem fechou os passos
  const nenhum = !!lista && !lista.length
  const aberto = !!lista && !v && (escolha ?? nenhum)
  const criar = () => rodar(async () => {
    await criarVinculo()
    setEscolha(null)
    acoes.abrir('vinculo', { presa: true, empilha: true })
    await ler().catch(() => {})                              // a chave já existe: se a lista não vier agora, não é erro dela
  })
  const desvincular = async a => {
    try {
      await postar('/api/aparelhos/revogar', { id: a.id })
      acoes.avisar('Aparelho desvinculado. A chave dele não vale mais.')
      reler()
    } catch (err) { acoes.avisar(mensagemDe(err), { erro: true }) }
  }
  const Ligar = noIphone() ? NesteIphone : PassosNoPC
  return (
    <Bloco titulo={titulo} texto={nenhum ? 'Nenhum iPhone ligado ainda.' : 'Quem manda as medidas para cá. Cada um tem a sua chave, e ela só envia.'}>
      {!lista && !s.erro && <p className="z-p z-fraco">Lendo os aparelhos…</p>}
      {lista && lista.length > 0 && (
        <ListaCurta itens={lista} n={5} desenhar={a => (
          <Aparelho key={a.id} a={a} real={e.real} comEnvio={sozinho || lista.length > 1} parado={s.indo} desvincular={() => desvincular(a)} />
        )} />
      )}
      <Erro>{s.erro}</Erro>
      {!lista && s.erro && <B onClick={() => { reler(); conferir() }}>Tentar de novo</B>}
      {v && (
        <div className="ip-aqui">
          <p className="z-p">A chave que você acabou de criar ainda está aqui. Ela some quando você sair desta tela.</p>
          <B icone="escudo" onClick={() => acoes.abrir('vinculo', { presa: true })}>Ver a chave</B>
        </div>
      )}
      {lista && !v && !nenhum && (
        <B icone={aberto ? 'fechar' : 'mais'} aria-expanded={aberto} onClick={() => setEscolha(!aberto)}>
          {aberto ? 'Fechar os passos' : 'Ligar um iPhone'}
        </B>
      )}
      {aberto && <Ligar indo={s.indo} criar={criar} />}
    </Bloco>
  )
}
