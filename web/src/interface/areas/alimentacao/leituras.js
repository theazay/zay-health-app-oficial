// O DIÁRIO DO DIA, pronto para a tela: refeições, lembretes, padrões e os 14 dias. Puro: a conta é do motor
// (motor/diario.js) e a água vem de leituras/agua.js. Tudo aqui é do dia do DIÁRIO (`e.diaD`), que é o do calendário
// quando se olha "hoje"; só o nível do alerta é do dia das medidas (`e.dia`), que é onde ele existe.
import {
  MEDIDAS_PADRAO, MINIMO_PADRAO, NOME_TIPO, PADROES, PORCOES, alertaCru, ateAs, colado, dataCurta, diaCurto, guardar, historicoDiario, kcalDaRefeicao, lembretes,
  litros, media, numero, ok, padroes, plural, refeicoesDoDia, relogioDe, resumoDiarioParaIA, totaisDe,
} from '../../leituras/base.js'
import { agua } from '../../leituras/agua.js'

/** O diário está num dia que já passou: não há "agora", e o que se anota entra como meio-dia. */
export const diaPassado = e => e.agoraMin === null

/* ------------------------------------------------ comida */
const tamanhoDe = r => { const p = PORCOES.find(x => x.id === r.porcao); return p ? p.rotulo.toLowerCase() : null }
const oQueComeu = r => r.descricao || (r.itens || []).map(i => i.nome).join(', ')

/** As refeições do dia, em ordem de hora: { lista, totais, kcalMeta, nota } (nota: a média da qualidade que a pessoa deu, ou null). */
export function comida(e) {
  const doDia = refeicoesDoDia(e.diario, e.diaD)
  const notas = doDia.map(r => r.qualidade).filter(Number.isFinite)
  return {
    lista: doDia.map(r => ({
      id: r.id, hora: r.hora, nome: NOME_TIPO[r.tipo] || 'Refeição', texto: [oQueComeu(r), tamanhoDe(r)].filter(Boolean).join(' · '),
      kcal: kcalDaRefeicao(r), qualidade: r.qualidade ?? null,
    })),
    totais: totaisDe(doDia),
    todasDetalhadas: doDia.every(r => (r.itens || []).length > 0),
    kcalMeta: e.diario.metas.kcalMeta || null,
    nota: media(notas),
  }
}

/* ------------------------------------------------ água: quanto já foi */
/** O bebido e a meta escritos, [ml, meta]. Enquanto falta, os dois nunca se leem iguais: '2.990 ml' de '3.000 ml', e não '3,0 L' de '3,0 L'. */
export function bebidoEMeta(ml, metaMl) {
  const ditos = [ml, metaMl].map(litros)
  return ml < metaMl && ditos[0] === ditos[1] ? [ml, metaMl].map(v => `${numero(v)} ml`) : ditos
}
/** A porcentagem da meta. 100% é só de quem chegou: antes disso, no máximo 99%. */
export const porCentoDaMeta = a => Math.min(a.batida ? Infinity : 99, Math.round(a.fr * 100))

/* ------------------------------------------------ água: de onde vem a meta */
const PESO_DE = {
  manual: m => `seu registro de ${diaCurto(m.pesoDia)}`,
  saude: m => `app Saúde, ${diaCurto(m.pesoDia)}`,
  ajuste: () => 'o peso fixo das suas metas',
}
/** '35 ml por kg, com 78,1 kg (seu registro de 11 dez), mais 650 ml pelos 38 min de exercício.' */
export function origemDaMeta(meta) {
  if (meta.modo === 'fixa') return 'Meta fixa, escolhida por você.'
  const porKg = `${numero(meta.mlKg)} ml por kg`
  const base = meta.pesoKg
    ? `${porKg}, com ${numero(meta.pesoKg, 1)} kg (${PESO_DE[meta.pesoDe](meta)})`
    : 'Sem peso registrado, a meta parte de 2,5 L'
  const extra = meta.extraMl ? `, mais ${litros(meta.extraMl)} pelos ${numero(meta.exercicioMin)} min de exercício` : ''
  return colado(`${base}${extra}.`)
}

