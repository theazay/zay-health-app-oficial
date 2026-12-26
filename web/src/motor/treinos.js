// TREINOS (1.5): zonas de FC, eficiência, carga, recordes e a pergunta "estou evoluindo?".
// Lógica pura, sem DOM. Compara só o que é comparável: o mesmo tipo de treino, no mesmo ambiente
// (esteira com esteira, rua com rua), e nunca dá veredito com poucas sessões.
import { mediana } from './base.js'
import { diaDaSemana, somarDias } from './tempo.js'

const ok = Number.isFinite
const diaT = t => t.inicio.slice(0, 10)
const minutos = t => (ok(t.duracaoS) ? t.duracaoS / 60 : null)

/** Idade em anos (com fração) de quem nasceu em `nascimento` no dia `dia`. */
export function idadeEm(nascimento, dia) {
  if (!nascimento || !dia) return null
  const a = (Date.parse(`${dia}T12:00:00Z`) - Date.parse(`${nascimento}T12:00:00Z`)) / (365.2425 * 864e5)
  return ok(a) && a > 0 && a < 120 ? a : null
}

/* ------------------------------ zonas ------------------------------ */

// Treinos em que ir ao limite quer dizer coração perto da máxima. Ficam de fora a força (o músculo cansa antes do coração), a
// natação (na água o coração bate menos e o pulso lê mal), a caminhada e a trilha (as pernas e o terreno seguram antes), o
// treino cruzado (mistura força) e o que é de equilíbrio ou alongamento.
const AEROBICOS = new Set([6, 8, 13, 16, 23, 25, 30, 35, 36, 37, 41, 43, 44, 48, 49, 60, 63, 64, 65, 68, 69, 71, 73, 74, 77, 82])
/**
 * A prova para baixar a FC máxima. `limite`: a nota de esforço, de 10, a partir da qual o treino foi "no limite" (9 e 10 no
 * relógio). Só vale a nota DADA PELA PESSOA: a estimada pelo relógio sai da própria FC, e seria a medida provando a si mesma.
 * Nota 8 não serve: é treino forte, com o coração ainda longe da máxima, e baixaria a FC de quem nunca foi ao limite.
 * `treinos`: quantos desses no ano. `folga`: por quanto a fórmula pode errar.
 */
export const FC_MAX = { limite: 9, treinos: 3, folga: 20 }

/**
 * FC máxima de referência → { bpm, origem, formula?, vista?, noLimite? }.
 *   'idade'    a fórmula (Tanaka: 208 − 0,7 × idade);
 *   'vista'    a maior vista em treino no último ano: passou da fórmula, ou não há nascimento. O que o relógio já MEDIU acima
 *              da fórmula vale mais que a fórmula;
 *   'treinos'  abaixo da fórmula, e só com prova: quem foi ao limite em `FC_MAX.treinos` treinos aeróbicos no ano (`noLimite`)
 *              e nunca chegou nela tem a máxima mais baixa. Vale a maior vista, no máximo `FC_MAX.folga` abaixo da fórmula
 *              (ela erra uns 10 bpm para cada lado). Sem essa prova fica a fórmula: quem não vai ao limite não mostra a máxima.
 */
export function fcMaximaDe(dados, dia, nascimento = null) {
  const de = somarDias(dia, -365)
  const ts = (dados.treinos || []).filter(t => diaT(t) >= de && diaT(t) <= dia && ok(t.fcMax))
  const vista = ts.length ? Math.round(Math.max(...ts.map(t => t.fcMax))) : null
  const idade = idadeEm(nascimento, dia)
  if (idade === null) return vista ? { bpm: vista, origem: 'vista' } : null
  const formula = Math.round(208 - 0.7 * idade)
  if (vista > formula) return { bpm: vista, origem: 'vista' }
  const noLimite = ts.filter(t => AEROBICOS.has(Number(t.tipoCodigo)) && t.esforco >= FC_MAX.limite && t.duracaoS >= 600).length
  if (vista !== null && vista < formula && noLimite >= FC_MAX.treinos) {
    return { bpm: Math.max(vista, formula - FC_MAX.folga), origem: 'treinos', formula, vista, noLimite }
  }
  return { bpm: formula, origem: 'idade' }
}

