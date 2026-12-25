// O PESO: registrar (com data), corrigir, ignorar o que veio do iPhone e voltar atrás. O que a pessoa registra vale por
// cima do app Saúde naquele dia. A mesma folha serve à seção de "Sobre mim" e à janela `peso`.
import React, { useRef, useState } from 'react'
import { lerRascunho, useRascunho } from '../../../nucleo/rascunho.js'
import { CampoData } from '../../campo-data.jsx'
import { B, Campo, Texto, num } from '../../controles.jsx'
import { dataCurta } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { GraficoPeso } from './grafico-peso.jsx'
import { useGravar } from '../../acao.js'
import { kgTxt, origemDoPeso, pesos } from './leituras.js'

const [MENOR, MAIOR] = [30, 300]
const PRIMEIROS = 5
/** `dia: null` é "hoje, qualquer que seja": só vira data quando a pessoa escolhe uma ('' é a que ela ainda está digitando). */
const EM_BRANCO = Object.freeze({ kg: '', dia: null })
export const diaDaPesagem = (f, hoje) => f.dia ?? hoje
/** O valor guardado, para corrigir: com as duas casas que o registro aceita, porque o que estiver no campo é o que se grava. */
export const kgNoCampo = kg => String(Math.round(kg * 100) / 100).replace('.', ',')

/** O que impede de registrar: { campo, texto }, ou null. */
export function faltaNoPeso(f) {
  const kg = num(f.kg)
  if (kg === null || kg < MENOR || kg > MAIOR) return { campo: 'kg', texto: `O peso precisa ficar entre ${MENOR} e ${MAIOR} kg.` }
  if (!f.dia) return { campo: 'dia', texto: 'Preencha o dia da pesagem.' }
  return null
}

function Atual({ p, hoje }) {
  if (!p.atual) return <p className="z-p">Sem peso ainda. Ele entra na meta de água e na idade biológica.</p>
  return (
    <div className="pf-atual">
      <p><b className="n">{kgTxt(p.atual.kg)}</b><span>{dataCurta(p.atual.dia, hoje)}</span></p>
      {p.frase && <p className="z-p">{p.frase}</p>}
    </div>
  )
}

function Registro({ p, hoje, travado, corrigir, rodar }) {
  const data = dataCurta(p.dia, hoje)
  // sem o valor do app Saúde, o dia ignorado não tem número nenhum a mostrar
  const kg = p.kg ?? p.saude
  const doIphone = p.de === 'saude'
  const apagar = () => rodar(() => acoes.apagarPeso(p.dia))
  return (
    <li>
      <span><b className="n">{data}</b><small>{origemDoPeso(p)}</small></span>
      <b className={p.kg === null ? 'n riscado' : 'n'}>{kg === null ? '' : kgTxt(kg)}</b>
      <span className="pf-faz">
        {p.kg !== null && <B tom="texto" disabled={travado} aria-label={`Corrigir o peso de ${data}`} icone="lapis" onClick={() => corrigir(p)} />}
        {doIphone && <B tom="texto" data-some disabled={travado} aria-label={`Ignorar o peso de ${data}`} onClick={() => rodar(() => acoes.peso(p.dia, null))}>Ignorar</B>}
        {!doIphone && p.saude !== null && <B tom="texto" data-some disabled={travado} aria-label={`Voltar ao peso do app Saúde em ${data}`} onClick={apagar}>Voltar</B>}
        {!doIphone && p.saude === null && <B tom="texto" disabled={travado} aria-label={`Apagar o peso de ${data}`} icone="lixo" onClick={apagar} />}
      </span>
    </li>
  )
}

