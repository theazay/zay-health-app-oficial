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

const NO_LUGAR = /^\d{0,2}\/(\d{1,2}|\d{0,2}\/\d{0,4})$/
/**
 * Põe as barras enquanto a pessoa digita. Aceita '1/5/1990' e o 1990-05-01 que o navegador preenche sozinho. `antes`: o que estava
 * no campo. No meio de um conserto, '1/12/2026' fica assim (não é data nenhuma); o zero só entra em quem escreve do começo, ou ao sair.
 */
export function mascarar(v, antes = '') {
  const cru = String(v || '').trim()
  if (ISO.test(cru)) return textoDe(cru)
  const noFim = cru.startsWith(antes)
  let t = cru.replace(/[.\-\s]/g, '/')
  if (noFim) t = t.replace(/^(\d)\//, '0$1/').replace(/^(\d\d\/)(\d)\//, '$10$2/')
  if (NO_LUGAR.test(t)) return t
  const n = t.replace(/\D/g, '').slice(0, 8)
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/')
}

const barras = t => t.split('/').length - 1
/**
 * Uma tecla no campo → [o que ele passa a mostrar, onde fica o cursor]. Com o cursor fora do fim, nada se empurra de um pedaço para o outro:
 * trocar o 20 de 20/12/2026 por 19 dá 19/12/2026. A barra apagada volta, o que não cabe não entra, e o número que vem depois do dia passa
 * para o mês vazio: 1911 no lugar de 20/12 é 19/11, e o ano fica. A barra digitada antes da que já existe passa ao pedaço seguinte, que
 * fica selecionado (o terceiro valor é o fim da seleção): 5/11/2026 escrito em cima do 20 troca tudo. `recusou`: o algarismo antes dela não
 * coube, e a barra fica onde está; senão 05/11/2026 escrito ao lado do 20 daria 20/11/2026.
 */
export function digitar(v, antes, cursor, recusou = false) {
  const resto = v.length - cursor
  if (!resto || !antes.includes('/')) { const t = mascarar(v, antes); return [t, t.length] }
  if (v[cursor] === '/' && v === `${antes.slice(0, cursor - 1)}${v[cursor - 1]}${antes.slice(cursor - 1)}` && /[/.-]/.test(v[cursor - 1])) {
    if (recusou) return [antes, cursor - 1]
    const fim = antes.indexOf('/', cursor)
    return [antes, cursor, fim < 0 ? antes.length : fim]
  }
  const limpo = v.replace(/\s/g, '').replace(/[.-]/g, '/')
  const comBarras = limpo.slice(0, -resto) + '/'.repeat(Math.max(0, barras(antes) - barras(limpo))) + limpo.slice(-resto)
  const t = comBarras.replace(/^(\d\d)(\d\d?)\/\//, '$1/$2/')
  return NO_LUGAR.test(t) ? [t, limpo.length - resto + (t === comBarras ? 0 : 1)] : [antes, antes.length - resto]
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