export function fcRepousoDe(dados, dia) {
  const vs = []
  for (let i = 0; i < 28; i++) vs.push((dados.dias[somarDias(dia, -i)] || {}).fcRepouso)
  return mediana(vs.filter(ok))
}

export const NOMES_ZONAS = ['Leve', 'Moderada', 'Aeróbica', 'Limiar', 'Máxima']

/** As 5 zonas pela reserva de FC, como no relógio: <60%, 60–70, 70–80, 80–90, >90%. */
export function zonasDe(dados, dia, nascimento = null) {
  const max = fcMaximaDe(dados, dia, nascimento)
  const rep = fcRepousoDe(dados, dia)
  if (!max || !ok(rep) || max.bpm - rep < 40) return null
  const c = [0.6, 0.7, 0.8, 0.9].map(p => Math.round(rep + p * (max.bpm - rep)))
  return {
    fcMax: max.bpm, origem: max.origem, formula: max.formula, vista: max.vista, noLimite: max.noLimite, fcRepouso: rep,
    zonas: NOMES_ZONAS.map((nome, i) => ({ n: i + 1, nome, de: i ? c[i - 1] : null, ate: i < 4 ? c[i] : null })),
  }
}

/** Segundos em cada zona pela série por minuto (cada ponto vale até o próximo, no máximo 2 min). */
export function tempoPorZona(t, z) {
  const s = t.serieFc
  if (!z || !Array.isArray(s) || s.length < 2) return null
  const seg = [0, 0, 0, 0, 0]
  const ultimo = s[s.length - 1][0]
  const fim = ok(t.duracaoS) && t.duracaoS > ultimo ? t.duracaoS : ultimo + 60
  s.forEach((p, i) => {
    const dura = Math.max(0, Math.min(120, (i + 1 < s.length ? s[i + 1][0] : fim) - p[0]))
    let k = 0
    while (k < 4 && p[2] >= z.zonas[k].ate) k++
    seg[k] += dura
  })
  const total = seg.reduce((a, b) => a + b, 0)
  return total ? z.zonas.map((x, i) => ({ ...x, seg: seg[i], fracao: seg[i] / total })) : null
}

/* ------------------------------ um treino ------------------------------ */

/** Segundos por km. */
export function ritmoS(t) {
  return t.distanciaUnid === 'km' && t.distancia > 0.05 && ok(t.duracaoS) ? t.duracaoS / t.distancia : null
}

/** Metros que cada batimento rende: sobe quando o coração faz o mesmo trabalho com menos esforço. */
export function metrosPorBatimento(t) {
  const m = minutos(t)
  if (t.distanciaUnid !== 'km' || !(t.distancia > 0.05) || !(t.fcMedia > 0) || !m) return null
  return (t.distancia * 1000) / (t.fcMedia * m)
}

/** Quanto a eficiência caiu da 1ª para a 2ª metade (%): alto = o fôlego acabou no meio. */
export function derivaCardiaca(t) {
  const fc = t.serieFc
  const km = t.serieKm
  if (!fc || !km || fc.length < 16 || km.length < 16) return null
  const porMin = new Map(km.map(p => [Math.round(p[0] / 60), p[1]]))
  // sem os 3 primeiros minutos (aquecimento) e sem o último, que vem pela metade
  const pares = fc.slice(3, -1).map(p => [p[2], porMin.get(Math.round(p[0] / 60))]).filter(p => ok(p[1]) && p[0] > 0)
  if (pares.length < 12) return null
  const meio = Math.floor(pares.length / 2)
  const ef = xs => xs.reduce((s, p) => s + p[1], 0) / xs.reduce((s, p) => s + p[0], 0)
  const a = ef(pares.slice(0, meio))
  return a > 0 ? (1 - ef(pares.slice(meio)) / a) * 100 : null
}

