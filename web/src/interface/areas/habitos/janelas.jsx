// "Metas dos anéis": o Health Auto Export não manda as metas do relógio, só o quanto foi feito, então a pessoa as copia
// aqui. Valem da data escolhida em diante, uma por data. O que foi digitado e não salvo fica no rascunho.
import React, { useState } from 'react'
import { B, Campo, Texto } from '../../controles.jsx'
import { CampoData } from '../../campo-data.jsx'
import { fecharEsta, useGravar } from '../../acao.js'
import { dataCurta, numero } from '../../leituras/base.js'
import { soDigitos } from '../../leituras/texto.js'
import { acoes, useLoja } from '../../loja.js'
import { useRascunho } from '../../../nucleo/rascunho.js'
import { ANEIS, aneis, metasDoRelogioAte } from './leituras.js'

const DESDE_MIN = '2015-01-01'
const faixa = d => `de ${numero(d.de)} a ${numero(d.ate)}`
const vale = (d, txt) => { const n = Number(txt); return txt !== '' && n >= d.de && n <= d.ate }

/** As metas de agora como ponto de partida. `desde: null` é "hoje", o do calendário: a data só se fixa quando alguém a escolhe,
 *  senão o rascunho aberto na véspera gravaria no dia que já virou. '' é uma data ainda pela metade. */
function deAgora(e) {
  const { lista } = aneis(e)
  return { desde: null, ...Object.fromEntries(ANEIS.map((d, k) => [d.meta, lista[k].meta ? String(lista[k].meta) : ''])) }
}
/** O que a data escolhida faz com as metas que já existem. */
function dicaDaData(e, desde) {
  if (e.diario.metasAneis.some(m => m.desde === desde)) return 'Você já pôs metas nesta data: salvar troca as de lá.'
  const relogio = metasDoRelogioAte(e)
  return relogio && desde && desde <= relogio ? `O relógio mandou metas até ${dataCurta(relogio, e.real)}. Nos dias em que ele manda, valem as dele.` : undefined
}

function MetasAneis({ n }) {
  const e = useLoja()
  const [f, por, largar] = useRascunho('hab-metas', () => deAgora(e))
  const [, abrir, fechar] = useRascunho('hab-metas-aberto', false)
  const [conferir, setConferir] = useState(false)
  const { indo, erro, setErro, gravar } = useGravar()
  const desde = f.desde === null ? e.real : f.desde
  const mudar = m => { por({ ...f, ...m }); abrir(true); setErro('') }
  const esquecer = () => { largar(); fechar() }
  const salvar = async ev => {
    ev.preventDefault()
    if (indo) return
    if (!desde || !ANEIS.every(d => vale(d, f[d.meta]))) { setConferir(true); return }
    const metas = { desde, ...Object.fromEntries(ANEIS.map(d => [d.meta, Number(f[d.meta])])) }
    // recusou ou caiu a rede: a janela continua aberta, com tudo digitado e o porquê embaixo
    if (await gravar(() => acoes.metaAneis(metas)) === null) return
    esquecer()
    fecharEsta(n)
  }
  return (
    <form className="z-form" onSubmit={salvar} noValidate>
      <p className="z-p">Copie as metas do app Fitness, no iPhone, em Resumo e depois Anéis. O envio do iPhone traz o quanto você fez, mas não as metas.</p>
      <div className="hab-metas-c">
        {ANEIS.map(d => (
          <Campo key={d.id} rotulo={d.nome} dica={faixa(d)} erro={conferir && !vale(d, f[d.meta]) ? `Use um número ${faixa(d)}.` : null}>
            {(id, a) => <Texto id={id} {...a} un={d.un} valor={f[d.meta]} inputMode="numeric" enterKeyHint="done" onChange={v => mudar({ [d.meta]: soDigitos(v, 4) })} />}
          </Campo>
        ))}
      </div>
      <CampoData rotulo="Valem a partir de" min={DESDE_MIN} max={e.real} valor={desde} aoMudar={d => mudar({ desde: d })} dica={dicaDaData(e, desde)}
        erro={conferir && !desde ? 'Preencha a data a partir de quando as metas valem.' : null} />
      {erro && <p className="z-erro" role="alert">{erro}</p>}
      <footer>
        <B tom="texto" disabled={indo} onClick={() => { esquecer(); acoes.fechar() }}>Cancelar</B>
        <B tom="cheio" tipo="submit" disabled={indo}>{indo ? 'Salvando…' : 'Salvar metas'}</B>
      </footer>
      <Trocas />
      <p className="z-p z-fraco">Importar um export novo do app Saúde também atualiza as metas do relógio.</p>
    </form>
  )
}

/** As metas que a pessoa já pôs, da mais nova à mais velha. Remover tem volta: o recado oferece Desfazer. */
function Trocas({ n = 5 }) {
  const e = useLoja()
  const [tudo, setTudo] = useState(false)
  const lista = [...e.diario.metasAneis].reverse()
  if (!lista.length) return null
  return (
    <section>
      <h3>Metas que você já pôs</h3>
      <ul className="z-lista hab-trocas">
        {(tudo ? lista : lista.slice(0, n)).map(m => (
          <li key={m.desde}>
            <span><b>{numero(m.moverMeta)} kcal, {m.exercicioMeta} min, {m.emPeMeta} h</b><small>desde {dataCurta(m.desde, e.real)}</small></span>
            <B tom="texto" icone="lixo" aria-label={`Remover as metas de ${dataCurta(m.desde, e.real)}`} onClick={() => acoes.apagarMetaAneis(m.desde)} />
          </li>
        ))}
      </ul>
      {lista.length > n && <B tom="texto" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver as ${lista.length} trocas`}</B>}
    </section>
  )
}

export default { aneis: j => ({ titulo: 'Metas dos anéis', corpo: <MetasAneis n={j.n} /> }) }
