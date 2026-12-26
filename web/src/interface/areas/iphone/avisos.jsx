// OS AVISOS NO APARELHO, um assunto de Ajustes. O motor é comum a todos os apps Zay (src/avisos); aqui ficam só o desenho e as
// palavras. Tudo nasce desligado, e nada é pedido ao aparelho antes do toque em "Ligar avisos". O Health tem um aviso só (um
// agente terminou) e a frase dele é fixa, sem número nem nome: por isso não há escolha sobre o que aparece na tela bloqueada.
// O que vale para a pessoa (o que avisa, o silêncio) vale em todos os aparelhos dela; ligar e desligar é por aparelho.
import React, { useState } from 'react'
import { frase } from '../../../avisos/avisos.js'
import { useAvisos } from '../../../avisos/useAvisos.js'
import { noAplicativo } from '../../../nucleo/sessao.js'
import { B, Bloco, Campo, Chave, Confirmar, Linha, Texto, horaValida, mascaraHora, useDesfazer } from '../../controles.jsx'
import { ondeEsta } from '../../leituras/texto.js'
import { ListaCurta } from '../../pecas.jsx'
import { em, quandoIso } from './leituras.js'
import { Erro, Estado, Feito } from './pecas.jsx'

const APP = 'Zay Health'
const NA_JANELA = 'A janela do aplicativo do PC não recebe avisos. Ligue pelo iPhone, com o app na Tela de Início, ou pelo navegador.'
const O_QUE_DIZ = 'O aviso diz só “Um agente terminou”. Nenhum número, medida ou nome aparece na tela bloqueada: o recado fica na conversa.'

/** Por que ainda não dá para ligar. O app também tem "Ajustes": quando o aparelho bloqueou, é bom dizer que não são estes. */
const comoLigar = situacao => frase(situacao, APP) + (situacao === 'negada' ? ' São os Ajustes do próprio aparelho, não estes.' : '')

function comoEsta(aparelhos) {
  const este = aparelhos.find(x => x.este)
  if (este) return { tom: 'bom', titulo: 'Avisos ligados', nota: `Neste aparelho, ${desde(este.ligadoEm)}.` }
  const n = aparelhos.length
  const nota = !n ? 'Sem um aparelho ligado, nada sai do servidor.' : `Ligados em ${n === 1 ? 'outro aparelho' : `outros ${n} aparelhos`}, não neste.`
  return { tom: 'sem', titulo: 'Avisos desligados', nota }
}
const desde = iso => { const q = quandoIso(iso); return q ? `desde ${q}` : 'ligados' }

/** Ligar, testar e desligar. `a.ligar` vai direto no onClick: o iPhone só mostra o pedido de permissão dentro do toque. */
function NesteAparelho({ a, e, erro }) {
  const parado = !!a.ocupado
  const este = e.aparelhos.some(x => x.este)
  const naJanela = noAplicativo()
  const pode = e.situacao === 'pronto' && !naJanela
  return (
    <Bloco titulo="Neste aparelho" texto="Uma notificação quando um agente seu termina.">
      <Estado {...comoEsta(e.aparelhos)} />
      {este ? (
        <div className="z-acoes">
          <B icone="sino" disabled={parado} onClick={a.testar}>{a.ocupado === 'testando' ? 'Mandando…' : 'Mandar um teste'}</B>
          <B disabled={parado} onClick={a.desligar}>{a.ocupado === 'desligando' ? 'Desligando…' : 'Desligar'}</B>
        </div>
      ) : (
        <>
          {!pode && <p className="z-p">{naJanela ? NA_JANELA : comoLigar(e.situacao)}</p>}
          <B tom="cheio" icone="sino" disabled={parado || !pode} onClick={a.ligar}>{a.ocupado === 'ligando' ? 'Ligando…' : 'Ligar avisos'}</B>
        </>
      )}
      <Feito aVista>{a.recado}</Feito>
      <Erro aVista>{erro}</Erro>
      <p className="z-p z-fraco">{O_QUE_DIZ}</p>
    </Bloco>
  )
}

/** Uma ponta do silêncio: só grava ao sair do campo (ou no Enter), e só se mudou. O que não é hora, ou o servidor recusou, volta
 *  ao que era: o campo nunca mostra uma hora que não está valendo. */
