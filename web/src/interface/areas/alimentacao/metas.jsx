// METAS DE ÁGUA E COMIDA: a água pelo peso (ml por kg, mais o extra do exercício) ou um valor fixo, e a meta de calorias.
import React, { useState } from 'react'
import { lerRascunho, useRascunho } from '../../../nucleo/rascunho.js'
import { B, Campo, Seg, Texto, num } from '../../controles.jsx'
import { litros, numero } from '../../leituras/base.js'
import { acoes, estado, useLoja } from '../../loja.js'
import { fecharEsta, useGravar } from '../../acao.js'
import { agua, diaPassado, origemDaMeta } from './leituras.js'

const MODOS = [{ id: 'peso', nome: 'Pelo meu peso' }, { id: 'fixa', nome: 'Valor fixo' }]
/** Os mesmos limites do servidor (motor/diario.py). */
const LIMITES = { aguaMlKg: [20, 60], extraTreinoMl: [0, 1500], aguaFixaMl: [500, 8000], pesoKg: [30, 300], kcalMeta: [800, 6000] }
const PADRAO = { aguaModo: 'peso', aguaMlKg: 35, extraTreinoMl: 500, aguaFixaMl: 3000, pesoKg: null, kcalMeta: null }
const OPCIONAIS = new Set(['pesoKg', 'kcalMeta'])

const texto = v => (v === null || v === undefined ? '' : String(v).replace('.', ','))
export function doDiario(metas) {
  const m = { ...PADRAO, ...metas }
  return Object.fromEntries(Object.keys(PADRAO).map(k => [k, k === 'aguaModo' ? m[k] : texto(m[k])]))
}
/** O que falta ou não vale em cada campo que está à vista: { campo: frase }. */
export function errosDasMetas(f) {
  const campos = [...(f.aguaModo === 'fixa' ? ['aguaFixaMl'] : ['aguaMlKg', 'extraTreinoMl', 'pesoKg']), 'kcalMeta']
  const erros = {}
  for (const k of campos) {
    const v = num(f[k])
    const [lo, hi] = LIMITES[k]
    if (v === null && !String(f[k]).trim() && OPCIONAIS.has(k)) continue
    if (v === null || v < lo || v > hi) erros[k] = `Use de ${numero(lo)} a ${numero(hi)}.`
  }
  return erros
}
/** Só o que está à vista muda; o que ficou escondido continua como estava. O servidor guarda inteiro tudo menos o peso: a prévia já mostra assim. */
export function paraGravar(f) {
  const erros = errosDasMetas({ ...f, aguaModo: 'peso' })
  const fixa = errosDasMetas({ ...f, aguaModo: 'fixa' })
  const m = { aguaModo: f.aguaModo }
  for (const k of Object.keys(LIMITES)) {
    if (erros[k] || fixa[k]) continue
    const v = num(f[k])
    m[k] = v === null || k === 'pesoKg' ? v : Math.round(v)
  }
  return m
}

function CampoNumero({ rotulo, dica, un, valor, onChange, erro, ...p }) {
  return (
    <Campo rotulo={rotulo} dica={dica} erro={erro}>
      {(id, aria) => <Texto id={id} {...aria} valor={valor} onChange={onChange} numerico un={un} maxLength={6} {...p} />}
    </Campo>
  )
}

const comoEstao = () => JSON.stringify(estado().diario.metas)
export function FormMetas({ n }) {
  const e = useLoja()
  const [f, setF, largar] = useRascunho('ali-metas', () => doDiario(e.diario.metas))
  const { indo, erro, gravar } = useGravar()
  const [faltou, setFaltou] = useState(null)                // gravou assim, sem o que se mudou enquanto gravava
  const erros = errosDasMetas(f)
  const certo = Object.keys(erros).length === 0
  const mudar = campo => v => setF({ ...f, [campo]: v })
  const campo = (id, resto) => <CampoNumero valor={f[id]} onChange={mudar(id)} erro={erros[id]} {...resto} />
  // a conta do dia com o que está escrito, antes de gravar
  const previa = certo ? agua({ ...e, diario: { ...e.diario, metas: { ...e.diario.metas, ...paraGravar(f) } } }) : null
  const salvar = async ev => {
    ev.preventDefault()
    if (!certo) return
    setFaltou(null)
    if (await gravar(() => acoes.metasDiario(paraGravar(f))) === null) return
    if (JSON.stringify(paraGravar(lerRascunho('ali-metas') || f)) !== JSON.stringify(paraGravar(f))) { setFaltou(comoEstao()); return }     // mudou mais enquanto gravava: fica aberto, para salvar de novo
    largar()
    fecharEsta(n)
  }
  return (
    <form className="z-form" onSubmit={salvar} noValidate>
      <div className="z-campo">
        <span className="ali-rot">Meta de água</span>
        <Seg rotulo="Meta de água" opcoes={MODOS} valor={f.aguaModo} onChange={mudar('aguaModo')} />
      </div>
      {f.aguaModo === 'fixa' ? campo('aguaFixaMl', { rotulo: 'Quanto por dia', un: 'ml' }) : (
        <div className="z-dupla">
          {campo('aguaMlKg', { rotulo: 'Por quilo de peso', un: 'ml', dica: '35 ml por kg é o ponto de partida.' })}
          {campo('extraTreinoMl', { rotulo: 'Extra a cada 30 min de exercício', un: 'ml', dica: '0 desliga o extra.' })}
        </div>
      )}
      {f.aguaModo === 'peso' && Number.isFinite(e.diario.metas.pesoKg)
        && campo('pesoKg', { rotulo: 'Peso fixo', un: 'kg', dica: 'Apague para usar o peso registrado.' })}
      {previa && (
        <p className="z-p ali-previa" aria-live="polite">
          {diaPassado(e) ? 'Neste dia' : 'Hoje'} a meta fica em <b className="n">{litros(previa.meta.metaMl)}</b>.
          {f.aguaModo === 'peso' && ` ${origemDaMeta(previa.meta)}`}
        </p>
      )}
      {campo('kcalMeta', { rotulo: 'Meta de calorias (opcional)', un: 'kcal', dica: 'Em branco, o app só soma, sem comparar.' })}
      <p className="z-p z-fraco">Referência geral para adultos, não prescrição: quem tem orientação médica (rins, coração) segue a dela.</p>
      {erro && <p className="z-erro" role="alert">{erro}</p>}
      {faltou && faltou === comoEstao() && <p className="z-p" role="status">As metas foram gravadas. Salve de novo para incluir o que você mudou depois.</p>}
      <footer>
        <B tom="texto" disabled={indo} onClick={() => { largar(); acoes.fechar() }}>Cancelar</B>
        <B tom="cheio" tipo="submit" disabled={indo || !certo}>{indo ? 'Salvando…' : 'Salvar metas'}</B>
      </footer>
    </form>
  )
}
