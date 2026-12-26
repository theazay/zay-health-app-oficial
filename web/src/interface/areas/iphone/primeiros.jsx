// PRIMEIROS PASSOS: a conta existe e ainda não chegou medida nenhuma. A primeira pergunta do app já está aqui, com a única
// resposta honesta, e embaixo o que falta fazer: ligar o iPhone e trazer o histórico. O primeiro envio troca esta tela pela
// interface sozinho (main.jsx). Fica antes da interface, então traz as próprias janelas e o próprio recado.
import React, { useEffect, useState } from 'react'
import { lerPonte } from '../../../nucleo/ponte.js'
import { sair } from '../../../nucleo/sessao.js'
import { B, cx } from '../../controles.jsx'
import { FundoDeFora } from '../../fora.jsx'
import { Janelas, Recado } from '../../janelas.jsx'
import { useLoja } from '../../loja.js'
import Marca from '../../marca.jsx'
import Nome from '../../nome.jsx'
import { propsDeArrasto } from '../../moldura/Moldura.jsx'
import { Tela, useMedidas } from '../../tela.js'
import { comoFrase, useAcao } from '../../acao.js'
import { Aparelhos } from './aparelhos.jsx'
import { Historico } from './historico.jsx'
import { Erro } from './pecas.jsx'
import { vinculoAtual } from './vinculo.js'
import './estilo.css'

const SEM_SERVIDOR = 'O servidor não respondeu agora. Confira se a Tailscale está ligada neste aparelho. Esta tela tenta de novo sozinha.'
/** O que dizer enquanto não há medida: { tom, r, por }. `ligado`: já existe um iPhone vinculado, só falta ele enviar. */
export function situacao({ nome, recepcao, ligado }) {
  if (recepcao && recepcao.foraDoAr) return { tom: 'ruim', r: 'Sem conexão', por: SEM_SERVIDOR }
  if (recepcao && recepcao.naFila > 0) return { tom: 'normal', r: 'Quase lá', por: 'Chegou um envio e ele está sendo lido. Esta tela se abre sozinha.' }
  const falta = ligado ? 'falta o iPhone mandar as primeiras medidas' : 'falta ligar o seu iPhone'
  return { tom: 'sem', r: 'Ainda não sei', por: `${comoFrase(nome ? `${nome}, ${falta}` : falta)} Assim que o primeiro envio chegar, esta tela vira o seu painel.` }
}

export default function PrimeirosPassos() {
  const e = useLoja()
  const t = useMedidas()
  const [s, rodar] = useAcao()
  const [ligado, setLigado] = useState(false)
  const x = situacao({ nome: e.pessoa.nome, recepcao: e.recepcao, ligado })
  // O primeiro envio chegou com a chave ainda à mostra (faltavam automações): a interface abre no assunto iPhone, que a mostra de novo.
  useEffect(() => () => { if (vinculoAtual() && lerPonte().dias.length) window.location.hash = '#/iphone' }, [])
  return (
    <FundoDeFora className={cx(t.mini && 'mini', !t.estreita && 'pp-pc')}>
      <Tela.Provider value={t}>
        <div className="primeiros" data-tela="primeiros" style={{ '--z': t.z, zoom: t.z === 1 ? undefined : t.z }}>
          <header {...propsDeArrasto}>
            <div className="mk"><Marca tamanho={30} /><Nome /></div>
            <B icone="sair" disabled={s.indo} onClick={() => rodar(sair)}>Sair</B>
          </header>
          <Erro>{s.erro}</Erro>
          <div className={cx('pp-faixa', `st-${x.tom}`)}>
            <h1><small>Como estou hoje?</small><strong>{x.r}</strong></h1>
            <p>{x.por}</p>
          </div>
          <div className="z-sis z-sis-iphone">
            <div className="ip-grade">
              <Aparelhos titulo="Ligar o iPhone" sozinho aoLer={lista => setLigado(lista.length > 0)} />
              <Historico />
            </div>
          </div>
          <Janelas />
          <Recado />
        </div>
      </Tela.Provider>
    </FundoDeFora>
  )
}
