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
import { useSyncExternalStore } from 'react'
import { noitesDosTrechos, noitesPorDia } from '../motor/sono.js'
import { juntarPesos } from '../motor/diario.js'
import { ZAY_HEALTH_VERSAO } from './versao.js'
import { limparRascunhos } from './rascunho.js'

const CHAVE_PREF = 'zay-health:pref'
/** De quem é esta aba. Vai em todo pedido: se outra conta entrou no mesmo navegador, o servidor recusa (409) em vez
 *  de deixar a aba velha mostrar ou gravar os dados de uma pessoa na conta da outra. */
let etiqueta = ''
export function definirConta(e) { etiqueta = e || '' }
const cab = () => ({ 'X-Zay-Painel': '1', ...(etiqueta ? { 'X-Zay-Conta': etiqueta } : {}) })
const INTERVALO = 30000
let aoPerderSessao = () => {}
export function quandoPerderSessao(f) { aoPerderSessao = f }
const esquecem = []
/** Quem mais guarda algo da pessoa fora desta ponte (a conversa, as explicações da IA) diz aqui como esvaziar: sair esvazia tudo junto. */
export function aoEsquecer(f) { esquecem.push(f) }

const VAZIO = Object.freeze({
  fase: 'carregando',            // 'carregando' | 'pronto' | 'erro'
  erro: '',
  base: null, noites: {}, listaNoites: [], dias: [], hoje: null,
  marcas: { marcas: {}, ignorados: {} },
  diario: { refeicoes: [], agua: [], alimentos: [], metas: {}, perfil: null },
  recepcao: { ultimoEnvio: null, naFila: 0, foraDoAr: false, verificadoEm: null },
  atualizando: false,
  velha: false,                  // o servidor foi atualizado e esta página é a de antes
})
let estado = VAZIO
let marcaAtual = null
let marcaDiario = null           // a marca do diário que esta tela já tem (null = ainda não perguntou)
let gravacoesDaqui = 0           // quantas vezes ESTA tela gravou no diário (ver conferirDiario)
let pedidas = 0                  // gravações do diário mandadas, e a mais nova que já respondeu (ver gravarDiario)
let respondida = 0
let diaEscolhido = null          // null = "hoje" (segue o dia novo quando ele chega)
let pref = (() => {
  try { return JSON.parse(localStorage.getItem(CHAVE_PREF)) || {} } catch { return {} }
})()
/** O que o servidor confirmou por último: é para cá que volta o que apareceu na hora e não gravou. */
let certo = { pref, marcas: VAZIO.marcas }
const ouvintes = new Set()
const avisar = () => ouvintes.forEach(f => f())
const mudar = m => { estado = { ...estado, ...m }; avisar() }
export const assinarPonte = f => { ouvintes.add(f); return () => ouvintes.delete(f) }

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
  return resposta(etiqueta, await fetch(rota, { headers: cab(), cache: 'no-store' }))
}

/** Um arquivo (o zip da conta), com os mesmos cuidados. */
export async function pegarArquivo(rota) {
  const de = etiqueta
  const r = await fetch(rota, { headers: cab(), cache: 'no-store' })
  return r.ok ? r.blob() : resposta(de, r)
}

/** O erro de um pedido que voltou depois de a conta mudar: ninguém aqui o fez, e nenhum recado fala dele. */
export const CONTA_MUDOU = 'a conta mudou no meio do pedido'
/** O JSON da resposta, ou o erro que a pessoa lê. Sessão vencida leva para a tela de entrar. `de`: a etiqueta de quem pediu. */
async function resposta(de, r, gravando = false) {
  const lido = await r.json().catch(() => null)
  const j = lido || {}
  // a pessoa saiu (e talvez outra tenha entrado) com o pedido no ar: os dados que voltam não são de quem está aqui agora
  if (de !== etiqueta) throw daOutraConta(r.status)
  // o servidor sempre responde JSON: 200 sem ele é a conexão que caiu no meio ou a página de outro programa
  if (r.ok && !lido) {
    if (gravando) conferir()                                   // pode ter gravado: a tela pergunta em vez de adivinhar
    const depois = gravando ? '. Pode ter dado certo: confira antes de repetir' : '; tente de novo'
    throw Object.assign(new Error(`a resposta do servidor não chegou inteira${depois}`), { status: r.status })
  }
  if (r.ok) return j
  if (['sem-sessao', 'sem-cadastro', 'outra-conta'].includes(j.motivo)) aoPerderSessao(j.motivo)
  // `motivo` e `status` acompanham o erro: a tela sabe, por exemplo, que outra aba salvou antes ('atrasada') e relê
  throw Object.assign(new Error(j.erro || `o servidor não respondeu (erro ${r.status}); tente de novo daqui a pouco`), { motivo: j.motivo || '', status: r.status })
}