/** Carga da sessão (minutos × esforço de 1 a 10), o mesmo princípio da Carga de Treino do relógio.
 *  Sem nota: a estimada pelo relógio; sem ela, uma pela intensidade da FC. */
export function cargaDe(t, z = null) {
  const m = minutos(t)
  if (!m) return null
  let e = t.esforco ?? t.esforcoEstimado
  if (!ok(e) && z && ok(t.fcMedia)) {
    const r = (t.fcMedia - z.fcRepouso) / (z.fcMax - z.fcRepouso)
    e = Math.max(1, Math.min(10, 1 + 9 * ((r - 0.3) / 0.65)))
  }
  return ok(e) ? m * e : null
}

const AMBIENTE = { Indoor: 'em ambiente fechado', Outdoor: 'ao ar livre' }
/** Só se compara com a mesma chave: tipo + ambiente. */
export const chaveDe = t => `${t.tipoCodigo || t.nome}|${t.local || ''}`
export const ambienteDe = t => AMBIENTE[t.local] || ''

/* ------------------------------ semanas e carga ------------------------------ */

export function semanasDeTreino(dados, ate, n = 12, z = null) {
  const seg = somarDias(ate, -((diaDaSemana(ate) + 6) % 7))
  const saida = []
  for (let i = n - 1; i >= 0; i--) {
    const de = somarDias(seg, -7 * i)
    const fim = somarDias(de, 6)
    const ts = (dados.treinos || []).filter(t => diaT(t) >= de && diaT(t) <= fim && diaT(t) <= ate)
    const soma = f => ts.reduce((s, t) => s + (f(t) || 0), 0)
    saida.push({
      de, ate: fim, sessoes: ts.length, min: soma(minutos), km: soma(t => (t.distanciaUnid === 'km' ? t.distancia : 0)),
      kcal: soma(t => t.energiaKcal), carga: soma(t => cargaDe(t, z)),
    })
  }
  return saida
}

/** Carga dos últimos 7 dias contra a média semanal dos 28 anteriores. */
export function cargaDeTreino(dados, dia, z = null) {
  const ts = (dados.treinos || []).filter(t => diaT(t) >= somarDias(dia, -34) && diaT(t) <= dia)
  const soma = xs => xs.reduce((s, t) => s + (cargaDe(t, z) || 0), 0)
  const corte = somarDias(dia, -6)
  const antes = ts.filter(t => diaT(t) < corte)
  const aguda = soma(ts.filter(t => diaT(t) >= corte))
  const cronica = soma(antes) / 4
  // quem voltou a treinar há menos de 3 semanas ainda não tem um "normal" de carga
  if (!cronica || antes.map(diaT).sort()[0] > somarDias(dia, -21)) {
    return { aguda, cronica, razao: null, nivel: 'formando', texto: 'formando o seu normal (precisa de 3 semanas de treino)' }
  }
  const razao = aguda / cronica
  const [nivel, texto] = razao < 0.5 ? ['muito-abaixo', 'bem abaixo do seu normal'] : razao < 0.8 ? ['abaixo', 'abaixo do seu normal']
    : razao <= 1.3 ? ['estavel', 'no seu normal'] : razao <= 1.5 ? ['acima', 'acima do seu normal'] : ['muito-acima', 'bem acima do seu normal']
  return { aguda, cronica, razao, nivel, texto }
}

/* ------------------------------ evolução ------------------------------ */

const PARADA = 45            // dias sem treino desse tipo: o que vem depois é outra fase
const MIN_SESSAO = 8         // minutos: abaixo disso é deslocamento, não treino
const MIN_FASE = 6           // sessões na fase para haver veredito

/** As medidas que respondem "estou evoluindo?". `sentido` 1 = subir é bom; -1 = cair é bom.
 *  `limiar`: a partir de quanto a mudança deixa de ser ruído (fração, ou unidades com `abs`). */
