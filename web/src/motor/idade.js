// IDADE BIOLÓGICA (1.5): uma ESTIMATIVA aberta, não um exame. Lógica pura.
//
// O método: cada hábito ou medida tem, em estudos grandes, um risco relativo (HR) contra uma
// referência. O risco de morte de um adulto dobra a cada ~8 anos (lei de Gompertz), então um HR
// vira anos: anos = ln(HR) / 0,087. Somam-se os anos de cada fator à idade do calendário.
//
// Três freios contra o exagero, porque os fatores se sobrepõem (quem anda mais também tem FC de
// repouso menor): `peso` encolhe o que já é contado por outro fator, `teto` limita cada um, e a
// soma não passa de ±15 anos. Os pesos são julgamento nosso, não saem de um estudo: a tela mostra
// a conta inteira e o que ficou de fora, com o porquê.
//
// Medida rara não vale para sempre: cada fator pode dizer a sua `forca` (0 a 1). A medida antiga
// leva só essa parte dos anos dela, e a margem de erro cresce na mesma proporção, até a de quem
// não tem a medida. É o caso do VO₂ máx depois de um mês sem medir e do peso velho ou sem data.
import { mediana } from './base.js'
import { somarDias } from './tempo.js'
import { idadeEm } from './treinos.js'

export const ANOS_POR_LN_HR = 1 / 0.087
const LIMITE = 15
const MIN_FATORES = 5
const ok = Number.isFinite
const limitar = (x, a, b) => Math.max(a, Math.min(b, x))
const media = xs => xs.reduce((s, x) => s + x, 0) / xs.length

