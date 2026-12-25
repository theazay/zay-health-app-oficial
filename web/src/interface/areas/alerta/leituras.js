// O ALERTA DO CORPO em dados prontos para a tela. A conta (chance, nível, calibração, episódios) é toda do motor
// (motor/alerta.js); aqui se decide o que ela deixa dizer: quando não há resposta e por quê, o que vem de hoje e o que
// veio da véspera, que períodos ainda valem uma pergunta e como o alerta se saiu nas marcas da pessoa.
import {
  NIVEIS_ALERTA, SINAIS, alertaCru, avaliar, comSinal, dataCurta, diasEntre, difEscrita, episodios, guardar, juntar, maiuscula, minuscula,
  modeloPadrao, plural, somarDias, ultimo, valoresAntes, vivo,
} from '../../leituras/base.js'
import { medidaDe } from '../../leituras/medidas.js'
import { derivados } from '../../loja.js'

/** A partir de quanto um sinal "puxou" a conta (o mesmo corte de `puxando`, no motor). */
const ACESO = 0.6
/** A parte do próprio dia na conta; o resto é da véspera (PESO_HOJE, no motor). */
const PARTE_DO_DIA = 0.65
/** Dias de medida que o motor pede para formar o normal de um sinal. */
const MINIMO = 7
export const FAIXAS = { atencao: NIVEIS_ALERTA[0].ate * 100, alto: NIVEIS_ALERTA[1].ate * 100 }
export const NOME_NIVEL = { calmo: 'calmo', atencao: 'atenção', alto: 'alto' }
export const DITO = { mal: 'ficando mal', bem: 'bem' }

/** Estimativa não crava 0% nem 100%. */
export function chanceTxt(p) {
  const n = Math.round(p * 100)
  return n < 1 ? 'menos de 1%' : n > 99 ? 'mais de 99%' : `${n}%`
}

/** O alerta de um dia, ou null quando nenhum sinal foi medido NELE (o motor contaria só a véspera) ou faltam dois sinais. */
export function lido(e, dia = e.dia) {
  const a = alertaCru(e, dia)
  return a.nivel === 'semDados' || a.sinais.every(s => s.valor === null) ? null : a
}

/* ------------------------------------------------ os sinais do dia */
/** Quanto cada desvio pode ter sem sair do "seu normal": o mesmo corte de medida(), para o sinal ter a mesma leitura em toda tela. */
const corteDe = s => medidaDe(s.campo).corte || 1
/** De que lado do normal o dia ficou: 1 no lado que preocupa, -1 no outro, 0 dentro do normal (ou sem medida). */
function ladoDe(s) {
  const z = (s.z || 0) * s.sentido
  return z > corteDe(s) ? 1 : z < -corteDe(s) ? -1 : 0
}
/** "+6 bpm", "−2 pontos": quanto o sinal saiu do SEU normal. */
function quanto(s) {
  const d = difEscrita(s.valor, s.normal, s.casas)
  if (d === 0) return ladoDe(s) ? `um pouco ${s.z > 0 ? 'acima' : 'abaixo'}` : 'igual ao normal'
  if (s.unidade === '%') return `${comSinal(d, s.casas)} ${Math.abs(d) === 1 ? 'ponto' : 'pontos'}`
  return `${comSinal(d, s.casas)} ${s.unidade}`
}
/** O dia está no normal, mas a véspera não estava, e é ela que puxa a conta. */
function veioDaVespera(s) {
  const vespera = (s.entrada - PARTE_DO_DIA * (s.ruim || 0)) / (1 - PARTE_DO_DIA)
  return s.contrib >= ACESO && ladoDe(s) !== 1 && vespera > corteDe(s) + 1e-9
}
/** Um sinal em uma linha: quanto saiu do normal, ou por que não dá para dizer. `aceso`: saiu para o lado que preocupa, no dia ou na véspera. */
export function linhaDoSinal(s, hoje) {
  const daVespera = veioDaVespera(s)
  const aceso = daVespera || ladoDe(s) === 1
  const txt = daVespera ? (hoje ? 'de ontem' : 'da véspera') : s.valor === null ? 'sem medida' : s.normal === null ? 'formando o seu normal' : quanto(s)
  return { id: s.campo, nome: s.nome, aceso, daVespera, outroLado: ladoDe(s) === -1, txt }
}

