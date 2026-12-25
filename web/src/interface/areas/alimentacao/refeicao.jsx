// REGISTRAR OU EDITAR UMA REFEIÇÃO. O caminho curto é escrever o que comeu e tocar em Registrar; detalhar é opcional.
// O que foi digitado fica no rascunho enquanto a pessoa não salva nem cancela: fechar sem querer não perde nada.
import React, { useEffect, useRef, useState } from 'react'
import { mesmos } from '../../../nucleo/igual.js'
import { aoEsquecer } from '../../../nucleo/ponte.js'
import { guardarRascunho, largarRascunho, lerRascunho, useRascunho } from '../../../nucleo/rascunho.js'
import { B, Campo, CampoHora, Fichas, Texto, Vazio, horaValida } from '../../controles.jsx'
import { PORCOES, TIPOS_REFEICAO, dataCurta, plural, relogioDe, tipoPelaHora } from '../../leituras/base.js'
import { acoes, estado, novoId, useLoja } from '../../loja.js'
import { Detalhe } from './alimentos.jsx'
import { fecharEsta, useGravar } from '../../acao.js'
import { itemRuim, paraServidor } from './itens.js'

const TIPOS = TIPOS_REFEICAO.map(t => ({ id: t.id, nome: t.rotulo }))
const TAMANHOS = PORCOES.map(p => ({ id: p.id, nome: p.rotulo }))
const QUALIDADE = ['Muito fraca', 'Fraca', 'Mais ou menos', 'Boa', 'Muito boa']
const MAX_TEXTO = 300
const MEIO_DIA = '12:00'
/** Enter registra; com Shift quebra a linha. O Enter que fecha um acento aberto não é nenhum dos dois (o Safari só o conta pelo 229). */
export const enterRegistra = ev => ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing && ev.keyCode !== 229
const minutosDe = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

export function refeicaoNova(e, { tipoRef, hora } = {}) {
  const h = hora || (e.agoraMin === null ? MEIO_DIA : relogioDe(e.agoraMin))
  return { hora: h, tipo: tipoRef || tipoPelaHora(minutosDe(h)), descricao: '', porcao: 'normal', qualidade: null, detalhar: false, itens: [] }
}
export const refeicaoGravada = r => ({
  hora: r.hora, tipo: r.tipo, descricao: r.descricao || '', porcao: r.porcao ?? null, qualidade: r.qualidade ?? null,
  detalhar: (r.itens || []).length > 0, itens: r.itens || [],
})
/** Há um alimento sendo cadastrado, ou corrigido, com algo escrito? */
const cadastrando = f => Object.entries(f.cadastro || {}).some(([k, v]) => k !== 'novo' && v !== '')
/** O que impede de gravar: { campo, texto }, ou null. */
export function faltaNaRefeicao(f) {
  if (!horaValida(f.hora)) return { campo: 'hora', texto: 'Escreva a hora no formato 12:30.' }
  const ruim = f.detalhar && itemRuim(f.itens)
  if (ruim) return { campo: 'itens', texto: `Confira as gramas de ${ruim}: de 0,1 a 5.000.` }
  if (f.detalhar && cadastrando(f)) return { campo: 'cadastro', texto: 'Guarde ou cancele o alimento que você está cadastrando.' }
  if (!f.descricao.trim() && !(f.detalhar && f.itens.length)) return { campo: 'descricao', texto: 'Diga o que comeu, ou detalhe os alimentos.' }
  return null
}

/** O que vai para o servidor. Com o detalhe fechado, os alimentos ficam só no rascunho; a busca e o cadastro de alimento, sempre. */
const paraEnviar = ({ detalhar, itens, busca, cadastro, ...f }) => ({ ...f, descricao: f.descricao.trim(), itens: detalhar ? paraServidor(itens) : [] })
const gravada = id => estado().diario.refeicoes.find(x => x.id === id)
const comoEsta = id => JSON.stringify(gravada(id))
const igual = (a, b) => mesmos(paraEnviar(a), paraEnviar(b))
const chaveDe = (id, dia) => `ali-ref:${id || 'nova'}:${dia}`
/** O rascunho `r` diz outra coisa que a refeição gravada com o id dele, ou tem um alimento pela metade? */
const difere = (r, g) => cadastrando(r) || !igual(r, { id: r.id, ...refeicaoGravada(g) })

/* ------------------------------------------------ de quem é o rascunho */
/** As refeições novas que esta página mandou gravar: id → { n: a janela que mandou, f: o que ela mandou, foi: já gravou }. Quem não gravou sai daqui,
 *  e quem gravou e ficou com texto a mais no rascunho também: dali em diante ele é edição dela, e não outra. */
