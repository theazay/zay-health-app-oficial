// DIÁRIO de alimentação e água (1.1): metas, ritmo, lembretes e padrões. Lógica pura — sem
// DOM, sem store; recebe o diário (GET /api/diario), os dados do relógio e as noites.
//
// Escolhas do dono (15/11/2026): comida em dois níveis (refeição rápida ou detalhada em
// alimentos/gramas); meta de água pelo PESO e pelo TREINO; dicas ligadas ao sono, ao alerta do
// corpo e ao horário do dia, e a IA (opcional) para comentar. Nada aqui é prescrição.
import { minutoDoDia, somarDias } from './tempo.js'
import { mediana } from './base.js'
import { asHoras, ateAs } from './formatar.js'

export const TIPOS_REFEICAO = [
  { id: 'cafe', rotulo: 'Café da manhã', ate: 10 * 60 + 30 },
  { id: 'almoco', rotulo: 'Almoço', ate: 15 * 60 },
  { id: 'lanche', rotulo: 'Lanche', ate: 18 * 60 + 30 },
  { id: 'jantar', rotulo: 'Jantar', ate: 22 * 60 + 30 },
  { id: 'ceia', rotulo: 'Ceia', ate: 24 * 60 },
  { id: 'outro', rotulo: 'Outro', ate: null },
]
export const NOME_TIPO = Object.fromEntries(TIPOS_REFEICAO.map(t => [t.id, t.rotulo]))
export const PORCOES = [
  { id: 'leve', rotulo: 'Leve' },
  { id: 'normal', rotulo: 'Normal' },
  { id: 'pesado', rotulo: 'Pesado' },
]
const NOITE = new Set(['jantar', 'ceia'])
const COPO = 250

/** O tipo de refeição que faz sentido para a hora (minutos do dia; 0h–4h conta como ceia). */
export function tipoPelaHora(min) {
  if (!Number.isFinite(min)) return 'outro'
  if (min < 4 * 60) return 'ceia'
  if (min < 5 * 60) return 'outro'
  return (TIPOS_REFEICAO.find(t => t.ate !== null && min < t.ate) || { id: 'ceia' }).id
}

