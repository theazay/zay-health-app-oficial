// DETALHAR A REFEIÇÃO: buscar na tabela ou nos alimentos da pessoa, somar por porção, acertar as gramas, cadastrar o que falta.
// Tudo aqui mora DENTRO do formulário da refeição: por isso o Enter é tratado campo a campo e nunca envia a refeição sem querer.
import React, { useEffect } from 'react'
import { B, Campo, Texto } from '../../controles.jsx'
import Icone from '../../icones.jsx'
import { colado, numero, totaisDe } from '../../leituras/base.js'
import { acoes, novoId, useLoja } from '../../loja.js'
import { useGravar } from '../../acao.js'
import { MAX_ITENS, NOVO, achar, alimentoDe, doAlimento, escreverGramas, lerAlimento, porPorcao, somarItem } from './itens.js'

const APROXIMADOS = 'Valores aproximados por 100\u00a0g (ordem de grandeza das tabelas de composição, como a TACO); '
  + 'preparo e marca mudam o número. Para precisão, cadastre com o rótulo.'
const semEnviar = fazer => ev => {
  if (ev.key !== 'Enter') return
  ev.preventDefault()
  if (fazer) fazer()
}

/* ------------------------------------------------ os que já entraram */
function Item({ item, porcoes, escrever, porcao, tirar }) {
  return (
    <li>
      <span className="ali-i-n"><b>{item.nome}</b><small className="n">{numero(item.kcal)} kcal</small></span>
      <Texto valor={item.txt ?? String(item.gramas).replace('.', ',')} onChange={escrever} numerico un="g" maxLength={6}
        enterKeyHint="done" onKeyDown={semEnviar()} aria-label={`Gramas de ${item.nome}`} />
      <B tom="texto" icone="lixo" aria-label={`Tirar ${item.nome}`} onClick={tirar} />
      {porcoes.length > 0 && (
        <span className="ali-i-p">
          {porcoes.map(p => (
            <button key={p.rotulo} type="button" aria-label={`${p.rotulo} de ${item.nome}, ${numero(p.gramas)} g`} onClick={() => porcao(p.gramas)}>
              {p.rotulo}<small className="n">{numero(p.gramas)} g</small>
            </button>
          ))}
        </span>
      )}
    </li>
  )
}
function Itens({ itens, mudar, meus }) {
  const t = totaisDe([{ itens }])
  return (
    <>
      <ul className="z-itens">
        {itens.map((i, k) => (
          <Item key={`${i.alimento || i.nome}-${k}`} item={i} porcoes={(alimentoDe(i.alimento, meus) || {}).porcoes || []}
            escrever={txt => mudar(xs => escreverGramas(xs, k, txt, meus))}
            porcao={g => mudar(xs => porPorcao(xs, k, g, meus))}
            tirar={() => mudar(xs => xs.filter((_, q) => q !== k))} />
        ))}
      </ul>
      <p className="z-p ali-total" aria-live="polite">
        <b className="n">{numero(t.kcal)} kcal</b>
        {[['proteína', t.prot], ['carboidrato', t.carb], ['gordura', t.gord]].map(([nome, g]) => <span key={nome}>{colado(`${nome} ${numero(g)} g`)}</span>)}
      </p>
    </>
  )
}

/* ------------------------------------------------ a busca */
function Achado({ a, somar, corrigir }) {
  const porcoes = [...a.porcoes, { rotulo: '100 g', gramas: 100, so: true }]
  return (
    <li>
      <span className="ali-a-n"><b>{a.nome}</b><small className="n">{colado(`${numero(a.kcal)} kcal em 100 g${a.meu ? ', cadastrado por você' : ''}`)}</small></span>
      {a.meu && (
        <span className="ali-a-m">
          <B tom="texto" icone="lapis" aria-label={`Corrigir ${a.nome}`} onClick={corrigir} />
          <B tom="texto" icone="lixo" aria-label={`Apagar ${a.nome} dos seus alimentos`} onClick={() => acoes.apagarAlimento(a.id)} />
        </span>
      )}
      <div className="ali-a-p">
        {porcoes.map(p => (
          <button key={p.rotulo} type="button" onClick={() => somar(a, p.gramas)}
            aria-label={`Somar ${a.nome}: ${p.rotulo}${p.so ? '' : `, ${numero(p.gramas)} g`}`}>
            <Icone n="mais" t={14} />{p.rotulo}{!p.so && <small className="n">{numero(p.gramas)} g</small>}
          </button>
        ))}
      </div>
    </li>
  )
}

