// As janelas de toda tela: como a nota é feita, o que é cada medida, e a escolha do dia.
import React, { useState } from 'react'
import { B, Mes } from '../../controles.jsx'
import { ReguaZonas } from '../../graficos/base.jsx'
import { GUIA, reguaDe, zonaDe } from '../../guia.js'
import { CAMPOS, colado, dataCurta, faixaDe, faixaEscrita, idadeEm, numero, ok, ultimo, vivo, vo2Esperado } from '../../leituras/base.js'
import { avulsas, comUnidade, formatar, medida, medidaDe } from '../../leituras/medidas.js'
import { PARTIDA, prontidao } from '../../leituras/prontidao.js'
import { acoes, useLoja } from '../../loja.js'

/** No dia de hoje a véspera é ontem, como nas linhas da conta. */
const metodo = hoje => 'A nota parte de 68. Cada medida soma ou tira pontos conforme se afasta do seu normal (a mediana dos 28 dias anteriores, com pelo menos 7 dias). '
  + `Respiração, temperatura e esforço ${hoje ? 'de ontem' : 'da véspera'} só tiram, quando fogem do normal. `
  + '75 ou mais é Pronto; de 55 a 74, No seu normal; abaixo de 55, Pegue leve. Sem pelo menos duas entre HRV, FC em repouso e sono, o app não dá nota.'

function ContaDaNota() {
  const e = useLoja()
  const p = prontidao(e)
  const ultima = p.dentro[p.dentro.length - 1]
  return (
    <div className="z-conta">
      {p.nota === null ? <p className="z-p">{p.frase}</p> : (
        <ol>
          <li className="ini"><span>Ponto de partida</span><b /><b>{PARTIDA}</b></li>
          {p.linhas.map(c => (c.fora ? (
            <li key={c.id} className="falta"><span><strong>{c.rotulo}</strong><small>fora da nota: {c.fora}</small></span><b /><b /></li>
          ) : (
            <li key={c.id}>
              <span><strong>{c.rotulo}</strong><small>{colado(`${`${c.valorTxt} ${c.unTxt}`.trim()} (normal ${c.normalTxt}): ${c.leitura}.`)}</small></span>
              <b className={c.pontos >= 0.05 ? 'mais' : c.pontos <= -0.05 ? 'menos' : ''}>{c.pontosTxt}</b>
              <b>{numero(c.total, 1).replace('-', '−')}</b>
            </li>
          )))}
          <li className="fim"><span>A nota do dia{ultima && (ultima.total > 100 || ultima.total < 0) ? <small>fica entre 0 e 100</small> : null}</span><b /><b>{p.nota}</b></li>
        </ol>
      )}
      <p className="z-p z-fraco">{colado(metodo(vivo(e)))}</p>
      <p className="z-p z-fraco">Medida do app, não é diagnóstico.</p>
    </div>
  )
}

/** Em que faixa o valor cai, com a mesma leitura da tela de onde se veio. No dia que ainda soma, só a última faixa já é certa. */
function leituraNaRegua(regua, zona, valor, x, somando) {
  if (regua.pessoal) return x.leitura
  const faixa = somando && zona !== regua.zonas[regua.zonas.length - 1] ? 'o dia ainda não acabou' : zona.nome
  return valor === x.valor && (x.lado === 'acima' || x.lado === 'abaixo') ? `${faixa}. ${x.lado === 'acima' ? 'Acima' : 'Abaixo'} do seu normal` : faixa
}
/** O típico da idade e do sexo de quem olha, onde a régua é feita dele (o VO₂ máx): o mesmo número da idade biológica. */
function tipicoDe(e, campo) {
  const idade = campo === 'vo2max' ? idadeEm(e.perfil.nascimento, e.dia) : null
  return idade === null ? null : vo2Esperado(idade, e.perfil.sexo)
}
/** "O que é isso?": o que a medida diz, a régua com o dia e o seu normal, e como ler. `regra`: a de medida(), e `regra.valor`,
 *  o número que a tela mostra quando ele vem de outra conta (o anel conta os minutos de exercício do jeito dele). */
