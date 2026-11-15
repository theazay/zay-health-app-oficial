// SISTEMA — a recepção (o que chegou e quando), vincular o iPhone e o histórico (pelo painel
// do receptor, em /painel), a IA, iniciar com o Windows, a aparência e o Sobre.
import React, { useEffect, useState } from 'react'
import { useCentral, TEMAS, temaValido } from '../contexto.js'
import { diaComAno } from '../dados.js'
import { numero } from '../../nucleo/consultas.js'
import { ZAY_HEALTH_VERSAO, HISTORICO, PROJETO, OWNER, CO_OWNERS } from '../../nucleo/versao.js'
import { Painel } from '../pecas.jsx'
import { Icone } from '../icones.jsx'
import { PainelIA } from './AlertaIA.jsx'

const CAB = { 'Content-Type': 'application/json', 'X-Zay-Painel': '1' }

/** '2026-11-15T15:58:14' → '15 nov, 15:58' (o receptor grava na hora local do PC) */
function quandoDe(iso) {
  const g = String(iso || '')
  return g.length >= 16 ? `${diaComAno(g.slice(0, 10))}, ${g.slice(11, 16)}` : '—'
}

function Recepcao({ i }) {
  const { app } = useCentral()
  const { dias, listaNoites, dados, hoje, recepcao, atualizando } = app
  const comFases = listaNoites.filter(n => !n.soNaCama).length
  const ok = !recepcao.foraDoAr
  return (
    <Painel i={i} titulo="Recepção" sub="o iPhone envia pela rede de casa; nada passa por nuvem">
      <div className="sis-estado">
        <span className={`sis-luz ${ok ? 'ok' : ''}`} />
        <div>
          <p className="sis-grande">{!ok ? 'Receptor fora do ar' : atualizando ? 'Lendo o envio novo…' : 'Receptor no ar'}</p>
          <p className="fraco">
            último envio do iPhone: <b className="num">{quandoDe(recepcao.ultimoEnvio)}</b>
            {recepcao.naFila > 0 && <> · <b className="num">{numero(recepcao.naFila)}</b> na fila de tradução</>}
          </p>
        </div>
      </div>
      <dl className="sis-tabela">
        <div><dt>Dias com dado</dt><dd className="num">{numero(dias.length)}</dd></div>
        <div><dt>Primeiro dia</dt><dd className="num">{diaComAno(dias[0])}</dd></div>
        <div><dt>Noites</dt><dd className="num">{numero(listaNoites.length)} <small className="fraco">({numero(comFases)} com fases)</small></dd></div>
        <div><dt>Treinos</dt><dd className="num">{numero((dados.treinos || []).length)}</dd></div>
        <div><dt>Eventos do relógio</dt><dd className="num">{numero((dados.eventos || []).length)}</dd></div>
        <div><dt>Dia mais recente</dt><dd className="num">{diaComAno(hoje)}</dd></div>
      </dl>
      <p className="fraco sis-nota">A tela confere a cada 30 segundos e se atualiza sozinha quando chega envio novo.
        A noite costuma chegar horas depois do resto: o relógio passa o sono ao iPhone quando termina de processar.</p>
    </Painel>
  )
}

function Vincular({ i }) {
  return (
    <Painel i={i} titulo="Vincular o iPhone" sub="o código vale para um aparelho; 5 erros travam até gerar outro">
      <p className="sis-texto">O código de 6 dígitos, o link que cria as automações no Health Auto Export, os envios
        recusados e os cabeçalhos de cada envio ficam no <b>painel do receptor</b>.</p>
      <div className="acoes-linha">
        <a className="bt bt-forte" href="/painel" target="_blank" rel="noopener noreferrer">
          <Icone nome="celular" tamanho={16} /> Abrir o painel do receptor
        </a>
      </div>
    </Painel>
  )
}

function Historico({ i }) {
  return (
    <Painel i={i} titulo="Importar o histórico" sub="o export.zip do app Saúde (Perfil → Exportar todos os dados de saúde)">
      <ol className="sis-lista">
        <li>No iPhone, app Saúde → foto do perfil → <b>Exportar todos os dados de saúde</b>; mande o zip para este PC.</li>
        <li>Na pasta do Zay Health, rode <code className="num">python importador.py export.zip</code> (pode ser com o receptor no ar).</li>
        <li>O arquivo é lido nesta máquina e não sai dela. Quando terminar, esta tela se atualiza sozinha.</li>
      </ol>
    </Painel>
  )
}