export const MEDIDAS_EVOLUCAO = [
  { id: 'eficiencia', nome: 'Metros por batimento', un: 'm', casas: 2, ler: metrosPorBatimento, sentido: 1, limiar: 0.03, peso: 2,
    sobre: 'quanto você avança a cada batida do coração: a medida mais honesta de fôlego' },
  { id: 'duracao', nome: 'Duração', un: 'min', casas: 0, ler: minutos, sentido: 1, limiar: 0.08, peso: 1, sobre: 'quanto tempo você aguenta' },
  { id: 'distancia', nome: 'Distância', un: 'km', casas: 2, ler: t => (t.distanciaUnid === 'km' ? t.distancia : null), sentido: 1, limiar: 0.08, peso: 0,
    sobre: 'quanto você percorre por treino' },
  { id: 'ritmo', nome: 'Ritmo', un: '/km', casas: 0, ler: ritmoS, sentido: -1, limiar: 0.03, peso: 0, sobre: 'tempo por quilômetro' },
  { id: 'fc', nome: 'FC média', un: 'bpm', casas: 0, ler: t => t.fcMedia, sentido: 0, limiar: 0.02, peso: 0, sobre: 'sozinha não diz se melhorou: depende do ritmo' },
  { id: 'queda', nome: 'Recuperação em 1 min', un: 'bpm', casas: 0, ler: t => t.queda1min, sentido: 1, limiar: 3, abs: true, peso: 1,
    sobre: 'quanto a FC cai no minuto depois do treino' },
  { id: 'esforco', nome: 'Esforço que você sentiu', un: '/10', casas: 1, ler: t => t.esforco, sentido: -1, limiar: 0.7, abs: true, peso: 1,
    sobre: 'a nota que você dá no relógio' },
]

function fases(ts) {
  const saida = []
  for (const t of ts) {
    const atual = saida[saida.length - 1]
    if (atual && (Date.parse(diaT(t)) - Date.parse(diaT(atual[atual.length - 1]))) / 864e5 <= PARADA) atual.push(t)
    else saida.push([t])
  }
  return saida
}

function comparar(antes, agora, min = 2) {
  return MEDIDAS_EVOLUCAO.map(({ ler, limiar, abs = false, ...m }) => {
    const a = antes.map(ler).filter(ok)
    const b = agora.map(ler).filter(ok)
    const va = a.length >= min ? mediana(a) : null
    const vb = b.length >= min ? mediana(b) : null
    if (va === null || vb === null || (!abs && !va)) return { ...m, abs, antes: va, agora: vb, dif: null, sinal: null }
    const dif = abs ? vb - va : (vb - va) / va
    const mudou = Math.abs(dif) >= limiar ? Math.sign(dif) : 0
    return { ...m, abs, antes: va, agora: vb, dif, mudou, sinal: m.sentido * mudou || 0, muito: Math.abs(dif) >= 3 * limiar }
  })
}

const doTipo = (dados, ate, chave) => (dados.treinos || [])
  .filter(t => diaT(t) <= ate && chaveDe(t) === chave && (minutos(t) || 0) >= MIN_SESSAO)
  .sort((a, b) => (a.inicio < b.inicio ? -1 : 1))

/** Os tipos de treino do último ano, o que está em dia primeiro e, entre eles, o mais praticado. */
export function tiposComparaveis(dados, ate) {
  const de = somarDias(ate, -365)
  const vivo = somarDias(ate, -PARADA)
  const mapa = new Map()
  for (const t of dados.treinos || []) {
    if (diaT(t) > ate || diaT(t) < de || (minutos(t) || 0) < MIN_SESSAO) continue
    const k = chaveDe(t)
    const o = mapa.get(k) || { chave: k, exemplo: t, n: 0, ultimo: '' }
    if (diaT(t) >= o.ultimo) { o.exemplo = t; o.ultimo = diaT(t) }
    o.n++
    mapa.set(k, o)
  }
  return [...mapa.values()].sort((a, b) => (b.ultimo >= vivo) - (a.ultimo >= vivo) || b.n - a.n || (a.ultimo < b.ultimo ? 1 : -1))
}

