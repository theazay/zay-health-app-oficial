// AS CONTAS DO CORAÇÃO, puras: a HRV em 90 dias, a FC em repouso, o que o relógio mede dormindo, os batimentos hora a hora
// e os avisos do relógio em toda a história. HRV é a média do DIA (SDNN, em ms): não existe HRV "da noite".
import {
  asHoras, curvaFc, dasHoras, dataCurta, diaDe, diasDe, difEscrita, faixaEscrita, guardar, h2, juntar, maiuscula, mediaMovel, minuscula, minutoDoDia, numero, ok, plural, somarDias, ultimo, vivo,
} from '../../leituras/base.js'
import { eventos } from '../../leituras/eventos.js'
import { medida, serieDe } from '../../leituras/medidas.js'

/** Só se abre dia que tem medida: a ponte devolveria hoje no lugar dele, sem avisar. */
export const podeAbrir = (e, dia) => !!e.dados.dias[dia]

/* ------------------------------------------------ HRV, 90 dias */
const DIAS_HRV = 90
const JANELA_MINIMA = 14                   // quem começou agora vê duas semanas, não três meses quase vazios
const IGUAL = 5                            // % de diferença que ainda é "parecida com a semana anterior"
const porCento = (v, ref) => (ok(v) && ref ? Math.round(((v - ref) / ref) * 100) : null)
const afastada = (pct, deQue) => `${Math.abs(pct)}% ${pct > 0 ? 'acima' : 'abaixo'} ${deQue}`
/** Contra o normal quem decide é a faixa do desenho, com os números que a legenda escreve: 52 ms em "51 a 59 ms" está no normal. */
function contraAFaixa(media, x) {
  if (!x.base) return null
  const [m, lo, hi, normal] = [media, ...faixaEscrita(x), x.base.mediana].map(v => difEscrita(v, 0))
  return m >= lo && m <= hi ? 'no seu normal' : afastada(porCento(m, normal), 'do seu normal')
}
function contraASemana(media, antes) {
  const pct = porCento(media, antes)
  return pct === null ? null : Math.abs(pct) < IGUAL ? 'parecida com a semana anterior' : afastada(pct, 'da semana anterior')
}
/** 'últimos 7 dias', ou, olhando um dia passado, '7 dias até este'. */
const ate = (e, n) => (ultimo(e) ? `últimos ${n} dias` : `${n} dias até este`)
function fraseDaHrv(e, media, antes, x) {
  if (!ok(media)) return `Poucas medidas nos ${ate(e, 7)} para uma média.`
  const partes = [contraAFaixa(media, x), contraASemana(media, antes)].filter(Boolean)
  return `A média dos ${ate(e, 7)} é ${numero(media)} ms${partes.length ? `, ${juntar(partes)}` : ''}.`
}
/** O primeiro dia com aquela medida em toda a história: é dele que se diz "o relógio mede desde". */
export const primeiroDia = (e, id) => e.dias.find(d => ok(e.dados.dias[d][id]))
/** Os últimos `n` dias, ou menos se a medida começou há menos tempo. */
function serieCurta(e, id, n) {
  const desde = primeiroDia(e, id)
  const vividos = desde && desde <= e.dia ? diasDe(desde, e.dia) + 1 : n
  return serieDe(e, id, Math.min(n, Math.max(JANELA_MINIMA, vividos)))
}
function semMedidas(e, id, nome, n) {
  const desde = primeiroDia(e, id)
  if (!desde || desde <= e.dia) return `Sem ${nome} nos ${ate(e, n)}.`
  return `Sem ${nome} nos ${ate(e, n)}: a primeira medida que chegou é de ${dataCurta(desde, e.real)}.`
}
export function hrv(e) {
  return guardar(e, `hrv${e.dia}`, () => {
    const x = medida(e, 'vfc')
    const pts = serieCurta(e, 'vfc', DIAS_HRV)
    const com = pts.filter(p => p.v !== null)
    if (!com.length) return { pts, vazio: semMedidas(e, 'vfc', 'HRV', DIAS_HRV) }
    const mov = mediaMovel(pts)
    const maior = com.reduce((a, b) => (b.v > a.v ? b : a))
    const menor = com.reduce((a, b) => (b.v < a.v ? b : a))
    const rotulo = (nome, p) => [pts.indexOf(p), `${nome} ${numero(p.v)}, ${dataCurta(p.dia, e.real)}`]
    return {
      x, pts, mov, dias: com.length, de: pts.length, extremos: com.length > 1 ? [rotulo('maior', maior), rotulo('menor', menor)] : [],
      frase: com.length < 2 ? `Só uma medida de HRV nos ${ate(e, pts.length)}.` : fraseDaHrv(e, mov[mov.length - 1].v, mov[mov.length - 8].v, x),
    }
  }, e.real, e.hoje)
}