const mandadas = new Map()
const noAr = id => mandadas.has(id) && !mandadas.get(id).foi
/** As que não gravaram e já não têm o lugar da nova: voltam para ele no próximo formulário que abrir, se estiver vago. [[chave, f]] */
let semLugar = []
/** As edições com algo escrito e não salvo: id → dia. Se a refeição deixar de existir (Desfazer), o que se escreveu volta a ser de uma nova. */
const edicoes = new Map()
/** Como abriu a nova que está no lugar: chave → ela. Enquanto o rascunho disser o mesmo, ninguém escreveu nada nela. */
const inicios = new Map()
aoEsquecer(() => { mandadas.clear(); edicoes.clear(); inicios.clear(); semLugar = [] })
const semNada = r => !r.itens.length && !(r.busca || '').trim() && !cadastrando(r)
const intocada = (chave, r) => { const i = inicios.get(chave); return !!i && semNada(r) && igual({ ...r, id: i.id }, i) }
const emBranco = (chave, r) => intocada(chave, r) || (semNada(r) && !r.descricao.trim() && r.qualidade === null)
const orfa = dia => [...edicoes].find(([id, d]) => d === dia && !gravada(id) && !noAr(id) && lerRascunho(chaveDe(id, d)))
const naFila = chave => semLugar.findIndex(([c, f]) => c === chave && !gravada(f.id))

/** Há uma refeição nova pela metade? A que já foi gravada não conta, nem o formulário em que nada se escreveu. */
export const pelaMetade = dia => {
  const chave = chaveDe(null, dia)
  const r = lerRascunho(chave)
  return (!!r && !gravada(r.id) && !intocada(chave, r)) || naFila(chave) >= 0 || !!orfa(dia)
}
/** Uma refeição gravada tem mudanças escritas e não salvas? */
export const porSalvar = (id, dia) => [id, null].some(x => { const r = lerRascunho(chaveDe(x, dia)); return !!r && r.id === id && !!gravada(id) && difere(r, gravada(id)) })
/** O que se escreveu a mais em `r` vai para a edição dessa refeição: outra que se registre não passa por cima dela. */
function entregar(r, dia) {
  if (lerRascunho(chaveDe(r.id, dia))) return
  guardarRascunho(chaveDe(r.id, dia), r)
  edicoes.set(r.id, dia)
}
/** O lugar da nova vagou, ou ninguém escreveu nele: volta a que não gravou, ou a que um Desfazer tirou com algo ainda por salvar. */
function devolver(dia) {
  const chave = chaveDe(null, dia)
  const r = lerRascunho(chave)
  if (r && !emBranco(chave, r)) return
  const i = naFila(chave)
  if (i >= 0) { guardarRascunho(chave, semLugar.splice(i, 1)[0][1]); return }
  const [id] = orfa(dia) || []
  if (!id) return
  guardarRascunho(chave, lerRascunho(chaveDe(id, dia)))
  largarRascunho(chaveDe(id, dia))
  edicoes.delete(id)
}
/** Antes de abrir: quem já está no diário sai do lugar da nova e da fila, e o formulário em que nada se escreveu também. */
function arrumar(dia) {
  const chave = chaveDe(null, dia)
  const saiDaqui = f => {
    const g = gravada(f.id)
    if (g && difere(f, g)) entregar(f, dia)
    return !!g
  }
  semLugar = semLugar.filter(([c, f]) => c !== chave || !saiDaqui(f))
  const r = lerRascunho(chave)
  if (r && (intocada(chave, r) || saiDaqui(r))) largarRascunho(chave)
  devolver(dia)
}

/* ------------------------------------------------ a refeição nova, com a gravação demorada */
function naoGravou(chave, dia, mandou) {
  // saiu da conta, ou a mesma refeição já entrou por outra janela: não falta nada
  if (!mandadas.delete(mandou.id) || gravada(mandou.id)) return
  const dela = chaveDe(mandou.id, dia)
  const f = lerRascunho(dela) || mandou                       // o que se escreveu depois de mandar vale mais
  largarRascunho(dela)
  const r = lerRascunho(chave)
  if (r && r.id === f.id) return
  semLugar.push([chave, f])                                   // nunca direto no lugar: um formulário aberto escreveria por cima
  acoes.sub('alimentacao', {})                                // o botão passa a dizer "Continuar a refeição"
}

/** A janela fechou com o alimento ainda sendo guardado: ele entra no rascunho daquela refeição, se ela ainda estiver lá. */
export function receberFechada(chave, id, fazer) {
  const r = lerRascunho(chave)
  if (!r || r.id !== id) return null
  const y = fazer(r)
  guardarRascunho(chave, y)
  return y
}

