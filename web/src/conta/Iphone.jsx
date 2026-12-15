// MEU IPHONE: ligar o Health Auto Export a esta conta e trazer o histórico do app Saúde.
// Aberta no próprio iPhone, cada automação se cria com um toque. Não há código de 6 números como na
// versão local: quem está aqui já entrou na conta.
import React, { useState } from 'react'
import { Painel } from '../interface/pecas.jsx'
import { Icone } from '../interface/icones.jsx'
import { postar } from '../nucleo/ponte.js'
import { useAcao } from './Entrar.jsx'

const NO_IPHONE = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function Copiar({ texto, nome }) {
  const [ok, setOk] = useState(false)
  const copiar = () => navigator.clipboard.writeText(texto).then(() => { setOk(true); setTimeout(() => setOk(false), 1600) }).catch(() => {})
  return <button type="button" className="rc-copiar" aria-label={`Copiar ${nome}`} onClick={copiar}>{ok ? 'copiado' : 'copiar'}</button>
}

function Passos({ i, indo, erro, gerar }) {
  const endereco = window.location.origin
  return (
    <Painel i={i} titulo="Vincular o iPhone" sub="uma vez só, no próprio iPhone">
      <ol className="rc-passos">
        <li><b>Instale os dois apps no iPhone</b><p>Tailscale, entrando na rede que convidou você, e Health Auto Export, que lê o app Saúde.</p></li>
        <li><b>Abra este endereço no Safari do iPhone</b>
          <div className="rc-linha"><code>{endereco}</code><Copiar texto={endereco} nome="o endereço" /></div>
        </li>
        <li><b>Entre com a mesma conta e vincule por lá</b><p>Cada automação se cria com um toque.</p></li>
      </ol>
      {erro && <p className="rc-erro" role="alert">{erro}</p>}
      <div className="acoes-linha"><button type="button" className="bt" disabled={indo} onClick={gerar}>Configurar à mão</button></div>
    </Painel>
  )
}

