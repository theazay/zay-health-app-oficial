// AS CONTAS DO SONO, puras: a noite em trechos, as fases contra o seu normal, a hora de dormir em 60 noites e as 14 últimas.
// Hora é sempre a do relógio de parede (minutos contados da meia-noite do dia em que se acordou: 23:27 da véspera é -33),
// e a escala dos gráficos sai das próprias noites: nada de "23h às 7h".
import {
  asHoras, dataCurta, desvioRobusto, diaDe, diaDaSemana, diasDe, difHoras, duracaoH, faixaDe, faixaEscrita, guardar, linhaDeBase, mediana, minutoDoDia,
  numero, ok, paraData, regularidade, relogioDe, somarDias, ultimo, ultimosDias,
} from '../../leituras/base.js'
import { medida } from '../../leituras/medidas.js'
import { noiteDoDia } from '../../leituras/noite.js'

const NOITES = 60
const JANELA_MINIMA = 14                   // quem começou agora vê duas semanas, não dois meses quase vazios
const NOITES_DO_COSTUME = 7                // com menos que isso não há horário de costume
const PERTO_MIN = 30                       // "na mesma hora" é a menos de meia hora do costume
const BURACO_MIN = 2                       // intervalo sem trecho que aparece no desenho e na leitura

export const FASES = [
  { id: 'profundo', nome: 'Profundo', campo: 'profundoH' }, { id: 'rem', nome: 'REM', campo: 'remH' },
  { id: 'core', nome: 'Essencial', campo: 'coreH' }, { id: 'acordado', nome: 'Acordado', campo: 'acordadoH' },
]
const FASE_DO_ESTAGIO = { Deep: 'profundo', REM: 'rem', Core: 'core', Awake: 'acordado', Asleep: 'semfase' }
export const NOME_FASE = { ...Object.fromEntries(FASES.map(f => [f.id, f.nome])), semfase: 'Dormindo, sem fase', vazio: 'Sem registro' }

/* ------------------------------------------------ a noite do dia */
const relDia = (texto, dia) => { const m = minutoDoDia(texto); return m === null ? null : m + 1440 * diasDe(dia, diaDe(texto)) }
/** Alguns apps (e o iPhone) só gravam "dormindo": não há profundo nem REM para comparar. */
export const temFases = n => !!n && !n.soNaCama && !(n.semEstagioH > 0 && !(n.profundoH + n.remH))
/** Só se abre um dia que tem noite, e que o app consegue mostrar. */
export const podeAbrir = (e, dia) => !!e.noites[dia] && !!e.dados.dias[dia]

/** Quanto o relógio de parede se afastou da noite, do começo dela até este instante. Só não é zero quando o horário de verão vira
 *  no meio do sono: 1h40 mais 40 min é 1h20 outra vez, e na fita o trecho continua tendo 40 min. */
const viradaAte = (n, texto) => Math.round((relDia(texto, n.dia) - relDia(n.inicio, n.dia) - (paraData(texto) - paraData(n.inicio)) / 6e4) / 15) * 15 + 0
/** Os trechos da noite, só da fonte que o motor escolheu (dois aparelhos na mesma noite nunca se somam): [{ de, ate, fase, virada }].
 *  `de` e `ate` são minutos que passaram de verdade; somados à `virada` de cada ponta, voltam a ser a hora do relógio. */
export function trechosDaNoite(e, n) {
  if (!n || n.soNaCama) return []
  const inicio = +paraData(n.inicio) - 1000
  const fim = +paraData(n.fim) + 1000
  const dias = new Set([diaDe(n.inicio), diaDe(n.fim)])
  return (e.dados.trechosSono || [])
    .filter(t => dias.has(diaDe(t.inicio)) && (t.fonte || '') === (n.fonte || '') && FASE_DO_ESTAGIO[t.estagio])
    .filter(t => +paraData(t.inicio) >= inicio && +paraData(t.fim) <= fim)
    .map(t => {
      const virada = [viradaAte(n, t.inicio), viradaAte(n, t.fim)]
      return { de: relDia(t.inicio, n.dia) - virada[0], ate: relDia(t.fim, n.dia) - virada[1], fase: FASE_DO_ESTAGIO[t.estagio], virada }
    })
    .filter(t => t.ate >= t.de)
    .sort((a, b) => a.de - b.de)
}
/** Os mesmos trechos com os buracos entre eles à mostra: o que não foi medido não é nenhuma fase. */
export function comBuracos(trechos) {
  const saida = []
  for (const t of trechos) {
    const antes = saida[saida.length - 1]
    if (antes && t.de - antes.ate >= BURACO_MIN) saida.push({ de: antes.ate, ate: t.de, fase: 'vazio', virada: [antes.virada[1], t.virada[0]] })
    saida.push(t)
  }
  return saida
}

