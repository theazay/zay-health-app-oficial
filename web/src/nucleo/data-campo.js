// A data digitada: o texto que a pessoa vê é 31/12/1990; o que o app guarda é 1990-12-31.
const ISO = /^(\d{4})-(\d\d)-(\d\d)$/
const dois = n => String(n).padStart(2, '0')

export const isoDe = (a, m, d) => `${a}-${dois(m)}-${dois(d)}`
export const diasNoMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate()

/** '1990-12-31' → '31/12/1990' ('' se não for data) */
export function textoDe(iso) {
  const m = ISO.exec(iso || '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** Põe as barras enquanto a pessoa digita. Aceita '1/5/1990' e o 1990-05-01 que o navegador preenche sozinho. */
export function mascarar(v) {
  const t = String(v || '').trim()
  if (ISO.test(t)) return textoDe(t)
  const n = t.replace(/[.\-\s]/g, '/').replace(/^(\d)\//, (_, d) => `0${d}/`).replace(/^(\d\d\/)(\d)\//, (_, a, d) => `${a}0${d}/`)
    .replace(/\D/g, '').slice(0, 8)
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/')
}

/** '31/12/1990' → '1990-12-31'; '' enquanto não for uma data que existe, dentro do limite. */
export function isoDoTexto(texto, min = '', max = '') {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(texto)
  if (!m) return ''
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (mes < 1 || mes > 12 || d < 1 || d > diasNoMes(a, mes)) return ''
  const iso = isoDe(a, mes, d)
  return (min && iso < min) || (max && iso > max) ? '' : iso
}
