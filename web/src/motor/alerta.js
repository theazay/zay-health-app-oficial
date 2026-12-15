// ALERTA DO CORPO — "o seu corpo pode estar combatendo algo".
// Não é diagnóstico: é a leitura de sinais que costumam mudar JUNTOS quando uma
// infecção começa, muitas vezes um ou dois dias antes dos sintomas:
//   FC em repouso ↑ · HRV ↓ · temperatura do pulso ↑ · respiração dormindo ↑ · oxigênio ↓
// Cada sinal é medido contra o SEU normal (28 dias antes do dia) e só conta o lado
// "ruim" dele. A conta é uma regressão logística pequena e transparente:
//   chance = sigmoide(b0 + Σ peso_i × sinal_i)
// com pesos padrão (a literatura de wearables + bom senso) que a CALIBRAÇÃO ajusta
// com os dias que o dono marca: "fiquei mal" / "estava bem". Nada sai da máquina:
// é tudo conta local. Puro (sem React, sem DOM) — testado em teste/motor.test.js.
import { linhaDeBase, afastamento } from './base.js'
import { somarDias } from './tempo.js'

/** Os sinais, o lado que preocupa (+1 subir, −1 cair) e o piso do desvio (ruído do sensor). */
export const SINAIS = [
  { campo: 'fcRepouso', nome: 'FC em repouso', sentido: +1, piso: 1.5, unidade: 'bpm', casas: 0 },
  { campo: 'vfc', nome: 'HRV', sentido: -1, piso: 3, unidade: 'ms', casas: 0 },
  { campo: 'tempPulso', nome: 'Temperatura do pulso', sentido: +1, piso: 0.15, unidade: '°C', casas: 2 },
  { campo: 'respiracao', nome: 'Respiração dormindo', sentido: +1, piso: 0.4, unidade: 'rpm', casas: 1 },
  { campo: 'spo2', nome: 'Oxigênio no sangue', sentido: -1, piso: 0.8, unidade: '%', casas: 0 },
]
const TETO = 3            // um sinal sozinho não passa de 3 desvios (sensor doido não manda na conta)
const PESO_HOJE = 0.65    // o dia pesa mais; o anterior entra porque doença se arrasta
export const NIVEIS_ALERTA = [   // a partir de que chance cada nível acende
  { id: 'calmo', ate: 0.25, nome: 'calmo' },
  { id: 'atencao', ate: 0.6, nome: 'atenção' },
  { id: 'alto', ate: Infinity, nome: 'alto' },
]

/** Pesos padrão (antes de qualquer marcação). b0 deixa o dia comum bem abaixo de 25%. */
export function modeloPadrao() {
  return { b0: -5.2, w: { fcRepouso: 1.0, vfc: 0.85, tempPulso: 1.1, respiracao: 0.9, spo2: 0.5 }, calibrado: null }
}

const sig = x => 1 / (1 + Math.exp(-x))
const limitar = (v, a, b) => Math.max(a, Math.min(b, v))

/** Cada sinal no dia: valor, normal, z (desvios) e a parte "ruim" (0…3). */
export function sinaisDoDia(ler, dia) {
  return SINAIS.map(s => {
    const o = ler(dia)
    const valor = o && Number.isFinite(o[s.campo]) ? o[s.campo] : null
    const base = linhaDeBase(ler, s.campo, dia, { janela: 28, minimo: 7, piso: s.piso })
    const z = afastamento(valor, base)
    return { ...s, valor, normal: base ? base.mediana : null, z, ruim: z === null ? null : limitar(z * s.sentido, 0, TETO) }
  })
}

/** Vetor de entrada da conta: hoje (65%) + ontem (35%), por sinal; sinal sem dado = 0 e anotado. */
export function entradasDoDia(ler, dia, cache) {
  const ler1 = d => {
    if (cache && cache.has(d)) return cache.get(d)
    const v = sinaisDoDia(ler, d)
    if (cache) cache.set(d, v)
    return v
  }
  const hoje = ler1(dia)
  const ontem = ler1(somarDias(dia, -1))
  const x = {}
  const faltam = []
  hoje.forEach((s, i) => {
    const a = s.ruim
    const b = ontem[i].ruim
    if (a === null && b === null) { x[s.campo] = 0; faltam.push(s.campo); return }
    x[s.campo] = a === null ? b * (1 - PESO_HOJE) : b === null ? a : PESO_HOJE * a + (1 - PESO_HOJE) * b
  })
  return { x, hoje, faltam }
}

export function nivelDe(p) {
  return NIVEIS_ALERTA.find(n => p < n.ate) || NIVEIS_ALERTA[NIVEIS_ALERTA.length - 1]
}