function Folha({ p }) {
  const e = useLoja()
  const [f, setF, largar] = useRascunho('peso', EM_BRANCO)
  const [todos, setTodos] = useState(false)
  const { indo, erro, setErro, gravar } = useGravar()
  const kg = useRef(null)
  const dia = diaDaPesagem(f, e.real)
  const existe = (e.dados.pesos || []).find(x => x.dia === dia && x.kg !== null)
  const errado = campo => (erro && erro.campo === campo ? erro.texto : null)
  const mudar = m => { setF({ ...f, ...m }); setErro('') }
  const registrar = async ev => {
    ev.preventDefault()
    const falta = faltaNoPeso({ ...f, dia })
    if (falta) { setErro(falta); return }
    if (await gravar(() => acoes.peso(dia, Math.round(num(f.kg) * 100) / 100)) === null) return
    // digitou outro enquanto este gravava: fica. Sem nada escrito lá, a janela Peso já gravou o dela, e este sai do campo
    if (![f, EM_BRANCO, undefined].includes(lerRascunho('peso'))) return
    setF(EM_BRANCO)
    largar()                                             // se a janela já fechou, quem limpa é só isto
  }
  const corrigir = x => {
    mudar({ kg: kgNoCampo(x.kg), dia: x.dia })
    const campo = kg.current.querySelector('input')
    campo.focus()
    campo.scrollIntoView({ block: 'center' })
  }
  return (
    <>
      <form className="z-form" onSubmit={registrar} noValidate>
        <div className="pf-campos" ref={kg}>
          <Campo rotulo="Peso" erro={errado('kg')}>
            {(id, aria) => (
              <Texto id={id} {...aria} valor={f.kg} onChange={v => mudar({ kg: v })}
                numerico un="kg" maxLength={6} enterKeyHint="done" placeholder="70,5" />
            )}
          </Campo>
          <CampoData rotulo="Dia" valor={dia} max={e.real} aoMudar={d => mudar({ dia: d })} />
        </div>
        {existe && f.kg && <p className="z-p z-fraco">Esse dia já tem {kgTxt(existe.kg)}. O novo valor fica no lugar.</p>}
        {(errado('dia') || (erro && !erro.campo)) && <p className="z-erro" role="alert">{errado('dia') || erro}</p>}
        <div><B tom="cheio" tipo="submit" disabled={indo || !f.kg}>{indo ? 'Gravando…' : existe && f.kg ? 'Corrigir peso' : 'Registrar peso'}</B></div>
      </form>
      {p.lista.length > 0 && (
        <div>
          <ul className="z-lista pf-pesos" aria-label="Pesagens">
            {(todos ? p.lista : p.lista.slice(0, PRIMEIROS)).map(x => (
              <Registro key={x.dia} p={x} hoje={e.real} travado={indo} corrigir={corrigir} rodar={gravar} />
            ))}
          </ul>
          {p.lista.length > PRIMEIROS && (
            <B tom="texto" className="pf-mais" onClick={() => setTodos(!todos)}>{todos ? 'Só os últimos' : `Ver os ${p.lista.length}`}</B>
          )}
        </div>
      )}
    </>
  )
}
/** O caminho de um peso antigo até aqui. */
function DeOndeVem() {
  return (
    <p className="z-p z-fraco pf-fonte">
      O iPhone manda sozinho o peso que entrar no app Saúde ontem ou hoje. Os mais antigos vêm pelo arquivo do app Saúde,
      em <button type="button" className="pf-link" onClick={() => acoes.ir('iphone')}>Ajustes, iPhone</button>.
    </p>
  )
}

/** A seção de "Sobre mim": o peso de agora e o ano à esquerda, registrar e corrigir à direita. */
export function SecaoPeso() {
  const e = useLoja()
  const p = pesos(e)
  return (
    <div className="b-peso">
      <div>
        <Atual p={p} hoje={e.real} />
        {p.grafico.length > 1 && <GraficoPeso pts={p.grafico} hoje={e.real} />}
        <DeOndeVem />
      </div>
      <div><Folha p={p} /></div>
    </div>
  )
}
export function JanelaPeso() {
  const e = useLoja()
  const p = pesos(e)
  return <div className="b-peso-j"><Atual p={p} hoje={e.real} /><Folha p={p} /></div>
}