function Hora({ rotulo, valor, parado, aoMudar }) {
  const [v, setV] = useState(valor)
  const desfazer = useDesfazer(v, setV)
  const largar = async () => {
    const hora = /^\d:\d\d$/.test(v) ? `0${v}` : v          // '9:30' que sobrou de um conserto
    if (hora === valor || !horaValida(hora) || await aoMudar(hora) === null) setV(valor)
  }
  return (
    <Campo rotulo={rotulo} erro={v.length === 5 && !horaValida(v) ? 'Use o formato 22:30.' : null}>
      {(id, aria) => (
        <Texto id={id} {...aria} valor={v} disabled={parado} inputMode="numeric" enterKeyHint="done" placeholder="22:00" maxLength={5}
          onChange={t => setV(mascaraHora(t, v))} onFocus={desfazer.onFocus} onBlur={largar}
          onKeyDown={ev => { desfazer.onKeyDown(ev); if (ev.key === 'Enter') ev.currentTarget.blur() }} />
      )}
    </Campo>
  )
}
function OQueAvisa({ a, e, erro }) {
  const parado = !!a.ocupado
  const { ligado, de, ate } = e.silencio
  return (
    <Bloco titulo="O que avisa" texto="Vale em todos os seus aparelhos.">
      {e.tipos.map(t => <Chave key={t.id} ligado={t.ligado} disabled={parado} rotulo={t.nome} nota={t.descricao} onChange={v => a.mudar({ tipos: { [t.id]: v } })} />)}
      <Chave ligado={ligado} disabled={parado} rotulo="Não avisar nesse horário" nota="O que acontecer no silêncio sai junto, num aviso só, quando ele acaba."
        onChange={v => a.mudar({ silencio: { ligado: v } })} />
      {ligado && (
        <div className="ip-horas">
          <Hora key={`de${de}`} rotulo="Das" valor={de} parado={parado} aoMudar={v => a.mudar({ silencio: { de: v } })} />
          <Hora key={`ate${ate}`} rotulo="Até as" valor={ate} parado={parado} aoMudar={v => a.mudar({ silencio: { ate: v } })} />
        </div>
      )}
      <Erro aVista>{erro}</Erro>
    </Bloco>
  )
}

function notaDo(x) {
  if (x.este) return 'este aqui'
  const [ligado, ultimo] = [quandoIso(x.ligadoEm), quandoIso(x.ultimoEnvio)]
  return `${ligado ? `ligado ${em(ligado)}` : 'ligado'}${ultimo ? `, último aviso: ${ultimo}` : ', nenhum aviso ainda'}`
}
/** Um aparelho da lista. Este aqui se desliga no primeiro bloco; os outros, por aqui, e só neles se liga de novo. */
function Outro({ x, a }) {
  const { nome, por } = ondeEsta(x.nome)
  const nota = [por, notaDo(x)].filter(Boolean).join(', ')
  return (
    <Linha nome={nome} nota={nota}>
      {!x.este && (
        <Confirmar pergunta="Desligar os avisos nele?" sim="Desligar" onSim={() => a.desligarOutro(x.id)}>
          {perguntar => (
            <B disabled={!!a.ocupado} aria-label={`Desligar ${nome}, ${nota}`} onClick={perguntar}>
              {a.ocupado === `desligando:${x.id}` ? 'Desligando…' : 'Desligar'}
            </B>
          )}
        </Confirmar>
      )}
    </Linha>
  )
}
const esteAntes = aparelhos => [...aparelhos].sort((p, q) => Number(q.este) - Number(p.este))
function Ligados({ a, e, erro }) {
  return (
    <Bloco titulo="Aparelhos ligados" texto={`Até ${e.limite}.`}>
      {e.aparelhos.length ? <ListaCurta itens={esteAntes(e.aparelhos)} n={5} desenhar={x => <Outro key={x.id} x={x} a={a} />} /> : <p className="z-p">Nenhum ainda.</p>}
      <Erro aVista>{erro}</Erro>
      <p className="z-p z-fraco">
        O aviso passa pelo serviço de notificações do próprio aparelho (Apple, Google, Mozilla ou Microsoft), cifrado de ponta a ponta: no caminho
        ninguém lê. Sair da conta desliga os avisos neste aparelho.
      </p>
    </Bloco>
  )
}

/** O bloco de onde saiu um pedido, pelo nome que o gancho dá a ele em `ocupado`. */
const blocoDo = pedido => (pedido === 'gravando' ? 'oQueAvisa' : pedido.startsWith('desligando:') ? 'ligados' : 'neste')
/** O desenho, dado o que o gancho entrega (`a`) e o estado lido (`e`). O gancho guarda uma recusa só, a do último pedido: ela
 *  aparece no bloco em que se tocou, porque no telefone os outros estão fora da vista. */
export function Conteudo({ a, e }) {
  const [ultimo, setUltimo] = useState(a.ocupado)
  if (a.ocupado && a.ocupado !== ultimo) setUltimo(a.ocupado)
  const erroEm = bloco => (blocoDo(ultimo) === bloco ? a.erro : '')
  return (
    <div className="ip-grade">
      <div><NesteAparelho a={a} e={e} erro={erroEm('neste')} /></div>
      <div><OQueAvisa a={a} e={e} erro={erroEm('oQueAvisa')} /></div>
      <div className="ip-alto"><Ligados a={a} e={e} erro={erroEm('ligados')} /></div>
    </div>
  )
}

export default function AbaAvisos() {
  const a = useAvisos(APP)
  if (a.estado) return <Conteudo a={a} e={a.estado} />
  if (!a.erro) return <p className="z-p z-fraco">Lendo os avisos…</p>
  return <div className="ip-aqui"><Erro>{a.erro}</Erro><B onClick={a.recarregar}>Tentar de novo</B></div>
}
