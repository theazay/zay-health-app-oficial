// PERFIL: quem a pessoa é e as medidas do corpo que o app inteiro usa, num lugar só. As outras telas leem daqui e
// apontam para cá. A folha do alto segue a do Caçador, no Zay Track: quem é, e os números que o definem.
import React, { useState } from 'react'
import { Painel } from '../interface/pecas.jsx'
import { Icone } from '../interface/icones.jsx'
import { useCentral } from '../interface/contexto.js'
import { diaComAno } from '../interface/dados.js'
import { hojeLocal } from '../interface/telas/Alimentacao.jsx'
import { useIdade } from '../interface/telas/Idade.jsx'
import { PainelPeso } from '../interface/telas/Peso.jsx'
import { numero, pesoAte } from '../nucleo/consultas.js'
import { conferir, postar } from '../nucleo/ponte.js'
import { mudarPessoa, useSessao } from '../nucleo/sessao.js'
import { CamposDoPerfil, faltaNoPerfil, paraEnviar, useAcao } from './Entrar.jsx'

/** A altura do perfil ou, se a pessoa não disse, a última que veio do app Saúde. */
function alturaDe(app) {
  const p = app.diario.perfil || {}
  if (p.alturaCm) return p.alturaCm
  const dia = [...app.dias].reverse().find(d => app.dados.dias[d].alturaCm)
  return dia ? Math.round(app.dados.dias[dia].alturaCm) : null
}

/** Anos completos pelo calendário: muda no dia do aniversário, sem fração. */
const anosFeitos = (nasceu, hoje) => Number(hoje.slice(0, 4)) - Number(nasceu.slice(0, 4)) - (hoje.slice(5) < nasceu.slice(5) ? 1 : 0)

function Folha() {
  const { app, ir } = useCentral()
  const { pessoa } = useSessao()
  const p = app.diario.perfil || {}
  const hoje = hojeLocal()
  const idade = p.nascimento ? anosFeitos(p.nascimento, hoje) : null
  const altura = alturaDe(app)
  const peso = pesoAte(app.dados, hoje)
  const bio = useIdade(app)
  const item = (rotulo, valor, un, nota) => (
    <div><dt>{rotulo}</dt><dd className="num">{valor === null ? '—' : <>{valor}<small>{un}</small></>}</dd><dd className="pf-nota">{nota}</dd></div>
  )
  return (
    <section className="painel fu-bloco pf-folha" style={{ '--i': 0 }} aria-label="Resumo do perfil">
      <div className="pf-quem">
        <span className="pf-sigilo" aria-hidden="true">{[...pessoa.nome.trim()][0].toUpperCase()}</span>
        <div><h2 className="pf-nome">{pessoa.nome}</h2><p className="fraco">{pessoa.email}</p></div>
      </div>
      <dl className="pf-nums">
        {item('Idade', idade, 'anos', p.nascimento ? `desde ${diaComAno(p.nascimento)}` : 'falta o nascimento')}
        {item('Altura', altura, 'cm', altura ? (p.alturaCm ? 'informada por você' : 'do app Saúde') : 'preencha abaixo')}
        {item('Peso', peso ? numero(peso.kg, 1) : null, 'kg', peso ? diaComAno(peso.dia) : 'registre abaixo')}
        {item('IMC', peso && altura ? numero(peso.kg / (altura / 100) ** 2, 1) : null, 'kg/m²', 'não separa músculo de gordura')}
        <div><dt>Idade biológica</dt><dd className="num">{bio.estado === 'pronto' ? <>{numero(bio.bio)}<small>anos</small></> : '—'}</dd>
          <dd className="pf-nota"><button type="button" className="st-link" onClick={() => ir('idade')}>ver a conta</button></dd></div>
      </dl>
    </section>
  )
}

function Dados({ i }) {
  const { app } = useCentral()
  const { pessoa } = useSessao()
  const p = app.diario.perfil || {}
  const [f, setF] = useState(() => ({ nome: pessoa.nome, nascimento: p.nascimento || '', sexo: p.sexo || '', alturaCm: String(alturaDe(app) || '') }))
  const [falta, setFalta] = useState('')
  const [salvo, setSalvo] = useState(false)
  const [s, rodar] = useAcao()
  const mudar = novo => { setF(novo); setSalvo(false) }
  const salvar = e => {
    e.preventDefault()
    const oque = faltaNoPerfil(f)
    setFalta(oque)
    if (oque) return
    rodar(async () => {
      await postar('/api/conta/perfil', paraEnviar(f))
      mudarPessoa({ nome: f.nome.trim() })
      setSalvo(true)
      await conferir()                                   // quem lê o perfil (idade biológica, zonas) já refaz a conta
    })
  }
  return (
    <Painel i={i} titulo="Os seus dados" sub="a idade biológica e as zonas do coração usam estes números">
      <form className="porta-form ct-form" onSubmit={salvar} noValidate>
        <CamposDoPerfil f={f} mudar={mudar} className="pf-campos">
          <div className="pf-salvar">
            <button type="submit" className="bt bt-forte" disabled={s.indo}>{s.indo ? 'Salvando…' : 'Salvar'}</button>
            {salvo && !s.indo && <span className="rc-ok" role="status"><Icone nome="ok" tamanho={16} /> Salvo</span>}
          </div>
        </CamposDoPerfil>
        {(falta || s.erro) && <p className="porta-erro" role="alert">{falta || s.erro}</p>}
      </form>
    </Painel>
  )
}

export default function TelaPerfil() {
  return (
    <div className="tela pf">
      <Folha />
      <Dados i={1} />
      <PainelPeso i={2} />
    </div>
  )
}
