// PONTE: a única porta entre a interface e o receptor (padrão da família: Track/Timesheet).
// Nenhuma regra nasce aqui — busca, guarda e avisa. A conta é do motor (src/motor/*).
//
//  - GET /api/retrato  → os dados inteiros (o mesmo formato do retrato do laboratório)
//  - GET /api/marca    → a cada 30 s (e ao voltar para a aba): mudou = chegou envio novo do
//                        iPhone ou a fila terminou de traduzir → busca o retrato de novo.
//                        Foi o que faltava no lab: lá a foto não se atualizava sozinha.
//                        Traz também `diario`, a marca do DIÁRIO (1.4.1): mudou = alguém gravou
//                        nele por FORA desta tela (o Zay Hub anotando água pelo Discord) →
//                        relê o diário. Sem isso a água do Hub ficava no banco e a janela
//                        aberta seguia mostrando o número velho até o app reiniciar.
//  - GET/POST /api/marcas → as marcas "bem / fiquei mal" do alerta do corpo (no disco do PC)
//  - GET/POST /api/diario → o diário de alimentação e água (1.1; banco próprio, diario.db)
//  - GET/POST /api/preferencias → tema e afins: moram na CONTA, para o app e o site abrirem iguais.
//    O localStorage é só o rascunho que evita a tela piscar no tema errado enquanto o servidor responde.
//  - resposta 401/403 de conta → `aoPerderSessao` (nucleo/sessao.js) leva para a tela de entrar.
import { useMemo, useSyncExternalStore } from 'react'
import { noitesDosTrechos, noitesPorDia } from '../motor/sono.js'
import { juntarPesos } from '../motor/diario.js'
import { ZAY_HEALTH_VERSAO } from './versao.js'

const CHAVE_PREF = 'zay-health:pref'
/** De quem é esta aba. Vai em todo pedido: se outra conta entrou no mesmo navegador, o servidor recusa (409) em vez
 *  de deixar a aba velha mostrar ou gravar os dados de uma pessoa na conta da outra. */
let etiqueta = ''
export function definirConta(e) { etiqueta = e || '' }
const cab = () => ({ 'X-Zay-Painel': '1', ...(etiqueta ? { 'X-Zay-Conta': etiqueta } : {}) })
const INTERVALO = 30000
let aoPerderSessao = () => {}
export function quandoPerderSessao(f) { aoPerderSessao = f }

let estado = {
  fase: 'carregando',            // 'carregando' | 'pronto' | 'erro'
  erro: '',
  base: null, noites: {}, listaNoites: [], dias: [], hoje: null,
  marcas: { marcas: {}, ignorados: {} },
  diario: { refeicoes: [], agua: [], alimentos: [], metas: {}, perfil: null },
  recepcao: { ultimoEnvio: null, naFila: 0, foraDoAr: false, verificadoEm: null },
  atualizando: false,
  velha: false,                  // o servidor foi atualizado e esta página é a de antes
}
let marcaAtual = null
let marcaDiario = null           // a marca do diário que esta tela já tem (null = ainda não perguntou)
let gravacoesDaqui = 0           // quantas vezes ESTA tela gravou no diário (ver conferirDiario)
let diaEscolhido = null          // null = "hoje" (segue o dia novo quando ele chega)
let pref = (() => {
  try { return JSON.parse(localStorage.getItem(CHAVE_PREF)) || {} } catch { return {} }
})()
const ouvintes = new Set()
const avisar = () => ouvintes.forEach(f => f())
const mudar = m => { estado = { ...estado, ...m }; avisar() }
const assinar = f => { ouvintes.add(f); return () => ouvintes.delete(f) }

/** O "hoje": o último dia com medidas do relógio. A noite pode chegar horas depois (o relógio
 *  passa o sono ao iPhone quando quer) — o dia aparece antes e a noite entra quando chegar. */
function hojeDe(base, dias) {
  for (let i = dias.length - 1; i >= 0; i--) {
    const o = base.dias[dias[i]]
    if (o && (o.vfc !== undefined || o.fcRepouso !== undefined)) return dias[i]
  }
  return dias[dias.length - 1] || null
}

function montar(base) {
  const listaNoites = noitesDosTrechos(base.trechosSono || [])
  const dias = Object.keys(base.dias || {}).sort()
  return { base, listaNoites, noites: noitesPorDia(listaNoites), dias, hoje: hojeDe(base, dias) }
}

export async function pegar(rota) {
  return resposta(await fetch(rota, { headers: cab(), cache: 'no-store' }))
}