/* ------------------------------------------------ água: o ritmo */
const DUAS_HORAS = 120
/** Mais do que isto não se bebe em duas horas: o conselho deixa de ter hora e copos. */
const MUITO = 1000
/** '20:29, 2 h antes de você costumar deitar': quando a meta fecha, para a água não acordar ninguém de madrugada. */
export function horaDaMeta({ ritmo, janela }) {
  const peloSono = janela.deitarMedido && ritmo.ateMin === janela.deitar - DUAS_HORAS
  return `${relogioDe(ritmo.ateMin)}${peloSono ? ', 2 h antes de você costumar deitar' : ''}`
}
/** O que fazer para alcançar o ritmo. Quem não anotou nada pode ter bebido: a frase não diz que bebeu pouco. */
export function conselhoDoRitmo(e, { ml, ritmo }) {
  const falta = litros(ritmo.faltaAgoraMl)
  if (ritmo.faltaAgoraMl > MUITO) {
    return ml ? `Você está ${falta} atrás do ritmo. Beba aos poucos.` : `Pelo ritmo, já seriam ${falta} a esta hora. Se ainda não bebeu, beba aos poucos.`
  }
  const ate = ateAs(relogioDe(Math.min(ritmo.ateMin, e.agoraMin + DUAS_HORAS)))
  return `Para ficar no ritmo, beba uns ${falta} ${ate}: ${ritmo.copos === 1 ? 'um copo' : `${ritmo.copos} copos`}.`
}

/* ------------------------------------------------ lembretes */
/** Os quatro primeiros são a própria resposta (respostas.js), e o do treino é a origem da meta: na lista, seriam o mesmo número outra vez. */
const JA_DITOS = new Set(['agua-ok', 'agua-em-dia', 'agua-ritmo', 'agua-dia', 'agua-treino'])
export function lembretesDoDia(e) {
  const nivel = alertaCru(e).nivel
  const a = agua(e)
  // sem água anotada a resposta não fala do ritmo: quem lembra é a lista, até a hora em que a meta fecha
  const lembraOCopo = !a.ml && !!a.ritmo && e.agoraMin < a.ritmo.ateMin
  const dizer = l => {
    if (l.id === 'agua-ritmo') return conselhoDoRitmo(e, a)
    // o motor fala do alerta no presente; num dia que passou, o conselho de beber água já não serve
    if (l.id === 'alerta' && diaPassado(e)) return `O alerta do corpo estava em ${nivel === 'alto' ? 'alto' : 'atenção'} neste dia.`
    return l.texto
  }
  return lembretes({ diario: e.diario, dados: e.dados, noites: e.noites, dia: e.diaD, dias: e.dias, agoraMin: e.agoraMin, alertaNivel: nivel })
    .filter(l => !JA_DITOS.has(l.id) || (l.id === 'agua-ritmo' && lembraOCopo))
    .map(l => ({ ...l, texto: colado(dizer(l)) }))
}
/** O resumo em números que a pessoa manda à IA ao tocar em "Comentar o dia com IA". Nunca vai o texto do que ela comeu. */
export const resumoParaIA = e => resumoDiarioParaIA({
  diario: e.diario, dados: e.dados, noites: e.noites, dia: e.diaD, dias: e.dias, agoraMin: e.agoraMin, alertaNivel: alertaCru(e).nivel,
})