/* ------------------------------------------------ FC em repouso, 60 dias */
const DIAS_REPOUSO = 60
/** Quanto a medida se afastou do normal, sem repetir os dois números que a resposta já mostra. */
function fraseDoRepouso(x, agora) {
  if (x.valor === null) return `${agora ? 'A de hoje ainda não chegou' : 'Sem medida neste dia'}.${x.base ? ` O seu normal é ${x.normalTxt} ${x.m.un}.` : ''}`
  if (!x.base) return `${maiuscula(x.leitura)}.`
  const { dif } = x
  const onde = dif ? `${numero(Math.abs(dif))} bpm ${dif > 0 ? 'acima' : 'abaixo'} do seu normal` : 'Igual ao seu normal'
  if (x.lado === 'acima') return `${onde}. Subir assim por alguns dias costuma vir de cansaço, pouco sono, álcool, calor ou começo de doença.`
  return `${onde}${dif && x.lado === 'dentro' ? ', dentro do que costuma variar' : ''}. Quando fica mais baixa que o costume, ela acompanha boa recuperação.`
}
export function repouso(e) {
  const agora = vivo(e)
  return guardar(e, `repouso${e.dia}`, () => {
    const x = medida(e, 'fcRepouso')
    const pts = serieCurta(e, 'fcRepouso', DIAS_REPOUSO)
    if (!pts.some(p => p.v !== null)) return { x, pts, vazio: semMedidas(e, 'fcRepouso', 'FC em repouso', DIAS_REPOUSO) }
    return { x, pts, frase: fraseDoRepouso(x, agora) }
  }, e.real, e.hoje)
}

/* ------------------------------------------------ dormindo */
export const DORMINDO = ['spo2', 'respiracao', 'tempPulso', 'disturbiosResp']
/** A medida contra o normal, com os números: '2,1 acima do seu normal (14,6)', 'no seu normal (97)', 'sem medida neste dia, normal 14,6'. */
export function contraONormal(x, agora = false) {
  if (x.valor === null) return x.base ? `${agora ? 'ainda não chegou' : 'sem medida neste dia'}, normal ${x.normalTxt}` : 'sem medida'
  if (!x.base) return x.leitura
  if (x.lado === 'dentro') return `no seu normal (${x.normalTxt})`
  return `${x.dif ? numero(Math.abs(x.dif), x.m.casas) : 'um pouco'} ${x.lado} do seu normal (${x.normalTxt})`
}

/* ------------------------------------------------ hora a hora */
const DESTAQUE_BPM = 5                     // quanto a hora precisa passar do costume para virar assunto
const MINIMO_POR_HORA = 7                  // dias com aquela hora medida; com menos, não há normal do horário
/** O normal de cada hora do dia: mediana e quartis da média daquela hora nos 28 dias antes. */
function normalPorHora(horas, dia) {
  return Array.from({ length: 24 }, (_, h) => {
    const vs = []
    for (let k = 1; k <= 28; k += 1) {
      const dela = horas[somarDias(dia, -k)]
      if (dela && dela[h] && dela[h].fc && ok(dela[h].fc[1])) vs.push(dela[h].fc[1])
    }
    if (vs.length < MINIMO_POR_HORA) return null
    vs.sort((a, b) => a - b)
    const quantil = f => vs[Math.floor(f * (vs.length - 1))]
    return { lo: quantil(0.25), med: quantil(0.5), hi: quantil(0.75) }
  })
}
/** A parte do sono que cai neste dia, em horas do relógio: de 0h (ou de quando se deitou, se foi no próprio dia) até acordar. */
function sonoNoDia(n, dia) {
  if (!n) return null
  const de = diaDe(n.inicio) === dia ? minutoDoDia(n.inicio) / 60 : 0
  const ate = minutoDoDia(n.fim) / 60
  return ate > de ? { de, ate, nome: n.soNaCama ? 'na cama' : 'dormindo' } : null
}
function fraseDasHoras(curva, normal, agora) {
  const pico = curva.reduce((a, b) => (b.max > a.max ? b : a))
  const oPico = `O pico foi ${numero(pico.max)} bpm, ${asHoras(h2(pico.hora))}.`
  const desvios = curva.filter(c => normal[c.hora]).map(c => ({ ...c, dif: difEscrita(c.med, normal[c.hora].med) }))
  if (!desvios.length) return `${oPico} Ainda não há 7 dias anteriores com medida por hora para mostrar o seu normal.`
  const m = desvios.reduce((a, b) => (b.dif > a.dif ? b : a))
  if (m.dif < DESTAQUE_BPM) return `O coração andou perto do costume de cada horário ${agora ? 'até agora' : 'o dia todo'}. ${oPico}`
  return `${maiuscula(dasHoras(h2(m.hora), h2((m.hora + 1) % 24)))} o coração andou ${numero(m.dif)} bpm acima do costume do horário, com média de ${numero(m.med)}. ${oPico}`
}
export function horaAHora(e) {
  const agora = vivo(e)
  return guardar(e, `horas${e.dia}`, () => {
    const horas = e.dados.horas || {}
    const curva = curvaFc(horas[e.dia]).filter(c => ok(c.min) && ok(c.med) && ok(c.max))
    if (!curva.length) {
      const primeiro = Object.keys(horas).sort().find(d => curvaFc(horas[d]).length)
      return {
        vazio: !primeiro ? 'Os batimentos por hora vêm do relógio, e nenhum chegou ainda.' : e.dia < primeiro
          ? `Os batimentos por hora começam em ${dataCurta(primeiro, e.real)}, quando o relógio chegou. Este dia é de antes.`
          : agora ? 'Os batimentos por hora de hoje ainda não chegaram.' : 'O relógio não registrou batimentos por hora neste dia.',
      }
    }
    const normal = normalPorHora(horas, e.dia)
    const porHora = Array(24).fill(null)
    for (const c of curva) porHora[c.hora] = c
    return { porHora, normal, temNormal: normal.some(Boolean), sono: sonoNoDia(e.noites[e.dia], e.dia), frase: fraseDasHoras(curva, normal, agora) }
  }, agora, e.real)
}

