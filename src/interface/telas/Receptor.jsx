// RECEPTOR DO IPHONE (1.2) — o que era o painel HTML do servidor (/painel), agora tela do app,
// no tema e dentro da janela (padrão da família: diagnóstico é tela que lê JSON, nunca página
// gerada no servidor). Lê GET /api/receptor (vincular, código, recusas) e GET /api/resumo (envios),
// a cada 10 s. Gerar outro código: POST /api/parear/novo (só local, X-Zay-Painel).
import React, { useCallback, useEffect, useState } from 'react'
import { numero } from '../../nucleo/consultas.js'
import { useCentral } from '../contexto.js'
import { Painel } from '../pecas.jsx'
import { Icone } from '../icones.jsx'
import { Ic } from '../st/pecas.jsx'

const CAB = { 'X-Zay-Painel': '1' }

async function pegar(rota) {
  const r = await fetch(rota, { headers: CAB, cache: 'no-store' })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

/** '2026-11-15T15:58:14' ou '2026-11-15 15:58:14 -0300' → '15/11 15:58' */
function quando(t) {
  const m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(t || ''))
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : '—'
}

function Copiar({ texto, rotulo = 'copiar' }) {
  const [ok, setOk] = useState(false)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = texto
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setOk(true)
    setTimeout(() => setOk(false), 1300)
  }
  return <button type="button" className="rc-copiar" onClick={copiar}>{ok ? 'copiado' : rotulo}</button>
}

function LinhaCopia({ texto }) {
  return (
    <div className="rc-linha">
      <code>{texto}</code>
      <Copiar texto={texto} />
    </div>
  )
}

function Codigo({ r, novo, erro }) {
  const min = Math.max(1, Math.round((r.codigoRestante || 0) / 60))
  return (
    <>
      {r.codigo ? (
        <>
          <p>Vale por mais {min} min. Depois de 5 erros ele é bloqueado.</p>
          <div className="rc-codigo num" aria-label={`Código ${r.codigo.split('').join(' ')}`}>{r.codigo.slice(0, 3)} {r.codigo.slice(3)}</div>
        </>
      ) : (
        <>
          <p className="rc-erro">Código bloqueado depois de 5 tentativas erradas. Se foi você, gere outro.</p>
          <button type="button" className="bt bt-forte" onClick={novo}>Gerar novo código</button>
        </>
      )}
      {erro && <p className="rc-erro">{erro}</p>}
    </>
  )
}

/** Com o porteiro na frente (o app no servidor): um endereço só, com HTTPS, sem Firewall nem IP. */
function VincularPorNome({ r, novo, erro }) {
  return (
    <>
      <ol className="rc-passos">
        <li>
          <b>Ligue a Tailscale no iPhone</b>
          <p>E, nos ajustes dela, deixe a conexão sob demanda ligada: sem a Tailscale o iPhone não chega ao servidor, nem em casa.</p>
        </li>
        <li>
          <b>No Safari do iPhone, abra</b>
          <LinhaCopia texto={r.urlParearDns} />
        </li>
        <li><b>Digite o código</b><Codigo r={r} novo={novo} erro={erro} /></li>
        <li>
          <b>Toque em "Criar" em cada automação</b>
          <p>Apague antes, no Health Auto Export, as automações antigas (as do endereço do PC). Depois, em cada uma nova: <b>Export Existing Data → Manual Upload</b> de ontem até hoje.</p>
        </li>
      </ol>
      <details className="rc-manual">
        <summary>Prefiro configurar à mão</summary>
        <dl className="rc-campos">
          <div><dt>URL</dt><dd><LinhaCopia texto={r.urlEnvioDns} /></dd></div>
          <div><dt>Cabeçalho</dt><dd><LinhaCopia texto="X-Zay-Token" /></dd></div>
          <div><dt>Valor</dt><dd><LinhaCopia texto={r.token} /></dd></div>
        </dl>
      </details>
    </>
  )
}

