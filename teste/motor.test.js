import { describe, expect, it } from 'vitest'
import { noitesDosTrechos } from '../src/motor/sono.js'
import { linhaDeBase, mediana, afastamento } from '../src/motor/base.js'
import { prontidaoDoDia, destaques } from '../src/motor/prontidao.js'
import { acumuladoAte, ateAgoraContraNormal, aneisDoDia, aneisDe, metasVigentes } from '../src/motor/atividade.js'
import { diaDe, horasEntre, paraData, somarDias } from '../src/motor/tempo.js'
import { duracaoH, diaLongo, numero } from '../src/motor/formatar.js'

const W = 'Apple Watch de Ana'
const t = (inicio, fim, estagio, fonte = W) => ({ inicio, fim, estagio, fonte })

describe('tempo', () => {
  it('lê o formato do app com fuso', () => {
    expect(paraData('2026-11-14 03:58:32 -0300').toISOString()).toBe('2026-11-14T06:58:32.000Z')
    expect(diaDe('2026-11-14 23:59:00 -0300')).toBe('2026-11-14')
    expect(horasEntre('2026-11-13 23:00:00 -0300', '2026-11-14 07:30:00 -0300')).toBe(8.5)
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28')
    expect(paraData('lixo')).toBe(null)
  })
})

describe('sono', () => {
  const noite = [
    t('2026-11-13 23:40:00 -0300', '2026-11-14 00:10:00 -0300', 'Core'),
    t('2026-11-14 00:10:00 -0300', '2026-11-14 01:10:00 -0300', 'Deep'),
    t('2026-11-14 01:10:00 -0300', '2026-11-14 01:15:00 -0300', 'Awake'),
    t('2026-11-14 01:15:00 -0300', '2026-11-14 06:15:00 -0300', 'Core'),
    t('2026-11-14 06:15:00 -0300', '2026-11-14 07:15:00 -0300', 'REM'),
  ]

  it('monta a noite pelo dia em que acordou', () => {
    const [n] = noitesDosTrechos(noite)
    expect(n.dia).toBe('2026-11-14')
    expect(n.profundoH).toBe(1)
    expect(n.remH).toBe(1)
    expect(n.coreH).toBe(5.5)
    expect(n.dormidoH).toBe(7.5)
    expect(n.despertares).toBe(1)
    expect(n.inicio).toBe('2026-11-13 23:40:00 -0300')
  })

  it('duas fontes na mesma noite não dobram o sono', () => {
    const outra = noite.map(x => ({ ...x, fonte: 'App de terceiros' })).slice(0, 2)
    const [n] = noitesDosTrechos([...noite, ...outra])
    expect(n.dormidoH).toBe(7.5)
    expect(n.fonte).toBe(W)
  })

  it('cochilo vira cochilo, não noite', () => {
    const cochilo = [t('2026-11-14 15:00:00 -0300', '2026-11-14 15:40:00 -0300', 'Core')]
    const [n] = noitesDosTrechos([...noite, ...cochilo])
    expect(n.dormidoH).toBe(7.5)
    expect(n.cochilos).toHaveLength(1)
  })

  it('dia só com In Bed (antes do relógio) vira noite sem estágio', () => {
    const [n] = noitesDosTrechos([t('2024-01-01 23:00:00 -0300', '2024-01-02 07:00:00 -0300', 'In Bed', 'iPhone')])
    expect(n.soNaCama).toBe(true)
    expect(n.naCamaH).toBe(8)
  })
})

describe('linha de base', () => {
  const dias = {}
  for (let i = 1; i <= 28; i++) dias[somarDias('2026-11-14', -i)] = { vfc: 40 + (i % 5) }
  const ler = d => dias[d]

  it('mediana e desvio dos dias anteriores, sem o próprio dia', () => {
    dias['2026-11-14'] = { vfc: 999 }
    const b = linhaDeBase(ler, 'vfc', '2026-11-14')
    expect(b.n).toBe(28)
    expect(b.mediana).toBe(42)
    expect(afastamento(46, b)).toBeGreaterThan(1)
    expect(mediana([3, 1, 2])).toBe(2)
  })

  it('poucos dias → sem linha de base', () => {
    expect(linhaDeBase(ler, 'fcRepouso', '2026-11-14')).toBe(null)
  })
})

