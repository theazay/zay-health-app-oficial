// Leituras derivadas da Central: tudo vem do motor (../../nucleo/consultas.js);
// aqui só se organiza para a tela. Nada é gravado.
import {
  prontidaoDoDia, linhaDeBase, mediana, desvioRobusto, somarDias, diaDe, minutoDoDia,
  diaDaSemana, numero, duracaoH, paraData, CAMPOS,
} from '../nucleo/consultas.js'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
  'setembro', 'outubro', 'novembro', 'dezembro']
export const SEMANA_CURTA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
export const SEMANA_MEDIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export const mesCurto = m => MESES[m]
export const mesLongo = m => MESES_LONGOS[m]

/** '2025-10-22' → '22 out 2025' (ano sempre que não for o do retrato) */
export function diaComAno(dia, anoRef) {
  if (!dia) return '—'
  const [a, m, d] = dia.split('-')
  const base = `${Number(d)} ${MESES[Number(m) - 1]}`
  return anoRef && String(anoRef) === a ? base : `${base} ${a}`
}

/** '2025-10' → 'out 25' */
export function mesAno(chave) {
  const [a, m] = chave.split('-')
  return `${MESES[Number(m) - 1]} ${a.slice(2)}`
}

// ---------- prontidão (com cache por base: cada envio novo é um objeto novo) ----------
const caches = new WeakMap()
export function prontidao(dados, noites, dia) {
  let c = caches.get(dados)
  if (!c) { c = new Map(); caches.set(dados, c) }
  if (!c.has(dia)) c.set(dia, prontidaoDoDia(dados.dias, noites, dia))
  return c.get(dia)
}

// ---------- noites ----------
/** Minutos contados a partir das 18h da véspera do dia em que acordou (para a régua da noite). */
export function minutosDaNoite(noite) {
  if (!noite) return null
  const mi = minutoDoDia(noite.inicio)
  const mf = minutoDoDia(noite.fim)
  const mesmoDia = diaDe(noite.inicio) === noite.dia
  return { deitou: 360 + mi + (mesmoDia ? 0 : -1440), acordou: 360 + mf }
}

