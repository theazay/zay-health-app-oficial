// AJUSTES > IA. Tudo aqui se configura com a IA desligada. Cada fileira é um assunto, nesta ordem, porque os textos dizem
// "abaixo" e "acima": a chave geral e o que ela manda para fora; quem responde; os agentes e os limites deles.
import React from 'react'
import { lerIA, useEstadoIA } from '../../../nucleo/ia-loja.js'
import { B, Bloco, Chave } from '../../controles.jsx'
import { useLoja } from '../../loja.js'
import { Limites, SemAgentes, Sozinhos } from './agentes.jsx'
import { DaEmpresa, Empresas, Erro } from './empresa.jsx'
import { useGravar } from './gravar.js'
import { TEXTOS, leituraFalhou, oQueFalta, podeUsar } from './leituras.js'

function Usar({ ia, g }) {
  const falta = oQueFalta(ia)
  return (
    <Bloco titulo="IA" texto={TEXTOS.subtitulo}>
      <Chave rotulo="Usar IA" ligado={ia.ligada} disabled={!!g.indo || !podeUsar(ia)}
        onChange={v => g.ia('ligar', 'ligar', { ligada: v }, v ? 'IA ligada.' : 'IA desligada.')} />
      <Erro texto={g.erroDe('ligar')} />
      {falta && <p className="ia-p">{falta}</p>}
    </Bloco>
  )
}
const OQueVai = () => (
  <Bloco titulo="O que sai daqui">
    <p className="ia-p">{TEXTOS.vai}</p>
    <p className="ia-p">{TEXTOS.nunca}</p>
  </Bloco>
)

export default function AbaIA() {
  const e = useLoja()
  const ia = useEstadoIA()
  const g = useGravar()
  if (!ia) return <Bloco titulo="IA" texto={TEXTOS.subtitulo}><p className="ia-p" role="status">Lendo…</p></Bloco>
  if (ia.erro) return <Bloco titulo="IA" texto={TEXTOS.subtitulo}><Erro texto={leituraFalhou(ia.erro)} /><B onClick={() => lerIA()}>Tentar de novo</B></Bloco>
  return (
    <>
      <Usar ia={ia} g={g} />
      <OQueVai />
      <Empresas ia={ia} g={g} />
      <DaEmpresa ia={ia} g={g} />
      {e.agentes ? <><Sozinhos ia={ia} agentes={e.agentes} g={g} /><Limites agentes={e.agentes} g={g} /></> : <SemAgentes erro={e.conversaErro} />}
    </>
  )
}
