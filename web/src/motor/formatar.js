// Números e tempos em pt-BR, do jeito que a família Zay mostra.

export function numero(v, casas = 0) {
  if (!Number.isFinite(v)) return '—'
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

/** 7.43 → '7h26' ; 0.5 → '30 min' */
export function duracaoH(h) {
  if (!Number.isFinite(h)) return '—'
  const min = Math.round(h * 60)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`
}

/** '2026-11-14 03:58:32 -0300' → '03:58' */
export function hora(texto) {
  const m = /[ T](\d{2}):(\d{2})/.exec(String(texto || ''))
  return m ? `${m[1]}:${m[2]}` : '—'
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** '2026-11-14' → '14 nov' */
export function diaCurto(dia) {
  if (!dia) return '—'
  const [, m, d] = dia.split('-')
  return `${Number(d)} ${MESES[Number(m) - 1]}`
}

/** '2026-11-14' → 'sábado, 14 nov' */
export function diaLongo(dia) {
  if (!dia) return '—'
  const s = new Date(`${dia}T12:00:00Z`).getUTCDay()
  return `${SEMANA[s]}, ${diaCurto(dia)}`
}

/** Sinal + valor: 4.2 → '+4,2' */
export function comSinal(v, casas = 0) {
  if (!Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${numero(Math.abs(v), casas)}`
}