/* ------------------------------------------------ a frase */
const FRASES = {
  calmo: ['Os sinais do corpo estão dentro do seu normal.', 'Os sinais do corpo estavam dentro do seu normal.'],
  atencao: ['Alguns sinais saíram do seu normal. Vale um dia mais leve e observar como você se sente.', 'Alguns sinais saíram do seu normal neste dia.'],
  alto: [
    'Vários sinais saíram juntos do seu normal: o corpo pode estar combatendo algo. Descanse, beba água e observe como você se sente.',
    'Vários sinais saíram juntos do seu normal neste dia: o corpo podia estar combatendo algo.',
  ],
}
/** `agora`: fala no presente. `hoje`: o dia é o do calendário, e só então a véspera é ontem. */
export function frase(nivel, linhas, agora, hoje = agora) {
  const acesos = linhas.filter(l => l.aceso)
  const nomes = juntar(acesos.map(l => minuscula(l.nome)))
  const soVespera = acesos.length > 0 && acesos.every(l => l.daVespera)
  if (nivel === 'calmo') {
    // HRV alta ou FC baixa também é fora do normal: aí não se diz que tudo ficou dentro dele
    const outros = linhas.some(l => l.outroLado)
    if (!acesos.length) return outros ? 'Nenhum sinal do corpo pede atenção.' : FRASES.calmo[agora ? 0 : 1]
    if (acesos.length === 1) return `Só um sinal ${outros ? 'pede atenção' : 'saiu do seu normal'} (${nomes})${soVespera ? (hoje ? ', e foi ontem' : ', e foi na véspera') : ''}: sozinho, não preocupa.`
    return `${maiuscula(nomes)} saíram do seu normal${soVespera ? (hoje ? ' ontem' : ' na véspera') : ''}, mas não o bastante para acender o alerta.`
  }
  // as marcas da pessoa mudam os pesos: aí cinco sinais um pouco para cima podem somar sem que nenhum tenha saído do normal
  if (!acesos.length) return `Nenhum sinal saiu sozinho do seu normal, mas a soma deles acendeu o alerta.${agora ? ' Vale observar como você se sente.' : ''}`
  // os números do próprio dia estão no normal: dizer que "saíram" desmentiria a lista logo abaixo
  if (soVespera) return `O que acendeu o alerta veio ${hoje ? 'de ontem' : 'da véspera'}.${agora ? ' Vale um dia mais leve e observar como você se sente.' : ''}`
  if (acesos.length === 1) return `Um sinal saiu do seu normal (${nomes}), o bastante para acender o alerta.${agora ? ' Vale observar como você se sente.' : ''}`
  return FRASES[nivel][agora ? 0 : 1]
}
/** Por que este dia ainda não tem resposta. */
function motivo(e, sinais, agora) {
  const { lerDia, medidos } = derivados(e)
  if (!medidos.length) return 'Esta resposta vem do que o relógio mede enquanto você dorme, e nenhuma dessas medidas chegou ainda.'
  const doDia = sinais.filter(s => s.valor !== null)
  if (!doDia.length) return agora ? 'As medidas desta noite ainda não chegaram do iPhone.' : 'Faltam medidas da noite para ler o alerta deste dia.'
  if (doDia.length === 1) return `Só um sinal foi medido (${minuscula(doDia[0].nome)}), e esta conta pede pelo menos dois.`
  // o normal de dois sinais basta: conta o segundo que mais tem dias
  const dias = doDia.map(s => valoresAntes(lerDia, s.campo, e.dia, 28).length).sort((a, b) => b - a)
  const faltam = Math.max(1, MINIMO - dias[1])
  return `O app ainda está aprendendo o seu normal: ${faltam === 1 ? 'falta' : 'faltam'} ${plural(faltam, 'dia', 'dias')} de medidas.`
}

/** → { sabe, nivel, chance, frase, linhas, uniforme } `uniforme`: nenhuma linha tem o que comparar (uma frase diz melhor que cinco). */
export function alerta(e) {
  if (!e.dia || e.vazio) return { sabe: false, nivel: null, frase: 'As respostas nascem das suas medidas. Com sete noites do relógio, esta já aparece.', linhas: [], uniforme: true }
  const { marcas } = e
  return guardar(e, `al-dia-${e.dia}`, () => {
    const agora = ultimo(e)
    const hoje = vivo(e)
    const a = lido(e)
    const cru = a || alertaCru(e)
    const linhas = cru.sinais.map(s => linhaDoSinal(s, hoje))
    if (!a) return { sabe: false, nivel: null, frase: motivo(e, cru.sinais, agora), linhas, uniforme: !cru.sinais.some(s => s.valor !== null && s.normal !== null) }
    return { sabe: true, nivel: a.nivel, chance: chanceTxt(a.p), frase: frase(a.nivel, linhas, agora, hoje), linhas, uniforme: false }
  }, marcas, e.hoje, e.real)
}

/* ------------------------------------------------ os últimos 90 dias */
/** Um ponto por dia do calendário, até o dia mostrado: { dia, v (0 a 100 ou null), nivel, marca }. Começa quando o relógio começou a medir. */
export function curva(e, n = 90) {
  const { medidos } = derivados(e)
  if (!medidos.length || medidos[0] > e.dia) return []
  const { marcas } = e.marcas
  return guardar(e, `al-curva-${n}-${e.dia}`, () => {
    const inicio = somarDias(e.dia, -(n - 1))
    return diasEntre(medidos[0] > inicio ? medidos[0] : inicio, e.dia).map(dia => {
      const a = lido(e, dia)
      return { dia, v: a ? a.p * 100 : null, nivel: a ? a.nivel : null, marca: marcas[dia] || null }
    })
  }, marcas)
}

