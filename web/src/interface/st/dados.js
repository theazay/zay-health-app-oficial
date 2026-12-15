// Portado (cópia) da proposta status do laboratório (lab/propostas/status/) para a fusão (rodada 3). Só leitura lá; aqui é a cópia.
// Leituras derivadas para a Janela de status. Tudo sai do motor real
// (linhaDeBase, prontidaoDoDia, noites) — aqui só se organiza e formata.
import {
  linhaDeBase, paraData, minutoDoDia, somarDias, prontidaoDoDia, CAMPOS, EVENTOS,
  diaCurto, numero, duracaoH, mediana,
} from '../../nucleo/consultas.js'

/* ------------------------------ datas ------------------------------ */
export function diaAno(d) {
  if (!d) return '—'
  return `${diaCurto(d)} ${d.slice(0, 4)}`
}
export function diasDeDistancia(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5)
}
export function haQuanto(d, ref) {
  const n = diasDeDistancia(d, ref)
  if (n <= 0) return 'neste dia'
  if (n === 1) return 'na véspera'
  if (n < 60) return `${n} dias antes`
  const m = Math.round(n / 30.44)
  if (m < 24) return `${m} meses antes`
  return `${Math.round(n / 365)} anos antes`
}
const SEM_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export function semanaCurta(d) {
  return SEM_CURTA[new Date(`${d}T12:00:00Z`).getUTCDay()]
}

/* ------------------------------ relógio ------------------------------ */
/** Horário como "minutos desde 0h da véspera": 23:27 → 1407 ; 03:58 → 1678 ; 11:43 → 2143.
 *  Assim quem dorme às 4h e acorda às 11h fica numa escala contínua. */