describe('prontidão', () => {
  function cenario(hoje) {
    const dias = {}
    const noites = {}
    for (let i = 1; i <= 28; i++) {
      const d = somarDias('2026-11-14', -i)
      dias[d] = { vfc: 50 + (i % 3), fcRepouso: 60 + (i % 2), respiracao: 15, tempPulso: 35.5, energiaAtiva: 400 }
      noites[d] = { dia: d, dormidoH: 7 + (i % 3) * 0.2, profundoH: 1, remH: 1.5, eficiencia: 0.9, soNaCama: false }
    }
    dias['2026-11-14'] = hoje.dia
    noites['2026-11-14'] = hoje.noite
    return { dias, noites }
  }

  it('noite boa e corpo recuperado → pronto', () => {
    const { dias, noites } = cenario({
      dia: { vfc: 62, fcRepouso: 57, respiracao: 15, tempPulso: 35.5 },
      noite: { dormidoH: 8, profundoH: 1.4, remH: 2, eficiencia: 0.93, soNaCama: false },
    })
    const p = prontidaoDoDia(dias, noites, '2026-11-14')
    expect(p.nivel).toBe('pronto')
    expect(destaques(p).aFavor.map(c => c.id)).toContain('vfc')
  })

  it('noite curta e VFC baixa → pegue leve', () => {
    const { dias, noites } = cenario({
      dia: { vfc: 35, fcRepouso: 67, respiracao: 17, tempPulso: 36.1 },
      noite: { dormidoH: 4.5, profundoH: 0.4, remH: 0.6, eficiencia: 0.8, soNaCama: false },
    })
    const p = prontidaoDoDia(dias, noites, '2026-11-14')
    expect(p.nivel).toBe('leve')
    expect(destaques(p).contra.length).toBeGreaterThan(0)
  })

  it('sem histórico → sem dados (nunca inventa nota)', () => {
    const p = prontidaoDoDia({ '2026-11-14': { vfc: 50 } }, {}, '2026-11-14')
    expect(p.nivel).toBe('semDados')
    expect(p.nota).toBe(null)
  })
})

describe('atividade', () => {
  it('acumula até a hora e compara com o normal do horário', () => {
    const baldes = d => Array.from({ length: 24 }, (_, h) => ({ passos: h < 12 ? d : 0 }))
    const horas = { '2026-11-14': baldes(200) }
    for (let i = 1; i <= 7; i++) horas[somarDias('2026-11-14', -i)] = baldes(100)
    expect(acumuladoAte(horas['2026-11-14'], 'passos', 9)).toBe(2000)
    const r = ateAgoraContraNormal(horas, '2026-11-14', 'passos', 9)
    expect(r.razao).toBe(2)
  })

  it('anéis em fração da meta', () => {
    const a = aneisDoDia({ aneis: { mover: 220, moverMeta: 440, exercicio: 30, exercicioMeta: 30, emPe: 6, emPeMeta: 12 } })
    expect([a.mover.fracao, a.exercicio.fracao, a.emPe.fracao]).toEqual([0.5, 1, 0.5])
    expect(a.herdada).toBeNull()
  })

  it('dia sem meta usa a última conhecida (o Health Auto Export não manda a meta — 30/11/2026)', () => {
    const dias = {
      '2026-11-10': { aneis: { mover: 300, moverMeta: 400, exercicio: 10, exercicioMeta: 30, emPe: 9, emPeMeta: 12 } },
      '2026-11-14': { aneis: { mover: 348, moverMeta: 440, exercicio: 8, exercicioMeta: 30, emPe: 14, emPeMeta: 12 } },
      '2026-11-29': { energiaAtiva: 220, exercicioMin: 15, emPeHoras: 6 },
    }
    const dados = { dias }
    const a = aneisDe(dados, '2026-11-29')
    expect([a.mover.meta, a.exercicio.meta, a.emPe.meta]).toEqual([440, 30, 12])
    expect([a.mover.fracao, a.exercicio.fracao, a.emPe.fracao]).toEqual([0.5, 0.5, 0.5])
    expect(a.herdada).toBe('2026-11-14')
    expect(aneisDe(dados, '2026-11-12').mover.meta).toBe(400)        // vale a de ANTES do dia, não a de depois
    expect(aneisDe(dados, '2026-11-14').herdada).toBeNull()           // o dia com meta própria usa a dele
    expect(aneisDe(dados, '2026-11-01').mover.fracao).toBeNull()      // antes da primeira meta: nada inventado
    expect(metasVigentes(dias, '2026-11-30').desde).toBe('2026-11-14')
  })

  it('a meta que o dono digitou vale da data dela em diante; a do relógio do dia ainda manda no dia', () => {
    const dias = {
      '2026-11-14': { aneis: { mover: 348, moverMeta: 440, exercicio: 8, exercicioMeta: 30, emPe: 14, emPeMeta: 12 } },
      '2026-11-29': { energiaAtiva: 250 },
      '2026-11-30': { energiaAtiva: 496 },
      '2026-12-05': { aneis: { mover: 600, moverMeta: 600, exercicio: 30, exercicioMeta: 45, emPe: 12, emPeMeta: 12 } },
      '2026-12-06': { energiaAtiva: 300 },
    }
    const suas = [{ desde: '2026-11-30', moverMeta: 500, exercicioMeta: 30, emPeMeta: 10 }]
    const dados = { dias }
    expect(aneisDe(dados, '2026-11-29', suas).mover.meta).toBe(440)         // antes da sua: a do relógio
    const hoje = aneisDe(dados, '2026-11-30', suas)
    expect([hoje.mover.meta, hoje.emPe.meta, hoje.origem, hoje.herdada]).toEqual([500, 10, 'voce', '2026-11-30'])
    expect(aneisDe(dados, '2026-12-05', suas).mover.meta).toBe(600)         // o dia com meta do relógio usa a dele
    expect(aneisDe(dados, '2026-12-06', suas).origem).toBe('relogio')       // export mais novo que a sua: vence
    expect(aneisDe({ dias: {} }, '2026-11-30', suas).mover.meta).toBe(500)  // sem meta nenhuma do relógio
  })
})

