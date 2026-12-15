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
//  - preferências de tela (tema) ficam neste navegador (localStorage), como no lab.
import { useMemo, useSyncExternalStore } from 'react'
import { noitesDosTrechos, noitesPorDia } from '../motor/sono.js'

const CHAVE_PREF = 'zay-health:pref'
const CAB = { 'Content-Type': 'application/json', 'X-Zay-Painel': '1' }
const INTERVALO = 30000
// (1.5) a tela pode estar aberta no celular, com o servidor em outro computador: lá, perder a rede
// (tela bloqueada, 4G oscilando) é rotina, não "o app foi encerrado"
const DE_LONGE = typeof window !== 'undefined' && !!window.location && !['localhost', '127.0.0.1', ''].includes(window.location.hostname)

let estado = {
  fase: 'carregando',            // 'carregando' | 'pronto' | 'erro' | 'encerrado'
  encerradoPor: null,            // 'bandeja' (Encerrar) | 'sumiu' (parou de responder)
  erro: '',
  base: null, noites: {}, listaNoites: [], dias: [], hoje: null,
  marcas: { marcas: {}, ignorados: {} },
  diario: { refeicoes: [], agua: [], alimentos: [], metas: {}, perfil: null },
  recepcao: { ultimoEnvio: null, naFila: 0, foraDoAr: false, verificadoEm: null },
  atualizando: false,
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

async function pegar(rota) {
  const r = await fetch(rota, { headers: { 'X-Zay-Painel': '1' }, cache: 'no-store' })
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    throw new Error(j.erro || `HTTP ${r.status}`)
  }
  return r.json()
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
    const [dados, marcas, diario] = await Promise.all([buscarRetrato(), pegar('/api/marcas'), pegar('/api/diario')])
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
    const diario = await pegar('/api/diario')
    // A tela gravou enquanto esta leitura estava no ar? Então a resposta do POST (mais nova) já
    // virou o estado, e esta aqui não pode passar por cima — a próxima conferida acerta a marca.
    if (antes !== gravacoesDaqui) return
    marcaDiario = marca
    mudar({ diario })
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
let timers = []
function vigiar() {
  if (vigiando || typeof window === 'undefined') return
  vigiando = true
  conferir()
  timers.push(setInterval(conferir, INTERVALO))
  timers.push(setInterval(vigiaVivo, 4000))
  document.addEventListener('visibilitychange', () => { if (!document.hidden && estado.fase === 'pronto') conferir() })
}

/* O VIGIA (padrão da família: Track/Timesheet/Finance). /api/vivo a cada 4 s: "encerrando" (bandeja
   → Encerrar) ou 2 falhas seguidas = o app não está mais aí. A tela para de gravar e diz isso. */
let falhasVivo = 0
async function vigiaVivo() {
  if (estado.fase !== 'pronto') return
  try {
    const r = await fetch('/api/vivo', { cache: 'no-store', headers: { 'X-Zay-Painel': '1' } })
    const j = r.ok ? await r.json() : null
    if (j && j.encerrando) { marcarEncerrado('bandeja'); return }
    if (j) {
      falhasVivo = 0
      if (!!j.servidorFora !== estado.recepcao.foraDoAr) mudar({ recepcao: { ...estado.recepcao, foraDoAr: !!j.servidorFora } })
      return
    }
  } catch { /* conta como falha */ }
  falhasVivo += 1
  if (DE_LONGE) {
    if (falhasVivo >= 2 && !estado.recepcao.foraDoAr) mudar({ recepcao: { ...estado.recepcao, foraDoAr: true } })
    return
  }
  if (falhasVivo >= 2) marcarEncerrado('sumiu')
}

export function marcarEncerrado(por) {
  timers.forEach(clearInterval)
  timers = []
  vigiando = false
  mudar({ fase: 'encerrado', encerradoPor: por })
  try { window.close() } catch { /* janela que não abrimos: o navegador recusa */ }
}

/** "Tentar reconectar": o app voltou? recarrega a página inteira (a interface pode ter mudado). */
export async function reconectar() {
  try {
    const r = await fetch('/api/vivo', { cache: 'no-store', headers: { 'X-Zay-Painel': '1' } })
    if (r.ok) { window.location.reload(); return true }
  } catch { /* segue encerrado */ }
  return false
}

function setPref(mudanca) {
  pref = { ...pref, ...mudanca }
  try { localStorage.setItem(CHAVE_PREF, JSON.stringify(pref)) } catch { /* sem storage: só memória */ }
  avisar()
}

function setDia(d) {
  diaEscolhido = d && d !== estado.hoje ? d : null
  avisar()
}

/** Grava as marcas do alerta: aparece na hora; se o receptor recusar, volta ao que era. */
async function gravarMarcas(novo) {
  const antes = estado.marcas
  mudar({ marcas: novo })
  try {
    const r = await fetch('/api/marcas', { method: 'POST', headers: CAB, body: JSON.stringify(novo) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`)
    mudar({ marcas: j })
  } catch (e) {
    mudar({ marcas: antes })
    throw e
  }
}

/** Uma gravação do diário (acao: refeicao | apagar-refeicao | agua | apagar-agua | alimento |
 *  apagar-alimento | metas | metas-aneis | perfil). O receptor valida e devolve o diário inteiro, que vira o estado. */
async function gravarDiario(acao, dados) {
  const r = await fetch('/api/diario', { method: 'POST', headers: CAB, body: JSON.stringify({ acao, dados }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro || `HTTP ${r.status}`)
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
    dados: e.base, noites: e.noites, listaNoites: e.listaNoites, dias: e.dias, hoje: e.hoje,
    dia, setDia, pref: p, setPref, origem: 'receptor',
    marcas: e.marcas.marcas, ignorados: e.marcas.ignorados, gravarMarcas,
    recepcao: e.recepcao, atualizando: e.atualizando,
    diario: e.diario, gravarDiario,
  }), [e, p, dia])
}

if (typeof window !== 'undefined') {
  window.__zh = { get estado() { return estado }, conferir, carregar }
}
