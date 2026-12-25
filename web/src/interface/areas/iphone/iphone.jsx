// O ASSUNTO IPHONE, dentro de Ajustes: quem envia, o que chegou, como manter em dia, o histórico antigo e o app na Tela de Início.
import React, { useEffect } from 'react'
import { instalado } from '../../../nucleo/instalado.js'
import { Bloco, Linha } from '../../controles.jsx'
import { acoes, estado, useLoja } from '../../loja.js'
import { Aparelhos } from './aparelhos.jsx'
import { Historico } from './historico.jsx'
import { noIphone } from './aparelho.js'
import { oQueChegou, recepcao } from './leituras.js'
import { Estado, Levar, PassoDe } from './pecas.jsx'
import { largarVinculo, vinculoAtual } from './vinculo.js'

function OQueChegou() {
  const e = useLoja()
  return (
    <Bloco titulo="O que chegou" texto="O iPhone envia direto para o servidor, pela Tailscale.">
      <Estado {...recepcao(e)} />
      <ul className="z-lista">{oQueChegou(e).map(x => <Linha key={x.id} nome={x.nome} nota={x.nota} />)}</ul>
      <p className="z-p z-fraco">
        A tela confere a cada 30&nbsp;segundos e se atualiza sozinha. A noite costuma chegar horas depois do resto: o relógio passa o sono ao iPhone quando
        termina de processar.
      </p>
    </Bloco>
  )
}

/** O que faz o dado chegar logo. O iOS decide a hora: o app só pede. */
function ManterAtualizado() {
  return (
    <Bloco titulo="Manter atualizado" texto="O iPhone só envia enquanto está desbloqueado.">
      <ol className="z-passos">
        <PassoDe titulo="Confira a frequência de cada automação">
          No Health Auto Export, abra a automação e ajuste a sincronização: <b>5&nbsp;minutos</b> em Métricas de saúde, <b>15&nbsp;minutos</b> em Treinos e em
          Fases do sono. Quem liga agora já recebe assim.
        </PassoDe>
        <PassoDe titulo="Deixe o app trabalhar em segundo plano">
          Em Ajustes do iPhone, Geral, Atualização em 2º Plano, ligue o Health Auto Export. O Modo Pouca Energia atrasa os envios.
        </PassoDe>
        <PassoDe titulo="Quer ver agora?">
          Abra o Health Auto Export e deixe na tela por alguns instantes. O que ele enviar aparece aqui sozinho.
        </PassoDe>
      </ol>
    </Bloco>
  )
}

function NaTelaDeInicio() {
  if (instalado()) return null
  return (
    <Bloco titulo="Na Tela de Início" texto="No iPhone, o Zay Health abre como um app, sem as barras do Safari. É também o que os avisos pedem.">
      <ol className="z-passos">
        {noIphone()
          ? <PassoDe titulo="Abra esta página no Safari">Outro navegador do iPhone pode não ter a opção.</PassoDe>
          : <PassoDe titulo="Abra este endereço no Safari do iPhone"><Levar texto={window.location.origin} nome="o endereço" /></PassoDe>}
        <PassoDe titulo="Toque em Compartilhar">E escolha Adicionar à Tela de Início.</PassoDe>
        <PassoDe titulo="Abra pelo ícone novo e entre de novo">
          O app instalado não aproveita o login do Safari. O código por <span className="ip-junto">e-mail</span> funciona inteiro dentro dele.
        </PassoDe>
      </ol>
    </Bloco>
  )
}

export default function AbaIphone() {
  useLoja()
  // A chave acabou de nascer nos primeiros passos e o primeiro envio abriu a interface: a janela dela continua aqui.
  useEffect(() => {
    if (vinculoAtual() && !estado().janela) acoes.abrir('vinculo', { presa: true })
    // sair do assunto tira a chave da memória; virar o iPhone (a tela é remontada, no mesmo assunto) não
    return () => { if (estado().aba !== 'iphone') largarVinculo() }
  }, [])
  return (
    <div className="ip-grade">
      <div className="ip-alto"><Aparelhos /><OQueChegou /></div>
      <div><ManterAtualizado /><Historico /></div>
      <div><NaTelaDeInicio /></div>
    </div>
  )
}
