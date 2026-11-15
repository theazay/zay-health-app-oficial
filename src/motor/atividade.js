// Atividade do dia: anéis e "como está o dia até agora" contra o mesmo horário
// dos dias anteriores. Lógica pura.
import { mediana } from './base.js'
import { somarDias } from './tempo.js'

/** Anéis do dia em fração da meta (pode passar de 1). Sem meta → null. */
export function aneisDoDia(diaObj) {
  const a = (diaObj && diaObj.aneis) || {}
  const fr = (v, meta) => (Number.isFinite(v) && meta > 0 ? v / meta : null)
  return {
    mover: { valor: a.mover ?? diaObj?.energiaAtiva ?? null, meta: a.moverMeta ?? null,
             fracao: fr(a.mover ?? diaObj?.energiaAtiva, a.moverMeta) },
    exercicio: { valor: a.exercicio ?? diaObj?.exercicioMin ?? null, meta: a.exercicioMeta ?? null,
                 fracao: fr(a.exercicio ?? diaObj?.exercicioMin, a.exercicioMeta) },
    emPe: { valor: a.emPe ?? diaObj?.emPeHoras ?? null, meta: a.emPeMeta ?? null,
            fracao: fr(a.emPe ?? diaObj?.emPeHoras, a.emPeMeta) },
  }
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
