// AS CURVAS E O PERCURSO de um treino, do que o servidor manda para o que o gráfico desenha. Puro, sem tela.
const ok = Number.isFinite
/** Abaixo disso não é curva, são pontos perdidos. */
const MINIMO = 4
const tem = s => Array.isArray(s) && s.length >= MINIMO

/** Um total por balde vira taxa por minuto, pela duração de verdade do balde: o primeiro e o último são mais curtos que
 *  60 s, e sem isto o treino pareceria começar e terminar parado. Balde com menos de 20 s não diz nada. */
export function porMinuto(serie, segundos) {
  return serie.map(([s, total], i) => {
    const proximo = i + 1 < serie.length ? serie[i + 1][0] : Math.min(s + 60, segundos || s + 60)
    const dura = proximo - s
    return dura >= 20 ? [s, (total / Math.min(dura, 120)) * 60] : null
  }).filter(Boolean)
}
/** A média com o vizinho de cada lado. */
const suave = pts => pts.map(([s], i) => {
  const vs = pts.slice(Math.max(0, i - 1), i + 2).map(p => p[1])
  return [s, vs.reduce((a, b) => a + b, 0) / vs.length]
})
const pontos = (pts, fator = 1) => pts.filter(p => ok(p[0]) && ok(p[1])).map(([s, v]) => ({ s, v: v * fator }))

/** As curvas que ESTE treino tem → [{ id, nome, un, casas, pts: [{ s (segundos), v, lo?, hi? }], media }]. `t` é o treino do servidor. */
export function curvasDe(t) {
  const fim = t.duracaoS
  const taxa = serie => suave(porMinuto(serie, fim))
  const altitude = (t.rota || []).filter(p => ok(p[2]) && ok(p[4])).map(p => [p[4], p[2]])
  const curvas = [
    tem(t.serieFc) && { id: 'fc', nome: 'FC', un: 'bpm', casas: 0, pts: t.serieFc.filter(p => ok(p[2])).map(([s, lo, v, hi]) => ({ s, v, lo, hi })) },
    tem(t.serieKm) && { id: 'vel', nome: 'Velocidade', un: 'km/h', casas: 1, pts: pontos(taxa(t.serieKm), 60) },
    // na bicicleta são voltas do pedal; a pé, passos
    tem(t.serieCadencia) ? { id: 'cad', nome: 'Cadência', un: 'rpm', casas: 0, pts: pontos(t.serieCadencia) }
      : tem(t.seriePassos) && { id: 'cad', nome: 'Cadência', un: 'passos/min', casas: 0, pts: pontos(taxa(t.seriePassos)) },
    tem(t.serieKcal) && { id: 'kcal', nome: 'Energia', un: 'kcal/min', casas: 1, pts: pontos(taxa(t.serieKcal)) },
    tem(t.seriePotencia) && { id: 'pot', nome: 'Potência', un: 'W', casas: 0, pts: pontos(t.seriePotencia) },
    tem(altitude) && { id: 'alt', nome: 'Altitude', un: 'm', casas: 0, pts: pontos(altitude) },
  ]
  return curvas.filter(c => c && c.pts.length >= MINIMO).map(c => ({ ...c, media: c.pts.reduce((a, p) => a + p.v, 0) / c.pts.length }))
}

/** Onde a medida parou de chegar por mais que o costume dela, o traço abre um buraco (null). */
export function comBuracos(pts) {
  const vaos = pts.slice(1).map((p, i) => p.s - pts[i].s).sort((a, b) => a - b)
  const limite = Math.max(180, 3 * (vaos[Math.floor(vaos.length / 2)] || 0))
  return pts.flatMap((p, i) => (i && p.s - pts[i - 1].s > limite ? [null, p] : [p]))
}

/** O percurso em metros, com o norte para cima, a partir de [latitude, longitude, …]. null: treino sem percurso. */
export function rotaEmMetros(rota) {
  const pts = (Array.isArray(rota) ? rota : []).filter(p => ok(p[0]) && ok(p[1]))
  if (pts.length < 2) return null
  const latMedia = pts.reduce((a, p) => a + p[0], 0) / pts.length
  const porLon = Math.cos((latMedia * Math.PI) / 180) * 111320
  const xs = pts.map(p => p[1] * porLon)
  const ys = pts.map(p => p[0] * 110540)
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  return { pts: xs.map((x, i) => [x - x0, ys[i] - y0]), largura: Math.max(...xs) - x0, altura: Math.max(...ys) - y0 }
}
/** O tamanho redondo que melhor serve de escala: o primeiro que ocupa um sexto da largura do desenho. */
export const metrosDaEscala = (porMetro, largura) => [20, 50, 100, 200, 250, 500, 1000, 2000].find(m => m * porMetro >= largura / 6) || 5000
