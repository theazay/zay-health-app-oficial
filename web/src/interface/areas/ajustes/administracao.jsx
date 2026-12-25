// ADMINISTRAÇÃO: só para quem cuida do servidor (quem confere é o servidor; esconder a aba não é a proteção).
// Pessoas, convites, backup e o estado da máquina. Nenhum dado de saúde passa por aqui, nem quando alguém usou o app.
import React, { useEffect, useRef, useState } from 'react'
import { postar } from '../../../nucleo/ponte.js'
import { B, Bloco, Campo, Confirmar, Linha, Texto } from '../../controles.jsx'
import { numero } from '../../leituras/base.js'
import { acoes, useLoja } from '../../loja.js'
import { useAcao } from '../../acao.js'
import { emailInteiro } from '../../leituras/texto.js'
import { ListaCurta } from '../../pecas.jsx'
import { Esperando, LigacaoPorChave } from './comum.jsx'
import { lerServidor, useAgir, useConta, useServidor } from './lidos.js'
import { estadoDaPessoa, maisNovos, quandoFoi, resultadoDoConvite, situacaoDaChave, situacaoDoBackup, tamanho } from './textos.js'

function Pessoa({ p, indo, agir, recente }) {
  const nome = p.nome || p.email
  const suspender = sim => agir('/api/admin/suspender', { email: p.email, sim }, sim
    ? { feito: 'Acesso suspenso. Os dados continuam guardados.', desfazer: () => suspender(false) }
    : { feito: 'Acesso devolvido.' })
  const apagar = () => (recente ? acoes.abrir('apagarPessoa', { nome, email: p.email })
    : acoes.abrir('entrarDeNovo', { para: `apagar a conta de ${nome}` }))
  return (
    <Linha nome={nome} nota={p.nome ? `${p.email}, ${estadoDaPessoa(p)}` : estadoDaPessoa(p)}>
      {!p.dono && (
        <div className="z-acoes aj-duas">
          <B disabled={indo} aria-label={`${p.bloqueada ? 'Devolver o acesso de' : 'Suspender'} ${nome}`} onClick={() => suspender(!p.bloqueada)}>
            {p.bloqueada ? 'Devolver o acesso' : 'Suspender'}
          </B>
          {p.bloqueada && <B tom="texto" icone="lixo" disabled={indo} aria-label={`Apagar a conta de ${nome}`} onClick={apagar} />}
        </div>
      )}
    </Linha>
  )
}
function Pessoas({ d, indo, agir, recente }) {
  return (
    <Bloco titulo="Pessoas" texto="Quem tem conta neste servidor.">
      <ListaCurta itens={d.pessoas} n={8} todas="Ver todas" desenhar={p => <Pessoa key={p.email} p={p} indo={indo} agir={agir} recente={recente} />} />
      <p className="z-p z-fraco">
        Suspender tira a pessoa na hora e guarda os dados dela. Só depois disso aparece o apagar, que não tem volta e pede que você tenha acabado de entrar.
        Daqui você não vê a saúde de ninguém.
      </p>
    </Bloco>
  )
}

function Convidar({ d, indo, agir, reler }) {
  const [email, setEmail] = useState('')
  const [link, setLink] = useState('')
  const [falta, setFalta] = useState('')
  const [saiu, setSaiu] = useState(null)                  // { para, email: 'enviado' | 'falhou' | 'desligado' }
  const [s, rodar, limpar] = useAcao()
  const forma = useRef(null)
  const enviar = async ev => {
    ev.preventDefault()
    setSaiu(null)
    const para = email.trim()
    if (!emailInteiro(para)) { setFalta('Confira o e-mail: ele precisa ser inteiro.'); return }
    const r = await rodar(() => postar('/api/admin/convidar', { email: para, tailscale: link.trim() }))
    if (!r) return
    setSaiu({ para, email: r.email })
    setEmail('')
    setLink('')
    reler()
  }
  const deNovo = c => {
    setSaiu(null)
    setFalta('')
    limpar()
    setEmail(c.email)
    forma.current.scrollIntoView({ block: 'center' })
    forma.current.querySelector('input[type=url]').focus({ preventScroll: true })
  }
  const dito = saiu && resultadoDoConvite(saiu, d.endereco)
  return (
    <Bloco titulo="Convites" texto={d.aberto ? 'O cadastro está aberto: qualquer e-\u2060mail pode criar conta.' : 'Só quem está aqui consegue criar conta.'}>
      <form className="z-form" ref={forma} onSubmit={enviar} noValidate>
        <Campo rotulo="E-mail da pessoa" erro={falta}>
          {(id, a) => (
            <Texto id={id} {...a} tipo="email" valor={email} onChange={v => { setEmail(v); setFalta(''); limpar() }} inputMode="email" autoCapitalize="none"
              autoCorrect="off" spellCheck={false} enterKeyHint="next" />
          )}
        </Campo>
        <Campo rotulo="Link de acesso da Tailscale"
          dica="Na Tailscale, em Machines, abra o menu desta máquina, escolha Share e copie o link. Sem ele a pessoa não alcança o servidor.">
          {(id, a) => (
            <Texto id={id} {...a} tipo="url" valor={link} onChange={v => { setLink(v); limpar() }} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              enterKeyHint="send" placeholder="https://login.tailscale.com/…" />
          )}
        </Campo>
        {s.erro && <p className="z-erro" role="alert">{s.erro}</p>}
        <div className="z-acoes"><B tipo="submit" tom="cheio" disabled={s.indo || !email.trim()}>{s.indo ? 'Enviando…' : 'Convidar'}</B></div>
      </form>
      {dito && <p className={dito.bom ? 'aj-feito' : 'z-erro'} role={dito.bom ? 'status' : 'alert'}>{dito.texto}</p>}
      {d.convites.length > 0 && (
        <ListaCurta itens={maisNovos(d.convites)} n={4} todas="Ver todos" desenhar={c => (
          <Linha key={c.email} nome={c.email} nota="ainda não entrou">
            <div className="z-acoes aj-duas">
              <B disabled={indo} aria-label={`Mandar de novo para ${c.email}`} onClick={() => deNovo(c)}>Mandar de novo</B>
              <Confirmar pergunta="Tirar este convite?" sim="Tirar o convite"
                onSim={() => agir('/api/admin/convidar', { email: c.email, vale: false }, { feito: 'Convite retirado.' })}>
                {perguntar => <B tom="texto" icone="fechar" disabled={indo} aria-label={`Tirar o convite de ${c.email}`} onClick={perguntar} />}
              </Confirmar>
            </div>
          </Linha>
        )} />
      )}
      <p className="z-p z-fraco">
        A pessoa recebe os passos para entrar na rede, o endereço, o aplicativo para baixar e com qual e-&#8288;mail entrar. O link da Tailscale vai no e-&#8288;mail e não fica
        guardado aqui.
      </p>
    </Bloco>
  )
}