function IniciarComWindows({ i }) {
  const [e, setE] = useState(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => {
    fetch('/api/inicio', { headers: { 'X-Zay-Painel': '1' } })
      .then(r => (r.ok ? r.json() : null)).then(setE).catch(() => setE(null))
  }, [])
  const trocar = async () => {
    setAviso('')
    try {
      const r = await fetch('/api/inicio', { method: 'POST', headers: CAB, body: JSON.stringify({ ligado: !e.ligado }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`)
      setE(j)
      setAviso(j.ligado ? 'Ligado: no próximo login do Windows o receptor sobe sozinho, sem janela.' : 'Desligado: o receptor só sobe quando você abrir o Zay Health.')
    } catch (err) {
      setAviso(String(err.message || err))
    }
  }
  return (
    <Painel i={i} titulo="Iniciar com o Windows" sub="opcional · desligado por padrão">
      {!e ? <p className="fraco">Consultando o receptor…</p> : !e.disponivel ? (
        <p className="fraco">Não achei a pasta Inicializar do Windows neste usuário.</p>
      ) : (
        <div className="sis-ia-ligar">
          <button type="button" role="switch" aria-checked={!!e.ligado} aria-label="Iniciar com o Windows"
            className={`sis-chave ${e.ligado ? 'on' : ''}`} onClick={trocar}>
            <i aria-hidden="true" />
          </button>
          <div>
            <b>{e.ligado ? 'Ligado' : 'Desligado'}</b>
            <p>Com isto ligado, o receptor sobe sozinho quando você entra no Windows (sem janela e sem abrir o navegador),
              e o iPhone sempre tem para onde mandar. Sem ele, o dia só entra depois que você abrir o Zay Health.</p>
          </div>
        </div>
      )}
      {aviso && <p className="sis-aviso" role="status">{aviso}</p>}
    </Painel>
  )
}

function Aparencia({ i }) {
  const { app, trocarTema } = useCentral()
  const tema = temaValido(app.pref.fusaoTema)
  return (
    <Painel i={i} titulo="Aparência" sub="o tema da família vale para o app inteiro">
      <div className="sis-temas" role="radiogroup" aria-label="Tema">
        {TEMAS.map(t => (
          <button key={t.id} type="button" role="radio" aria-checked={tema === t.id}
            className={`tema-op ${tema === t.id ? 'on' : ''}`} onClick={() => trocarTema(t.id)}>
            <span className="tema-amostra" data-am={t.id} aria-hidden="true"><i className="am-painel" /><i className="am-acento" /><i className="am-cor2" /></span>
            <span className="tema-txt"><span className="tema-nome">{t.nome}</span><small>{t.sub}</small></span>
            {tema === t.id && <Icone nome="ok" tamanho={16} />}
          </button>
        ))}
      </div>
    </Painel>
  )
}

function Sobre({ i }) {
  const [todas, setTodas] = useState(false)
  const lista = todas ? HISTORICO : HISTORICO.slice(0, 1)
  return (
    <Painel i={i} titulo="Sobre" sub={`Zay Health ${ZAY_HEALTH_VERSAO} · o sétimo app da família Zay`}>
      <dl className="sis-tabela">
        <div><dt>Versão</dt><dd className="num">{ZAY_HEALTH_VERSAO}</dd></div>
        <div><dt>Owner</dt><dd><a className="sis-link" href={OWNER.github} target="_blank" rel="noopener noreferrer">{OWNER.nome}</a></dd></div>
        {CO_OWNERS.length > 0 && (
          <div><dt>Co-owners e devs</dt><dd>{CO_OWNERS.map((c, k) => (
            <React.Fragment key={c.github}>{k > 0 && ', '}<a className="sis-link" href={c.github} target="_blank" rel="noopener noreferrer">{c.nome}</a></React.Fragment>
          ))}</dd></div>
        )}
        <div><dt>GitHub do projeto</dt><dd><a className="sis-link" href={PROJETO} target="_blank" rel="noopener noreferrer">zay-health-app</a></dd></div>
      </dl>
      <div className="sis-historico">
        {lista.map(v => (
          <section key={v.versao}>
            <h4><span className="num">{v.versao}</span> · {v.titulo} <small className="fraco num">{v.data}</small></h4>
            <ul className="sis-lista">{v.itens.map((t, k) => <li key={k}>{t}</li>)}</ul>
          </section>
        ))}
        {HISTORICO.length > 1 && (
          <button type="button" className="st-link" onClick={() => setTodas(x => !x)}>
            {todas ? 'só a versão atual' : `ver as ${HISTORICO.length - 1} versões anteriores`}
          </button>
        )}
      </div>
    </Painel>
  )
}

export default function TelaSistema() {
  return (
    <div className="tela tela-sistema">
      <header className="tela-topo">
        <p className="rotulo-sis">Sistema</p>
        <h2 className="tela-titulo">Recepção, IA, aparência e sobre</h2>
      </header>
      <div className="duas">
        <Recepcao i={0} />
        <Vincular i={1} />
      </div>
      <div className="duas">
        <Historico i={2} />
        <IniciarComWindows i={3} />
      </div>
      <PainelIA i={4} />
      <Aparencia i={5} />
      <div className="duas">
        <Painel i={6} titulo="De onde vem a prontidão" sub="transparência da nota">
          <ul className="sis-lista">
            <li>Compara o dia com os <b>28 dias anteriores</b> dele mesmo (mediana e desvio robusto), não com tabela de população.</li>
            <li>Sete medidas somam ou tiram pontos a partir de 68: HRV (variabilidade da frequência cardíaca), FC em repouso, sono, sono reparador, respiração, temperatura do pulso e esforço de ontem.</li>
            <li>Sem pelo menos duas entre HRV, FC em repouso e sono, diz <b>sem dados</b> em vez de inventar nota.</li>
            <li>É uma medida do app para o dia a dia, não um diagnóstico.</li>
          </ul>
        </Painel>
        <Sobre i={7} />
      </div>
    </div>
  )
}
