// O QUE A ABA DO IPHONE E A DE AVISOS ESCREVEM: datas perto de agora, o estado da recepção e o que já chegou, por tipo.
// Puro: recebe a loja (`e`) ou o que veio do servidor, e devolve texto pronto. Nada daqui pede rede.
import { asHoras, dataCurta, diaDe, numero, plural, somarDias } from '../../leituras/base.js'
import { eventos } from '../../leituras/eventos.js'

const dois = n => String(n).padStart(2, '0')
const diaLocal = d => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
const horaLocal = d => `${dois(d.getHours())}:${dois(d.getMinutes())}`

/* ------------------------------------------------ quando foi */
/** 'hoje', 'ontem' ou a data ('18 dez', com o ano quando é outro). `real`: o dia do calendário de quem olha. */
export function diaPerto(dia, real) {
  if (dia === real) return 'hoje'
  if (dia === somarDias(real, -1)) return 'ontem'
  return dataCurta(dia, real)
}
/** No meio de uma frase: 'a última hoje', mas 'a última em 18 dez'. */
export const em = quando => (/^\d/.test(quando) ? `em ${quando}` : quando)
/** Espaços que não quebram: 'às' nunca fica no fim de uma linha com a hora na outra. */
const comHora = (dia, hora, real) => `${diaPerto(dia, real)} ${asHoras(hora)}`.replace(/ /g, '\u00a0')

/** A conta (/api/conta) manda segundos desde 1970. null: nunca aconteceu. */
export function quandoSegundos(s, real = diaLocal(new Date())) {
  if (!s) return null
  const d = new Date(s * 1000)
  return comHora(diaLocal(d), horaLocal(d), real)
}
/** Um aparelho da conta: desde quando e, se for para dizer, o último envio. O que nunca enviou traz a hora em que foi ligado:
    é ela que separa dois iPhones com o mesmo nome. */
export function notaDoAparelho(a, real, comEnvio) {
  const envio = quandoSegundos(a.usado_em, real)
  if (!envio) return `${ligadoEm(quandoSegundos(a.criado_em, real))}, ainda não enviou nada`
  const ligado = ligadoEm(a.criado_em && diaPerto(diaLocal(new Date(a.criado_em * 1000)), real))
  return comEnvio ? `${ligado}, último envio ${em(envio)}` : ligado
}
const ligadoEm = quando => (quando ? `ligado ${em(quando)}` : 'ligado')
/** Os avisos (/api/avisos) mandam ISO com fuso: aparece na hora de quem olha. */
export function quandoIso(iso, real = diaLocal(new Date())) {
  const d = new Date(iso || NaN)
  return Number.isNaN(d.getTime()) ? null : comHora(diaLocal(d), horaLocal(d), real)
}
/** O último envio vem na hora local do servidor, sem fuso: vale como está escrito, sem converter. */
export function quandoDoServidor(texto, real) {
  const t = String(texto || '')
  return t.length >= 16 ? comHora(t.slice(0, 10), t.slice(11, 16), real) : null
}

/* ------------------------------------------------ a recepção */
/** Como está o servidor agora: { tom, titulo, nota }. */
export function recepcao({ recepcao: r, atualizando, real }) {
  const quando = quandoDoServidor(r && r.ultimoEnvio, real)
  const fila = r && r.naFila > 0 ? ` ${plural(r.naFila, 'envio', 'envios')} na fila de tradução.` : ''
  const nota = `${quando ? `Último envio do iPhone ${em(quando)}` : 'Nenhum envio do iPhone ainda'}.${fila}`
  if (r && r.foraDoAr) return { tom: 'ruim', titulo: 'Sem conexão com o servidor', nota }
  if (atualizando) return { tom: 'normal', titulo: 'Lendo o envio novo…', nota }
  return { tom: 'bom', titulo: 'Servidor no ar', nota }
}

/** De que dia são as fases: o iPhone sozinho só sabe a hora na cama. */
function fasesDe(noites) {
  const n = noites.filter(x => !x.soNaCama).length
  if (n === 0) return 'só com a hora na cama'
  if (n === noites.length) return noites.length === 1 ? 'com as fases do sono' : 'todas com as fases do sono'
  return `${numero(n)} com as fases do sono`
}
const ultimoDia = dias => dias.reduce((a, b) => (b > a ? b : a), '')

/** Por tipo: quanto há e de quando é o mais novo. [{ id, nome, nota }] */
export function oQueChegou(e) {
  const perto = d => em(diaPerto(d, e.real))
  const noites = Object.values(e.noites || {})
  const treinos = (e.dados && e.dados.treinos) || []
  const diasDeTreino = treinos.map(t => diaDe(t.inicio || '')).filter(Boolean)
  const doRelogio = eventos(e, { ate: '9999-12-31' })
  const quantos = doRelogio.reduce((s, x) => s + x.n, 0)
  return [
    {
      id: 'dias', nome: plural(e.dias.length, 'dia de medidas', 'dias de medidas'),
      nota: e.dias.length > 1 ? `desde ${dataCurta(e.dias[0], e.real)}, o mais recente ${perto(e.dias[e.dias.length - 1])}` : e.dias.map(perto).join(''),
    },
    noites.length
      ? { id: 'noites', nome: plural(noites.length, 'noite', 'noites'), nota: `${fasesDe(noites)}, a última ${perto(ultimoDia(noites.map(n => n.dia)))}` }
      : { id: 'noites', nome: 'Nenhuma noite ainda', nota: 'aparece depois de dormir com o relógio' },
    treinos.length
      ? { id: 'treinos', nome: plural(treinos.length, 'treino', 'treinos'), nota: diasDeTreino.length ? `o último ${perto(ultimoDia(diasDeTreino))}` : '' }
      : { id: 'treinos', nome: 'Nenhum treino ainda', nota: 'chegam pela automação Treinos' },
    quantos
      ? { id: 'eventos', nome: plural(quantos, 'evento do relógio', 'eventos do relógio'), nota: `o último ${perto(doRelogio[0].dia)}` }
      : { id: 'eventos', nome: 'Nenhum evento do relógio', nota: 'alerta de batimentos, ECG, som alto e atenção plena' },
  ]
}

/* ------------------------------------------------ o envio do arquivo */
const MB = 1024 * 1024
/** 734003200 → '700 MB' · 1503238553 → '1,4 GB' */
export function tamanho(bytes) {
  if (bytes >= 1000 * MB) return `${numero(bytes / (1024 * MB), 1)} GB`
  return `${numero(bytes / MB, bytes < 10 * MB ? 1 : 0)} MB`
}
export const porCento = ({ enviado, total }) => (total > 0 ? Math.min(100, Math.floor((enviado / total) * 100)) : 0)