function GuiaMedida({ campo, regra }) {
  const e = useLoja()
  const g = GUIA[campo]
  const m = medidaDe(campo)
  const x = m ? medida(e, campo, e.dia, regra) : null
  const regua = reguaDe(campo, x ? x.base : null, tipicoDe(e, campo))
  const doTipico = !!(regua && regua.ler)
  const valor = regra && ok(regra.valor) ? regra.valor : x ? x.valor : null
  const f = v => (m ? formatar(m, v) : numero(v))
  // os dois limites do seu normal se escrevem na régua como no resto do app; o desenho não muda
  const naRegua = v => f((regua.pessoal && faixaEscrita(x)[faixaDe(x.base).indexOf(v)]) || v)
  const zona = zonaDe(regua, valor, (m || {}).conta)
  const quando = x && x.medidoEm && x.medidoEm !== e.dia ? dataCurta(x.medidoEm, e.real) : null      // a avulsa é do dia em que foi medida
  const tem = m && (m.avulsa ? avulsas(e, campo).length > 0 : ok(valor) || x.base)
  return (
    <div className="z-guia">
      <p className="z-lead">{g.oque}</p>
      {regua && (
        <>
          <ReguaZonas regua={regua} valor={valor} normal={x && x.base && !regua.pessoal ? x.base.mediana : null} fmt={naRegua} rotulo={quando || (vivo(e) ? 'hoje' : dataCurta(e.dia, e.real))} />
          {x && zona && <p className="z-p">
            {quando ? `Em ${quando}` : vivo(e) ? 'Hoje' : 'Neste dia'}: <b>{colado(comUnidade(m, valor))}</b>, {leituraNaRegua(regua, zona, valor, x, m.parcial && vivo(e))}.
          </p>}
        </>
      )}
      <ul>{(doTipico ? regua.ler : g.ler).map(t => <li key={t}>{colado(t)}</li>)}</ul>
      {g.exemplo && !doTipico && <p className="z-p">{colado(g.exemplo)}</p>}
      <p className="z-p z-fraco">
        {regua ? regua.nota || (regua.pessoal ? 'Faixas feitas do seu normal, não de uma tabela geral.' : 'Faixas: referência geral para adultos.') : ''}
        {regua && g.tipico && !doTipico && ' Com a data de nascimento em Sobre mim, passam a ser as da sua idade.'} Orienta, não diagnostica.
      </p>
      {tem && <B depois="dir" onClick={() => { acoes.sub('tendencias', { medida: campo }); acoes.ir('mudou') }}>Ver o histórico</B>}
    </div>
  )
}

const NIVEIS = [['pronto', 'Pronto'], ['normal', 'No seu normal'], ['leve', 'Pegue leve'], ['semDados', 'Sem nota']]
function CalendarioDias() {
  const e = useLoja()
  const [mes, setMes] = useState(e.dia.slice(0, 7))
  return (
    <div className="z-cal">
      <Mes mes={mes} setMes={setMes} valor={e.dia} onDia={d => acoes.irDia(d)} />
      <div className="z-legenda">{NIVEIS.map(([id, nome]) => <span key={id} className={`nv-${id}`}><i />{nome}</span>)}</div>
      {!ultimo(e) && <B onClick={() => acoes.irHoje()}>Voltar para hoje</B>}
    </div>
  )
}

export default {
  nota: () => ({ titulo: 'Como a nota é feita', corpo: <ContaDaNota /> }),
  guia: j => (GUIA[j.campo] ? { titulo: (medidaDe(j.campo) || {}).nome || (CAMPOS[j.campo] || {}).rotulo || GUIA[j.campo].nome || 'O que é isso?', corpo: <GuiaMedida campo={j.campo} regra={j.regra} /> } : null),
  calendario: () => ({ titulo: 'Escolher o dia', corpo: <CalendarioDias /> }),
}