/* ------------------------------------------------ os avisos do relógio, em toda a história */
/** O que o relógio mandou junto do aviso, em português: o limite que passou, os batimentos do ECG, de que tipo foi. */
function valorDoAviso(resumo) {
  const t = String(resumo || '')
  const limite = /threshold:\s*(\d+)/.exec(t)
  const media = /averageHeartRate:\s*(\d+(?:\.\d+)?)/.exec(t)
  const tipo = /heartNotification:\s*(low|high|irregular)/i.exec(t)
  const lado = tipo ? tipo[1].toLowerCase() : null
  if (lado === 'irregular') return 'ritmo irregular'
  if (lado) return `FC ${lado === 'low' ? 'abaixo' : 'acima'} do limite${limite ? ` de ${limite[1]} bpm` : ''}, com você em repouso`
  if (limite) return `limite de ${limite[1]} bpm`
  return media ? `média de ${numero(Number(media[1]))} bpm` : ''
}
/** Os valores de cada acontecimento (mesmo dia e mesmo tipo, como eventos() agrupa), sem repetir. */
function valoresPorAviso(e) {
  const saida = new Map()
  for (const x of e.dados.eventos || []) {
    const valor = x.inicio ? valorDoAviso(x.resumo) : ''
    if (!valor) continue
    const chave = `${diaDe(x.inicio)}|${x.secao}`
    saida.set(chave, new Set([...(saida.get(chave) || []), valor]))
  }
  return saida
}
const haQuantoTempo = n => (n <= 0 ? 'hoje' : n === 1 ? 'ontem' : `há ${n} dias`)
/** O resumo só fala da trilha do coração: ECG é registro que a pessoa faz, som e atenção plena não são aviso de coração. */
function fraseDosAvisos(lista, meses, e) {
  const doCoracao = lista.filter(x => x.trilha === 'coracao')
  const periodo = meses === 1 ? 'no último mês' : `em ${meses} meses`
  if (!doCoracao.length) return `Nenhum aviso de coração ${periodo}.`
  const dias = new Set(doCoracao.map(x => x.dia)).size
  const [u] = doCoracao
  return `${plural(dias, 'dia', 'dias')} com aviso de coração ${periodo}. O último foi em ${dataCurta(u.dia, e.real)}, ${haQuantoTempo(diasDe(u.dia, e.real))}: ${minuscula(u.nome)}.`
}
/** Todos os avisos até hoje, mesmo olhando um dia passado: do mês do primeiro até agora. */
export function avisos(e) {
  return guardar(e, 'avisosDoRelogio', () => {
    const valores = valoresPorAviso(e)
    const lista = eventos(e, { ate: e.real }).map(x => {
      const dele = [...(valores.get(`${x.dia}|${x.secao}`) || [])]
      // o alerta genérico já diz no valor o que o detalhe diria; nos outros o valor completa o detalhe
      return { ...x, diz: [...new Set([x.detalhe, ...dele].filter(Boolean))].join(', ') }
    })
    if (!lista.length) return { lista, vazio: true }
    const de = `${lista[lista.length - 1].dia.slice(0, 7)}-01`
    const meses = Math.max(1, Math.round((diasDe(de, e.real) + 1) / 30.44))
    return { lista, de, ate: e.real, frase: fraseDosAvisos(lista, meses, e) }
  }, e.real)
}
