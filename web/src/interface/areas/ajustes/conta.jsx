// CONTA: quem está aqui, por onde entra, os direitos sobre os dados (levar tudo, apagar tudo) e a chave do Zay Hub.
// O que é delicado (trocar o e-mail, ligar outra conta, baixar, apagar, criar chave) pede login de menos de 10 minutos: o
// servidor confere, e o botão explica em vez de ficar apagado.
import React, { useState } from 'react'
import { entregarArquivo } from '../../../nucleo/arquivo.js'
import { pegarArquivo, postar } from '../../../nucleo/ponte.js'
import { foiEmbora, fotoSessao, noAplicativo, sair, useSessao } from '../../../nucleo/sessao.js'
import { B, Bloco, Linha } from '../../controles.jsx'
import { acoes, useLoja } from '../../loja.js'
import { ApagarConta, Esperando, LigacaoPorChave } from './comum.jsx'
import { recusou, useAgir, useConta } from './lidos.js'
import { nomeDoZip, situacaoDaChave } from './textos.js'

const CASAS = { google: 'Google', apple: 'Apple' }

/** Quem volta do Google ou da Apple chega em #/conta?aviso=motivo. A sessão lê e limpa o endereço antes de esta tela
 *  existir; aqui se sabe só que a página abriu assim, e o aviso aparece uma vez. */
let voltou = typeof window !== 'undefined' && /^#\/(conta|entrar)\?aviso=/.test(window.location.hash)
function avisoDaVolta() {
  const texto = voltou ? fotoSessao().aviso : ''
  voltou = false
  return texto
}

function Quem() {
  const { pessoa } = useLoja()
  const [saindo, setSaindo] = useState(false)
  const nome = (pessoa.nome || '').trim()
  const irEmbora = async () => {
    setSaindo(true)
    try { await sair() } catch (erro) { setSaindo(false); recusou(erro) }
  }
  return (
    <section className="toda aj-quem" aria-label="Quem está aqui">
      <span className="aj-inicial" aria-hidden="true">{([...nome][0] || '?').toUpperCase()}</span>
      <div><h2>{nome || 'Sem nome'}</h2><p>{pessoa.email}</p></div>
      <div className="z-acoes">
        <B depois="dir" onClick={() => acoes.ir('perfil')}>Sobre mim</B>
        <B icone="sair" disabled={saindo} onClick={irEmbora}>{saindo ? 'Saindo…' : 'Sair desta conta'}</B>
      </div>
    </section>
  )
}

function ComoEntra({ c }) {
  const { logins } = useSessao()
  const ligadas = c.logins.map(l => l.provedor)
  // o Google não aceita login dentro da janela do aplicativo do PC: lá só se vê o que já está ligado
  const faltam = noAplicativo() ? [] : Object.keys(CASAS).filter(p => logins[p] && !ligadas.includes(p))
  const deNovo = para => acoes.abrir('entrarDeNovo', { para })
  return (
    <Bloco titulo="Como você entra" texto="Qualquer uma destas formas abre a mesma conta.">
      <ul className="z-lista">
        {logins.email && (
          <Linha nome="Código por e-mail" nota="chega no endereço da sua conta">
            <B onClick={() => (c.recente ? acoes.abrir('trocarEmail') : deNovo('trocar o e-mail'))}>Trocar e-mail</B>
          </Linha>
        )}
        {c.logins.map(l => <Linha key={l.provedor} nome={CASAS[l.provedor] || l.provedor} nota={l.email || 'ligada'}><em>ligada</em></Linha>)}
        {faltam.map(p => (
          <Linha key={p} nome={CASAS[p]} nota="ainda não ligada">
            {c.recente ? <a className="z-b z-b-linha aj-link" href={`/entrar/${p}?vincular=1`} aria-label={`Ligar ${CASAS[p]}`}><span>Ligar</span></a>
              : <B aria-label={`Ligar ${CASAS[p]}`} onClick={() => deNovo(`ligar a conta ${p === 'apple' ? 'da Apple' : 'do Google'}`)}>Ligar</B>}
          </Linha>
        ))}
      </ul>
    </Bloco>
  )
}