/* ------------------------------------------------ padrões: o diário contra a noite e a manhã seguintes */
const MAX_PADROES = 5
const QUANDO = { sono: 'Sono da noite seguinte' }
const poucosDias = n => colado(`${n ? `Com ${plural(n, 'dia', 'dias')} de diário ainda não dá para ver padrão.` : 'O diário ainda está vazio.'} `
  + `A partir de uns ${2 * MINIMO_PADRAO} dias, com pelo menos ${MINIMO_PADRAO} de cada lado, `
  + 'o app compara jantar tarde, pouca água e noite pesada com o seu sono, a sua HRV e a sua FC em repouso.')
const SEM_MEDIDAS = 'Ainda não dá para ver padrão: faltam noites e medidas do relógio.'
const SEM_PADRAO = 'Nenhum padrão claro ainda: jantar tarde, pouca água e noite pesada não mudaram o seu sono nem a sua manhã além do normal.'

/** Em quantos dias do diário há o que comparar: a medida da noite ou da manhã seguinte que mais existe. Sem elas, nada foi comparado. */
function diasComMedida({ diario, dados, noites }) {
  const dias = [...new Set([...diario.refeicoes, ...diario.agua].map(x => x.dia))]
  return Math.max(...Object.values(MEDIDAS_PADRAO).map(m => dias.filter(d => ok(m.ler(dados, noites, d))).length))
}
/** { grupos: [{ chave, nome, sobre, medidas: [{ medida, quando, com, sem, dias, pior }] }], frase }. `frase`: por que não há nenhum. */
export function padroesDoDiario(e) {
  return guardar(e, 'ali-padroes', () => {
    const p = padroes({ diario: e.diario, dados: e.dados, noites: e.noites, dias: e.dias })
    const grupos = new Map()
    for (const x of p.padroes.slice(0, MAX_PADROES)) {
      const m = MEDIDAS_PADRAO[x.medida]
      const comUn = v => colado(`${numero(v, m.casas)} ${m.un}`)
      const g = grupos.get(x.chave) || { chave: x.chave, nome: PADROES[x.chave].nome, sobre: PADROES[x.chave].descricao, medidas: [] }
      g.medidas.push({
        medida: x.medida, quando: QUANDO[x.medida] || `${x.medida} na manhã seguinte`, com: comUn(x.comPadrao), sem: comUn(x.semPadrao),
        dias: `${plural(x.diasCom, 'dia', 'dias')} com, ${numero(x.diasSem)} sem`, pior: x.pior,
      })
      grupos.set(x.chave, g)
    }
    if (grupos.size) return { grupos: [...grupos.values()], frase: null }
    return { grupos: [], frase: p.faltam ? poucosDias(p.diasComDiario) : diasComMedida(e) < 2 * MINIMO_PADRAO ? SEM_MEDIDAS : SEM_PADRAO }
  }, e.diario)
}

/* ------------------------------------------------ os últimos 14 dias */
export const DIAS_DO_HISTORICO = 14
function fraseDoHistorico(total, comAgua, batidas) {
  if (!comAgua) return colado(`Nenhuma água anotada nos últimos ${total} dias.`)
  const mudos = total - comAgua
  const metas = batidas ? `Meta de água batida em ${batidas} de ${total} dias` : `A meta de água não foi batida em nenhum destes ${total} dias`
  return colado(`${metas}${mudos ? `; ${plural(mudos, 'dia', 'dias')} sem água anotada` : ''}.`)
}
export function historico(e) {
  return guardar(e, `ali-hist-${e.diaD}`, () => {
    const dias = historicoDiario({ diario: e.diario, dados: e.dados, dia: e.diaD, dias: e.dias, n: DIAS_DO_HISTORICO })
      .map(d => ({ ...d, batida: d.ml > 0 && d.ml >= d.metaMl, data: dataCurta(d.dia, e.real), abre: e.dias.includes(d.dia) }))
    const comAgua = dias.filter(d => d.ml > 0).length
    const batidas = dias.filter(d => d.batida).length
    return { dias, comAgua, batidas, frase: fraseDoHistorico(dias.length, comAgua, batidas) }
  }, e.diario, e.dias, e.real)
}
export { agua }