function Vincular({ r, recarregar }) {
  const [erro, setErro] = useState('')
  const novo = async () => {
    setErro('')
    const resp = await fetch('/api/parear/novo', { method: 'POST', headers: CAB })
    if (!resp.ok) setErro('Muitas tentativas erradas na última hora: espere um pouco e gere de novo.')
    recarregar()
  }
  if (r.enderecoPublico) return <VincularPorNome r={r} novo={novo} erro={erro} />
  if (!r.naRede) {
    return <p className="sis-texto">Receptor fechado para a rede: ligue <code>receptor_na_rede</code> no health-config.json (bandeja → Abrir configurações) para o iPhone alcançar este PC.</p>
  }
  if (!r.ips.length) return <p className="sis-texto">Nenhuma rede local detectada: conecte o PC à mesma rede do iPhone.</p>
  return (
    <>
      {r.alcancado && <p className="rc-ok"><Icone nome="ok" tamanho={15} /> O iPhone já alcançou este PC por <b>{r.alcancado}</b>.</p>}
      <ol className="rc-passos">
        <li>
          <b>Liberar a porta no Firewall do Windows</b> <small className="fraco">(uma vez só)</small>
          <p>No PowerShell <b>como administrador</b>: libera só a porta {r.porta} e só para aparelhos da sua rede. Se o Windows perguntar, <b>Permitir acesso</b> (nunca Cancelar).</p>
          <LinhaCopia texto={r.regraFirewall} />
        </li>
        <li>
          <b>No Safari do iPhone, abra</b>
          {r.urlParearDns ? (
            <>
              <LinhaCopia texto={r.urlParearDns} />
              <p>É o nome deste PC na Tailscale: não muda com o roteador e vale fora de casa. O iPhone precisa estar com a <b>Tailscale ligada</b>.</p>
              <p className="fraco">Sem a Tailscale no iPhone, só em casa: <code>{r.urlParear}</code></p>
            </>
          ) : (
            <>
              <LinhaCopia texto={r.urlParear} />
              {r.urlParearNome && <p className="fraco">Se o IP mudar, tente pelo nome: <code>{r.urlParearNome}</code></p>}
            </>
          )}
        </li>
        <li>
          <b>Digite o código</b>
          <Codigo r={r} novo={novo} erro={erro} />
        </li>
        <li>
          <b>Toque em "Criar" em cada automação</b>
          <p>O Health Auto Export abre com a automação pronta (endereço, token e ajustes). Depois, em cada uma: <b>Export Existing Data → Manual Upload</b> de ontem até hoje.</p>
        </li>
      </ol>
      <details className="rc-manual">
        <summary>Prefiro configurar à mão</summary>
        <dl className="rc-campos">
          {r.urlEnvioDns && r.urlEnvioDns !== r.urlEnvio && <div><dt>URL por nome</dt><dd><LinhaCopia texto={r.urlEnvioDns} /></dd></div>}
          <div><dt>{r.urlEnvioDns && r.urlEnvioDns !== r.urlEnvio ? 'URL por IP' : 'URL'}</dt><dd><LinhaCopia texto={r.urlEnvio} /></dd></div>
          <div><dt>Cabeçalho</dt><dd><LinhaCopia texto="X-Zay-Token" /></dd></div>
          <div><dt>Valor</dt><dd><LinhaCopia texto={r.token} /></dd></div>
          <div><dt>Ajustes</dt><dd className="fraco">REST API · JSON · versão 2 · intervalo Default · métricas resumidas por hora</dd></div>
        </dl>
      </details>
    </>
  )
}

const STATUS = { ok: 'traduzido', pendente: 'na fila', erro: 'com erro' }

/** O Firewall do Windows deixa o iPhone chegar? (1.3.2: em 15/11 a regra ficou presa ao python.exe e
 *  nada entrou por horas, sem aviso). Só aparece quando BARRA — liberado, fica uma linha discreta. */
export function AvisoFirewall({ compacto }) {
  const [f, setF] = useState(null)
  const [conferindo, setConferindo] = useState(false)
  const ler = useCallback(async (novo = false) => {
    setConferindo(novo)
    try { setF(await pegar(`/api/firewall${novo ? '?novo=1' : ''}`)) } catch { /* sem receptor: a tela já diz */ }
    setConferindo(false)
  }, [])
  useEffect(() => {
    ler()
    const t = setInterval(() => ler(), 60000)
    return () => clearInterval(t)
  }, [ler])
  if (!f || !f.verificado) return null
  if (f.libera) {
    return compacto ? <p className="fraco rc-fw-ok"><Icone nome="ok" tamanho={14} /> Firewall do Windows: libera o iPhone.</p> : null
  }
  return (
    <div className="rc-fw" role="alert">
      <p className="rc-fw-tit"><Icone nome="alerta" tamanho={18} /> O Firewall do Windows está barrando o iPhone</p>
      <p>Nenhum envio consegue chegar: {f.motivo}. No PowerShell <b>como administrador</b>, rode:</p>
      <LinhaCopia texto={f.comando} />
      <div className="acoes-linha">
        <button type="button" className="bt" disabled={conferindo} onClick={() => ler(true)}>{conferindo ? 'Conferindo…' : 'Conferir de novo'}</button>
        <small className="fraco">Libera só a porta do receptor, só para aparelhos da sua rede. O app nunca mexe no Firewall sozinho.</small>
      </div>
    </div>
  )
}