/** O alerta de um dia: chance, nível e quem puxou (ordenado pela contribuição). */
export function alertaDoDia(ler, dia, modelo = modeloPadrao(), cache) {
  const { x, hoje, faltam } = entradasDoDia(ler, dia, cache)
  const medidos = SINAIS.length - faltam.length
  let s = modelo.b0
  for (const k of Object.keys(modelo.w)) s += modelo.w[k] * (x[k] || 0)
  const p = sig(s)
  const sinais = hoje.map(h => ({ ...h, entrada: x[h.campo], contrib: modelo.w[h.campo] * (x[h.campo] || 0) }))
    .sort((a, b) => b.contrib - a.contrib)
  return {
    dia, p, nivel: medidos >= 2 ? nivelDe(p).id : 'semDados', medidos,
    puxando: sinais.filter(q => q.contrib >= 0.6), sinais, faltam,
  }
}

/**
 * Calibração com as marcas do dono: { 'AAAA-MM-DD': 'mal' | 'bem' }.
 * - cada "mal" vira UM exemplo positivo: o pior valor de cada sinal entre aquele dia e os 2
 *   anteriores (o corpo costuma avisar antes). Antes cada um desses 3 dias era positivo sozinho, e
 *   os que não tinham sinal nenhum só podiam ser "acertados" subindo a base de TODOS os dias —
 *   o b0 ia de −5,2 para +0,8 e até o dia marcado "bem" acendia;
 * - "bem" ⇒ negativo;
 * - dia SEM marca entra como "provavelmente bem" com o peso TOTAL igual ao número de "mal"
 *   (15/11): com peso fixo por dia, os ~390 dias somados venciam a única marca "mal" e TODOS os
 *   pesos caíam (marcar que ficou doente deixava o alerta menos sensível); sem eles, só as marcas
 *   "mal" empurravam e com 3 marcas o alerta acendia em 20% dos dias.
 * Regressão logística com o modelo padrão como âncora (L2 em volta dos pesos e, bem mais forte,
 * em volta do b0) e pesos ≥ 0 (sinal ruim nunca DIMINUI a chance). Com poucas marcas quase nada
 * muda — de propósito: duas marcas não podem reescrever o alerta.
 */
export function calibrar(ler, dias, marcas = {}, inicial = modeloPadrao()) {
  const mal = Object.keys(marcas).filter(d => marcas[d] === 'mal').sort()
  const bem = Object.keys(marcas).filter(d => marcas[d] === 'bem')
  if (!mal.length && !bem.length) return { ...inicial, calibrado: null }
  const cache = new Map()
  const amostras = []
  const chaves = Object.keys(inicial.w)
  for (const d of mal) {
    const x = Object.fromEntries(chaves.map(k => [k, 0]))
    let medidos = 0
    for (let k = 0; k <= 2; k++) {
      const e = entradasDoDia(ler, somarDias(d, -k), cache)
      medidos = Math.max(medidos, SINAIS.length - e.faltam.length)
      for (const c of chaves) x[c] = Math.max(x[c], e.x[c] || 0)
    }
    if (medidos >= 2) amostras.push({ x, y: 1, peso: 1 })
  }
  for (const d of bem) {
    const { x, faltam } = entradasDoDia(ler, d, cache)
    if (SINAIS.length - faltam.length < 2) continue
    amostras.push({ x, y: 0, peso: 1 })
  }
  // contrapeso: os dias sem marca (longe de um "mal") como "provavelmente bem", mas SOMANDO o
  // mesmo peso que as marcas "mal" — equilibram (o alerta não acende em todo dia parecido)
  // sem esmagar a marca do dono
  if (mal.length) {
    const perto = new Set()
    mal.forEach(d => { for (let k = -5; k <= 5; k++) perto.add(somarDias(d, k)) })
    const livres = []
    for (const d of dias) {
      if (marcas[d] || perto.has(d)) continue
      const { x, faltam } = entradasDoDia(ler, d, cache)
      if (SINAIS.length - faltam.length >= 2) livres.push(x)
    }
    const peso = livres.length ? mal.length / livres.length : 0
    livres.forEach(x => amostras.push({ x, y: 0, peso }))
  }
  const w = { ...inicial.w }
  let b0 = inicial.b0
  const lambdaW = 0.04     // pesos: mexem com algumas marcas
  const lambdaB = 0.6      // base: quase parada (é ela que decide quantos dias acendem)
  const passo = 0.5
  // divide por pelo menos 6: com 1–2 marcas o dado empurra pouco (não reescreve o alerta)
  const somaPeso = Math.max(6, amostras.reduce((s, a) => s + a.peso, 0))
  for (let it = 0; it < 800; it++) {
    const gw = Object.fromEntries(chaves.map(k => [k, lambdaW * (w[k] - inicial.w[k])]))
    let gb = lambdaB * (b0 - inicial.b0)
    for (const a of amostras) {
      let s = b0
      for (const k of chaves) s += w[k] * a.x[k]
      const erro = (sig(s) - a.y) * a.peso / somaPeso
      gb += erro
      for (const k of chaves) gw[k] += erro * a.x[k]
    }
    b0 -= passo * gb
    for (const k of chaves) w[k] = Math.max(0, w[k] - passo * gw[k])
  }
  return { b0, w, calibrado: { mal: mal.length, bem: bem.length, amostras: amostras.length } }
}

