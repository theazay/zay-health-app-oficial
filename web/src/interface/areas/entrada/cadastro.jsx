// O CADASTRO DO PRIMEIRO USO: quem é a pessoa (as contas do app dependem disto) e o consentimento para guardar dado de
// saúde. Quem não concorda apaga a conta aqui mesmo.
import React, { useEffect, useRef, useState } from 'react'
import { postar } from '../../../nucleo/ponte.js'
import { cadastrar, foiEmbora, sair, useSessao } from '../../../nucleo/sessao.js'
import { CampoData } from '../../campo-data.jsx'
import { B, Campo, Chave, Confirmar, Fichas, Texto } from '../../controles.jsx'
import { useAcao } from '../../acao.js'
import { soDigitos } from '../../leituras/texto.js'
import Termo, { ACEITE, VERSAO_DO_TERMO } from '../../termo.jsx'
import Porta from './porta.jsx'
import { CADASTRO_VAZIO, diaLocal, faltaNoCadastro, paraEnviar } from './textos.js'

const TABELAS = [{ id: 'F', nome: 'Feminina' }, { id: 'M', nome: 'Masculina' }]
const SOBRE_A_TABELA = 'Os estudos publicam valores típicos separados. É só isso que a escolha muda.'

function QuemEVoce({ f, mudar, falta }) {
  const erroEm = campo => (falta && falta.campo === campo ? falta.texto : '')
  return (
    <div className="z-form">
      <Campo rotulo="Seu nome" erro={erroEm('nome')} className="c-nome">
        {(id, a) => (
          <Texto id={id} {...a} valor={f.nome} onChange={nome => mudar({ nome })} autoFocus autoComplete="given-name" autoCapitalize="words" enterKeyHint="next" maxLength={60} />
        )}
      </Campo>
      <CampoData rotulo="Nascimento" valor={f.nascimento} aoMudar={nascimento => mudar({ nascimento })} max={diaLocal()} autoComplete="bday"
        className="c-nascimento" erro={erroEm('nascimento')} />
      <Campo rotulo="Tabela de referência" erro={erroEm('sexo')} dica={SOBRE_A_TABELA} className="c-sexo">
        <Fichas rotulo="Tabela de referência" opcoes={TABELAS} valor={f.sexo} onChange={sexo => mudar({ sexo })} />
      </Campo>
      <Campo rotulo="Altura (opcional)">
        {(id, a) => (
          <Texto id={id} {...a} un="cm" valor={f.alturaCm} onChange={v => mudar({ alturaCm: soDigitos(v, 3) })} inputMode="numeric" pattern="[0-9]*" enterKeyHint="done" />
        )}
      </Campo>
    </div>
  )
}

export default function Cadastro() {
  const { pessoa } = useSessao()
  const [f, setF] = useState({ ...CADASTRO_VAZIO, nome: (pessoa && pessoa.nome) || '' })
  const [aceite, setAceite] = useState(false)
  const [falta, setFalta] = useState(null)
  const [s, rodar, limpar] = useAcao()
  const forma = useRef(null)
  const email = (pessoa && pessoa.email) || ''
  // o formulário é comprido no telefone: quem esqueceu algo é levado até lá
  useEffect(() => {
    if (!falta) return
    const alvo = forma.current.querySelector(`.c-${falta.campo} :is(input, button)`)
    alvo.scrollIntoView({ block: 'center' })
    alvo.focus({ preventScroll: true })
  }, [falta])
  const mudar = m => { setF({ ...f, ...m }); setFalta(null); limpar() }
  const enviar = ev => {
    ev.preventDefault()
    const oque = faltaNoCadastro(f, aceite)
    setFalta(oque)
    if (!oque) rodar(() => cadastrar({ ...paraEnviar(f), termoLido: VERSAO_DO_TERMO }))
  }
  const desistir = () => rodar(async () => {
    await postar('/api/conta/apagar', { email })
    foiEmbora('A conta foi apagada. As cópias de segurança vencem depois, no prazo de quem administra o servidor.')
  })
  const naoAceitou = falta && falta.campo === 'aceite'
  const direita = (
    <Termo>
      <div className="c-aceite">
        <Chave rotulo={ACEITE} ligado={aceite} onChange={v => { setAceite(v); setFalta(null) }} />
        {naoAceitou && <p className="z-erro" role="alert">{falta.texto}</p>}
      </div>
      {s.erro && <p className="z-erro" role="alert">{s.erro}</p>}
      <B tipo="submit" tom="cheio" disabled={s.indo}>{s.indo ? 'Criando…' : 'Criar a minha conta'}</B>
      <div className="z-entrada-pe">
        <B tom="texto" disabled={s.indo} onClick={() => rodar(sair)}>Sair e entrar com outro e-mail</B>
        <Confirmar pergunta="Apagar esta conta agora? Não dá para desfazer." sim="Apagar a conta" onSim={desistir}>
          {perguntar => <B tom="texto" disabled={s.indo} onClick={perguntar}>Não concordo: apagar esta conta</B>}
        </Confirmar>
      </div>
    </Termo>
  )
  return (
    <Porta titulo="Crie o seu cadastro" enviar={enviar} forma={forma} aoLado={direita}
      texto={<>Você entrou como <b>{email}</b>. Faltam estes dados para as contas do app fazerem sentido para você.</>}>
      <QuemEVoce f={f} mudar={mudar} falta={falta} />
    </Porta>
  )
}