/** Um arquivo (o zip da conta), com os mesmos cuidados. */
export async function pegarArquivo(rota) {
  const r = await fetch(rota, { headers: cab(), cache: 'no-store' })
  return r.ok ? r.blob() : resposta(r)
}

/** O JSON da resposta, ou o erro que a pessoa lê. Sessão vencida leva para a tela de entrar. */
async function resposta(r) {
  const j = await r.json().catch(() => ({}))
  if (r.ok) return j
  if (['sem-sessao', 'sem-cadastro', 'outra-conta'].includes(j.motivo)) aoPerderSessao(j.motivo)
  throw new Error(j.erro || `HTTP ${r.status}`)
}

export async function postar(rota, corpo) {
  return resposta(await fetch(rota, { method: 'POST', headers: { ...cab(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) }))
}

/** PUT e DELETE: só os agentes usam (o servidor recusa os dois no resto do app). */
export async function mandar(metodo, rota, corpo) {
  return resposta(await fetch(rota, { method: metodo, headers: { ...cab(), 'Content-Type': 'application/json' }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }))
}

async function buscarRetrato() {
  const base = await pegar('/api/retrato')
  marcaAtual = base.marca || null
  return montar(base)
}

/** Primeira carga (e "tentar de novo" na tela de erro). */
export async function carregar() {
  mudar({ fase: 'carregando', erro: '' })
  try {
    const [dados, marcas, diario, prefs] = await Promise.all([buscarRetrato(), pegar('/api/marcas'), pegar('/api/diario'), pegar('/api/preferencias')])
    adotarPref(prefs)
    mudar({ ...dados, marcas, diario, fase: 'pronto' })
    vigiar()
  } catch (e) {
    mudar({ fase: 'erro', erro: String(e.message || e) })
  }
}

/** O diário mudou por fora desta tela (o Zay Hub anotou água)? Relê. A primeira conferida só
 *  ADOTA a marca: o diário acabou de ser lido em `carregar`. Receptor antigo não manda o campo. */
async function conferirDiario(marca) {
  if (marca === undefined || marca === marcaDiario) return
  if (marcaDiario === null) { marcaDiario = marca; return }
  const antes = gravacoesDaqui
  try {
    const [diario, marcas, prefs] = await Promise.all([pegar('/api/diario'), pegar('/api/marcas'), pegar('/api/preferencias')])
    // A tela gravou enquanto esta leitura estava no ar? Então a resposta do POST (mais nova) já
    // virou o estado, e esta aqui não pode passar por cima — a próxima conferida acerta a marca.
    if (antes !== gravacoesDaqui) return
    marcaDiario = marca
    adotarPref(prefs)
    mudar({ diario, marcas })
  } catch { /* tenta de novo na próxima conferida: a marca daqui ficou a velha */ }
}

/** Confere a marca; se mudou, busca o retrato de novo (sem piscar a tela). */
export async function conferir() {
  if (estado.fase !== 'pronto' || estado.atualizando) return
  let m
  try {
    m = await pegar('/api/marca')
  } catch {
    mudar({ recepcao: { ...estado.recepcao, foraDoAr: true, verificadoEm: new Date().toISOString() } })
    return
  }
  const velha = !!m.versao && m.versao !== ZAY_HEALTH_VERSAO
  if (velha !== estado.velha) mudar({ velha })
  await conferirDiario(m.diario)
  const recepcao = { ultimoEnvio: m.ultimoEnvio, naFila: m.naFila, foraDoAr: false, verificadoEm: new Date().toISOString() }
  if (m.marca === marcaAtual) { mudar({ recepcao }); return }
  mudar({ recepcao, atualizando: true })
  try {
    const dados = await buscarRetrato()
    mudar({ ...dados, atualizando: false })
  } catch {
    mudar({ atualizando: false })
  }
}

let vigiando = false
let ouvindoVolta = false
let timers = []
function vigiar() {
  if (vigiando || typeof window === 'undefined') return
  vigiando = true
  conferir()
  timers.push(setInterval(conferir, INTERVALO))
  if (!ouvindoVolta) document.addEventListener('visibilitychange', () => { if (!document.hidden && estado.fase === 'pronto') conferir() })
  ouvindoVolta = true
}

function guardarPref(nova) {
  pref = nova
  try { localStorage.setItem(CHAVE_PREF, JSON.stringify(pref)) } catch { /* sem storage: só memória */ }
}

function adotarPref(doServidor) {
  if (doServidor && Object.keys(doServidor).length) guardarPref(doServidor)
}

function setPref(mudanca) {
  guardarPref({ ...pref, ...mudanca })
  avisar()
  gravacoesDaqui += 1
  postar('/api/preferencias', mudanca).catch(() => { /* fica neste aparelho até a conta mudar de novo */ })
}

/** Saiu da conta: nada dela fica na memória desta página nem neste aparelho. */
export function esquecerTudo() {
  timers.forEach(clearInterval)
  timers = []
  vigiando = false
  marcaAtual = marcaDiario = diaEscolhido = null
  junto = { base: null, chave: '', dados: null }
  etiqueta = ''
  pref = {}
  try { localStorage.removeItem(CHAVE_PREF) } catch { /* sem storage */ }
  mudar({ fase: 'carregando', erro: '', base: null, noites: {}, listaNoites: [], dias: [], hoje: null,
    marcas: { marcas: {}, ignorados: {} }, diario: { refeicoes: [], agua: [], alimentos: [], metas: {}, perfil: null } })
}

function setDia(d) {
  diaEscolhido = d && d !== estado.hoje ? d : null
  avisar()
}

/** Uma mudança {dia: valor} por cima do que há; null tira o dia. */
function aplicar(atual, mudanca = {}) {
  const novo = { ...atual }
  for (const [d, v] of Object.entries(mudanca)) { if (v === null) delete novo[d]; else novo[d] = v }
  return novo
}

/** Grava as marcas do alerta: aparece na hora; se o receptor recusar, volta ao que era. Vai só o que MUDOU
 *  ({ marcas: {dia: 'mal'|'bem'|null}, ignorados: {dia: true|null} }): a lista inteira desta tela apagaria a que
 *  o app marcou enquanto o site estava aberto. */
async function gravarMarcas(mudanca) {
  const antes = estado.marcas
  mudar({ marcas: { marcas: aplicar(antes.marcas, mudanca.marcas), ignorados: aplicar(antes.ignorados, mudanca.ignorados) } })
  try {
    gravacoesDaqui += 1
    mudar({ marcas: await postar('/api/marcas', { mudar: mudanca }) })
  } catch (e) {
    mudar({ marcas: antes })
    throw e
  }
}

/** Uma gravação do diário (acao: refeicao | apagar-refeicao | agua | apagar-agua | alimento |
 *  apagar-alimento | metas | metas-aneis | perfil). O receptor valida e devolve o diário inteiro, que vira o estado. */
async function gravarDiario(acao, dados) {
  const j = await postar('/api/diario', { acao, dados })
  gravacoesDaqui += 1
  mudar({ diario: j })
  return j
}

const ler = () => ({ estado, pref, diaEscolhido })
let foto = ler()
const fotografar = () => {
  const f = ler()
  if (f.estado !== foto.estado || f.pref !== foto.pref || f.diaEscolhido !== foto.diaEscolhido) foto = f
  return foto
}

/** Os dados com o peso registrado à mão por cima. O objeto só muda quando muda o retrato ou um peso: anotar um
 *  copo d'água não pode fazer a tela inteira refazer as contas (elas guardam o resultado por objeto). */
let junto = { base: null, chave: '', dados: null }
function comPesos(base, pesos) {
  if (!base) return base
  const chave = JSON.stringify(pesos || [])
  if (junto.base !== base || junto.chave !== chave) junto = { base, chave, dados: juntarPesos(base, pesos) }
  return junto.dados
}

/** Estado cru (carregando/erro) — para a casca decidir o que mostrar. */
export function useEstadoPonte() {
  return useSyncExternalStore(assinar, fotografar).estado
}

/**
 * const { dados, noites, listaNoites, dias, hoje, dia, setDia, pref, setPref, marcas, ignorados,
 *         gravarMarcas, recepcao, atualizando, diario, gravarDiario } = usePonte()
 * (o mesmo formato do useLab() do laboratório, mais marcas e recepção)
 */
export function usePonte() {
  const { estado: e, pref: p, diaEscolhido: escolhido } = useSyncExternalStore(assinar, fotografar)
  const dia = escolhido && e.base && e.base.dias[escolhido] ? escolhido : e.hoje
  return useMemo(() => ({
    dados: comPesos(e.base, e.diario.pesos), noites: e.noites, listaNoites: e.listaNoites, dias: e.dias, hoje: e.hoje,
    dia, setDia, pref: p, setPref, origem: 'receptor',
    marcas: e.marcas.marcas, ignorados: e.marcas.ignorados, gravarMarcas,
    recepcao: e.recepcao, atualizando: e.atualizando, velha: e.velha,
    diario: e.diario, gravarDiario,
  }), [e, p, dia])
}

/** Só para os testes: a foto do estado agora. */
export const _estado = () => estado
export const _gravarMarcas = gravarMarcas