export const FONTES = {
  gompertz: ['Lei de Gompertz–Makeham', 'https://en.wikipedia.org/wiki/Gompertz%E2%80%93Makeham_law_of_mortality'],
  kodama: ['Kodama, JAMA 2009', 'https://pubmed.ncbi.nlm.nih.gov/19454641/'],
  ahms: ['Apple, Health Age 2026', 'https://www.apple.com/health/pdf/Development_of_Health_Age_DEC_2026.pdf'],
  zhang: ['Zhang, CMAJ 2016', 'https://pubmed.ncbi.nlm.nih.gov/26598376/'],
  qiu: ['Qiu, JAHA 2017', 'https://pubmed.ncbi.nlm.nih.gov/28487388/'],
  paluch: ['Paluch, Lancet Public Health 2022', 'https://pubmed.ncbi.nlm.nih.gov/35247352/'],
  arem: ['Arem, JAMA Intern Med 2015', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4451435/'],
  yin: ['Yin, JAHA 2017', 'https://pubmed.ncbi.nlm.nih.gov/28889101/'],
  windred: ['Windred, Sleep 2024', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10782501/'],
  bmi: ['Global BMI Mortality, Lancet 2016', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4995441/'],
  hillebrand: ['Hillebrand, Europace 2013', 'https://pubmed.ncbi.nlm.nih.gov/23370966/'],
}

/** Interpola y em pontos [[x, y]] ordenados; fora deles, o valor da ponta. */
export function interpolar(pontos, x) {
  if (x <= pontos[0][0]) return pontos[0][1]
  for (let i = 1; i < pontos.length; i++) {
    const [x0, y0] = pontos[i - 1]
    const [x1, y1] = pontos[i]
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
  }
  return pontos[pontos.length - 1][1]
}

/**
 * VO₂ máx mediano para a idade e o sexo, medido com Apple Watch: as duas retas da figura S1 de "Development of Health Age"
 * (Apple, dez/2026), lidas do desenho do PDF, dos 18 aos 80 anos. A mediana é a dos participantes do estudo da Apple que não
 * relataram doença do coração nem do pulmão, com peso para imitar a população adulta dos EUA. O relógio estima abaixo do teste
 * de esteira, então a tabela de laboratório envelhecia quem está na mediana: a régua tem de ser do mesmo aparelho que mede.
 */
export function vo2Esperado(idade, sexo) {
  return interpolar(sexo === 'F' ? [[18, 29.9], [80, 23.6]] : [[18, 39.9], [80, 25.2]], idade)
}

/**
 * HRV (SDNN) mediana DA NOITE para a idade e o sexo: as duas curvas da mesma figura S1, dos mesmos participantes, lidas do
 * desenho do PDF. Só serve para comparar com a HRV medida dormindo (`vfcDaNoite`): a do dia todo mistura leituras acordado.
 */
export function vfcEsperada(idade, sexo) {
  return interpolar(sexo === 'F'
    ? [[18.1, 43.6], [26.8, 40.6], [60.8, 27.3], [71.1, 25], [79.6, 24.1]]
    : [[18.1, 51.2], [33.2, 40.8], [58.8, 28.9], [79.6, 28.2]], idade)
}

/**
 * VO₂ máx: vale a mediana dos `janela` dias que terminam na última medida. Passados `janela` dias sem medida nova, ela perde
 * força em linha reta e, em `fim`, sai. `aviso`: a partir de quantos dias a tela chama a atenção para a idade da medida.
 */
export const VO2 = { janela: 30, fim: 90, aviso: 14 }

function valores(dados, campo, dia, janela) {
  const vs = []
  for (let i = 0; i < janela; i++) {
    const v = (dados.dias[somarDias(dia, -i)] || {})[campo]
    if (ok(v)) vs.push(v)
  }
  return vs
}

/** A medida mais recente até `dia`, com a idade dela em dias. */
export function ultimaMedida(dados, campo, dia, limite = 730) {
  for (let i = 0; i <= limite; i++) {
    const d = somarDias(dia, -i)
    const v = (dados.dias[d] || {})[campo]
    if (ok(v)) return { valor: v, dia: d, ha: i }
  }
  return null
}

const HORA = 3600e3
// o relógio de parede como eixo: é a hora local que importa, sem fuso
const instante = txt => Date.parse(`${txt.slice(0, 10)}T${txt.slice(11, 16)}:00Z`)

/** A HRV vem por hora, sem o minuto da leitura: a hora com este tanto de minutos acordado pode ter sido lida acordado, e sai. */
export const ACORDADO_MIN = 10
const _acordado = new WeakMap()
/**
 * Minutos acordado em cada hora cheia do relógio de parede: Map('fonte|instante da hora' → min). Conta o trecho "Awake" e o
 * buraco sem trecho nenhum entre dois pedaços do mesmo sono (até 2 h, a regra de motor/sono.js): ali também se estava de pé.
 */
function acordadoPorHora(trechos) {
  let m = _acordado.get(trechos)
  if (m) return m
  m = new Map()
  const somar = (fonte, ini, fim) => {
    for (let h = Math.floor(ini / HORA) * HORA; h < fim; h += HORA) {
      const chave = `${fonte}|${h}`
      m.set(chave, (m.get(chave) || 0) + (Math.min(fim, h + HORA) - Math.max(ini, h)) / 60000)
    }
  }
  const coberto = new Map()                                      // até onde cada fonte já tem trecho
  const emOrdem = trechos.filter(t => t.estagio !== 'In Bed')
    .map(t => ({ fonte: t.fonte || '', acordado: t.estagio === 'Awake', ini: instante(t.inicio), fim: instante(t.fim) }))
    .filter(t => t.fim > t.ini).sort((a, b) => a.ini - b.ini)
  for (const { fonte, acordado, ini, fim } of emOrdem) {
    const ate = coberto.get(fonte)
    if (ini > ate && ini - ate <= 2 * HORA) somar(fonte, ate, ini)
    if (acordado) somar(fonte, ini, fim)
    coberto.set(fonte, ate > fim ? ate : fim)
  }
  _acordado.set(trechos, m)
  return m
}

/**
 * A HRV da noite que termina em `dia`: a média das horas cheias dormidas no sono principal (`dados.horas[dia][h].vfc`).
 * Hora em que a pessoa ficou `ACORDADO_MIN` minutos ou mais acordada não entra: a leitura pode ser de quando estava de pé.
 * null sem sono medido pelo relógio ou sem leitura dentro dele.
 */
export function vfcDaNoite(dados, noites, dia) {
  const n = noites[dia]
  if (!n || n.soNaCama || !dados.horas) return null
  const fim = instante(n.fim)
  const acordado = Array.isArray(dados.trechosSono) ? acordadoPorHora(dados.trechosSono) : null
  const vs = []
  for (let t = Math.ceil(instante(n.inicio) / HORA) * HORA; t + HORA <= fim; t += HORA) {
    if (acordado && (acordado.get(`${n.fonte || ''}|${t}`) || 0) >= ACORDADO_MIN) continue
    const d = new Date(t)
    const v = ((dados.horas[d.toISOString().slice(0, 10)] || [])[d.getUTCHours()] || {}).vfc
    if (ok(v)) vs.push(v)
  }
  return vs.length ? media(vs) : null
}

const _sri = new WeakMap()
const PASSO = 5                    // minutos
const POR_DIA = 1440 / PASSO
// o relógio de parede como eixo: é a hora local que importa, sem fuso
const passoDe = txt => Math.round(Date.parse(`${txt.slice(0, 10)}T${txt.slice(11, 16)}:00Z`) / 60000 / PASSO)

/**
 * Índice de regularidade do sono (SRI, −100 a 100): a chance de você estar no mesmo estado
 * (dormindo ou acordado) no mesmo minuto de dois dias seguidos. Só entra par de noites em que as
 * DUAS foram medidas: noite sem relógio não é noite acordada.
 */
export function regularidade(noites, dia, janela = 28) {
  let memo = _sri.get(noites)
  if (!memo) { memo = new Map(); _sri.set(noites, memo) }
  const chave = `${dia}|${janela}`
  if (memo.has(chave)) return memo.get(chave)
  const dormindo = new Set()
  const medida = new Set()
  for (let i = -1; i <= janela; i++) {
    const d = somarDias(dia, -i)
    const n = noites[d]
    if (!n || n.soNaCama) continue
    medida.add(d)
    for (const s of [n, ...(n.cochilos || [])]) {
      for (let k = passoDe(s.inicio); k < passoDe(s.fim); k++) dormindo.add(k)
    }
  }
  let iguais = 0
  let pares = 0
  for (let i = 0; i < janela; i++) {
    const d = somarDias(dia, -i)
    const antes = somarDias(d, -1)
    if (!medida.has(d) || !medida.has(antes)) continue
    pares++
    const ini = passoDe(`${antes}T18:00`)        // a noite de `d` vai das 18 h da véspera às 18 h
    for (let k = ini; k < ini + POR_DIA; k++) if (dormindo.has(k) === dormindo.has(k - POR_DIA)) iguais++
  }
  const r = pares >= 7 ? { valor: -100 + (200 * iguais) / (pares * POR_DIA), pares } : null
  memo.set(chave, r)
  return r
}

const hrPassos = x => interpolar([[3553, 1], [5801, 0.6], [7842, 0.55], [10901, 0.47]], x)
const hrExercicio = min => interpolar([[0, 1], [3.75, 0.8], [11.25, 0.69], [18.75, 0.63], [31, 0.61]], (min * 4) / 60)
const hrRegular = x => interpolar([[65, 1], [75, 0.8], [81, 0.75], [85, 0.72], [90, 0.7]], x)

/** `erro`: incerteza do fator em anos quando há dado; `erroSem`: quando falta. */
export const FATORES = [
  // peso 0,7 e teto 5: o VO₂ máx repete parte do que a FC em repouso, os passos, o exercício e o IMC já contam, e assim 13 pontos
  // acima ou abaixo da mediana valem uns 4 anos, a escala que a Apple usa
  { id: 'vo2max', nome: 'VO₂ máx', grupo: 'Condicionamento', un: 'ml/kg·min', casas: 1, peso: 0.7, teto: 5, erro: 3.2, erroSem: 5, fonte: 'kodama', fonteRef: 'ahms',
    dica: 'está entre os que mais pesam. Caminhada ou corrida ao ar livre de 20 min com o relógio costuma gerar nova medida; esteira não gera',
    dicaFraca: 'caminhada ou corrida ao ar livre de 20 min com o relógio costuma gerar nova medida; esteira não gera',
    falta: `uma medida de VO₂ máx nos últimos ${VO2.fim} dias (caminhada ou corrida ao ar livre de 20 min)`,
    ler: c => {
      // medida rara: procura-se até `agora` e a idade dela se conta até `agora`, não até o fim da janela dos fatores diários
      const m = ultimaMedida(c.dados, 'vo2max', c.agora, VO2.fim - 1)
      if (!m) return null
      // a estimativa do relógio balança de um treino para o outro: vale a mediana do mês que termina na última medida, não ela
      // sozinha. A janela anda com a medida, não com o dia que se olha: sem medida nova o valor fica parado e só a força cai
      const vs = valores(c.dados, 'vo2max', m.dia, VO2.janela + 1)
      const valor = mediana(vs)
      const forca = m.ha <= VO2.janela ? 1 : (VO2.fim - m.ha) / (VO2.fim - VO2.janela)
      const ref = vo2Esperado(c.idade, c.sexo)
      return {
        valor, ref, hr: Math.pow(0.87, (valor - ref) / 3.5), medidoEm: m.dia, ha: m.ha, forca, medidas: vs.length, validade: VO2.fim,
        avisar: m.ha >= VO2.aviso, refNome: 'típico da sua idade',
      }
    } },
  { id: 'fcRepouso', nome: 'FC em repouso', grupo: 'Coração', un: 'bpm', casas: 0, peso: 0.8, teto: 4, erro: 0.8, erroSem: 1.5, fonte: 'zhang',
    dica: 'cai com treino aeróbico regular e sono em dia', falta: '7 dias de FC em repouso no último mês',
    ler: c => {
      const vs = valores(c.dados, 'fcRepouso', c.dia, 30)
      if (vs.length < 7) return null
      const v = mediana(vs)
      return { valor: v, ref: 65, hr: Math.pow(1.09, (v - 65) / 10), n: vs.length, unN: 'dias', refNome: 'referência' }
    } },
  { id: 'queda', nome: 'Recuperação da FC', grupo: 'Coração', un: 'bpm em 1 min', casas: 0, peso: 0.7, teto: 2, erro: 0.8, erroSem: 1, fonte: 'qiu',
    dica: 'encerre o treino no relógio e fique parado: a queda do primeiro minuto é a que conta', falta: '3 treinos com recuperação medida em 60 dias',
    ler: c => {
      const de = somarDias(c.dia, -60)
      const vs = (c.dados.treinos || [])
        .filter(t => t.inicio.slice(0, 10) >= de && t.inicio.slice(0, 10) <= c.dia && t.duracaoS >= 600)
        .map(t => t.queda1min).filter(ok)
      if (vs.length < 3) return null
      const v = mediana(vs)
      return { valor: v, ref: 22, hr: Math.pow(1.09, (22 - v) / 10), n: vs.length, unN: 'treinos', refNome: 'referência' }
    } },
  // a régua da Apple é a da HRV dormindo, então o que entra aqui é a HRV da noite, não a do dia todo. No estudo do risco, 1% a
  // mais de SDNN vai com cerca de 1% a menos de risco de um evento do coração; é outro desfecho (não é morte por qualquer
  // causa) e não foi medido com relógio, então entra um quinto disso (o 0,2) e o teto é baixo
  { id: 'vfc', nome: 'HRV da noite', grupo: 'Coração', un: 'ms', casas: 0, peso: 1, teto: 1.5, erro: 1, erroSem: 1, fonte: 'hillebrand', fonteRef: 'ahms',
    dica: 'sobe com sono regular, menos álcool e treino bem dosado. Pesa pouco: o estudo é sobre risco do coração e não foi feito com relógio',
    falta: '7 noites com HRV no último mês, dormindo com o relógio',
    ler: c => {
      const vs = []
      for (let i = 0; i < 30; i++) {
        const v = vfcDaNoite(c.dados, c.noites, somarDias(c.dia, -i))
        if (ok(v)) vs.push(v)
      }
      if (vs.length < 7) return null
      const v = mediana(vs)
      const ref = vfcEsperada(c.idade, c.sexo)
      return { valor: v, ref, hr: Math.exp(-0.2 * (v - ref) / ref), n: vs.length, unN: 'noites', refNome: 'típico da sua idade' }
    } },
  { id: 'passos', nome: 'Passos por dia', grupo: 'Movimento', un: '', casas: 0, peso: 0.5, teto: 3, erro: 0.7, erroSem: 1.5, fonte: 'paluch',
    dica: 'o ganho é maior saindo do pouco: de 4 para 7 mil vale mais que de 9 para 12 mil', falta: '10 dias de passos no último mês',
    ler: c => {
      // o dia do meio do caminho (hoje) não entra: puxaria a média para baixo de manhã
      const vs = valores(c.dados, 'passos', somarDias(c.dia, -1), 30)
      if (vs.length < 10) return null
      return { valor: media(vs), ref: 6000, hr: hrPassos(media(vs)) / hrPassos(6000), n: vs.length, unN: 'dias', refNome: 'referência' }
    } },
  { id: 'exercicio', nome: 'Exercício por semana', grupo: 'Movimento', un: 'min', casas: 0, peso: 0.5, teto: 3, erro: 0.7, erroSem: 1.5, fonte: 'arem',
    dica: '150 min de exercício moderado por semana já passam da referência', falta: '10 dias de uso do relógio no último mês',
    ler: c => {
      let dias = 0
      let soma = 0
      for (let i = 1; i <= 28; i++) {
        const d = c.dados.dias[somarDias(c.dia, -i)]
        // dia com passos e sem exercício é zero de verdade: o relógio só grava quando há
        if (!d || (!ok(d.passos) && !ok(d.exercicioMin))) continue
        dias++
        soma += d.exercicioMin || 0
      }
      if (dias < 10) return null
      const v = (soma / dias) * 7
      return { valor: v, ref: 110, hr: hrExercicio(v) / hrExercicio(110), n: dias, unN: 'dias', refNome: 'referência' }
    } },
  { id: 'sono', nome: 'Duração do sono', grupo: 'Sono', un: 'h', casas: 1, peso: 1, teto: 3, erro: 0.5, erroSem: 1, fonte: 'yin',
    dica: 'o menor risco fica por volta de 7 horas', falta: '10 noites medidas no último mês',
    ler: c => {
      const vs = []
      for (let i = 0; i < 30; i++) {
        const n = c.noites[somarDias(c.dia, -i)]
        if (n && !n.soNaCama && n.dormidoH > 2) vs.push(n.dormidoH)
      }
      if (vs.length < 10) return null
      const v = media(vs)
      // de 7 a 8 h não há anos a descontar nem a somar. No estudo, cada hora a menos custa 6% e cada hora a mais, 13%
      const hr = v < 7 ? Math.pow(1.06, 7 - v) : v > 8 ? Math.pow(1.13, v - 8) : 1
      return { valor: v, ref: 7, hr, n: vs.length, unN: 'noites', refNome: 'alvo' }
    } },
  { id: 'regularidade', nome: 'Regularidade do sono', grupo: 'Sono', un: 'de 100', casas: 0, peso: 0.7, teto: 3, erro: 0.6, erroSem: 1, fonte: 'windred',
    dica: 'deitar e acordar no mesmo horário, fim de semana incluído', falta: '7 pares de noites seguidas no último mês',
    ler: c => {
      const r = regularidade(c.noites, c.dia)
      return r && { valor: r.valor, ref: 81, hr: hrRegular(r.valor) / hrRegular(81), n: r.pares, unN: 'pares de noites', refNome: 'mediana do estudo' }
    } },
  { id: 'imc', nome: 'IMC', grupo: 'Corpo', un: 'kg/m²', casas: 1, peso: 0.7, teto: 5, erro: 0.7, erroSem: 2, fonte: 'bmi',
    dica: 'não distingue músculo de gordura. Registre o peso de vez em quando para a conta acompanhar você', falta: 'altura e peso',
    ler: c => {
      const alt = ok(c.alturaCm) ? c.alturaCm : (ultimaMedida(c.dados, 'alturaCm', c.agora, 3650) || {}).valor
      const p = c.peso || ultimaMedida(c.dados, 'pesoKg', c.agora)
      if (!alt || !p) return null
      const v = p.valor / Math.pow(alt / 100, 2)
      const hr = v > 25 ? Math.pow(1.34, (v - 25) / 5) : v < 20 ? Math.pow(1.34, (20 - v) / 5) : 1
      // o peso fixo das metas não tem data: ninguém sabe se ainda é o de hoje, então conta como o medido há muito tempo
      const fixo = !!p.fixo
      const velho = !fixo && p.ha > 90
      return { valor: v, ref: 25, hr, medidoEm: fixo ? null : p.dia, ha: fixo ? null : p.ha, velho, fixo, forca: velho || fixo ? 0.5 : 1, refNome: 'teto da faixa normal' }
    } },
]

/** O que o relógio também mede e NÃO entra na soma, com o motivo. */
export const DE_FORA = [
  { campo: 'respiracao', porque: 'só diz algo contra o seu próprio normal; não há faixa de risco para adulto saudável' },
  { campo: 'spo2', porque: 'o erro da medida no pulso é maior que a diferença que importaria' },
  { campo: 'tempPulso', porque: 'serve para ver doença chegando, não idade' },
  { campo: 'disturbiosResp', porque: 'rastreia apneia: valor alto pede médico, não anos na conta' },
  { campo: 'fcCaminhada', porque: 'já contada na FC em repouso e no VO₂ máx' },
  { campo: 'energiaAtiva', porque: 'já contada nos passos e no exercício' },
  { campo: 'emPeHoras', porque: 'já contada nos passos' },
  { campo: 'velocidadeCaminhada', porque: 'prevê risco em idosos; antes disso mostra mais o caminho que o corpo' },
  { campo: 'apoioDuplo', porque: 'mede equilíbrio, que só muda de verdade em idade avançada' },
  { campo: 'assimetria', porque: 'aponta lesão ou passo torto, não envelhecimento' },
  { campo: 'estabilidade', porque: 'é risco de queda: vale como aviso, não como anos' },
  { campo: 'caminhada6min', porque: 'é estimada pelo relógio a partir do mesmo VO₂ máx' },
  { campo: 'escadaSubindo', porque: 'depende demais da escada' },
  { campo: 'luzDiaMin', porque: 'promissora, mas ainda com pouco estudo' },
  { campo: 'ruido', porque: 'afeta a audição, não a idade do corpo' },
]

/**
 * A idade biológica em `dia`.
 * perfil = {nascimento 'AAAA-MM-DD', sexo 'M'|'F', alturaCm?}; peso = {valor, dia, ha} ou, sem data, {valor, fixo: true}; opcional.
 * → estado 'pronto' {idade, bio, dif, margem, fatores, faltam, parcial} | 'sem-perfil' | 'sem-dados'
 * `parcial`: a conta saiu sem VO₂ máx recente. Vale, mas falta nela o fator mais ligado ao condicionamento.
 *
 * São dois dias. `dia` é onde terminam as janelas dos fatores de todo dia (passos, FC em repouso, sono…): o último dia com
 * dado. `agora` (por padrão o mesmo) é o dia do calendário: até ele se contam a idade da pessoa e a idade das medidas raras, o
 * VO₂ máx e o peso. Assim quem fica semanas sem enviar não perde os fatores de todo dia (a idade não muda sozinha), mas a
 * medida rara envelhece de verdade, e a que chegou depois de `dia` já vale.
 */
export function idadeBiologica(dados, noites, dia, perfil, peso = null, agora = dia) {
  const idade = perfil && idadeEm(perfil.nascimento, agora)
  if (!idade || idade < 18 || !['M', 'F'].includes(perfil.sexo)) return { estado: 'sem-perfil', fatores: [], faltam: [] }
  const c = { dados, noites, dia, agora, idade, sexo: perfil.sexo, alturaCm: perfil.alturaCm, peso }
  const fatores = []
  const faltam = []
  let erro2 = 4                                  // o modelo, sozinho, já erra uns 2 anos
  for (const { ler, ...f } of FATORES) {
    const r = ler(c)
    if (!r) { faltam.push(f); erro2 += f.erroSem ** 2; continue }
    const forca = ok(r.forca) ? r.forca : 1
    // o teto é da medida inteira; a antiga leva só a sua parte dele
    const anos = limitar(Math.log(r.hr) * ANOS_POR_LN_HR * f.peso, -f.teto, f.teto) * forca || 0
    erro2 += (f.erro + (f.erroSem - f.erro) * (1 - forca)) ** 2
    fatores.push({ ...f, ...r, forca, anos })
  }
  if (fatores.length < MIN_FATORES || !fatores.some(f => f.id === 'vo2max' || f.id === 'fcRepouso')) {
    return { estado: 'sem-dados', idade, fatores, faltam }
  }
  const dif = limitar(fatores.reduce((s, f) => s + f.anos, 0), -LIMITE, LIMITE)
  fatores.sort((a, b) => Math.abs(b.anos) - Math.abs(a.anos))
  return { estado: 'pronto', idade, bio: idade + dif, dif, margem: Math.sqrt(erro2), fatores, faltam, parcial: !fatores.some(f => f.id === 'vo2max') }
}

/** A idade biológica de 30 em 30 dias, até `dia` (só onde dá para calcular). O último ponto é a conta de `dia` com o `agora`
 *  dela (ver idadeBiologica), em `ate`; nos outros, o dia do ponto vale pelos dois. */
export function historicoDaIdade(dados, noites, dia, perfil, pesoEm = () => null, pontos = 12, agora = dia) {
  const saida = []
  for (let i = pontos - 1; i >= 0; i--) {
    const d = somarDias(dia, -30 * i)
    const ate = i ? d : agora
    const r = idadeBiologica(dados, noites, d, perfil, pesoEm(ate), ate)
    if (r.estado === 'pronto') saida.push({ dia: d, ate, ...r })
  }
  return saida
}
