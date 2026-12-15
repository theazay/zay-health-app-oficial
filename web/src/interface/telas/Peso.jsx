// PESO: o que veio do app Saúde e o que a pessoa registrou, na mesma lista. O registro à mão vale por cima do app
// Saúde naquele dia (motor/diario.js, juntarPesos) e alimenta a meta de água e a idade biológica.
import React, { useRef, useState } from 'react'
import { numero, pesoAte, somarDias, comSinal } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { diaComAno } from '../dados.js'
import { CampoData } from '../campo-data.jsx'
import { Faisca, Painel } from '../pecas.jsx'
import { hojeLocal } from './Alimentacao.jsx'

const kgTxt = kg => `${numero(kg, 1)} kg`
const POUCOS = 5

export function PainelPeso({ i }) {
  const { app } = useCentral()
  const { dados, gravarDiario } = app
  const hoje = hojeLocal()
  const [f, setF] = useState({ kg: '', dia: hoje })
  const [todos, setTodos] = useState(false)
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState(false)
  const campo = useRef(null)
  const atual = pesoAte(dados, hoje)
  const antes = atual && pesoAte(dados, somarDias(atual.dia, -25))          // "há um mês", com folga
  const validos = dados.pesos.filter(p => p.kg !== null)
  const lista = [...dados.pesos].reverse()
  const gravar = async (acao, corpo) => {
    setErro(''); setIndo(true)
    try { await gravarDiario(acao, corpo); return true } catch (e) { setErro(String(e.message || e)); return false } finally { setIndo(false) }
  }
  const registrar = async e => {
    e.preventDefault()
    const kg = Number(f.kg.replace(',', '.'))
    if (!f.dia) return setErro('Preencha o dia da pesagem.')
    if (!(kg >= 30 && kg <= 300)) return setErro('O peso precisa ficar entre 30 e 300 kg.')
    if (await gravar('peso', { dia: f.dia, kg })) setF({ kg: '', dia: hoje })
    return undefined
  }
  const existe = dados.pesos.find(p => p.dia === f.dia && p.kg !== null)
  return (
    <Painel i={i} titulo="Peso" className="ps-painel" sub="entra na meta de água e na idade biológica">
      <div className="ps-grade">
        <div>
          <div className="ali-cab">
            <span className="ali-grande num">{atual ? kgTxt(atual.kg) : 'sem peso'}</span>
            {atual && <span className="fraco num">{diaComAno(atual.dia)}</span>}
          </div>
          {atual && antes && <p className="fraco"><b className="num">{comSinal(atual.kg - antes.kg, 1)} kg</b> desde {diaComAno(antes.dia)}</p>}
          {validos.length > 2 && <div className="ps-faisca" aria-hidden="true"><Faisca valores={validos.slice(-20).map(p => p.kg)} largura={260} altura={52} /></div>}
          <form className="ps-form" onSubmit={registrar}>
            <label className="ali-campo">Peso (kg)
              <input ref={campo} inputMode="decimal" placeholder="82,5" value={f.kg} onChange={e => setF({ ...f, kg: e.target.value.replace(/[^\d,.]/g, '').slice(0, 6) })} />
            </label>
            <CampoData rotulo="Dia" className="ali-campo" max={hoje} valor={f.dia} aoMudar={dia => setF({ ...f, dia })} />
            <button type="submit" className="al-bt bem on" disabled={indo || !f.kg}>{existe ? 'Corrigir' : 'Registrar'}</button>
          </form>
          {existe && f.kg && <p className="fraco ali-nota">Esse dia já tem {kgTxt(existe.kg)}. O novo valor fica no lugar.</p>}
          {erro && <p className="ali-erro" role="alert">{erro}</p>}
        </div>
        <div>
          {!lista.length && <p className="fraco">Nenhuma pesagem ainda. Registre a primeira ao lado.</p>}
          <ul className="ps-lista">
            {(todos ? lista : lista.slice(0, POUCOS)).map(p => (
              <li key={p.dia} className={p.kg === null ? 'ignorado' : ''}>
                <span className="num">{diaComAno(p.dia)}</span>
                <b className="num">{kgTxt(p.kg ?? p.saude)}</b>
                <small>{p.kg === null ? 'ignorado' : p.de === 'saude' ? 'app Saúde' : p.saude !== null ? `você, no lugar de ${kgTxt(p.saude)}` : 'você'}</small>
                <span className="ps-acoes">
                  {p.kg !== null && <button type="button" className="st-link" disabled={indo} aria-label={`Corrigir o peso de ${diaComAno(p.dia)}`}
                    onClick={() => { setF({ dia: p.dia, kg: numero(p.kg, 1) }); campo.current.focus() }}>corrigir</button>}
                  {p.de === 'saude'
                    ? <button type="button" className="st-link" disabled={indo} aria-label={`Ignorar o peso de ${diaComAno(p.dia)}`} onClick={() => gravar('peso', { dia: p.dia, kg: null })}>ignorar</button>
                    : <button type="button" className="st-link" disabled={indo} aria-label={`${p.saude !== null ? 'Voltar ao app Saúde' : 'Apagar'}: ${diaComAno(p.dia)}`} onClick={() => gravar('apagar-peso', { dia: p.dia })}>{p.saude !== null ? 'desfazer' : 'apagar'}</button>}
                </span>
              </li>
            ))}
          </ul>
          {lista.length > POUCOS && <button type="button" className="st-link" onClick={() => setTodos(!todos)}>{todos ? 'só os últimos' : `ver os ${lista.length}`}</button>}
          <p className="fraco ali-nota">O iPhone manda sozinho o peso que entrar no app Saúde ontem ou hoje. Os mais antigos vêm pelo arquivo do app Saúde, em Sistema.</p>
        </div>
      </div>
    </Painel>
  )
}