/** O backup leva minutos: enquanto anda, a tela relê a cada 2 segundos, e só diz que ficou pronto quando ficou. */
function Backup({ d, indo, agir }) {
  const { andando, erro } = d.backup
  const antes = useRef(andando)
  useEffect(() => {
    if (antes.current && !andando && !erro) acoes.avisar('Backup pronto.')
    antes.current = andando
    if (!andando) return undefined
    const t = setInterval(() => lerServidor().catch(() => {}), 2000)
    return () => clearInterval(t)
  }, [andando])
  const b = situacaoDoBackup(d)
  return (
    <Bloco titulo="Backup" texto="Sai sozinho todo dia às 04:15; ficam os 3 últimos.">
      <ul className="z-lista">
        <Linha nome={<span className={b.ruim ? 'ruim' : ''}>{b.nome}</span>} nota={b.nota}>
          <B disabled={andando || indo} onClick={() => agir('/api/admin/backup')}>Fazer agora</B>
        </Linha>
      </ul>
      {erro && <p className="z-erro" role="alert">{erro}</p>}
      <p className="z-p z-fraco">Vai cifrado e sem a chave-mestra. Fica dentro do próprio servidor, então não substitui a cópia do Proxmox.</p>
    </Bloco>
  )
}

function Servidor({ d }) {
  const v = d.servidor
  return (
    <Bloco titulo="Servidor" texto={d.endereco.replace('https://', '')}>
      <dl className="aj-ficha">
        <div><dt>Versão</dt><dd>{v.versao}</dd></div>
        <div><dt>No ar desde</dt><dd>{quandoFoi(v.desde)}</dd></div>
        <div><dt>Contas</dt><dd>{numero(d.pessoas.length)}</dd></div>
        <div><dt>Dados de todos</dt><dd>{tamanho(v.dadosMb)}</dd></div>
        <div><dt>Livre no disco</dt><dd>{numero(v.livreGb, v.livreGb < 10 ? 1 : 0)} <small>de {numero(v.totalGb)} GB</small></dd></div>
        <div><dt>Envios na fila</dt><dd>{numero(v.naFila)}</dd></div>
      </dl>
    </Bloco>
  )
}

function Central({ d, indo, agir, recente }) {
  const para = 'mexer na chave do site central'
  const comLogin = fazer => () => (recente ? fazer() : acoes.abrir('entrarDeNovo', { para }))
  const criar = async () => {
    const r = await agir('/api/admin/central', {}, { para })
    if (r) acoes.abrir('chaveUnica', { titulo: 'A chave do site central', onde: 'no site central', chave: r.chave, presa: true, empilha: true })
  }
  return (
    <LigacaoPorChave titulo="Site central" texto="Um lugar só para administrar todos os seus apps Zay."
      situacao={situacaoDaChave(d.central, 'Vinculado', 'Nenhum site central vinculado.')} ligada={!!d.central} indo={indo} criar={comLogin(criar)}
      desligarNome="Desvincular" desligarPergunta="O site central deixa de ver este servidor. Desvincular?"
      desligar={comLogin(() => agir('/api/admin/central', { vale: false }, { para, feito: 'Site central desvinculado.' }))}>
      Com ela o site central vê estas mesmas informações, convida, suspende e pede backup. Não abre a saúde de ninguém nem apaga contas.
    </LigacaoPorChave>
  )
}

function Tudo() {
  const { lido: d, erro, reler } = useServidor()
  const { lido: c } = useConta()
  const [indo, agir] = useAgir(reler)
  const recente = !c || c.recente                          // ainda sem saber, quem decide é o servidor
  if (!d) return <Esperando oque="o servidor" erro={erro} reler={reler} />
  return (
    <>
      <div className="aj-coluna">
        <Pessoas d={d} indo={indo} agir={agir} recente={recente} />
        <Convidar d={d} indo={indo} agir={agir} reler={reler} />
      </div>
      <div className="aj-coluna">
        <Backup d={d} indo={indo} agir={agir} />
        <Servidor d={d} />
        <Central d={d} indo={indo} agir={agir} recente={recente} />
      </div>
    </>
  )
}
export default function Administracao() { return useLoja().pessoa.dono ? <Tudo /> : null }
