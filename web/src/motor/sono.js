// Noites a partir dos TRECHOS de sono (cada trecho = um estágio com início e fim).
// O relógio grava estágios (Core, Deep, REM, Awake); o iPhone grava "In Bed"
// pelo horário de dormir. As noites saem daqui — lógica pura, testada em Node.
import { diaDe, horasEntre, paraData } from './tempo.js'

const ESTAGIOS = { Core: 'core', Deep: 'profundo', REM: 'rem', Awake: 'acordado', Asleep: 'semEstagio' }
const DORMINDO = ['core', 'profundo', 'rem', 'semEstagio']

function agrupar(trechos, lacunaH) {
  const grupos = []
  let atual = null
  for (const t of trechos) {
    const ini = paraData(t.inicio)
    const fim = paraData(t.fim)
    if (!ini || !fim || fim <= ini) continue
    if (atual && (ini - atual.fimMs) / 3600000 <= lacunaH) {
      atual.trechos.push(t)
      atual.fimMs = Math.max(atual.fimMs, +fim)
    } else {
      atual = { trechos: [t], fimMs: +fim }
      grupos.push(atual)
    }
  }
  return grupos
}

function resumir(trechos, soNaCama) {
  // duas fontes gravando a mesma noite (Watch + app de terceiros): fica a que
  // registrou mais estágios — somar as duas dobraria o sono
  const porFonte = {}
  for (const t of trechos) {
    const h = horasEntre(t.inicio, t.fim) || 0
    porFonte[t.fonte || ''] = (porFonte[t.fonte || ''] || 0) + h
  }
  const fonte = Object.keys(porFonte).sort((a, b) => porFonte[b] - porFonte[a])[0]
  const usados = trechos.filter(t => (t.fonte || '') === fonte)
    .sort((a, b) => paraData(a.inicio) - paraData(b.inicio))

  const n = { core: 0, profundo: 0, rem: 0, acordado: 0, semEstagio: 0, naCama: 0 }
  let despertares = 0
  for (const t of usados) {
    const h = horasEntre(t.inicio, t.fim) || 0
    if (soNaCama) n.naCama += h
    else {
      const campo = ESTAGIOS[t.estagio]
      if (!campo) continue
      n[campo] += h
      if (campo === 'acordado' && h >= 1 / 60) despertares += 1
    }
  }
  const inicio = usados[0].inicio
  const fim = usados.reduce((m, t) => (paraData(t.fim) > paraData(m) ? t.fim : m), usados[0].fim)
  const janelaH = horasEntre(inicio, fim) || 0
  const dormidoH = soNaCama ? 0 : DORMINDO.reduce((s, c) => s + n[c], 0)
  const r = x => Math.round(x * 100) / 100
  return {
    dia: diaDe(fim),               // a noite pertence ao dia em que você acordou
    inicio, fim, fonte,
    dormidoH: r(dormidoH), coreH: r(n.core), profundoH: r(n.profundo), remH: r(n.rem),
    acordadoH: r(n.acordado), semEstagioH: r(n.semEstagio), naCamaH: r(soNaCama ? n.naCama : janelaH),
    janelaH: r(janelaH),
    despertares,
    eficiencia: !soNaCama && janelaH > 0 ? r(dormidoH / janelaH) : null,
    soNaCama,
  }
}

/**
 * trechos: [{inicio, fim, estagio, fonte}] (qualquer ordem)
 * → noites: [{dia, inicio, fim, dormidoH, coreH, profundoH, remH, acordadoH,
 *             despertares, eficiencia, cochilos: [...], soNaCama}] em ordem de dia.
 * Um grupo de trechos separados por menos de `lacunaH` é UM sono; o principal do
 * dia é o maior; os outros (≥ 15 min) viram cochilos. Dias só com "In Bed"
 * (antes do relógio) viram noites sem estágio (soNaCama).
 */
export function noitesDosTrechos(trechos, { lacunaH = 2, minimoH = 0.25 } = {}) {
  const ordenados = [...(trechos || [])].sort((a, b) => paraData(a.inicio) - paraData(b.inicio))
  const comEstagio = ordenados.filter(t => ESTAGIOS[t.estagio])
  const naCama = ordenados.filter(t => t.estagio === 'In Bed')

  const sonos = agrupar(comEstagio, lacunaH).map(g => resumir(g.trechos, false))
  const diasComEstagio = new Set(sonos.map(s => s.dia))
  for (const g of agrupar(naCama, lacunaH)) {
    const s = resumir(g.trechos, true)
    if (!diasComEstagio.has(s.dia)) sonos.push(s)
  }

  const porDia = new Map()
  for (const s of sonos) {
    const tamanho = s.soNaCama ? s.naCamaH : s.dormidoH
    if (tamanho < minimoH) continue
    const lista = porDia.get(s.dia) || []
    lista.push(s)
    porDia.set(s.dia, lista)
  }
  return [...porDia.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, lista]) => {
    lista.sort((a, b) => (b.soNaCama ? b.naCamaH : b.dormidoH) - (a.soNaCama ? a.naCamaH : a.dormidoH))
    const [principal, ...cochilos] = lista
    return { ...principal, cochilos }
  })
}

/** Índice dia → noite (para consultas rápidas). */
export function noitesPorDia(noites) {
  return Object.fromEntries((noites || []).map(n => [n.dia, n]))
}