function Automacoes({ lista }) {
  return (
    <>
      <p className="sis-texto">Toque em uma de cada vez. O Health Auto Export abre com tudo preenchido: é só confirmar e voltar para cá.</p>
      <ul className="ct-autos">
        {lista.map(a => (
          <li key={a.titulo}>
            <div><b>{a.titulo}</b>{!a.recomendada && <small> opcional</small>}<p>{a.descricao}</p></div>
            <a className={`bt ${a.recomendada ? 'bt-forte' : ''}`} href={a.link}>Criar</a>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Vincular({ i, aoVincular }) {
  const [v, setV] = useState(null)
  const [s, rodar] = useAcao()
  const gerar = () => rodar(async () => { setV(await postar('/api/aparelhos/criar', { nome: 'iPhone' })); if (aoVincular) await aoVincular() })
  if (!NO_IPHONE && !v) return <Passos i={i} indo={s.indo} erro={s.erro} gerar={gerar} />
  if (!v) {
    return (
      <Painel i={i} titulo="Vincular este iPhone" sub="cria as automações no Health Auto Export">
        <p className="sis-texto">O Zay Health vai gerar uma chave que só serve para este iPhone enviar dados. Ela não consegue ler nada.</p>
        {s.erro && <p className="rc-erro" role="alert">{s.erro}</p>}
        <button type="button" className="bt bt-forte" disabled={s.indo} onClick={gerar}>{s.indo ? 'Gerando…' : 'Vincular agora'}</button>
      </Painel>
    )
  }
  const campos = [['URL', v.url, 'a URL'], ['Cabeçalho', 'X-Zay-Token', 'o cabeçalho'], ['Valor', v.token, 'o valor']]
  return (
    <Painel i={i} titulo="Vincular o iPhone" sub="automação REST API do Health Auto Export">
      {NO_IPHONE && <Automacoes lista={v.automacoes} />}
      <details className="rc-manual" open={!NO_IPHONE}>
        <summary>Configurar à mão</summary>
        <dl className="rc-campos">
          {campos.map(([nome, valor, oque]) => (
            <div key={nome}><dt>{nome}</dt><dd className="rc-linha"><code>{valor}</code><Copiar texto={valor} nome={oque} /></dd></div>
          ))}
        </dl>
      </details>
      <p className="fraco sis-nota">Esta chave aparece só agora. Se perder, vincule de novo e desvincule o aparelho antigo.</p>
    </Painel>
  )
}

/** O que faz o dado chegar logo. O iOS manda no horário: o app só pede. */
export function Atualizado({ i }) {
  return (
    <Painel i={i} titulo="Manter tudo atualizado" sub="o iPhone só envia enquanto está desbloqueado">
      <ol className="rc-passos">
        <li><b>Confira a frequência de cada automação</b><p>No Health Auto Export, abra a automação e ajuste a sincronização: <b>5 minutos</b> em Métricas de saúde, <b>15 minutos</b> em Treinos e em Fases do sono. Quem vincula agora já recebe assim.</p></li>
        <li><b>Deixe o app trabalhar em segundo plano</b><p>Em Ajustes do iPhone, Geral, Atualização em 2º Plano, ligue o Health Auto Export. O Modo Pouca Energia atrasa os envios.</p></li>
        <li><b>Quer ver agora?</b><p>Abra o Health Auto Export e deixe na tela por alguns instantes. Esta página busca o que chegou a cada 30 segundos.</p></li>
      </ol>
    </Painel>
  )
}

/** Envia com progresso: um export de anos passa fácil de 1 GB. */
function enviarArquivo(arquivo, aoAndar) {
  return new Promise((ok, falhou) => {
    const x = new XMLHttpRequest()
    x.open('POST', '/api/importar')
    x.setRequestHeader('X-Zay-Painel', '1')
    x.setRequestHeader('Content-Type', 'application/zip')
    x.upload.onprogress = e => e.lengthComputable && aoAndar(e.loaded / e.total)
    x.onerror = () => falhou(new Error('A conexão caiu no meio do envio. Pode mandar de novo: o que já entrou não se repete.'))
    x.onload = () => {
      let j = {}
      try { j = JSON.parse(x.responseText) } catch { /* resposta sem corpo */ }
      if (x.status < 300) ok(j)
      else falhou(new Error(j.erro || `HTTP ${x.status}`))
    }
    x.send(arquivo)
  })
}

export function Importar({ i }) {
  const [parte, setParte] = useState(null)
  const [feito, setFeito] = useState('')
  const [s, rodar] = useAcao()
  const escolher = e => {
    const arquivo = e.target.files[0]
    e.target.value = ''
    if (!arquivo) return
    setFeito('')
    rodar(async () => {
      setParte(0)
      try {
        const r = await enviarArquivo(arquivo, setParte)
        setFeito(r.duplicado ? 'Este arquivo já tinha sido importado.' : 'Recebido. A tradução leva alguns minutos e as telas se atualizam sozinhas.')
      } finally { setParte(null) }
    })
  }
  const pct = Math.round((parte || 0) * 100)
  return (
    <Painel i={i} titulo="Trazer o histórico" sub="os anos que já estão no app Saúde">
      <p className="sis-texto">No iPhone, abra <b>Saúde</b>, toque na sua foto e escolha <b>Exportar Todos os Dados de Saúde</b>. Depois envie aqui o <b>.zip</b> que ele gerar. Pode repetir quando quiser: nada se duplica.</p>
      <label className={`bt ct-arquivo ${s.indo ? 'off' : ''}`}>
        <Icone nome="importar" tamanho={16} /> {s.indo ? 'Enviando…' : 'Escolher o arquivo'}
        <input type="file" accept=".zip,application/zip" disabled={s.indo} onChange={escolher} />
      </label>
      {parte !== null && (
        <div className="ct-barra" role="progressbar" aria-label="Envio" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} /><span className="num">{pct}%</span>
        </div>
      )}
      {feito && <p className="rc-ok ct-feito" role="status"><Icone nome="ok" tamanho={16} /> {feito}</p>}
      {s.erro && <p className="rc-erro" role="alert">{s.erro}</p>}
    </Painel>
  )
}
