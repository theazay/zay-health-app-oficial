// QUEM É: o nome, o e-mail da conta e os números que as contas do app usam. Corrigir abre a janela `perfil`.
import React, { useState } from 'react'
import { lerRascunho, useRascunho } from '../../../nucleo/rascunho.js'
import { CampoData } from '../../campo-data.jsx'
import { B, Campo, Fichas, Texto, num } from '../../controles.jsx'
import { acoes, useLoja } from '../../loja.js'
import { Fatos } from '../../pecas.jsx'
import { fecharEsta, useGravar } from '../../acao.js'
import { altura, numeros } from './leituras.js'

const TABELAS = [{ id: 'F', nome: 'Feminina' }, { id: 'M', nome: 'Masculina' }]
const [BAIXA, ALTA] = [100, 250]

export function Quem() {
  const e = useLoja()
  return (
    <div className="b-folha">
      <header>
        <div><h3>{e.pessoa.nome || e.perfil.nome}</h3><p className="z-p">{e.pessoa.email}</p></div>
        <B icone="lapis" onClick={() => acoes.abrir('perfil')}>Editar</B>
      </header>
      <Fatos fatos={numeros(e)} />
      <div className="z-acoes"><B depois="dir" onClick={() => acoes.ir('idade')}>Ver a conta da idade biológica</B></div>
    </div>
  )
}

/** O que impede de salvar: { campo, texto }, ou null. */
export function faltaNoPerfil(f) {
  if (!f.nome.trim()) return { campo: 'nome', texto: 'Preencha o seu nome.' }
  if (!f.nascimento) return { campo: 'nascimento', texto: 'Preencha a data de nascimento.' }
  if (!f.sexo) return { campo: 'sexo', texto: 'Escolha a tabela de referência.' }
  const cm = num(f.alturaCm)
  if (cm !== null && (cm < BAIXA || cm > ALTA)) return { campo: 'altura', texto: `A altura vai de ${BAIXA} a ${ALTA} cm.` }
  return null
}
export const paraEnviar = f => ({ nome: f.nome.trim(), nascimento: f.nascimento, sexo: f.sexo, alturaCm: num(f.alturaCm) })

function doPerfil(e) {
  const a = altura(e)
  return { nome: e.pessoa.nome || e.perfil.nome || '', nascimento: e.perfil.nascimento || '', sexo: e.perfil.sexo || '', alturaCm: a ? String(Math.round(a.cm)) : '' }
}
export function FormPerfil({ n }) {
  const e = useLoja()
  const [f, setF, largar] = useRascunho('perfil', () => doPerfil(e))
  const { indo, erro, setErro, gravar } = useGravar()
  const [faltou, setFaltou] = useState(false)               // gravou, mas sem o que se mudou enquanto gravava
  const errado = campo => (erro && erro.campo === campo ? erro.texto : null)
  const mudar = m => { setF({ ...f, ...m }); setErro('') }
  const solto = errado('nascimento') || errado('sexo') || (erro && !erro.campo ? erro : null)
  const salvar = async ev => {
    ev.preventDefault()
    const falta = faltaNoPerfil(f)
    if (falta) { setErro(falta); return }
    setFaltou(false)
    if (await gravar(() => acoes.perfil(paraEnviar(f))) === null) return
    if (JSON.stringify(paraEnviar(lerRascunho('perfil') || f)) !== JSON.stringify(paraEnviar(f))) { setFaltou(true); return }     // mudou mais enquanto gravava: fica aberto, para salvar de novo
    largar()
    fecharEsta(n)
  }
  return (
    <form className="z-form" onSubmit={salvar} noValidate>
      <Campo rotulo="Nome" erro={errado('nome')}>
        {(id, aria) => (
          <Texto id={id} {...aria} valor={f.nome} onChange={nome => mudar({ nome })}
            maxLength={60} autoComplete="given-name" autoCapitalize="words" enterKeyHint="done" />
        )}
      </Campo>
      <CampoData rotulo="Nascimento" valor={f.nascimento} max={e.real} autoComplete="bday"
        aoMudar={nascimento => mudar({ nascimento })} dica="Usado nas zonas de treino e na idade biológica." />
      <div className="z-campo">
        <span className="pf-rot">Tabela de referência</span>
        <Fichas rotulo="Tabela de referência" opcoes={TABELAS} valor={f.sexo} onChange={sexo => mudar({ sexo })} />
        <small>Os estudos publicam valores típicos separados. É só isso que a escolha muda.</small>
      </div>
      <Campo rotulo="Altura (opcional)" erro={errado('altura')}>
        {(id, aria) => (
          <Texto id={id} {...aria} valor={f.alturaCm} onChange={v => mudar({ alturaCm: v.replace(/\D/g, '') })}
            inputMode="numeric" un="cm" maxLength={3} enterKeyHint="done" />
        )}
      </Campo>
      {solto && <p className="z-erro" role="alert">{solto}</p>}
      {faltou && <p className="z-p" role="status">O perfil foi gravado. Salve de novo para incluir o que você mudou depois.</p>}
      <footer>
        <B tom="texto" disabled={indo} onClick={() => { largar(); acoes.fechar() }}>Cancelar</B>
        <B tom="cheio" tipo="submit" disabled={indo}>{indo ? 'Salvando…' : 'Salvar'}</B>
      </footer>
    </form>
  )
}