function Qualidade({ valor, onChange }) {
  return (
    <div className="z-campo">
      <span className="ali-rot">Como foi a comida, para você</span>
      <div className="z-notas" role="group" aria-label="Qualidade da refeição">
        {QUALIDADE.map((nome, k) => (
          <button key={nome} type="button" aria-pressed={valor === k + 1} aria-label={`${k + 1} de 5, ${nome.toLowerCase()}`}
            onClick={() => onChange(valor === k + 1 ? null : k + 1)}>{k + 1}</button>
        ))}
        <span>{valor ? QUALIDADE[valor - 1] : 'Opcional: 1 é fraca, 5 é muito boa'}</span>
      </div>
    </div>
  )
}

function Formulario({ n, dia, chave, inicial, id, tipoRef }) {
  const e = useLoja()
  const [f, setF, largar] = useRascunho(chave, inicial)
  const { indo, erro, setErro, gravar } = useGravar()
  const [veio] = useState(() => ({ f, outro: novoId() }))   // como estava quando esta janela abriu
  const [somando, setSomando] = useState(false)              // um alimento novo a caminho: registrar agora o deixaria de fora
  const [faltou, setFaltou] = useState(null)                // gravou assim, sem o que se escreveu enquanto gravava
  /** A edição tem algo que se perderia com a refeição? Se ela já deixou de existir, conta o que mudou desde que a janela abriu. */
  const anotar = y => {
    const g = gravada(id)
    if (g ? difere(y, g) : cadastrando(y) || !igual(y, inicial)) edicoes.set(id, dia)
    else edicoes.delete(id)
  }
  // Voltou a uma refeição que outra janela já mandou gravar? Sem mexer, é a mesma (o id é o dela). Trocou o que estava escrito: é outra, e ficam
  // as duas. Mas se ao voltar já havia texto a mais, escrito durante a gravação, é a mesma ainda sendo escrita.
  const escrever = fazer => {
    setErro('')
    setF(x => {
      const y = fazer(x)
      if (id) { anotar(y); return y }
      const quem = mandadas.get(veio.f.id)
      if (!quem || quem.n === n || !igual(quem.f, veio.f)) return y
      const mesma = { ...y, id: veio.f.id }
      return igual(mesma, veio.f) ? mesma : { ...y, id: veio.outro }
    })
  }
  const mudar = m => escrever(x => ({ ...x, ...m }))
  const aberta = useRef(true)
  useEffect(() => { aberta.current = true; return () => { aberta.current = false } }, [])
  const receber = fazer => {
    if (aberta.current) { escrever(fazer); return }
    const y = receberFechada(chave, f.id, fazer)
    if (!y) return
    if (id) anotar(y)
    acoes.sub('alimentacao', {})                                // a lista passa a dizer "Com mudanças por salvar"
  }
  // abriu escolhendo "Jantar" com um rascunho de almoço guardado: vale o que a pessoa acabou de tocar
  useEffect(() => { if (tipoRef && f.tipo !== tipoRef) mudar({ tipo: tipoRef }) }, [])
  const errado = campo => (erro && erro.campo === campo ? erro.texto : null)
  const noDetalhe = errado('itens') || errado('cadastro')
  // com o Enter o aviso pode nascer fora da vista: a janela rola até ele (o do alimento sendo cadastrado é de lá)
  const forma = useRef(null)
  useEffect(() => { const a = erro && forma.current.querySelector('[role="alert"]:not(.ali-novo *)'); if (a) a.scrollIntoView({ block: 'nearest' }) }, [erro])
  const salvar = async ev => {
    ev.preventDefault()
    if (indo || somando) return
    const falta = faltaNaRefeicao(f)
    if (falta) { setErro(falta); return }
    setFaltou(null)
    const mandar = async () => {
      if (!id) mandadas.set(f.id, { n, f })
      const r = await acoes.refeicao({ dia, ...paraEnviar(f) })
      if (r === null) naoGravou(chave, dia, f)
      else if (mandadas.has(f.id)) mandadas.get(f.id).foi = true
      return r
    }
    if (await gravar(mandar) === null) return
    const agora = lerRascunho(chave)
    const meu = !!agora && agora.id === f.id
    const outroAlimento = meu && cadastrando(agora) && !mesmos(agora.cadastro, f.cadastro)
    if (meu && (outroAlimento || !igual(agora, f))) {              // escreveu mais enquanto gravava
      mandadas.delete(f.id)
      setFaltou(comoEsta(f.id))
      return
    }
    if (id || meu) largar()                                          // senão o rascunho já é de outra, que continua como está
    fecharEsta(n)
  }
  const apagar = async () => {
    edicoes.delete(id)                                              // quem manda apagar não quer o texto de volta como uma nova
    if (await gravar(() => acoes.apagarRefeicao(id)) === null) return
    largar()
    fecharEsta(n)
  }
  // fechar o detalhe guarda os alimentos no rascunho, mas eles não vão na gravação: a pessoa fica sabendo
  // a refeição desta janela já está gravada, por esta ou por outra janela, ou por um pedido cuja resposta se perdeu
  const ja = id ? faltou && faltou === comoEsta(f.id) && gravada(id) : gravada(f.id)
  const mesma = !!ja && !difere(f, ja)
  const deFora = f.itens.length ? `${plural(f.itens.length, 'alimento fica', 'alimentos ficam')} de fora`
    : cadastrando(f) ? '1 cadastro fica de fora' : 'Para somar calorias'
  return (
    <form className="z-form" ref={forma} onSubmit={salvar} noValidate>
      {dia !== e.real && <p className="z-p z-fraco">Vai para {dataCurta(dia, e.real)}, um dia que já passou.</p>}
      <Fichas rotulo="Qual refeição" opcoes={TIPOS} valor={f.tipo} onChange={tipo => mudar({ tipo })} />
      <div className="ali-hora">
        <CampoHora valor={f.hora} onChange={h => mudar({ hora: h })} erro={errado('hora')} />
        <div className="z-campo">
          <span className="ali-rot">Tamanho</span>
          <Fichas rotulo="Tamanho" opcoes={TAMANHOS} valor={f.porcao} onChange={porcao => mudar({ porcao })} />
        </div>
      </div>
      <Campo rotulo="O que você comeu" erro={errado('descricao')}>
        {(i, aria) => (
          <Texto id={i} {...aria} linhas={2} maxLength={MAX_TEXTO} valor={f.descricao} enterKeyHint="done"
            onKeyDown={ev => { if (enterRegistra(ev)) salvar(ev) }}
            onChange={descricao => mudar({ descricao })} placeholder="arroz, feijão, frango e salada" />
        )}
      </Campo>
      <Qualidade valor={f.qualidade} onChange={qualidade => mudar({ qualidade })} />
      <button type="button" className="ali-abrir" aria-expanded={f.detalhar} onClick={() => mudar({ detalhar: !f.detalhar })}>
        <b>Detalhar alimentos</b><small>{f.detalhar ? 'Fechar' : deFora}</small>
      </button>
      {f.detalhar && <Detalhe f={f} mudar={escrever} receber={receber} ocupar={setSomando} />}
      {(noDetalhe || (erro && !erro.campo && !mesma)) && <p className="z-erro" role="alert">{noDetalhe || erro}</p>}
      {ja && !indo && (mesma || !erro) && (
        <p className="z-p" role="status">{mesma ? 'Esta refeição já está gravada.' : `A refeição foi gravada. ${id ? 'Salve' : 'Registre'} de novo para incluir o que você mudou depois.`}</p>
      )}
      <footer>
        {id && <B tom="texto" icone="lixo" className="ali-apagar" disabled={indo} onClick={apagar}>Apagar</B>}
        <B tom="texto" disabled={indo} onClick={() => { largar(); acoes.fechar() }}>Cancelar</B>
        <B tom="cheio" tipo="submit" disabled={indo || somando}>{indo ? 'Salvando…' : id ? 'Salvar' : 'Registrar'}</B>
      </footer>
    </form>
  )
}