export default function TelaReceptor() {
  const { ir } = useCentral()
  const [r, setR] = useState(null)
  const [res, setRes] = useState(null)
  const [falha, setFalha] = useState('')
  const recarregar = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([pegar('/api/receptor'), pegar('/api/resumo')])
      setR(a)
      setRes(b)
      setFalha('')
    } catch (e) {
      setFalha(String(e.message || e))
    }
  }, [])
  useEffect(() => {
    recarregar()
    const t = setInterval(recarregar, 10000)
    return () => clearInterval(t)
  }, [recarregar])
  const tot = res?.totais
  return (
    <div className="tela tela-receptor">
      <header className="tela-topo">
        <button type="button" className="st-link rc-voltar" onClick={() => ir('sistema')}><Ic nome="esq" tam={13} /> Sistema</button>
        <p className="rotulo-sis">Sistema · Receptor</p>
        <h2 className="tela-titulo">Receptor do iPhone</h2>
      </header>
      {falha && <p className="rc-erro">O receptor não respondeu ({falha}). Tentando de novo…</p>}
      <AvisoFirewall />
      {!r ? <p className="fraco">Consultando o receptor…</p> : (
        <>
          <div className="duas">
            <Painel i={0} titulo="Vincular o iPhone" sub="o código vale para um aparelho; 5 erros travam até gerar outro">
              <Vincular r={r} recarregar={recarregar} />
            </Painel>
            <Painel i={1} titulo="Visão geral" sub="tudo o que o banco guarda, desde o primeiro envio">
              {tot && (
                <dl className="sis-tabela">
                  <div><dt>Envios</dt><dd className="num">{numero(tot.recebimentos)}</dd></div>
                  <div><dt>Na fila</dt><dd className="num">{numero(tot.na_fila)}</dd></div>
                  <div><dt>Com erro</dt><dd className="num">{numero(tot.erros)}</dd></div>
                  <div><dt>Amostras</dt><dd className="num">{numero(tot.amostras)}</dd></div>
                  <div><dt>Métricas</dt><dd className="num">{numero(tot.metricas)}</dd></div>
                  <div><dt>Noites</dt><dd className="num">{numero(tot.noites)}</dd></div>
                  <div><dt>Trechos de sono</dt><dd className="num">{numero(tot.segmentos_sono)}</dd></div>
                  <div><dt>Treinos</dt><dd className="num">{numero(tot.treinos)}</dd></div>
                  <div><dt>Eventos</dt><dd className="num">{numero(tot.eventos)}</dd></div>
                </dl>
              )}
            </Painel>
          </div>
          {r.recusas.length > 0 && (
            <Painel i={2} titulo="Envios recusados" sub="desde que o app abriu · quem tentou mandar e por quê">
              <ul className="rc-envios">
                {r.recusas.map((x, k) => (
                  <li key={k}><span className="num">{quando(x.quando)}</span><span className="rc-tag erro">{x.codigo}</span><span>{x.motivo}</span><small className="fraco">{x.origem}</small></li>
                ))}
              </ul>
            </Painel>
          )}
          <Painel i={3} titulo="Últimos envios" sub="o que o Health Auto Export mandou, do mais novo para o mais antigo">
            {!res?.recebimentos?.length ? <p className="fraco">Nenhum envio ainda.</p> : (
              <ul className="rc-envios">
                {res.recebimentos.map(x => {
                  const c = x.contagens || {}
                  const nome = (x.cabecalhos || {})['automation-name'] || 'export do app Saúde / sem automação'
                  const resumo = [c.amostras && `${numero(c.amostras)} amostras`, c.segmentos_sono && `${numero(c.segmentos_sono)} trechos de sono`,
                    c.noites_sono && `${numero(c.noites_sono)} noites`, c.treinos && `${numero(c.treinos)} treinos`, c.eventos && `${numero(c.eventos)} eventos`].filter(Boolean).join(' · ')
                  return (
                    <li key={x.id}>
                      <span className="num">{quando(x.recebido_em)}</span>
                      <span className={`rc-tag ${x.status}`}>{STATUS[x.status] || x.status}</span>
                      <span className="rc-nome">{String(nome).replace(/^Zay Health - /, '')}</span>
                      <small className="fraco">{resumo || `${numero(x.bytes / 1024)} KB`}{x.erro ? ` · ${x.erro}` : ''}</small>
                    </li>
                  )
                })}
              </ul>
            )}
          </Painel>
        </>
      )}
    </div>
  )
}
