// SEGURANÇA: onde a conta está aberta agora e o que aconteceu com ela.
import React from 'react'
import { B, Bloco, Confirmar, Linha } from '../../controles.jsx'
import { ondeEsta } from '../../leituras/texto.js'
import { ListaCurta } from '../../pecas.jsx'
import { Esperando } from './comum.jsx'
import { useAgir, useConta } from './lidos.js'
import { oQueAconteceu, quandoFoi, sessoesEmOrdem } from './textos.js'

const ENCERRAR = '/api/sessoes/encerrar'

function Sessao({ x, indo, encerrar }) {
  const { nome, por } = ondeEsta(x.onde)
  const nota = [por, x.esta ? '' : `último uso ${quandoFoi(x.usada_em)}`].filter(Boolean).join(', ')
  return (
    <Linha nome={nome} nota={nota}>
      {x.esta ? <em>esta aqui</em> : (
        <Confirmar pergunta="Quem estiver ali sai na hora. Encerrar?" sim="Encerrar" onSim={() => encerrar(x.id)}>
          {perguntar => <B disabled={indo} aria-label={`Encerrar a sessão: ${nome}, ${nota}`} onClick={perguntar}>Encerrar</B>}
        </Confirmar>
      )}
    </Linha>
  )
}

export default function Seguranca() {
  const { lido: c, erro, reler } = useConta()
  const [indo, agir] = useAgir(reler)
  if (!c) return <Esperando oque="a sua conta" erro={erro} reler={reler} />
  const encerrar = id => agir(ENCERRAR, { id }, { feito: 'Sessão encerrada.' })
  const asOutras = () => agir(ENCERRAR, { todas: true }, { feito: 'As outras sessões foram encerradas.' })
  return (
    <>
      <Bloco titulo="Onde você está conectado" texto="Uma sessão parada por 30&nbsp;dias cai sozinha.">
        <ListaCurta itens={sessoesEmOrdem(c.sessoes)} todas="Ver todas" desenhar={x => <Sessao key={x.id} x={x} indo={indo} encerrar={encerrar} />} />
        {c.sessoes.length > 1 && (
          <Confirmar pergunta="Todo lugar menos este sai da conta. Encerrar?" sim="Encerrar as outras" onSim={asOutras}>
            {perguntar => <B disabled={indo} onClick={perguntar}>Encerrar todas as outras</B>}
          </Confirmar>
        )}
      </Bloco>
      <Bloco titulo="O que aconteceu na conta" texto="Não reconhece algo? Encerre as outras sessões.">
        <ListaCurta itens={c.acessos} n={8} todas="Ver todos" desenhar={(a, k) => <Linha key={k} nome={oQueAconteceu(a)} nota={quandoFoi(a.quando)} />} />
      </Bloco>
    </>
  )
}
