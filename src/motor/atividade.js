// Atividade do dia: anéis e "como está o dia até agora" contra o mesmo horário
// dos dias anteriores. Lógica pura.
import { mediana } from './base.js'
import { somarDias } from './tempo.js'

const CAMPOS_META = ['moverMeta', 'exercicioMeta', 'emPeMeta']
const _diasComMeta = new WeakMap()

/**
 * As metas dos anéis valendo em `dia`: as do dia mais recente ATÉ ele que tem meta.
 * O Health Auto Export não manda as metas (só o quanto se moveu); elas vêm do export do app
 * Saúde, que é importado de vez em quando — sem isto, todo dia depois do último export ficava
 * "sem meta registrada" e os anéis apagados (30/11/2026). A meta do relógio muda raramente.
 * `suas` (1.3.5): as metas que o dono digitou ({desde, moverMeta, exercicioMeta, emPeMeta}, do
 * diário) — entre a do relógio e a dele, vale a de data mais recente até `dia` (empate: a dele).
 * → { moverMeta, exercicioMeta, emPeMeta, desde, origem: 'relogio' | 'voce' } ou null.
 */
export function metasVigentes(dias, dia, suas = null) {
  if (!dia) return null
  let sua = null
  for (const m of suas || []) if (m && m.desde <= dia && (!sua || m.desde > sua.desde)) sua = m
  const rel = _metaDoRelogio(dias, dia)
  if (sua && (!rel || sua.desde >= rel.desde)) {
    return { moverMeta: sua.moverMeta ?? null, exercicioMeta: sua.exercicioMeta ?? null, emPeMeta: sua.emPeMeta ?? null,
             desde: sua.desde, origem: 'voce' }
  }
  return rel
}

function _metaDoRelogio(dias, dia) {
  if (!dias) return null
  let lista = _diasComMeta.get(dias)
  if (!lista) {
    lista = Object.keys(dias).filter(k => {
      const a = dias[k] && dias[k].aneis
      return a && CAMPOS_META.some(c => a[c] > 0)
    }).sort()
    _diasComMeta.set(dias, lista)
  }
  let lo = 0
  let hi = lista.length - 1
  let achou = -1
  while (lo <= hi) {                       // o último dia com meta <= dia
    const m = (lo + hi) >> 1
    if (lista[m] <= dia) { achou = m; lo = m + 1 } else hi = m - 1
  }
  if (achou < 0) return null
  const a = dias[lista[achou]].aneis
  return { moverMeta: a.moverMeta ?? null, exercicioMeta: a.exercicioMeta ?? null, emPeMeta: a.emPeMeta ?? null,
           desde: lista[achou], origem: 'relogio' }
}

/**
 * Anéis do dia em fração da meta (pode passar de 1). Sem meta → null. `metas` (de
 * `metasVigentes`) cobre o dia que não trouxe a dele; `herdada` diz de que dia ela veio.
 */
export function aneisDoDia(diaObj, metas = null) {
  const a = (diaObj && diaObj.aneis) || {}
  const fr = (v, meta) => (Number.isFinite(v) && meta > 0 ? v / meta : null)
  let herdada = null
  let origem = null
  const meta = campo => {
    if (a[campo] > 0) return a[campo]
    if (metas && metas[campo] > 0) { herdada = metas.desde; origem = metas.origem || 'relogio'; return metas[campo] }
    return null
  }
  const mover = { valor: a.mover ?? diaObj?.energiaAtiva ?? null, meta: meta('moverMeta') }
  const exercicio = { valor: a.exercicio ?? diaObj?.exercicioMin ?? null, meta: meta('exercicioMeta') }
  const emPe = { valor: a.emPe ?? diaObj?.emPeHoras ?? null, meta: meta('emPeMeta') }
  for (const x of [mover, exercicio, emPe]) x.fracao = fr(x.valor, x.meta)
  return { mover, exercicio, emPe, herdada, origem }
}

/** Os anéis de `dia` já com a meta vigente (a do próprio dia, a sua ou a última do relógio). */
export function aneisDe(dados, dia, suas = null) {
  const dias = dados && dados.dias
  return aneisDoDia(dias && dias[dia], metasVigentes(dias, dia, suas))
}

/** Soma de `campo` ('passos' | 'energia') nos baldes de 0h até `hora` (inclusive). */
export function acumuladoAte(baldes, campo, hora) {
  if (!Array.isArray(baldes)) return null
  let s = 0
  let algum = false
  for (let h = 0; h <= hora && h < baldes.length; h++) {
    const v = baldes[h] && baldes[h][campo]
    if (Number.isFinite(v)) { s += v; algum = true }
  }
  return algum ? s : null
}

/**
 * "Até agora" contra o normal do mesmo horário: { valor, normal, razao } usando a
 * mediana dos últimos `janela` dias que têm baldes.
 */
export function ateAgoraContraNormal(horas, dia, campo, hora, janela = 14) {
  const valor = acumuladoAte(horas[dia], campo, hora)
  const anteriores = []
  for (let i = 1; i <= janela; i++) {
    const v = acumuladoAte(horas[somarDias(dia, -i)], campo, hora)
    if (v !== null) anteriores.push(v)
  }
  const normal = mediana(anteriores)
  return { valor, normal, razao: valor !== null && normal ? valor / normal : null }
}

/** Curva de FC do dia: [{hora, min, med, max}] só das horas com medida. */
export function curvaFc(baldes) {
  return (baldes || []).map((b, hora) => (b && b.fc ? { hora, min: b.fc[0], med: b.fc[1], max: b.fc[2] } : null))
    .filter(Boolean)
}