/* ------------------------------------------------ os períodos sem resposta */
const LIMITE = 20
const nomeDoPeriodo = (de, ate, ref) => {
  if (de === ate) return `em ${dataCurta(de, ref)}`
  if (de.slice(0, 7) === ate.slice(0, 7)) return `de ${Number(de.slice(8))} a ${dataCurta(ate, ref)}`
  return `de ${dataCurta(de, ref)} a ${dataCurta(ate, ref)}`
}
/**
 * Os trechos em que o alerta acendeu e a pessoa ainda não disse nada, do mais forte ao mais fraco, em todo o histórico.
 * Vale como resposta uma marca até dois dias antes ou depois do trecho, ou um "não lembro" em qualquer dia dele.
 */
export function perguntas(e) {
  const { lerDia, medidos, modelo } = derivados(e)
  const { marcas, ignorados } = e.marcas
  return guardar(e, 'al-perguntas', () => {
    const tem = (mapa, de, ate) => Object.keys(mapa).some(d => mapa[d] && d >= de && d <= ate)
    const respondido = x => tem(marcas, somarDias(x.de, -2), somarDias(x.ate, 2)) || tem(ignorados, x.de, x.ate)
    // tira os respondidos ANTES de cortar: senão os vinte mais fortes, já respondidos, esconderiam os outros
    return episodios(lerDia, medidos.filter(d => d <= e.hoje), modelo, { limite: Infinity }).filter(x => !respondido(x)).slice(0, LIMITE).map(x => ({
      id: x.de, pico: x.pico.dia, picoTxt: dataCurta(x.pico.dia, e.real), chance: chanceTxt(x.pico.p), titulo: nomeDoPeriodo(x.de, x.ate, e.real),
      sinais: x.pico.puxando.slice(0, 3).map(s => linhaDoSinal(s, false)).map(l => `${l.nome} ${l.txt}`),
    }))
  }, marcas, ignorados, modelo, e.hoje, e.real)
}

/* ------------------------------------------------ o placar e os pesos */
/** O alerta tem acertado? Só contam marcas de dias em que ele podia ter falado. */
export function placar(e) {
  const { lerDia, modelo } = derivados(e)
  const todas = Object.entries(e.marcas.marcas)
  if (!todas.length) return 'Marque como você estava e o alerta aprende o seu jeito.'
  const podiaFalar = ([dia, como]) => (como === 'mal' ? [0, 1, 2, 3] : [0]).some(k => lido(e, somarDias(dia, -k)))
  const av = avaliar(lerDia, Object.fromEntries(todas.filter(podiaFalar)), modelo)
  const mal = av.mal.length
  const bem = av.bem.length
  if (!mal && !bem) return 'As suas marcas são de dias sem medida bastante: ainda não dá para conferir o alerta com elas.'
  return [
    mal === 1 && `No dia que você marcou como “mal”, o alerta ${av.avisouAntes ? 'tinha' : 'não tinha'} acendido antes.`,
    mal > 1 && `Dos ${mal} dias que você marcou como “mal”, o alerta acendeu antes em ${av.avisouAntes}.`,
    bem === 1 && `No dia marcado como “bem”, ${av.falsos ? 'acendeu (alarme falso)' : 'ficou quieto'}.`,
    bem > 1 && `Nos ${bem} marcados como “bem”, ficou quieto em ${bem - av.falsos}.`,
  ].filter(Boolean).join(' ')
}

/** Abaixo disto a parte do sinal no total não mudou. */
const MUDOU = 0.004
/** → { marcas (quantas calibram), linhas: [{ id, nome, fracao (do maior), leitura }] } do que mais pesa ao que menos pesa. */
export function pesos(e) {
  const { modelo } = derivados(e)
  const padrao = modeloPadrao().w
  const soma = w => SINAIS.reduce((t, s) => t + w[s.campo], 0) || 1
  const [agora, antes] = [soma(modelo.w), soma(padrao)]
  const maior = Math.max(...Object.values(modelo.w), 1e-6)
  const linhas = [...SINAIS].sort((a, b) => modelo.w[b.campo] - modelo.w[a.campo]).map(s => {
    const dif = modelo.w[s.campo] / agora - padrao[s.campo] / antes
    return { id: s.campo, nome: s.nome, fracao: modelo.w[s.campo] / maior, leitura: Math.abs(dif) < MUDOU ? 'como no começo' : dif > 0 ? 'pesa mais em você' : 'pesa menos em você' }
  })
  return { marcas: modelo.calibrado ? modelo.calibrado.mal + modelo.calibrado.bem : 0, linhas }
}
/** Já existe algum dia com alerta lido? Antes disso não há curva, período nem peso que valha mostrar. */
export const temHistorico = e => curva(e).some(p => p.v !== null) || perguntas(e).length > 0