/** A hora que o relógio marcava num minuto da fita. */
export function horaNaFita(blocos, m) {
  const b = blocos.find(x => m < x.ate) || blocos[blocos.length - 1]
  return relogioDe(m + b.virada[m > b.de ? 1 : 0])
}

/** As quatro fases da noite, cada uma com a parte da noite e o seu normal (mediana das 28 noites antes, com pelo menos 7). */
function fasesDaNoite(e, n) {
  const ler = d => (temFases(e.noites[d]) ? e.noites[d] : undefined)
  return FASES.map(f => {
    const base = linhaDeBase(ler, f.campo, n.dia)
    return { ...f, h: n[f.campo], txt: duracaoH(n[f.campo]), parte: n.janelaH > 0 ? n[f.campo] / n.janelaH : null, normal: base ? base.mediana : null }
  })
}

/** A meta de sono do iPhone, em horas: a que valia no dia (ou a primeira que se conhece). Null se a pessoa não tem meta. */
export function metaDeSono(e) {
  const metas = (e.dados.eventos || []).filter(x => x.secao === 'sleep_duration_goal' && x.inicio && Number(x.resumo) > 0)
  const valia = metas.filter(x => diaDe(x.inicio) <= e.dia).pop() || metas[0]
  return valia ? Number(valia.resumo) : null
}
function fraseDaMeta(e, n) {
  const meta = metaDeSono(e)
  if (!meta) return null
  const txt = Number.isInteger(meta) ? `${meta} h` : duracaoH(meta)
  const falta = difHoras(meta, n.dormidoH)
  return falta > 0 ? `Faltaram ${duracaoH(falta)} para a meta de sono do iPhone, de ${txt}.` : `Você cumpriu a meta de sono do iPhone, de ${txt}.`
}

/** De que noite se fala: '24 para 25 dez', '30 nov para 1 dez', '31 dez 2025 para 1 jan'. */
export function nomeDaNoite(dia, ref) {
  const vespera = somarDias(dia, -1)
  if (vespera.slice(0, 7) === dia.slice(0, 7)) return `${Number(vespera.slice(8))} para ${dataCurta(dia, ref)}`
  return `${dataCurta(vespera, dia)} para ${dataCurta(dia, ref)}`
}

/** Tudo da noite medida pelo relógio que terminou no dia aberto. Quem chama já sabe (noiteDoDia) que ela existe. */
export function noiteMedida(e) {
  return guardar(e, `noite${e.dia}`, () => {
    const n = e.noites[e.dia]
    const blocos = comBuracos(trechosDaNoite(e, n))
    return {
      n, blocos, temFases: temFases(n), fases: temFases(n) ? fasesDaNoite(e, n) : null,
      horario: `${relogioDe(minutoDoDia(n.inicio))} ${asHoras(relogioDe(minutoDoDia(n.fim)))}`, quando: nomeDaNoite(n.dia, e.real), meta: fraseDaMeta(e, n),
    }
  }, e.real)
}
/** A noite mais nova com relógio até o dia aberto: para onde ir quando este dia não tem uma. */
export function ultimaMedida(e) {
  for (let i = e.dias.length - 1; i >= 0; i -= 1) {
    const d = e.dias[i]
    if (d < e.dia && e.noites[d] && !e.noites[d].soNaCama) return d
  }
  return null
}

/** '2 a mais nesta noite', comparando os números como aparecem escritos: 97% contra 98% é um ponto, não meio. */
function diferencaDita({ valor, dif }, un) {
  if (valor === null) return 'sem medida nesta noite'
  if (!dif) return 'igual nesta noite'
  return `${numero(Math.abs(dif))}${un && ` ${un}${Math.abs(dif) > 1 ? 's' : ''}`} a ${dif > 0 ? 'mais' : 'menos'} nesta noite`
}
/** O seu normal de cada número da noite, ou null se nenhum se formou. A diferença no tempo dormido a resposta já diz; aqui vai entre quanto e quanto ele costuma ficar. */
export function normaisDaNoite(e) {
  const linha = (id, nome, nota) => {
    const x = medida(e, id)
    return { id, nome, v: x.base ? x.normalTxt : '—', nota: x.base ? nota(x) : 'sem normal ainda' }
  }
  if (!['dormidoH', 'eficiencia', 'despertares'].some(id => medida(e, id).base)) return null
  return [
    linha('dormidoH', 'Dormindo', x => `entre ${faixaEscrita(x).map(duracaoH).join(' e ')}`),
    linha('eficiencia', 'Eficiência', x => diferencaDita(x, 'ponto')),
    linha('despertares', 'Despertares', x => diferencaDita(x, '')),
  ]
}

