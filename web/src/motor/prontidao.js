// Prontidão do dia: "como você acordou", comparando a noite e o corpo de hoje com
// o SEU normal dos últimos 28 dias. É medida do app — transparente: cada ponto
// da nota vem de um componente que a tela pode mostrar. Não é diagnóstico.
import { afastamento, linhaDeBase } from './base.js'
import { somarDias } from './tempo.js'

const limitar = (x, a, b) => Math.max(a, Math.min(b, x))

export const NIVEIS = {
  pronto: { rotulo: 'Pronto', frase: 'Corpo recuperado: dia bom para puxar mais.' },
  normal: { rotulo: 'No seu normal', frase: 'Nada fora do comum: siga o plano.' },
  leve: { rotulo: 'Pegue leve', frase: 'Sinais de cansaço: priorize recuperar hoje.' },
  semDados: { rotulo: 'Sem dados', frase: 'Ainda não há noite e medidas suficientes para comparar.' },
}

/**
 * dias: { 'AAAA-MM-DD': {vfc, fcRepouso, respiracao, tempPulso, energiaAtiva, ...} }
 * noites: { 'AAAA-MM-DD': noite de motor/sono.js }
 * → { dia, nota, nivel, componentes:[{id, rotulo, valor, unidade, normal, afastamento, pontos, leitura}] }
 */
export function prontidaoDoDia(dias, noites, dia) {
  const lerDia = d => dias[d]
  const lerNoite = d => {
    const n = noites[d]
    if (!n || n.soNaCama) return undefined
    return { dormidoH: n.dormidoH, reparadorH: n.profundoH + n.remH, eficiencia: n.eficiencia }
  }
  const hoje = dias[dia] || {}
  const noite = lerNoite(dia) || {}
  const componentes = []

  function comp(id, rotulo, unidade, valor, base, pontosDe, leituraDe) {
    if (!base || !Number.isFinite(valor)) return
    const z = afastamento(valor, base)
    const pontos = Math.round(pontosDe(z, valor) * 10) / 10
    componentes.push({ id, rotulo, unidade, valor, normal: base.mediana, afastamento: z, pontos,
                       leitura: leituraDe(z, valor) })
  }
  const acimaAbaixo = (z, acima, abaixo, neutro = 'no seu normal') =>
    (z > 0.75 ? acima : z < -0.75 ? abaixo : neutro)

  comp('vfc', 'HRV', 'ms', hoje.vfc, linhaDeBase(lerDia, 'vfc', dia, { piso: 3 }),
    z => limitar(z, -2, 2) * 5,
    z => acimaAbaixo(z, 'acima do seu normal — boa recuperação', 'abaixo do seu normal — corpo cansado ou estressado'))
  comp('fcRepouso', 'FC em repouso', 'bpm', hoje.fcRepouso, linhaDeBase(lerDia, 'fcRepouso', dia, { piso: 1.5 }),
    z => -limitar(z, -2, 2) * 5,
    z => acimaAbaixo(z, 'mais alta que o normal — sinal de carga ou de algo começando', 'mais baixa que o normal — bom sinal'))
  comp('sono', 'Sono', 'h', noite.dormidoH, linhaDeBase(lerNoite, 'dormidoH', dia, { piso: 0.4 }),
    (z, v) => limitar(z, -2.5, 2.5) * 4 + (v < 6 ? -6 : v >= 7 ? 2 : 0),
    (z, v) => (v < 6 ? 'curto: menos de 6 horas' : acimaAbaixo(z, 'mais longo que o seu normal', 'mais curto que o seu normal')))
  comp('reparador', 'Sono profundo + REM', 'h', noite.reparadorH, linhaDeBase(lerNoite, 'reparadorH', dia, { piso: 0.2 }),
    z => limitar(z, -2.5, 2.5) * 3,
    z => acimaAbaixo(z, 'mais sono reparador que o normal', 'menos sono reparador que o normal'))
  comp('respiracao', 'Respiração dormindo', 'rpm', hoje.respiracao, linhaDeBase(lerDia, 'respiracao', dia, { piso: 0.4 }),
    z => -Math.max(0, Math.abs(z) - 1) * 4,
    z => (Math.abs(z) > 1.5 ? 'fora do seu normal — vale observar' : 'no seu normal'))
  comp('tempPulso', 'Temperatura do pulso', '°C', hoje.tempPulso, linhaDeBase(lerDia, 'tempPulso', dia, { piso: 0.15 }),
    z => -Math.max(0, Math.abs(z) - 1) * 4,
    z => (z > 1.5 ? 'mais alta que o normal — vale observar' : z < -1.5 ? 'mais baixa que o normal' : 'no seu normal'))
  const ontem = somarDias(dia, -1)
  comp('carga', 'Esforço de ontem', 'kcal', (dias[ontem] || {}).energiaAtiva,
    linhaDeBase(lerDia, 'energiaAtiva', ontem, { piso: 40 }),
    z => -Math.max(0, z - 1) * 3,
    z => (z > 1.5 ? 'ontem foi pesado — recuperação conta hoje' : z < -1 ? 'ontem foi leve' : 'ontem foi um dia comum'))

  const essenciais = componentes.filter(c => ['vfc', 'fcRepouso', 'sono'].includes(c.id)).length
  if (essenciais < 2) {
    return { dia, nota: null, nivel: 'semDados', componentes }
  }
  const nota = Math.round(limitar(68 + componentes.reduce((s, c) => s + c.pontos, 0), 0, 100))
  const nivel = nota >= 75 ? 'pronto' : nota >= 55 ? 'normal' : 'leve'
  return { dia, nota, nivel, componentes }
}

/** Os componentes que mais puxaram para cima e para baixo (para a frase da tela). */
export function destaques(prontidao, n = 2) {
  const cs = [...(prontidao.componentes || [])]
  return {
    aFavor: cs.filter(c => c.pontos > 0.5).sort((a, b) => b.pontos - a.pontos).slice(0, n),
    contra: cs.filter(c => c.pontos < -0.5).sort((a, b) => a.pontos - b.pontos).slice(0, n),
  }
}

/** Série de prontidão (para a curva de dias). */
export function serieProntidao(dias, noites, de, ate) {
  const saida = []
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    const p = prontidaoDoDia(dias, noites, d)
    saida.push({ dia: d, nota: p.nota, nivel: p.nivel })
  }
  return saida
}