const hm = h => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(h || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
/** 1390 → '23:10' (minutos podem passar de 24h: 1530 = 01:30 do dia seguinte). */
export function relogioDe(min) {
  if (!Number.isFinite(min)) return '—'
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
const arred = (v, passo) => Math.round(v / passo) * passo

/* ------------------------------------------------------------------ o dia */

export function refeicoesDoDia(diario, dia) {
  return (diario?.refeicoes || []).filter(r => r.dia === dia).sort((a, b) => (a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : 0))
}
export function aguaDoDia(diario, dia) {
  const lista = (diario?.agua || []).filter(a => a.dia === dia).sort((a, b) => (a.hora < b.hora ? -1 : 1))
  return { lista, ml: lista.reduce((s, a) => s + a.ml, 0) }
}
/** Soma dos itens detalhados (kcal, proteína, carboidrato, gordura). null se nada detalhado. */
export function totaisDe(refeicoes) {
  let algum = false
  const t = { kcal: 0, prot: 0, carb: 0, gord: 0 }
  for (const r of refeicoes) {
    for (const it of r.itens || []) {
      algum = true
      for (const k of Object.keys(t)) t[k] += Number(it[k]) || 0
    }
  }
  return algum ? t : null
}
export const kcalDaRefeicao = r => ((r.itens || []).length ? r.itens.reduce((s, it) => s + (Number(it.kcal) || 0), 0) : null)

/** Item detalhado a partir de um alimento (por 100 g) e das gramas. */
export function itemDe(alimento, gramas) {
  const f = gramas / 100
  const r = v => Math.round((Number(v) || 0) * f * 10) / 10
  return { nome: alimento.nome, gramas, alimento: alimento.id, kcal: r(alimento.kcal), prot: r(alimento.prot), carb: r(alimento.carb), gord: r(alimento.gord) }
}

/* ------------------------------------------------------------------ meta de água */

/**
 * O peso registrado à mão por cima do que veio do app Saúde: um por dia, e kg null = ignorar o daquele dia.
 * → { ...dados, dias (com o pesoKg que vale), pesos: [{ dia, kg, de: 'manual'|'saude', saude }] } em ordem.
 * Peso de um dia sem medida nenhuma fica só em `pesos`: ele não inventa um dia de relógio na faixa.
 */
export function juntarPesos(dados, manuais = []) {
  const dias = { ...dados.dias }
  const meus = new Set(manuais.map(p => p.dia))
  const pesos = Object.keys(dias).filter(d => Number.isFinite(dias[d].pesoKg) && !meus.has(d))
    .map(d => ({ dia: d, kg: dias[d].pesoKg, de: 'saude', saude: dias[d].pesoKg }))
  for (const { dia, kg } of manuais) {
    const antes = dias[dia]
    pesos.push({ dia, kg, de: 'manual', saude: antes && Number.isFinite(antes.pesoKg) ? antes.pesoKg : null })
    if (!antes) continue
    dias[dia] = { ...antes, pesoKg: kg }
    if (kg === null) delete dias[dia].pesoKg
  }
  pesos.sort((a, b) => (a.dia < b.dia ? -1 : 1))
  return { ...dados, dias, pesos }
}

/** O último peso até o dia → { kg, dia, de } ou null. */
export function pesoAte(dados, dia, dias) {
  if (dados.pesos) return dados.pesos.filter(p => p.kg !== null && p.dia <= dia).at(-1) || null
  for (let i = dias.length - 1; i >= 0; i--) {
    if (dias[i] > dia) continue
    const p = dados.dias[dias[i]]?.pesoKg
    if (Number.isFinite(p)) return { kg: p, dia: dias[i] }
  }
  return null
}

/**
 * Meta de água do dia. Modo 'peso': ml/kg × peso + extra pelo exercício do dia (minutos do anel
 * verde do relógio; a cada 30 min, `extraTreinoMl`). Modo 'fixa': o número que o dono escolheu.
 * O peso: o registrado à mão; senão o número fixo das metas (só quem já o tinha); senão o do app Saúde.
 * → { metaMl, baseMl, extraMl, pesoKg, pesoDe ('manual'|'ajuste'|'saude'|null), exercicioMin, modo }
 */
export function metaAgua(metas, dados, dia, dias) {
  const m = metas || {}
  if (m.aguaModo === 'fixa') {
    return { metaMl: m.aguaFixaMl || 3000, baseMl: m.aguaFixaMl || 3000, extraMl: 0, pesoKg: null, pesoDe: null, exercicioMin: null, modo: 'fixa' }
  }
  const s = pesoAte(dados, dia, dias)
  const p = Number.isFinite(m.pesoKg) && s?.de !== 'manual' ? { kg: m.pesoKg, de: 'ajuste' } : s && { de: 'saude', ...s }
  const mlKg = m.aguaMlKg || 35
  const baseMl = p ? arred(p.kg * mlKg, 50) : 2500        // sem peso: 2,5 L de partida
  const ex = Number(dados.dias[dia]?.exercicioMin) || 0
  const extraMl = arred((ex / 30) * (m.extraTreinoMl ?? 500), 50)
  return { metaMl: baseMl + extraMl, baseMl, extraMl, pesoKg: p ? p.kg : null, pesoDe: p ? p.de : null, pesoDia: p?.dia || null, exercicioMin: ex, mlKg, modo: 'peso' }
}

/* ------------------------------------------------------------------ a janela do dia */

/**
 * Quando o dia "acordado" começa e termina: acordou = fim da noite do dia (se houver); deitar =
 * a mediana da hora de dormir das últimas 14 noites (em minutos desde a meia-noite do dia; pode
 * passar de 1440 — 01:30 vira 1530). Sem sono: 07:00 → 23:00.
 */
export function janelaDoDia(noites, dia) {
  const n = noites?.[dia]
  const acordou = n ? minutoDoDia(n.fim) : null
  const deitares = []
  for (let i = 0; i < 14; i++) {
    const nn = noites?.[somarDias(dia, -i)]           // as 14 noites que terminam até este dia
    if (!nn) continue
    const m = minutoDoDia(nn.inicio)
    if (m === null) continue
    deitares.push(m < 12 * 60 ? m + 1440 : m)          // 01:30 → 25:30
  }
  const deitar = deitares.length >= 3 ? mediana(deitares) : 23 * 60
  return {
    acordou: acordou !== null && acordou < 15 * 60 ? acordou : 7 * 60,
    acordouMedido: acordou !== null,
    deitar,
    deitarMedido: deitares.length >= 3,
  }
}

/**
 * Ritmo da água: quanto já devia ter bebido até `agoraMin`, terminando a meta 2 h antes de
 * deitar (para não acordar de madrugada). → { esperadoMl, faltaAgoraMl, faltaMl, copos, ateMin }
 */
export function ritmoAgua(metaMl, bebidoMl, agoraMin, janela) {
  const ini = janela.acordou
  const fim = Math.max(ini + 6 * 60, janela.deitar - 120)
  const fr = Math.min(1, Math.max(0, (agoraMin - ini) / (fim - ini)))
  const esperadoMl = arred(metaMl * fr, 50)
  const faltaAgoraMl = Math.max(0, esperadoMl - bebidoMl)
  const faltaMl = Math.max(0, metaMl - bebidoMl)
  return { esperadoMl, faltaAgoraMl, faltaMl, copos: Math.ceil(faltaAgoraMl / COPO), ateMin: fim, fracao: fr }
}

/* ------------------------------------------------------------------ lembretes */

/**
 * Lembretes do dia (pelo horário, pelo sono e pelo alerta do corpo). `agoraMin` = null para um
 * dia que já passou (aí só o balanço). → [{ id, tom: 'aviso'|'ok'|'info', texto }]
 */
export function lembretes({ diario, dados, noites, dia, dias, agoraMin, alertaNivel }) {
  const saida = []
  const meta = metaAgua(diario?.metas, dados, dia, dias)
  const { ml } = aguaDoDia(diario, dia)
  const refs = refeicoesDoDia(diario, dia)
  const jan = janelaDoDia(noites, dia)
  const L = numeroMl                       // abaixo de 1 L, em ml ("250 ml", não "0,3 L")
  const passado = agoraMin === null || agoraMin === undefined

  // água
  if (ml >= meta.metaMl) {
    saida.push({ id: 'agua-ok', tom: 'ok', texto: `Meta de água batida: ${L(ml)} de ${L(meta.metaMl)}.` })
  } else if (passado) {
    saida.push({ id: 'agua-dia', tom: ml < meta.metaMl * 0.7 ? 'aviso' : 'info', texto: `Água no dia: ${L(ml)} de ${L(meta.metaMl)} (${Math.round((ml / meta.metaMl) * 100)}% da meta).` })
  } else {
    const r = ritmoAgua(meta.metaMl, ml, agoraMin, jan)
    if (r.faltaAgoraMl >= COPO) {
      const ate = Math.min(r.ateMin, agoraMin + 120)
      saida.push({
        id: 'agua-ritmo', tom: 'aviso',
        texto: `${relogioDe(agoraMin)} e ${L(ml)} de ${L(meta.metaMl)}: para ficar no ritmo, beba uns ${numeroMl(r.faltaAgoraMl)} ${ateAs(relogioDe(ate))} (${r.copos} ${r.copos === 1 ? 'copo' : 'copos'}).`,
      })
    } else if (r.faltaMl > 0) {
      saida.push({ id: 'agua-em-dia', tom: 'ok', texto: `Água em dia: faltam ${numeroMl(r.faltaMl)} ${ateAs(relogioDe(r.ateMin))}, 2 h antes de você costumar deitar.` })
    }
    if (meta.extraMl > 0) saida.push({ id: 'agua-treino', tom: 'info', texto: `O treino de hoje (${Math.round(meta.exercicioMin)} min de exercício) somou ${numeroMl(meta.extraMl)} à meta.` })
  }

  // refeições pelo horário
  const tem = t => refs.some(r => r.tipo === t)
  if (!passado) {
    if (agoraMin >= 15 * 60 && !tem('almoco')) saida.push({ id: 'sem-almoco', tom: 'info', texto: 'Ainda sem almoço registrado hoje.' })
    const limiteJantar = jan.deitar - 120
    if (!tem('jantar') && agoraMin >= limiteJantar - 90 && agoraMin < limiteJantar) {
      saida.push({ id: 'jantar-cedo', tom: 'info', texto: `Para jantar com 2 h de folga antes de deitar (${relogioDe(jan.deitar)}), coma ${ateAs(relogioDe(limiteJantar))}.` })
    }
  }
  const ultimaNoite = refs.filter(r => NOITE.has(r.tipo)).map(r => ({ r, m: hmNoite(r.hora) })).sort((a, b) => b.m - a.m)[0]
  if (ultimaNoite && ultimaNoite.m > jan.deitar - 120) {
    saida.push({ id: 'jantar-tarde', tom: 'aviso', texto: `${NOME_TIPO[ultimaNoite.r.tipo]} ${asHoras(ultimaNoite.r.hora)}, menos de 2 h antes da sua hora de deitar (${relogioDe(jan.deitar)}): costuma pesar no sono.` })
  }
  if (ultimaNoite && ultimaNoite.r.porcao === 'pesado') {
    saida.push({ id: 'noite-pesada', tom: 'info', texto: 'Refeição pesada à noite: digestão longa costuma deixar o sono mais leve.' })
  }

  // alerta do corpo
  if (alertaNivel === 'atencao' || alertaNivel === 'alto') {
    saida.push({ id: 'alerta', tom: 'aviso', texto: `O alerta do corpo está em ${alertaNivel === 'alto' ? 'alto' : 'atenção'}: capriche na água e prefira refeições leves hoje.` })
  }
  return saida
}
const numeroMl = v => (v >= 1000 ? `${String((v / 1000).toFixed(1)).replace('.', ',')} L` : `${Math.round(v)} ml`)
/** '01:30' de uma ceia conta como 25:30 (depois da meia-noite, ainda é a noite do dia). */
const hmNoite = h => { const m = hm(h); return m !== null && m < 5 * 60 ? m + 1440 : m }

/* ------------------------------------------------------------------ padrões */

export const MINIMO_PADRAO = 5          // dias em cada grupo para o app falar do padrão
export const PADROES = {
  'jantar-tarde': { nome: 'Jantar tarde', descricao: 'última refeição a menos de 2 h de dormir' },
  'agua-baixa': { nome: 'Pouca água', descricao: 'dias abaixo de 70% da meta de água' },
  'noite-pesada': { nome: 'Noite pesada', descricao: 'jantar ou ceia marcados como pesados' },
}
const MEDIDAS = {
  HRV: { ler: (dados, noites, d) => dados.dias[somarDias(d, 1)]?.vfc, casas: 0, un: 'ms', melhor: 'maior', limiar: 3 },
  sono: { ler: (dados, noites, d) => noites?.[somarDias(d, 1)]?.dormidoH, casas: 1, un: 'h', melhor: 'maior', limiar: 0.25 },
  'FC em repouso': { ler: (dados, noites, d) => dados.dias[somarDias(d, 1)]?.fcRepouso, casas: 0, un: 'bpm', melhor: 'menor', limiar: 2 },
}
export const MEDIDAS_PADRAO = MEDIDAS

/**
 * O que o histórico do dono mostra: em dias COM o padrão, a noite seguinte (sono) e a manhã
 * seguinte (HRV, FC em repouso) comparadas com os dias SEM ele. Correlação, não causa; só aparece
 * com MINIMO_PADRAO dias em cada lado e diferença que passa do limiar da medida.
 * → { padroes: [{ chave, medida, comPadrao, semPadrao, diasCom, diasSem, pior }], diasComDiario, faltam }
 */
export function padroes({ diario, dados, noites, dias }) {
  const comDiario = new Set([...(diario?.refeicoes || []).map(r => r.dia), ...(diario?.agua || []).map(a => a.dia)])
  const grupos = { 'jantar-tarde': [[], []], 'agua-baixa': [[], []], 'noite-pesada': [[], []] }
  for (const d of comDiario) {
    const refs = refeicoesDoDia(diario, d)
    const noiteSeg = noites?.[somarDias(d, 1)]
    const ultima = refs.filter(r => NOITE.has(r.tipo)).map(r => hmNoite(r.hora)).sort((a, b) => b - a)[0]
    if (ultima !== undefined && noiteSeg) {
      const dormiu = minutoDoDia(noiteSeg.inicio)
      const dm = dormiu < 12 * 60 ? dormiu + 1440 : dormiu
      grupos['jantar-tarde'][dm - ultima < 120 ? 0 : 1].push(d)
    }
    const noturnas = refs.filter(r => NOITE.has(r.tipo) && r.porcao)
    if (noturnas.length) grupos['noite-pesada'][noturnas.some(r => r.porcao === 'pesado') ? 0 : 1].push(d)
    const ag = aguaDoDia(diario, d)
    if (ag.lista.length) {
      const meta = metaAgua(diario.metas, dados, d, dias).metaMl
      if (ag.ml < meta * 0.7) grupos['agua-baixa'][0].push(d)
      else if (ag.ml >= meta * 0.9) grupos['agua-baixa'][1].push(d)
    }
  }
  const achados = []
  for (const [chave, [com, sem]] of Object.entries(grupos)) {
    for (const [medida, M] of Object.entries(MEDIDAS)) {
      const vc = com.map(d => M.ler(dados, noites, d)).filter(Number.isFinite)
      const vs = sem.map(d => M.ler(dados, noites, d)).filter(Number.isFinite)
      if (vc.length < MINIMO_PADRAO || vs.length < MINIMO_PADRAO) continue
      const a = mediana(vc)
      const b = mediana(vs)
      if (Math.abs(a - b) < M.limiar) continue
      const pior = M.melhor === 'maior' ? a < b : a > b
      achados.push({ chave, medida, comPadrao: round(a, M.casas), semPadrao: round(b, M.casas), diasCom: vc.length, diasSem: vs.length, pior })
    }
  }
  achados.sort((x, y) => Number(y.pior) - Number(x.pior))
  return { padroes: achados, diasComDiario: comDiario.size, faltam: Math.max(0, 2 * MINIMO_PADRAO - comDiario.size) }
}
const round = (v, c) => Math.round(v * 10 ** c) / 10 ** c

/* ------------------------------------------------------------------ resumo para a IA */

/** Só números e listas fechadas — NUNCA o texto do que a pessoa comeu (o receptor confere de novo). */
export function resumoDiarioParaIA({ diario, dados, noites, dia, dias, agoraMin, alertaNivel }) {
  const meta = metaAgua(diario?.metas, dados, dia, dias)
  const { ml } = aguaDoDia(diario, dia)
  const refs = refeicoesDoDia(diario, dia)
  const jan = janelaDoDia(noites, dia)
  const r = agoraMin === null || agoraMin === undefined ? null : ritmoAgua(meta.metaMl, ml, agoraMin, jan)
  const tot = totaisDe(refs)
  const p = padroes({ diario, dados, noites, dias }).padroes
  const noite = noites?.[dia]
  return {
    dia,
    hora: agoraMin === null || agoraMin === undefined ? null : relogioDe(agoraMin),
    agua: { bebidoMl: ml, metaMl: meta.metaMl, esperadoAteAgoraMl: r ? r.esperadoMl : meta.metaMl },
    refeicoes: refs.map(x => ({ tipo: x.tipo, hora: x.hora, porcao: x.porcao || null, qualidade: x.qualidade ?? null, kcal: kcalDaRefeicao(x) })),
    totais: tot ? { kcal: round(tot.kcal, 0), prot: round(tot.prot, 0), carb: round(tot.carb, 0), gord: round(tot.gord, 0) } : null,
    kcalMeta: diario?.metas?.kcalMeta ?? null,
    sono: { horas: Number.isFinite(noite?.dormidoH) ? round(noite.dormidoH, 1) : null, deitarDeCostume: jan.deitarMedido ? relogioDe(jan.deitar) : null },
    alerta: alertaNivel || null,
    padroes: p.slice(0, 5).map(({ chave, medida, comPadrao, semPadrao, diasCom, diasSem }) => ({ chave, medida, comPadrao, semPadrao, diasCom, diasSem })),
  }
}

/* ------------------------------------------------------------------ histórico curto */

/** Últimos `n` dias até `dia`: água vs meta e nº de refeições. */
export function historicoDiario({ diario, dados, dia, dias, n = 14 }) {
  const saida = []
  for (let i = n - 1; i >= 0; i--) {
    const d = somarDias(dia, -i)
    const ml = aguaDoDia(diario, d).ml
    saida.push({ dia: d, ml, metaMl: metaAgua(diario?.metas, dados, d, dias).metaMl, refeicoes: refeicoesDoDia(diario, d).length })
  }
  return saida
}