/** No PC é um download. No iPhone o arquivo sai pela folha de compartilhar, que só abre logo depois de um toque: se ele
 *  demorou a chegar, fica pronto para um segundo toque (nucleo/arquivo.js). */
function SeusDados({ recente }) {
  const { real } = useLoja()
  const [indo, setIndo] = useState(false)
  const [pronto, setPronto] = useState(null)
  const baixar = async () => {
    if (!recente) { acoes.abrir('entrarDeNovo', { para: 'baixar tudo' }); return }
    setIndo(true)
    try {
      if (pronto) { setPronto(null); await entregarArquivo(pronto, pronto.name) }
      else await entregarArquivo(await pegarArquivo('/api/conta/exportar'), nomeDoZip(real), { guardar: setPronto })
    } catch (erro) { recusou(erro, 'baixar tudo') } finally { setIndo(false) }
  }
  return (
    <Bloco titulo="Os seus dados" texto="São seus: leve ou apague quando quiser.">
      <ul className="z-lista">
        <Linha nome="Baixar tudo" nota={pronto ? 'o arquivo está pronto: falta escolher onde guardar' : 'um .zip com as medidas, o diário e os envios originais'}>
          <B tom={pronto ? 'cheio' : 'linha'} icone="baixar" disabled={indo} onClick={baixar}>{indo ? 'Preparando…' : pronto ? 'Salvar o arquivo' : 'Baixar'}</B>
        </Linha>
      </ul>
    </Bloco>
  )
}

function Apagar({ c }) {
  const apagar = async email => {
    await postar('/api/conta/apagar', { email })
    foiEmbora('A sua conta e os seus dados foram apagados.')
  }
  return (
    <Bloco titulo="Apagar a conta" texto="Apaga as medidas, o diário, os agentes e a chave que abre tudo. Não dá para desfazer.">
      {c.recente ? <ApagarConta email={c.pessoa.email} nome="Apagar a minha conta" apagar={apagar} para="apagar a conta" />
        : <B onClick={() => acoes.abrir('entrarDeNovo', { para: 'apagar a conta' })}>Apagar a minha conta</B>}
    </Bloco>
  )
}

function Hub({ c, reler }) {
  const [indo, agir] = useAgir(reler)
  const criar = async () => {
    const para = 'criar a chave do Hub'
    if (!c.recente) { acoes.abrir('entrarDeNovo', { para }); return }
    const r = await agir('/api/conta/hub', {}, { para })
    if (r) acoes.abrir('chaveUnica', { titulo: 'A chave do Zay Hub', onde: 'no site central, em Hub', chave: r.chave, presa: true, empilha: true })
  }
  return (
    <LigacaoPorChave titulo="Zay Hub no Discord" texto="Avisa a hora de beber água e anota o copo pelo celular."
      situacao={situacaoDaChave(c.hub, 'Ligado', 'Desligado.')} ligada={!!c.hub} indo={indo} criar={criar}
      desligarNome="Desligar" desligarPergunta="O Hub para de avisar e de anotar. Desligar?"
      desligar={() => agir('/api/conta/hub', { vale: false }, { feito: 'Zay Hub desligado.' })}>
      Com a chave o Hub lê, anota e desfaz só a sua água: os copos, a meta e quanto falta. Essas mensagens passam pelo Discord. Peso, sono, treinos e o resto não saem daqui.
    </LigacaoPorChave>
  )
}

export default function Conta() {
  const { lido: c, erro, reler } = useConta()
  const [aviso] = useState(avisoDaVolta)
  return (
    <>
      <Quem />
      {aviso && <p className="z-nota-aviso toda" role="status">{aviso}</p>}
      {!c ? <Esperando oque="a sua conta" erro={erro} reler={reler} /> : (
        <>
          <div className="aj-coluna"><ComoEntra c={c} /><SeusDados recente={c.recente} /></div>
          <div className="aj-coluna"><Hub c={c} reler={reler} /><Apagar c={c} /></div>
        </>
      )}
    </>
  )
}