describe('formatar', () => {
  it('pt-BR', () => {
    expect(duracaoH(7.4333)).toBe('7h26')
    expect(duracaoH(0.5)).toBe('30 min')
    expect(diaLongo('2026-11-14')).toBe('sábado, 14 nov')
    expect(numero(1234.5, 1)).toBe('1.234,5')
  })
})

import { alertaDoDia, calibrar, avaliar, episodios, modeloPadrao, resumoParaIA, NIVEIS_ALERTA } from '../src/motor/alerta.js'

describe('alerta do corpo', () => {
  // 40 dias calmos com ruído pequeno; o dia 41 (e o 40) com o corpo combatendo algo
  const base = {}
  const dias = []
  for (let i = 0; i < 42; i++) {
    const d = somarDias('2026-01-01', i)
    dias.push(d)
    const ruido = ((i * 37) % 7 - 3) / 3 // determinístico, −1…1
    base[d] = { fcRepouso: 60 + ruido, vfc: 50 - 2 * ruido, tempPulso: 35.4 + 0.05 * ruido, respiracao: 15 + 0.2 * ruido, spo2: 97 }
  }
  const doente = { ...base }
  for (const d of dias.slice(-2)) doente[d] = { fcRepouso: 67, vfc: 36, tempPulso: 36.1, respiracao: 17.5, spo2: 95 }
  const ler = x => doente[x]
  const hoje = dias[dias.length - 1]

  it('dia comum fica calmo; dia com os sinais juntos acende alto', () => {
    expect(alertaDoDia(ler, dias[30]).nivel).toBe('calmo')
    const a = alertaDoDia(ler, hoje)
    expect(a.nivel).toBe('alto')
    expect(a.puxando.map(s => s.campo)).toEqual(expect.arrayContaining(['fcRepouso', 'tempPulso']))
  })

  it('sem dado suficiente não inventa nível', () => {
    expect(alertaDoDia(() => undefined, hoje).nivel).toBe('semDados')
  })

  it('calibrar com "mal" aprende o sinal que apareceu e nunca deixa peso negativo', () => {
    // só a temperatura sobe nos dias marcados como "mal"
    const s = { ...base }
    const marcas = {}
    for (const i of [12, 20, 28, 36]) {
      const d = dias[i]
      s[d] = { ...s[d], tempPulso: 36.0 }
      marcas[d] = 'mal'
    }
    marcas[dias[16]] = 'bem'
    const lerS = x => s[x]
    const m = calibrar(lerS, dias, marcas)
    expect(m.calibrado.mal).toBe(4)
    expect(m.w.tempPulso).toBeGreaterThan(modeloPadrao().w.tempPulso)
    Object.values(m.w).forEach(w => expect(w).toBeGreaterThanOrEqual(0))
    expect(alertaDoDia(lerS, dias[36], m).p).toBeGreaterThan(alertaDoDia(lerS, dias[36]).p)
    const av = avaliar(lerS, marcas, m)
    expect(av.mal).toHaveLength(4)
    expect(av.bem[0].quieto).toBe(true)
  })

  it('sem marcas, calibrar devolve o padrão', () => {
    expect(calibrar(ler, dias, {})).toEqual({ ...modeloPadrao(), calibrado: null })
  })

  it('episódios agrupam os dias acesos seguidos', () => {
    const e = episodios(ler, dias)
    expect(e[0].ate).toBe(hoje)
    expect(e[0].pico.p).toBeGreaterThanOrEqual(NIVEIS_ALERTA[0].ate)
  })

  it('o resumo para a IA tem só números arredondados do dia e da semana', () => {
    const r = resumoParaIA(ler, hoje)
    expect(r.semanaAnterior).toHaveLength(7)
    expect(r.sinais).toHaveLength(5)
    expect(Number.isInteger(r.chance)).toBe(true)
    expect(JSON.stringify(r)).not.toMatch(/Apple Watch|fonte|inicio/)
  })
})
