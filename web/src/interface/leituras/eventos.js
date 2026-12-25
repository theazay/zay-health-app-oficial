// OS AVISOS DO RELÓGIO: alerta de batimento, ritmo, ECG, som alto e atenção plena. Só as seções que o app conhece;
// quatro alertas do mesmo tipo na mesma noite são um acontecimento, com a contagem e as horas.
import { EVENTOS, diaDe, guardar, hora, relogioDe, minutoDoDia, somarDias } from './base.js'

const TRILHA = {
  high_heart_rate_event: 'coracao', low_heart_rate_event: 'coracao', irregular_heart_rhythm_event: 'coracao', hypertension_event: 'coracao',
  heartRateNotifications: 'coracao', ecg: 'ecg', audio_exposure_event: 'som', headphone_audio_exposure_event: 'som', mindful_session: 'plena',
}
export const TRILHAS = { coracao: 'Coração', ecg: 'ECG', som: 'Som alto', plena: 'Atenção plena' }
/** A pergunta em que cada trilha mora. */
export const ROTA_DA_TRILHA = { coracao: 'coracao', ecg: 'coracao', som: 'falta', plena: 'falta' }
const ECG = {
  SinusRhythm: 'ritmo sinusal', 'Sinus Rhythm': 'ritmo sinusal', AtrialFibrillation: 'fibrilação atrial', 'Atrial Fibrillation': 'fibrilação atrial',
  Inconclusive: 'inconclusivo', InconclusiveLowHeartRate: 'inconclusivo (FC baixa)', InconclusiveHighHeartRate: 'inconclusivo (FC alta)',
  InconclusivePoorReading: 'inconclusivo (leitura ruim)', 'Poor Recording': 'gravação ruim',
}
const DETALHE = {
  audio_exposure_event: 'ambiente passou do limite momentâneo', headphone_audio_exposure_event: 'fones acima do limite da semana',
  high_heart_rate_event: 'FC acima do limite com você em repouso', hypertension_event: 'padrão de pressão alta notado pelo relógio',
  mindful_session: 'sessão registrada no relógio',
}
function detalheDe(secao, resumo) {
  if (secao !== 'ecg') return DETALHE[secao] || ''
  const m = /classification:\s*([^·]+)/.exec(resumo || '')
  const c = m ? m[1].trim() : ''
  return c ? `classificação do relógio: ${ECG[c] || c}` : 'registro feito no relógio'
}

/** Os acontecimentos até `ate`, do mais novo ao mais velho: [{ id, dia, secao, trilha, nome, detalhe, n, horas, quando }]. `dias`: até quantos dias atrás. */
export function eventos(e, { dias = null, ate = e.dia, trilhas = null } = {}) {
  const todos = guardar(e, 'eventos', () => {
    const grupos = new Map()
    for (const x of e.dados.eventos || []) {
      if (!TRILHA[x.secao] || !x.inicio) continue
      const dia = diaDe(x.inicio)
      if (!/^\d{4}-\d\d-\d\d$/.test(dia)) continue
      const id = `${dia}|${x.secao}`
      const g = grupos.get(id) || { id, dia, secao: x.secao, trilha: TRILHA[x.secao], nome: EVENTOS[x.secao] || x.secao, detalhe: detalheDe(x.secao, x.resumo), minutos: [], textos: [] }
      const m = minutoDoDia(x.inicio)
      if (m !== null) { g.minutos.push(m); g.textos.push(hora(x.inicio)) }
      g.n = (g.n || 0) + 1
      grupos.set(id, g)
    }
    return [...grupos.values()].map(({ minutos, textos, ...g }) => {
      const hs = [...minutos].sort((a, b) => a - b)
      const quando = !hs.length ? '' : hs.length === 1 ? textos[0] : `${relogioDe(hs[0])} a ${relogioDe(hs[hs.length - 1])}`
      return { ...g, horas: hs, quando }
    }).sort((a, b) => (a.dia < b.dia ? 1 : a.dia > b.dia ? -1 : (b.horas[0] || 0) - (a.horas[0] || 0)))
  })
  const de = dias ? somarDias(ate, -(dias - 1)) : ''
  return todos.filter(x => x.dia <= ate && x.dia >= de && (!trilhas || trilhas.includes(x.trilha)))
}