/** Como o modelo se saiu nas marcas: acendeu antes do "mal"? Ficou quieto no "bem"? */
export function avaliar(ler, marcas = {}, modelo = modeloPadrao()) {
  const cache = new Map()
  const res = { mal: [], bem: [] }
  for (const [d, m] of Object.entries(marcas).sort()) {
    if (m === 'mal') {
      let pico = 0
      let quando = null
      for (let k = 3; k >= 0; k--) {
        const a = alertaDoDia(ler, somarDias(d, -k), modelo, cache)
        if (a.p > pico) { pico = a.p; quando = a.dia }
      }
      res.mal.push({ dia: d, pico, quando, avisou: pico >= NIVEIS_ALERTA[0].ate })
    } else if (m === 'bem') {
      const a = alertaDoDia(ler, d, modelo, cache)
      res.bem.push({ dia: d, p: a.p, quieto: a.p < NIVEIS_ALERTA[0].ate })
    }
  }
  return {
    ...res,
    avisouAntes: res.mal.filter(x => x.avisou).length,
    falsos: res.bem.filter(x => !x.quieto).length,
  }
}

/**
 * Episódios: trechos seguidos com o alerta aceso (≥ atenção), do mais forte ao mais fraco —
 * é a lista "você ficou mal aqui?" que o dono responde para calibrar.
 */
export function episodios(ler, dias, modelo = modeloPadrao(), { limite = 8 } = {}) {
  const cache = new Map()
  const lista = []
  let atual = null
  for (const d of dias) {
    const a = alertaDoDia(ler, d, modelo, cache)
    const aceso = a.nivel === 'atencao' || a.nivel === 'alto'
    if (aceso) {
      if (!atual) atual = { de: d, ate: d, pico: a, dias: 0 }
      atual.ate = d
      atual.dias += 1
      if (a.p > atual.pico.p) atual.pico = a
    } else if (atual) { lista.push(atual); atual = null }
  }
  if (atual) lista.push(atual)
  return lista.sort((a, b) => b.pico.p - a.pico.p).slice(0, limite)
}

/** Série da chance para o gráfico (um ponto por dia). */
export function serieAlerta(ler, dias, modelo = modeloPadrao()) {
  const cache = new Map()
  return dias.map(d => {
    const a = alertaDoDia(ler, d, modelo, cache)
    return { dia: d, p: a.nivel === 'semDados' ? null : a.p, nivel: a.nivel }
  })
}

/**
 * O que pode ir para a IA (se o dono ligar): só o resumo do dia e dos 7 anteriores,
 * em números arredondados — nada de bruto, nada de identificação. A IA devolve TEXTO;
 * a chance e o nível continuam sendo os desta conta.
 */
export function resumoParaIA(ler, dia, modelo = modeloPadrao(), marcas = {}) {
  const a = alertaDoDia(ler, dia, modelo)
  const semana = []
  for (let k = 7; k >= 1; k--) {
    const d = somarDias(dia, -k)
    const b = alertaDoDia(ler, d, modelo)
    semana.push({ dia: d, chance: Math.round(b.p * 100), marca: marcas[d] || null })
  }
  return {
    dia,
    chance: Math.round(a.p * 100),
    nivel: a.nivel,
    sinais: a.sinais.map(s => ({
      sinal: s.nome, unidade: s.unidade,
      hoje: s.valor === null ? null : Number(s.valor.toFixed(s.casas)),
      normal: s.normal === null ? null : Number(s.normal.toFixed(s.casas)),
      desvios: s.z === null ? null : Number(s.z.toFixed(1)),
      ladoQuePreocupa: s.sentido > 0 ? 'subir' : 'cair',
    })),
    semanaAnterior: semana,
    calibracao: modelo.calibrado,
  }
}
