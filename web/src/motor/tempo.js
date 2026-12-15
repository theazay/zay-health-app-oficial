// Datas do jeito que o app recebe: '2026-11-14 03:58:32 -0300' (relógio local + fuso).
// O dia de uma medida é SEMPRE o dia do relógio de parede de quando ela aconteceu —
// nunca o fuso deste PC. Lógica pura: sem DOM, sem store.

const RE = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(?:([+-])(\d{2}):?(\d{2})|Z)?$/

/** '2026-11-14 03:58:32 -0300' → Date (instante certo). null se ilegível. */
export function paraData(texto) {
  if (!texto) return null
  const m = RE.exec(String(texto).trim())
  if (!m) return null
  const [, dia, hh, mm, ss = '00', sinal, fh, fm] = m
  const fuso = sinal ? `${sinal}${fh}:${fm}` : 'Z'
  const d = new Date(`${dia}T${hh}:${mm}:${ss}${fuso}`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Dia local (AAAA-MM-DD) do texto, sem converter fuso. */
export function diaDe(texto) {
  return texto ? String(texto).slice(0, 10) : null
}

/** Minutos desde a meia-noite local do texto (03:58 → 238). */
export function minutoDoDia(texto) {
  const m = /[ T](\d{2}):(\d{2})/.exec(String(texto || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** Horas entre dois textos de data (pode ser negativo). */
export function horasEntre(a, b) {
  const da = paraData(a)
  const db = paraData(b)
  if (!da || !db) return null
  return (db - da) / 3600000
}

/** '2026-11-14' ± n dias (aritmética de calendário, sem fuso). */
export function somarDias(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Lista de dias de `de` até `ate`, inclusive. */
export function diasEntre(de, ate) {
  const saida = []
  for (let d = de; d <= ate; d = somarDias(d, 1)) saida.push(d)
  return saida
}

/** 0 = domingo ... 6 = sábado. */
export function diaDaSemana(dia) {
  return new Date(`${dia}T12:00:00Z`).getUTCDay()
}