const SO_PERGUNTA = /^\/api\/ia\/(alerta|diario|testar)$/     // POST que não grava nada: cortada a resposta, é só pedir de novo
const daOutraConta = status => Object.assign(new Error(CONTA_MUDOU), { motivo: CONTA_MUDOU, status })
/** A conexão que cai na gravação pode ter caído depois de o servidor gravar: a tela pergunta na hora, sem esperar a próxima conferida. */
const caiu = (de, grava) => err => {
  if (de !== etiqueta) throw daOutraConta()                     // quem pediu já saiu: a queda não é assunto de quem está aqui agora
  if (grava) conferir()
  throw err
}
export async function postar(rota, corpo) {
  const grava = !SO_PERGUNTA.test(rota)
  const pedido = fetch(rota, { method: 'POST', headers: { ...cab(), 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) })
  return resposta(etiqueta, await pedido.catch(caiu(etiqueta, grava)), grava)
}

/** PUT e DELETE: só os agentes usam (o servidor recusa os dois no resto do app). */
export async function mandar(metodo, rota, corpo) {
  return resposta(etiqueta, await fetch(rota, { method: metodo, headers: { ...cab(), 'Content-Type': 'application/json' }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) }).catch(caiu(etiqueta, true)), true)
}

async function buscarRetrato() {
  const base = await pegar('/api/retrato')
  marcaAtual = base.marca || null
  return montar(base)
}

/** Primeira carga (e "tentar de novo" na tela de erro). */
export async function carregar() {
  const de = etiqueta
  mudar({ fase: 'carregando', erro: '' })
  try {
    const [dados, marcas, diario, prefs] = await Promise.all([buscarRetrato(), pegar('/api/marcas'), pegar('/api/diario'), pegar('/api/preferencias')])
    adotarPref(prefs)
    certo.marcas = marcas
    mudar({ ...dados, marcas, diario, fase: 'pronto', atualizando: false })
    vigiar()
  } catch (e) {
    if (de === etiqueta) mudar({ fase: 'erro', erro: e instanceof TypeError ? '' : String(e.message || e) })      // sem rede, o navegador só diz isso em inglês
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
    certo.marcas = marcas
    mudar({ diario, marcas })
  } catch { /* tenta de novo na próxima conferida: a marca daqui ficou a velha */ }
}