/**
 * Evolução num tipo de treino até `ate`.
 * → { estado: 'evoluindo'|'estavel'|'caindo'|'cedo'|'parado', medidas, retorno, sessoes, faltam }
 * Compara o começo e o fim da FASE atual (sem pausa de 45 dias); `retorno` compara o agora com o
 * fim da fase anterior (antes da parada), que é outra pergunta: "já voltei ao que eu era?".
 */
export function evolucaoDe(dados, ate, chave) {
  const ts = doTipo(dados, ate, chave)
  if (!ts.length) return { estado: 'cedo', sessoes: [], medidas: [], retorno: null, faltam: MIN_FASE }
  const fs = fases(ts)
  const atual = fs[fs.length - 1]
  const parado = Math.round((Date.parse(ate) - Date.parse(diaT(atual[atual.length - 1]))) / 864e5)
  const anterior = fs.length > 1 ? fs[fs.length - 2] : null
  const retorno = anterior && anterior.length >= 3 && atual.length >= 3
    ? { ate: diaT(anterior[anterior.length - 1]), n: Math.min(5, anterior.length), medidas: comparar(anterior.slice(-5), atual.slice(-5)) } : null
  const k = Math.min(5, Math.floor(atual.length / 2))
  const base = { sessoes: atual, inicioFase: diaT(atual[0]), retorno, k, parado, medidas: [], faltam: 0 }
  if (parado > PARADA) return { ...base, estado: 'parado' }
  if (atual.length < MIN_FASE) return { ...base, estado: 'cedo', faltam: MIN_FASE - atual.length }
  const medidas = comparar(atual.slice(0, k), atual.slice(-k))
  const duracao = medidas.find(m => m.id === 'duracao')
  const pontos = medidas.reduce((s, m) => {
    // achar mais leve só é mérito se o treino não encolheu
    if (m.id === 'esforco' && m.sinal > 0 && duracao.sinal < 0) return s
    // mudança grande (3× o ruído) vale por duas: andar 48% mais tempo com o mesmo fôlego É evoluir
    return s + (m.sinal || 0) * m.peso * (m.muito ? 2 : 1)
  }, 0)
  return { ...base, estado: pontos >= 2 ? 'evoluindo' : pontos <= -2 ? 'caindo' : 'estavel', pontos, medidas }
}

/** Recordes do tipo de treino. `fmt` diz à tela como escrever o valor. */
export function recordesDe(dados, ate, chave) {
  const ts = doTipo(dados, ate, chave)
  const melhor = (nome, fmt, sentido, ler) => {
    let m = null
    for (const t of ts) {
      const v = ler(t)
      if (ok(v) && (!m || (v - m.valor) * sentido > 0)) m = { valor: v, t }
    }
    return m && { nome, fmt, valor: m.valor, dia: diaT(m.t), id: m.t.id }
  }
  const melhorKm = t => {
    const ks = (t.parciais || []).filter(p => !p.parcial).map(p => p.ritmoS).filter(ok)
    return ks.length ? Math.min(...ks) : null
  }
  return [
    melhor('Mais longo', 'min', 1, minutos),
    melhor('Mais distante', 'km', 1, t => (t.distanciaUnid === 'km' ? t.distancia : null)),
    melhor('Melhor ritmo médio', 'ritmo', -1, t => (t.distancia >= 1 ? ritmoS(t) : null)),
    melhor('Melhor quilômetro', 'ritmo', -1, melhorKm),
    melhor('Mais eficiente', 'efic', 1, metrosPorBatimento),
    melhor('Mais energia', 'kcal', 1, t => t.energiaKcal),
    melhor('Melhor recuperação', 'bpm', 1, t => t.queda1min),
  ].filter(Boolean)
}

/** Este treino contra os (até 8) anteriores do mesmo tipo; null com menos de 3 para comparar. */
export function contraAnteriores(dados, t) {
  const ant = doTipo(dados, '9999-12-31', chaveDe(t)).filter(x => x.inicio < t.inicio).slice(-8)
  if (ant.length < 3) return null
  return { n: ant.length, medidas: comparar(ant, [t], 1).filter(m => m.dif !== null) }
}