/** `acoes.abrir('refeicao', { id?, tipoRef?, hora? })`: sem `id`, uma refeição nova no dia que se olha. */
export function JanelaRefeicao({ n, id, tipoRef, hora }) {
  const e = useLoja()
  // O dia e o que estava gravado são os de quando a janela abriu: o relógio pode virar o dia com ela aberta. A refeição nova já nasce com o
  // `id`, que fica no rascunho: quem fecha com a gravação no ar, volta e registra de novo grava a mesma, e não outra igual.
  const [x] = useState(() => {
    const r = id ? e.diario.refeicoes.find(y => y.id === id) : null
    if (id && !r) return null
    const dia = r ? r.dia : e.diaD
    arrumar(dia)
    if (id) return { dia, inicial: { id, ...refeicaoGravada(r) } }
    const nova = { id: novoId(), ...refeicaoNova(e, { tipoRef, hora }) }
    const antes = lerRascunho(chaveDe(null, dia))
    const outra = !!antes && !!tipoRef && noAr(antes.id)      // tocou em "Jantar" com o almoço ainda sendo gravado: é outra
    if (outra && !igual(antes, mandadas.get(antes.id).f)) entregar(antes, dia)
    if (!antes || outra) {
      guardarRascunho(chaveDe(null, dia), nova)
      inicios.set(chaveDe(null, dia), nova)
    }
    return { dia, inicial: nova }
  })
  if (!x) return <Vazio titulo="Esta refeição não existe mais">Ela pode ter sido apagada em outro aparelho.</Vazio>
  return <Formulario n={n} dia={x.dia} chave={chaveDe(id, x.dia)} inicial={x.inicial} id={id} tipoRef={tipoRef} />
}