/** Confere a marca; se mudou, busca o retrato de novo (sem piscar a tela). */
export async function conferir() {
  if (estado.fase !== 'pronto' || estado.atualizando) return
  const de = etiqueta
  let m
  try {
    m = await pegar('/api/marca')
  } catch {
    if (de === etiqueta) mudar({ recepcao: { ...estado.recepcao, foraDoAr: true, verificadoEm: new Date().toISOString() } })
    return
  }
  const velha = !!m.versao && m.versao !== ZAY_HEALTH_VERSAO
  if (velha !== estado.velha) mudar({ velha })
  await conferirDiario(m.diario)
  if (de !== etiqueta) return                                  // saiu da conta no meio: o estado já é de quem vem depois
  const recepcao = { ultimoEnvio: m.ultimoEnvio, naFila: m.naFila, foraDoAr: false, verificadoEm: new Date().toISOString() }
  if (m.marca === marcaAtual) { mudar({ recepcao }); return }
  mudar({ recepcao, atualizando: true })
  try {
    const dados = await buscarRetrato()
    // o dia que a pessoa abriu virou o "hoje": volta a seguir o dia novo
    if (dados.hoje !== estado.hoje && dados.hoje === diaEscolhido) diaEscolhido = null
    mudar({ ...dados, atualizando: false })
  } catch {
    if (de === etiqueta) mudar({ atualizando: false })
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
  certo.pref = doServidor || {}
  if (Object.keys(certo.pref).length) guardarPref(certo.pref)
}

/** Aparece na hora; se não foi para a conta, volta ao que ela tem. */
export async function setPref(mudanca) {
  const de = etiqueta
  const por = nova => { guardarPref(nova); avisar() }
  por({ ...pref, ...mudanca })
  gravacoesDaqui += 1
  try {
    await postar('/api/preferencias', mudanca)
    certo.pref = { ...certo.pref, ...mudanca }
  } catch (e) {
    if (de === etiqueta) por(desfeita(pref, mudanca, certo.pref))
    throw e
  }
}

/** Saiu da conta: nada dela fica na memória desta página nem neste aparelho. */
export function esquecerTudo() {
  limparRascunhos()                    // o que a pessoa de antes deixou digitado não aparece para a próxima
  esquecem.forEach(f => f())
  timers.forEach(clearInterval)
  timers = []
  vigiando = false
  marcaAtual = marcaDiario = diaEscolhido = null
  junto = { base: null, chave: '', dados: null }
  etiqueta = ''
  pref = {}
  certo = { pref, marcas: VAZIO.marcas }
  try { localStorage.removeItem(CHAVE_PREF) } catch { /* sem storage */ }
  mudar({ ...VAZIO, velha: estado.velha })
}

/** `fica`: a pessoa quer mesmo este dia, ainda que seja o "hoje" das medidas; a noite nova que chegar não a tira dele. */
export function setDia(d, fica = false) {
  diaEscolhido = d && (fica || d !== estado.hoje) ? d : null
  avisar()
}

/** Uma mudança {dia: valor} por cima do que há; null tira o dia. */
function aplicar(atual, mudanca = {}) {
  const novo = { ...atual }
  for (const [d, v] of Object.entries(mudanca)) { if (v === null) delete novo[d]; else novo[d] = v }
  return novo
}
/** O que `mudanca` pôs em `atual` e o servidor não gravou volta ao que ele tem (`la`). O que a pessoa já trocou de novo no meio fica. */
function desfeita(atual, mudanca = {}, la) {
  const ainda = Object.keys(mudanca).filter(k => (atual[k] ?? null) === mudanca[k])
  return aplicar(atual, Object.fromEntries(ainda.map(k => [k, la[k] ?? null])))
}

/** Grava as marcas do alerta: aparece na hora; se o receptor recusar, volta ao que ele tem. Vai só o que MUDOU
 *  ({ marcas: {dia: 'mal'|'bem'|null}, ignorados: {dia: true|null} }): a lista inteira desta tela apagaria a que
 *  o app marcou enquanto o site estava aberto. */
export async function gravarMarcas(mudanca) {
  const de = etiqueta
  const nasDuas = fazer => mudar({ marcas: { marcas: fazer('marcas'), ignorados: fazer('ignorados') } })
  nasDuas(k => aplicar(estado.marcas[k], mudanca[k]))
  try {
    gravacoesDaqui += 1
    certo.marcas = await postar('/api/marcas', { mudar: mudanca })
    mudar({ marcas: certo.marcas })
  } catch (e) {
    if (de === etiqueta) nasDuas(k => desfeita(estado.marcas[k], mudanca[k], certo.marcas[k]))
    throw e
  }
}

/** Uma gravação do diário (acao: refeicao | apagar-refeicao | agua | apagar-agua | alimento |
 *  apagar-alimento | metas | metas-aneis | perfil). O receptor valida e devolve o diário inteiro, que vira o estado. */
export async function gravarDiario(acao, dados) {
  const esta = ++pedidas
  const j = await postar('/api/diario', { acao, dados })
  gravacoesDaqui += 1
  // dois copos seguidos: a resposta do primeiro que chega por último traz um copo a menos, e não passa por cima
  if (esta > respondida) { respondida = esta; mudar({ diario: j }) } else conferir()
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
  return useSyncExternalStore(assinarPonte, fotografar).estado
}

let montada = { foto: null, valor: null }
/**
 * { dados, noites, listaNoites, dias, hoje, dia, pref, marcas, ignorados, recepcao, atualizando, velha, diario }:
 * o mesmo objeto enquanto nada mudar. Quem monta a tela a partir daqui é interface/loja.js.
 */
export function lerPonte() {
  const f = fotografar()
  if (montada.foto === f) return montada.valor
  const { estado: e, pref: p, diaEscolhido: escolhido } = f
  montada = {
    foto: f,
    valor: {
      dados: comPesos(e.base, e.diario.pesos), noites: e.noites, listaNoites: e.listaNoites, dias: e.dias, hoje: e.hoje,
      dia: escolhido && e.base && e.base.dias[escolhido] ? escolhido : e.hoje,
      pref: p, marcas: e.marcas.marcas, ignorados: e.marcas.ignorados,
      recepcao: e.recepcao, atualizando: e.atualizando, velha: e.velha, diario: e.diario,
    },
  }
  return montada.valor
}

/** Só para os testes: a foto do estado agora. */
export const _estado = () => estado
export const _gravarMarcas = gravarMarcas