export function relogio(texto) {
  const m = minutoDoDia(texto)
  if (m === null) return null
  return m < 18 * 60 ? m + 1440 : m
}
export function fmtRelogio(v) {
  if (!Number.isFinite(v)) return '—'
  const m = ((Math.round(v) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/* ------------------------------ noites ------------------------------ */
export function lerNoite(noites) {
  return d => {
    const n = noites[d]
    if (!n || n.soNaCama) return undefined
    return {
      dormidoH: n.dormidoH, reparadorH: n.profundoH + n.remH, profundoH: n.profundoH, remH: n.remH,
      coreH: n.coreH, acordadoH: n.acordadoH, eficiencia: n.eficiencia, despertares: n.despertares,
      deitou: relogio(n.inicio), acordou: relogio(n.fim), janelaH: n.janelaH,
    }
  }
}

let cacheTrechos = null
function trechosOrdenados(lista) {
  if (cacheTrechos && cacheTrechos.lista === lista) return cacheTrechos.v
  const v = lista.map(t => ({
    ini: +paraData(t.inicio), fim: +paraData(t.fim), estagio: t.estagio, fonte: t.fonte || '',
  })).filter(t => t.ini && t.fim && t.fim > t.ini).sort((a, b) => a.ini - b.ini)
  cacheTrechos = { lista, v }
  return v
}
const COM_ESTAGIO = new Set(['Core', 'Deep', 'REM', 'Awake', 'Asleep'])
/** Os trechos (estágios) da noite principal, da mesma fonte que o motor escolheu. */
export function trechosDaNoite(dados, noite) {
  if (!noite || noite.soNaCama) return []
  const a = +paraData(noite.inicio)
  const b = +paraData(noite.fim)
  return trechosOrdenados(dados.trechosSono || []).filter(t =>
    t.fonte === (noite.fonte || '') && t.ini >= a - 1000 && t.fim <= b + 1000 && COM_ESTAGIO.has(t.estagio))
}

/* ------------------------------ o seu normal ------------------------------ */
// medidas esparsas (nem todo dia tem): janela maior para achar dias suficientes
const ESPARSOS = new Set(['luzDiaMin', 'fones', 'andares', 'assimetria', 'apoioDuplo', 'velocidadeCaminhada', 'passadaCm'])
export function baseDia(dados, campo, dia) {
  const esparso = ESPARSOS.has(campo)
  return linhaDeBase(d => dados.dias[d], campo, dia, { janela: esparso ? 56 : 28, minimo: esparso ? 5 : 7 })
}
export function baseNoite(noites, campo, dia) {
  return linhaDeBase(lerNoite(noites), campo, dia, { janela: 28, minimo: 7 })
}

/* ------------------------------ prontidão (memo) ------------------------------ */
const cacheProntidao = new WeakMap()       // por base: envio novo = objeto novo = conta nova
export function prontidao(dados, noites, d) {
  if (!cacheProntidao.has(dados)) cacheProntidao.set(dados, new Map())
  const c = cacheProntidao.get(dados)
  if (!c.has(d)) c.set(d, prontidaoDoDia(dados.dias, noites, d))
  return c.get(d)
}

/** Atributos: os componentes da prontidão agrupados — o valor do atributo é a SOMA
 *  dos pontos das linhas dele, nada mais. */
export const ATRIBUTOS = [
  { id: 'recuperacao', nome: 'Recuperação', comps: ['vfc', 'fcRepouso'],
    feito: 'HRV e FC em repouso, medidas pelo relógio' },
  { id: 'sono', nome: 'Sono', comps: ['sono', 'reparador'],
    feito: 'tempo dormido e fases profunda + REM da noite' },
  { id: 'corpo', nome: 'Corpo à noite', comps: ['respiracao', 'tempPulso'],
    feito: 'respiração e temperatura do pulso dormindo; só tira pontos se fugir do normal' },
  { id: 'carga', nome: 'Carga de ontem', comps: ['carga'],
    feito: 'energia ativa da véspera; só tira pontos se ontem foi bem acima do normal' },
]
export const COMPONENTES = {
  vfc: 'HRV', fcRepouso: 'FC em repouso', sono: 'Sono', reparador: 'Sono profundo + REM',
  respiracao: 'Respiração dormindo', tempPulso: 'Temperatura do pulso', carga: 'Esforço de ontem',
}
export function fmtComp(c, v) {
  if (!Number.isFinite(v)) return '—'
  if (c.unidade === 'h') return duracaoH(v)
  const casas = c.unidade === '°C' ? 2 : c.unidade === 'rpm' ? 1 : 0
  return `${numero(v, casas)} ${c.unidade}`
}

/* ------------------------------ eventos ------------------------------ */
export const CATEGORIA = {
  high_heart_rate_event: 'coracao', low_heart_rate_event: 'coracao', irregular_heart_rhythm_event: 'coracao',
  hypertension_event: 'coracao', ecg: 'coracao', heartRateNotifications: 'coracao',
  audio_exposure_event: 'som', headphone_audio_exposure_event: 'som', mindful_session: 'mente',
}
const ECG = { 'Sinus Rhythm': 'ritmo sinusal', 'Atrial Fibrillation': 'fibrilação atrial',
  Inconclusive: 'inconclusivo', 'Poor Recording': 'gravação ruim' }
function detalheDe(secao, resumo) {
  if (secao === 'ecg') {
    const m = /classification:\s*([^·]+)/.exec(resumo || '')
    const c = m ? m[1].trim() : ''
    return c ? `classificação do relógio: ${ECG[c] || c}` : 'registro feito no relógio'
  }
  if (secao === 'audio_exposure_event') return 'ambiente passou do limite momentâneo'
  if (secao === 'headphone_audio_exposure_event') return 'fones acima do limite da semana'
  if (secao === 'high_heart_rate_event') return 'FC acima do limite com você em repouso'
  if (secao === 'hypertension_event') return 'padrão de pressão alta notado pelo relógio'
  if (secao === 'mindful_session') return 'sessão registrada no relógio'
  return ''
}
/** Eventos até `ate` (inclusive), agrupados por dia + tipo, do mais recente ao mais antigo. */
export function eventosAgrupados(dados, ate, categorias) {
  const grupos = new Map()
  for (const e of dados.eventos || []) {
    if (!EVENTOS[e.secao]) continue
    const dia = String(e.inicio).slice(0, 10)
    if (ate && dia > ate) continue
    const cat = CATEGORIA[e.secao] || 'outro'
    if (categorias && !categorias.includes(cat)) continue
    const chave = `${dia}|${e.secao}`
    const g = grupos.get(chave) || { chave, dia, secao: e.secao, rotulo: EVENTOS[e.secao], categoria: cat,
      horas: [], detalhe: detalheDe(e.secao, e.resumo) }
    g.horas.push(minutoDoDia(e.inicio))
    grupos.set(chave, g)
  }
  return [...grupos.values()].map(g => {
    const hs = g.horas.filter(Number.isFinite).sort((a, b) => a - b)
    const f = m => fmtRelogio(m)
    return { ...g, n: g.horas.length, faixa: hs.length > 1 ? `${f(hs[0])}–${f(hs[hs.length - 1])}` : hs.length ? f(hs[0]) : '' }
  }).sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0))
}

/* ------------------------------ campos (tendências) ------------------------------ */
export const EXTRAS = {
  nota: { rotulo: 'Nota de prontidão', unidade: '', casas: 0 },
  dormidoH: { rotulo: 'Tempo dormido', unidade: 'h', fmt: 'dur' },
  reparadorH: { rotulo: 'Profundo + REM', unidade: 'h', fmt: 'dur' },
  eficiencia: { rotulo: 'Eficiência do sono', unidade: '%', casas: 0, fator: 100 },
  despertares: { rotulo: 'Despertares', unidade: '', casas: 0 },
  deitou: { rotulo: 'Pegou no sono', unidade: '', fmt: 'relogio' },
  acordou: { rotulo: 'Acordou', unidade: '', fmt: 'relogio' },
}
export const GRUPOS = [
  { id: 'prontidao', nome: 'Prontidão', campos: ['nota'] },
  { id: 'sono', nome: 'Sono', campos: ['dormidoH', 'reparadorH', 'eficiencia', 'despertares', 'deitou', 'acordou'] },
  { id: 'coracao', nome: 'Coração', campos: ['fcRepouso', 'vfc', 'fcMed', 'fcMin', 'fcMax', 'fcCaminhada'] },
  { id: 'noite', nome: 'Corpo à noite', campos: ['respiracao', 'spo2', 'tempPulso', 'disturbiosResp'] },
  { id: 'atividade', nome: 'Atividade', campos: ['passos', 'energiaAtiva', 'exercicioMin', 'emPeHoras', 'emPeMin', 'distanciaKm', 'esforco', 'andares', 'energiaBasal'] },
  { id: 'ambiente', nome: 'Luz e som', campos: ['luzDiaMin', 'ruido', 'fones'] },
  { id: 'marcha', nome: 'Marcha', campos: ['velocidadeCaminhada', 'passadaCm', 'apoioDuplo', 'assimetria', 'estabilidade', 'caminhada6min', 'escadaSubindo', 'escadaDescendo'] },
  { id: 'corrida', nome: 'Corrida', campos: ['velocidadeCorrida', 'potenciaCorrida', 'passadaCorrida', 'contatoSolo', 'oscilacaoVertical'] },
  { id: 'avulsas', nome: 'Medidas avulsas', campos: ['vo2max', 'pesoKg', 'gorduraPct', 'massaMagraKg'] },
]
export function infoCampo(id) {
  return EXTRAS[id] || CAMPOS[id] || { rotulo: id, unidade: '', casas: 0 }
}
export function fmtValor(id, v, comUnidade = true) {
  if (!Number.isFinite(v)) return '—'
  const i = infoCampo(id)
  if (i.fmt === 'dur') return duracaoH(v)
  if (i.fmt === 'relogio') return fmtRelogio(v)
  const s = numero(i.fator ? v * i.fator : v, i.casas ?? 0)
  return comUnidade && i.unidade ? `${s} ${i.unidade}` : s
}
const DA_NOITE = new Set(['dormidoH', 'reparadorH', 'eficiencia', 'despertares', 'deitou', 'acordou'])
export function valorDe(dados, noites, id, d) {
  let v
  if (id === 'nota') v = prontidao(dados, noites, d).nota
  else if (DA_NOITE.has(id)) v = (lerNoite(noites)(d) || {})[id]
  else v = (dados.dias[d] || {})[id]
  return Number.isFinite(v) ? v : null
}
export function serieDe(dados, noites, id, de, ate) {
  const saida = []
  for (let d = de; d <= ate; d = somarDias(d, 1)) saida.push({ dia: d, valor: valorDe(dados, noites, id, d) })
  return saida
}
/** Todas as medidas de um campo raro (VO₂ máx, peso): [{dia, valor}]. */
export function medidasAvulsas(dados, id) {
  if (id === 'pesoKg' && dados.pesos) return dados.pesos.filter(p => p.kg !== null).map(p => ({ dia: p.dia, valor: p.kg }))
  return Object.keys(dados.dias).sort().filter(d => Number.isFinite(dados.dias[d][id]))
    .map(d => ({ dia: d, valor: dados.dias[d][id] }))
}
/** Desde quando o campo existe e em quantos dias. */
export function cobertura(dados, noites, id) {
  if (id === 'nota' || DA_NOITE.has(id)) {
    const ds = Object.keys(noites).filter(d => !noites[d].soNaCama).sort()
    return { desde: ds[0] || null, n: ds.length }
  }
  const ds = Object.keys(dados.dias).filter(d => Number.isFinite(dados.dias[d][id])).sort()
  return { desde: ds[0] || null, n: ds.length }
}

/* ------------------------------ normal por hora ------------------------------ */
/** Mediana, hora a hora, dos `janela` dias ANTES de `dia` que têm baldes (null se < 5 dias). */
export function normalPorHora(dados, dia, extrair, janela = 14) {
  const porHora = Array.from({ length: 24 }, () => [])
  for (let i = 1; i <= janela; i++) {
    const b = (dados.horas || {})[somarDias(dia, -i)]
    if (!Array.isArray(b)) continue
    for (let h = 0; h < 24; h++) {
      const v = b[h] ? extrair(b[h]) : null
      if (Number.isFinite(v)) porHora[h].push(v)
    }
  }
  const saida = porHora.map(vs => (vs.length >= 5 ? mediana(vs) : null))
  return saida.some(Number.isFinite) ? saida : null
}
export function primeiroDiaComHoras(dados) {
  return Object.keys(dados.horas || {}).sort()[0] || null
}