/** Minutos da régua → '04:10' */
export function relogio(rel) {
  if (!Number.isFinite(rel)) return '—'
  const m = ((Math.round(rel) + 1080) % 1440 + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

const cacheNoite = new WeakMap()
/** ler(d) → objeto plano da noite com fases (ou undefined: sem noite ou só "na cama"). */
export function lerNoite(noites) {
  let f = cacheNoite.get(noites)
  if (f) return f
  const memo = {}
  f = d => {
    if (d in memo) return memo[d]
    const n = noites[d]
    let v
    if (n && !n.soNaCama) {
      const r = minutosDaNoite(n)
      v = {
        dormidoH: n.dormidoH, profundoH: n.profundoH, remH: n.remH, coreH: n.coreH,
        acordadoH: n.acordadoH, reparadorH: n.profundoH + n.remH, despertares: n.despertares,
        eficiencia: Number.isFinite(n.eficiencia) ? n.eficiencia * 100 : undefined,
        janelaH: n.janelaH, deitou: r.deitou, acordou: r.acordou,
      }
    }
    memo[d] = v
    return v
  }
  cacheNoite.set(noites, f)
  return f
}

// ---------- registro de medidas para Tendências ----------
// fonte: 'dia' (dados.dias), 'noite' (motor de sono), 'prontidao'
const DE_DIA = id => ({ ...CAMPOS[id], fonte: 'dia' })
export const MEDIDAS = {
  nota: { rotulo: 'Nota de prontidão', unidade: '', casas: 0, fonte: 'prontidao' },
  dormidoH: { rotulo: 'Sono dormido', unidade: 'h', tipo: 'duracao', fonte: 'noite' },
  reparadorH: { rotulo: 'Profundo + REM', unidade: 'h', tipo: 'duracao', fonte: 'noite' },
  profundoH: { rotulo: 'Sono profundo', unidade: 'h', tipo: 'duracao', fonte: 'noite' },
  remH: { rotulo: 'Sono REM', unidade: 'h', tipo: 'duracao', fonte: 'noite' },
  eficiencia: { rotulo: 'Eficiência do sono', unidade: '%', casas: 0, fonte: 'noite' },
  despertares: { rotulo: 'Despertares', unidade: '', casas: 1, fonte: 'noite' },
  deitou: { rotulo: 'Hora de dormir', unidade: '', tipo: 'relogio', fonte: 'noite' },
  acordou: { rotulo: 'Hora de acordar', unidade: '', tipo: 'relogio', fonte: 'noite' },
  ...Object.fromEntries(Object.keys(CAMPOS).map(k => [k, DE_DIA(k)])),
}
MEDIDAS.vo2max.rara = true
MEDIDAS.pesoKg.rara = true

export const GRUPOS = [
  { id: 'prontidao', rotulo: 'Prontidão', campos: ['nota'] },
  { id: 'sono', rotulo: 'Sono', campos: ['dormidoH', 'reparadorH', 'profundoH', 'remH', 'eficiencia', 'despertares', 'deitou', 'acordou'] },
  { id: 'coracao', rotulo: 'Coração', campos: ['fcRepouso', 'vfc', 'fcMed', 'fcMin', 'fcMax', 'fcCaminhada'] },
  { id: 'noite', rotulo: 'Corpo à noite', campos: ['respiracao', 'spo2', 'tempPulso', 'disturbiosResp'] },
  { id: 'atividade', rotulo: 'Atividade', campos: ['passos', 'distanciaKm', 'energiaAtiva', 'energiaBasal', 'exercicioMin', 'emPeHoras', 'emPeMin', 'andares', 'esforco'] },
  { id: 'ambiente', rotulo: 'Ambiente', campos: ['ruido', 'fones', 'luzDiaMin'] },
  { id: 'marcha', rotulo: 'Marcha', campos: ['velocidadeCaminhada', 'passadaCm', 'apoioDuplo', 'assimetria'] },
  { id: 'raras', rotulo: 'Medidas raras', campos: ['vo2max', 'pesoKg'] },
]

/** Função ler(d) → objeto com o campo, conforme a fonte da medida. */
export function leitorDe(campo, dados, noites) {
  const m = MEDIDAS[campo]
  if (m.fonte === 'noite') return lerNoite(noites)
  if (m.fonte === 'prontidao') return d => { const p = prontidao(dados, noites, d); return p.nota === null ? undefined : { nota: p.nota } }
  return d => dados.dias[d]
}

/** Valor formatado de uma medida: { n, u } (número e unidade separados para o tipo). */
export function formatar(campo, v) {
  const m = MEDIDAS[campo] || {}
  if (!Number.isFinite(v)) return { n: '—', u: '' }
  if (m.tipo === 'duracao') return { n: duracaoH(v), u: '' }
  if (m.tipo === 'relogio') return { n: relogio(v), u: '' }
  return { n: numero(v, m.casas ?? 0), u: m.unidade || '' }
}
export const textoDe = (campo, v) => { const f = formatar(campo, v); return f.u ? `${f.n} ${f.u}` : f.n }

/** Primeiro dia com a medida (para dizer "desde ..."). */
// por base de dados: quando chega envio novo, a ponte troca o objeto e a conta se refaz
const cachePrimeiro = new WeakMap()
export function primeiroDia(campo, dados, noites, dias) {
  const k = campo
  if (!cachePrimeiro.has(dados)) cachePrimeiro.set(dados, new Map())
  const c = cachePrimeiro.get(dados)
  if (c.has(k)) return c.get(k)
  const ler = leitorDe(campo, dados, noites)
  let achado = null
  let n = 0
  for (const d of dias) {
    const o = ler(d)
    if (o && Number.isFinite(o[campo])) { if (!achado) achado = d; n++ }
  }
  const r = { dia: achado, n }
  c.set(k, r)
  return r
}

/** Série agrupada: passo 'dia' | 'semana' | 'mes' → [{ chave, inicio, fim, valor, n }] */
export function serieAgrupada(ler, campo, de, ate, passo) {
  const baldes = []
  let atual = null
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const chave = passo === 'dia' ? d
      : passo === 'semana' ? somarDias(d, -((diaDaSemana(d) + 6) % 7))
        : d.slice(0, 7)
    if (!atual || atual.chave !== chave) {
      atual = { chave, inicio: d, fim: d, soma: 0, n: 0, vals: [] }
      baldes.push(atual)
    }
    atual.fim = d
    const o = ler(d)
    const v = o ? o[campo] : undefined
    if (Number.isFinite(v)) { atual.soma += v; atual.n++; atual.vals.push({ dia: d, v }) }
  }
  return baldes.map(b => ({ chave: b.chave, inicio: b.inicio, fim: b.fim, n: b.n, vals: b.vals,
    valor: b.n ? b.soma / b.n : null }))
}

/** Normal do dono para um campo no dia (28 dias antes), com piso pequeno. */
export function normalDe(ler, campo, dia) {
  return linhaDeBase(ler, campo, dia, { janela: 28, minimo: 7 })
}

/** Últimos n valores de um campo terminando em `dia` (para as faíscas). */
export function ultimos(ler, campo, dia, n = 14) {
  const saida = []
  for (let i = n - 1; i >= 0; i--) {
    const o = ler(somarDias(dia, -i))
    saida.push(o && Number.isFinite(o[campo]) ? o[campo] : null)
  }
  return saida
}

export { mediana, desvioRobusto }

// ---------- trechos de uma noite (para o hipnograma) ----------
const FASE = { Core: 'core', Deep: 'profundo', REM: 'rem', Awake: 'acordado', Asleep: 'semEstagio' }
export function trechosDaNoite(dados, noite) {
  if (!noite || noite.soNaCama) return []
  const ini = +paraData(noite.inicio)
  const fim = +paraData(noite.fim)
  const vespera = somarDias(noite.dia, -1)
  const fonte = noite.fonte || ''
  const saida = []
  for (const t of dados.trechosSono || []) {
    const d0 = String(t.inicio).slice(0, 10)
    if (d0 !== noite.dia && d0 !== vespera) continue
    if ((t.fonte || '') !== fonte || !FASE[t.estagio]) continue
    const a = +paraData(t.inicio)
    const b = +paraData(t.fim)
    if (!(b > a) || a < ini - 1000 || b > fim + 1000) continue
    saida.push({ a, b, fase: FASE[t.estagio] })
  }
  return saida.sort((x, y) => x.a - y.a)
}

/** Deslocamento do fuso escrito no texto ('-0300' → -3 h em ms). */
export function fusoMs(texto) {
  const m = /([+-])(\d{2}):?(\d{2})\s*$/.exec(String(texto || ''))
  if (!m) return 0
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60000
}

// ---------- eventos ----------
export const EVENTOS_CORACAO = ['high_heart_rate_event', 'low_heart_rate_event', 'irregular_heart_rhythm_event',
  'hypertension_event', 'ecg', 'heartRateNotifications']
export const EVENTOS_SOM = ['audio_exposure_event', 'headphone_audio_exposure_event']

const ECG = { SinusRhythm: 'ritmo sinusal', 'Sinus Rhythm': 'ritmo sinusal', AtrialFibrillation: 'fibrilação atrial',
  'Atrial Fibrillation': 'fibrilação atrial', Inconclusive: 'inconclusivo', InconclusiveLowHeartRate: 'inconclusivo (FC baixa)',
  InconclusiveHighHeartRate: 'inconclusivo (FC alta)', InconclusivePoorReading: 'inconclusivo (leitura ruim)' }
export function detalheEvento(e) {
  if (e.secao === 'ecg') {
    const m = /classification:\s*([^·]+)/.exec(e.resumo || '')
    const c = m ? m[1].trim() : ''
    return c ? `classificação do relógio: ${ECG[c] || c}` : ''
  }
  return ''
}

/** Agrupa eventos por (dia, seção): [{ dia, secao, n, primeiro, ultimo, detalhe }] do mais novo ao mais velho. */
export function agruparEventos(eventos, secoes) {
  const mapa = new Map()
  for (const e of eventos || []) {
    if (!secoes.includes(e.secao)) continue
    const dia = diaDe(e.inicio)
    const k = `${dia}|${e.secao}`
    const g = mapa.get(k) || { dia, secao: e.secao, n: 0, horas: [], detalhe: detalheEvento(e) }
    g.n++
    g.horas.push(String(e.inicio).slice(11, 16))
    mapa.set(k, g)
  }
  return [...mapa.values()].map(g => {
    g.horas.sort()
    return { ...g, primeiro: g.horas[0], ultimo: g.horas[g.horas.length - 1] }
  }).sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : 0))
}
