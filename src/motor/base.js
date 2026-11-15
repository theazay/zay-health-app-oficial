// "O seu normal": linha de base de cada medida pelos dias anteriores (mediana e
// desvio robusto). Comparar com a própria história, não com tabela de população.
import { somarDias } from './tempo.js'

export function mediana(xs) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/** Desvio absoluto mediano × 1,4826 (vira "desvio padrão" robusto). */
export function desvioRobusto(xs) {
  const med = mediana(xs)
  if (med === null) return null
  return mediana(xs.filter(Number.isFinite).map(x => Math.abs(x - med))) * 1.4826
}

/**
 * Valores de `campo` nos `janela` dias ANTES de `dia` (o próprio dia não entra).
 * `ler(dia)` devolve o objeto do dia (ou undefined).
 */
export function valoresAntes(ler, campo, dia, janela = 28) {
  const saida = []
  for (let i = 1; i <= janela; i++) {
    const obj = ler(somarDias(dia, -i))
    const v = obj ? obj[campo] : undefined
    if (Number.isFinite(v)) saida.push(v)
  }
  return saida
}

/**
 * Linha de base: { mediana, desvio, n } com pelo menos `minimo` dias, senão null.
 * `piso` evita que um desvio quase zero transforme diferença mínima em alarme.
 */
export function linhaDeBase(ler, campo, dia, { janela = 28, minimo = 7, piso = 0 } = {}) {
  const vs = valoresAntes(ler, campo, dia, janela)
  if (vs.length < minimo) return null
  return { mediana: mediana(vs), desvio: Math.max(desvioRobusto(vs) || 0, piso), n: vs.length }
}

/** Quantos "desvios" o valor está do normal (positivo = acima). */
export function afastamento(valor, base) {
  if (!base || !Number.isFinite(valor)) return null
  if (!base.desvio) return 0
  return (valor - base.mediana) / base.desvio
}

/** Série { dia, valor } de `de` a `ate`, inclusive. */
export function serie(ler, campo, de, ate) {
  const saida = []
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const obj = ler(d)
    saida.push({ dia: d, valor: obj && Number.isFinite(obj[campo]) ? obj[campo] : null })
  }
  return saida
}