/* ------------------------------------------------ a hora de dormir, noite a noite */
export const horasNaNoite = n => (n.soNaCama ? n.naCamaH : n.dormidoH)
const resumoDaNoite = (e, d) => {
  const n = e.noites[d]
  if (!n) return { dia: d, n: null, ini: null, fim: null, falta: noiteDoDia(e, d).estado === 'nao-chegou' ? 'Ainda não chegou' : 'Sem registro' }
  return { dia: d, n, ini: relDia(n.inicio, d), fim: relDia(n.fim, d), h: horasNaNoite(n), naCama: n.soNaCama }
}
/** 'os últimos 7 dias', ou, olhando um dia passado, 'os 7 dias até este'. */
export const aSemana = e => (ultimo(e) ? 'últimos 7 dias' : '7 dias até este')
/** A semana contra o costume: só com 3 noites ou mais nos últimos 7 dias. */
function fraseDaSemana(noites, janela, semanaDita) {
  const semana = noites.slice(-7).filter(x => x.n).map(x => x.ini)
  if (!janela || semana.length < 3) return null
  const dif = Math.round(mediana(semana) - janela.ini)
  const varia = Math.round(desvioRobusto(semana) || 0)
  const onde = Math.abs(dif) < 10 ? 'no horário de sempre' : `${duracaoH(Math.abs(dif) / 60)} mais ${dif > 0 ? 'tarde' : 'cedo'} que o costume`
  return `Nos ${semanaDita} você dormiu ${onde}, ${varia < 1 ? 'quase sem variar' : `variando ±${varia} min`} de uma noite para outra.`
}
/** As últimas 60 noites (menos, para quem começou há pouco), o horário de costume (mediana), o índice de regularidade (28 dias) e o que dizer de cada um. */
export function horarios(e) {
  return guardar(e, `horarios${e.dia}`, () => {
    const desde = Object.keys(e.noites).sort()[0]
    const vividos = desde && desde <= e.dia ? diasDe(desde, e.dia) + 1 : NOITES
    const noites = ultimosDias(e.dia, Math.min(NOITES, Math.max(JANELA_MINIMA, vividos))).map(d => resumoDaNoite(e, d))
    const com = noites.filter(x => x.n)
    const janela = com.length >= NOITES_DO_COSTUME ? { ini: mediana(com.map(x => x.ini)), fim: mediana(com.map(x => x.fim)) } : null
    const r = regularidade(e.noites, e.dia)
    const perto = janela ? com.filter(x => Math.abs(x.ini - janela.ini) <= PERTO_MIN).length : 0
    return {
      noites, com: com.length, perto, janela, indice: r ? Math.max(0, Math.round(r.valor)) : null, temNaCama: com.some(x => x.naCama), semana: fraseDaSemana(noites, janela, aSemana(e)),
      costume: janela && `Você costuma dormir ${asHoras(relogioDe(janela.ini))} e acordar ${asHoras(relogioDe(janela.fim))}. `
        + `Em ${perto} de ${com.length} noites, dormiu a menos de ${PERTO_MIN} min desse horário.`,
    }
  }, e.hoje, e.real)
}

/* ------------------------------------------------ as últimas noites */
const EMPILHAR = [['profundo', 'profundoH'], ['semfase', 'semEstagioH'], ['core', 'coreH'], ['rem', 'remH'], ['acordado', 'acordadoH']]
/** 14 noites com as fases empilhadas de baixo para cima; o que passa do tempo dormido é o tempo acordado. */
export function ultimasNoites(e, quantas = 14) {
  return guardar(e, `ultimas${quantas}${e.dia}`, () => ({
    faixa: faixaDe(medida(e, 'dormidoH').base),
    noites: ultimosDias(e.dia, quantas).map(d => {
      const x = resumoDaNoite(e, d)
      if (!x.n) return { ...x, partes: [], total: null }
      const partes = x.naCama ? [{ id: 'cama', h: x.h }] : EMPILHAR.map(([id, campo]) => ({ id, h: x.n[campo] || 0 })).filter(p => p.h > 0)
      return { ...x, partes, total: partes.reduce((s, p) => s + p.h, 0), eficiencia: ok(x.n.eficiencia) ? `${numero(x.n.eficiencia * 100)}%` : null }
    }),
  }), e.hoje, e.real)
}

/* ------------------------------------------------ como se diz um dia */
export const letraDoDia = dia => 'DSTQQSS'[diaDaSemana(dia)]