/* ------------------------------------------------ cadastrar */
function FormAlimento({ f, mudar, pronto, fechar, ocupar }) {
  const { indo, erro, setErro, gravar } = useGravar()
  useEffect(() => { ocupar(indo); return () => ocupar(false) }, [indo])
  const errado = erro && erro.campo ? erro : null
  const titulo = f.id ? 'Corrigir alimento' : 'Cadastrar alimento'
  const guardar = async () => {
    const x = lerAlimento(f)
    if (x.erro) { setErro(x.erro); return }
    const a = await gravar(() => acoes.alimento({ ...x.alimento, id: f.id || f.novo }))      // tocar de novo guarda o mesmo, e não outro igual
    if (!a) return
    pronto(a, f.id ? null : x.gramas)
  }
  const campo = (id, rotulo, un, resto) => (
    <Campo rotulo={rotulo} erro={errado && errado.campo === id ? errado.texto : null}>
      {(i, aria) => (
        <Texto id={i} {...aria} valor={f[id]} onChange={v => { mudar({ [id]: v }); setErro('') }}
          numerico={!!un} un={un} maxLength={un ? 6 : 80} enterKeyHint="done" {...resto} />
      )}
    </Campo>
  )
  return (
    <div className="ali-novo" role="group" aria-label={titulo} onKeyDown={ev => { if (ev.target.tagName === 'INPUT') semEnviar(guardar)(ev) }}>
      <h3>{titulo}</h3>
      {campo('nome', 'Nome')}
      <p className="z-p z-fraco">Do rótulo, em 100 g:</p>
      <div className="z-quatro">
        {campo('kcal', 'Calorias', 'kcal')}{campo('prot', 'Proteína', 'g')}{campo('carb', 'Carboidrato', 'g')}{campo('gord', 'Gordura', 'g')}
      </div>
      <div className="ali-porcao">
        {campo('porcao', 'Porção (opcional)', null, { maxLength: 40, placeholder: 'fatia' })}{campo('porcaoG', 'Peso da porção', 'g')}
      </div>
      {erro && !errado && <p className="z-erro" role="alert">{erro}</p>}
      <footer>
        <B tom="texto" disabled={indo} onClick={fechar}>Cancelar</B>
        <B tom="cheio" disabled={indo} onClick={guardar}>{indo ? 'Guardando…' : f.id ? 'Guardar' : 'Guardar e somar'}</B>
      </footer>
    </div>
  )
}

/**
 * `f`: o rascunho da refeição, que guarda também o que se busca (`busca`) e o alimento sendo cadastrado (`cadastro`): vão com ela para onde ela for.
 * `mudar(fazer)`: muda o rascunho. `receber(fazer)`: idem, também com a janela já fechada. `ocupar(sim)`: há um alimento a caminho dela.
 */
export function Detalhe({ f, mudar, receber, ocupar }) {
  const e = useLoja()
  const meus = e.diario.alimentos
  const { itens, busca: termo = '', cadastro = null } = f
  const cheio = itens.length >= MAX_ITENS
  const achados = achar(termo, meus)
  const comItem = (x, a, g) => ({ ...x, itens: somarItem(x.itens, a, g), busca: '' })
  const somar = (a, g) => mudar(x => comItem(x, a, g))
  const abrirCadastro = c => mudar(x => ({ ...x, cadastro: { ...c, novo: novoId() } }))
  const fecharCadastro = () => mudar(x => ({ ...x, cadastro: null }))
  // a janela pode ter sido fechada e aberta de novo enquanto guardava: se já se escreve outro alimento, ele fica
  const guardou = (a, g) => receber(x => ({ ...(g ? comItem(x, a, g) : x), cadastro: x.cadastro && x.cadastro.novo !== cadastro.novo ? x.cadastro : null }))
  const escrito = termo.trim()
  return (
    <section className="ali-det" aria-label="Alimentos da refeição">
      {itens.length > 0 && <Itens itens={itens} mudar={fazer => mudar(x => ({ ...x, itens: fazer(x.itens) }))} meus={meus} />}
      {cadastro ? (
        <FormAlimento f={cadastro} mudar={m => mudar(x => ({ ...x, cadastro: { ...x.cadastro, ...m } }))} ocupar={ocupar} fechar={fecharCadastro} pronto={guardou} />
      ) : (
        <>
          <div>
            <Campo rotulo="Buscar alimento" dica={cheio ? `Uma refeição leva até ${MAX_ITENS} alimentos.` : null}>
              {(id, aria) => (
                <Texto id={id} {...aria} valor={termo} onChange={t => mudar(x => ({ ...x, busca: t }))} disabled={cheio}
                  enterKeyHint="search" placeholder="arroz, banana, frango…" onKeyDown={semEnviar()} />
              )}
            </Campo>
          </div>
          {!cheio && (
            <ul className="z-achados" aria-label={escrito ? 'Alimentos encontrados' : 'Seus alimentos'}>
              {achados.map(a => <Achado key={a.id} a={a} somar={somar} corrigir={() => abrirCadastro(doAlimento(a))} />)}
              {escrito && !achados.length && <li className="nada">Nada com “{escrito}” na tabela nem nos seus alimentos.</li>}
            </ul>
          )}
          <B icone="mais" className="ali-cad" disabled={cheio} onClick={() => abrirCadastro({ ...NOVO, nome: escrito })}>
            {escrito ? `Cadastrar “${escrito}”` : 'Cadastrar alimento'}
          </B>
        </>
      )}
      <p className="z-p z-fraco">{APROXIMADOS}</p>
    </section>
  )
}
