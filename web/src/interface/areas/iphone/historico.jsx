// TRAZER O HISTÓRICO: o arquivo que o app Saúde exporta, com o progresso, cancelar e o que aconteceu. O envio mora em envio.js.
import React, { useRef } from 'react'
import { B, Bloco } from '../../controles.jsx'
import { cancelarEnvio, enviando, enviarHistorico, useEnvio } from './envio.js'
import { noIphone } from './aparelho.js'
import { porCento, tamanho } from './leituras.js'
import { Erro, Feito } from './pecas.jsx'

function Progresso({ s }) {
  const pct = porCento(s)
  const guardando = s.fase === 'guardando'
  return (
    <div className="ip-envio">
      <p><b>{guardando ? 'Conferindo o arquivo…' : `${pct}%`}</b><span>{guardando ? 'chegou inteiro' : `${tamanho(s.enviado)} de ${tamanho(s.total)}`}</span></p>
      <div className="ip-barra" role="progressbar" aria-label="Envio do histórico" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <small>{noIphone() ? 'Deixe o Zay Health aberto na tela até terminar.' : 'Pode usar o resto do app. Só não feche a janela até terminar.'}</small>
      {!guardando && <B onClick={cancelarEnvio}>Cancelar o envio</B>}
    </div>
  )
}

export function Historico() {
  const s = useEnvio()
  const arquivo = useRef(null)
  const escolher = ev => {
    const f = ev.target.files[0]
    ev.target.value = ''                                     // o mesmo arquivo pode ser escolhido de novo depois de um erro
    if (f) enviarHistorico(f)
  }
  return (
    <Bloco titulo="Trazer o histórico" texto="Os anos que já estão no app Saúde.">
      <p className="z-p">
        No iPhone, abra <b>Saúde</b>, toque na sua foto e escolha <b>Exportar Todos os Dados de Saúde</b>. Depois envie aqui o <b>.zip</b> que ele
        gerar. Pode repetir quando quiser: nada se duplica.
      </p>
      {enviando(s) ? <Progresso s={s} /> : <B icone="baixar" onClick={() => arquivo.current.click()}>Escolher o arquivo .zip</B>}
      <input ref={arquivo} type="file" accept=".zip,application/zip" hidden aria-label="O arquivo .zip do app Saúde" onChange={escolher} />
      {s.fase === 'feito' && <Feito>{s.texto}</Feito>}
      {s.fase === 'cancelado' && <p className="z-p z-fraco" role="status">{s.texto}</p>}
      {s.fase === 'erro' && <Erro>{s.texto}</Erro>}
    </Bloco>
  )
}
