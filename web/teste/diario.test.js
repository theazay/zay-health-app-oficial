import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  metaAgua, ritmoAgua, janelaDoDia, lembretes, padroes, resumoDiarioParaIA, tipoPelaHora, totaisDe,
  itemDe, relogioDe, MINIMO_PADRAO, juntarPesos, pesoAte,
} from '../src/motor/diario.js'
import { ALIMENTOS, buscarAlimentos } from '../src/motor/alimentos.js'
import { somarDias } from '../src/motor/tempo.js'

const METAS = { aguaModo: 'peso', aguaMlKg: 35, aguaFixaMl: 3000, pesoKg: null, extraTreinoMl: 500, kcalMeta: null }

function base(nDias = 40, fim = '2026-11-15') {
  const dias = []
  const d = {}
  for (let i = nDias - 1; i >= 0; i--) {
    const dia = somarDias(fim, -i)
    dias.push(dia)
    d[dia] = { vfc: 45, fcRepouso: 60, exercicioMin: 0 }
  }
  d[dias[0]].pesoKg = 98
  return { dados: { dias: d }, dias }
}
function noitesDe(dias, deitar = '23:30') {
  const n = {}
  for (const dia of dias) {
    n[dia] = { dia, inicio: `${somarDias(dia, -1)} ${deitar}:00 -0300`, fim: `${dia} 07:30:00 -0300`, dormidoH: 7.5 }
  }
  return n
}

describe('meta de água', () => {
  it('peso × 35 ml + treino', () => {
    const { dados, dias } = base()
    expect(metaAgua(METAS, dados, '2026-11-15', dias)).toMatchObject({ baseMl: 3450, extraMl: 0, metaMl: 3450, pesoKg: 98, pesoDe: 'saude' })
    dados.dias['2026-11-15'].exercicioMin = 60
    expect(metaAgua(METAS, dados, '2026-11-15', dias).metaMl).toBe(4450)
  })
  it('peso do ajuste ganha do app Saúde; meta fixa ignora tudo', () => {
    const { dados, dias } = base()
    expect(metaAgua({ ...METAS, pesoKg: 80 }, dados, '2026-11-15', dias).baseMl).toBe(2800)
    expect(metaAgua({ ...METAS, aguaModo: 'fixa', aguaFixaMl: 3200 }, dados, '2026-11-15', dias).metaMl).toBe(3200)
  })
  it('a mesma conta que o servidor faz para o Zay Hub', () => {
    const casos = JSON.parse(readFileSync(new URL('../../servidor/teste/amostras/meta-agua.json', import.meta.url), 'utf8'))
    expect(casos.length).toBeGreaterThan(5)
    for (const c of casos) {
      const dados = juntarPesos({ dias: c.dias }, c.pesos)
      const m = metaAgua(c.metas, dados, '2026-12-15', Object.keys(dados.dias).sort())
      expect([m.metaMl, m.baseMl, m.extraMl], c.caso).toEqual([c.meta, c.base, c.extra])
    }
  })
  it('sem peso nenhum parte de 2,5 L', () => {
    expect(metaAgua(METAS, { dias: { '2026-11-15': {} } }, '2026-11-15', ['2026-11-15']).baseMl).toBe(2500)
  })
})

describe('ritmo e janela', () => {
  it('termina a meta 2 h antes de deitar', () => {
    const { dias } = base()
    const jan = janelaDoDia(noitesDe(dias, '01:30'), '2026-11-15')
    expect(jan.deitar).toBe(25 * 60 + 30)        // 01:30 do dia seguinte
    expect(jan.acordou).toBe(7 * 60 + 30)
    const r = ritmoAgua(3400, 0, jan.acordou, jan)
    expect(r.esperadoMl).toBe(0)
    const fim = ritmoAgua(3400, 0, jan.deitar - 120, jan)
    expect(fim.esperadoMl).toBe(3400)
    expect(relogioDe(fim.ateMin)).toBe('23:30')
  })
  it('sem sono usa 07:00 → 23:00', () => {
    expect(janelaDoDia({}, '2026-11-15')).toMatchObject({ acordou: 420, deitar: 1380, deitarMedido: false })
  })
  it('tipo pela hora', () => {
    expect(['07:30', '12:30', '16:00', '20:00', '23:30', '01:00'].map(h => tipoPelaHora(Number(h.slice(0, 2)) * 60 + Number(h.slice(3)))))
      .toEqual(['cafe', 'almoco', 'lanche', 'jantar', 'ceia', 'ceia'])
  })
})

describe('lembretes', () => {
  it('água atrasada, jantar tarde e alerta do corpo', () => {
    const { dados, dias } = base()
    const noites = noitesDe(dias, '23:30')
    const diario = {
      metas: METAS, agua: [{ id: 'a', dia: '2026-11-15', hora: '09:00', ml: 250 }],
      refeicoes: [{ id: 'r', dia: '2026-11-15', hora: '22:40', tipo: 'jantar', porcao: 'pesado', itens: [] }],
    }
    const l = lembretes({ diario, dados, noites, dia: '2026-11-15', dias, agoraMin: 15 * 60, alertaNivel: 'atencao' })
    const ids = l.map(x => x.id)
    expect(ids).toEqual(expect.arrayContaining(['agua-ritmo', 'sem-almoco', 'jantar-tarde', 'noite-pesada', 'alerta']))
    expect(l.find(x => x.id === 'agua-ritmo').texto).toMatch(/^15:00 e 250 ml de 3,5 L/)
  })
  it('a hora 1 é "até a 01:09"; as outras, "até as"', () => {
    const { dados, dias } = base()
    const texto = (id, agoraMin, ml, deitar) => lembretes({ diario: { metas: METAS, agua: [{ dia: '2026-11-15', hora: '09:00', ml }], refeicoes: [] }, dados, noites: noitesDe(dias, deitar), dia: '2026-11-15', dias, agoraMin }).find(x => x.id === id).texto
    expect(texto('agua-ritmo', 23 * 60 + 20, 2000, '03:09')).toContain(' até a 01:09 (')
    expect(texto('agua-em-dia', 23 * 60 + 20, 3400, '03:09')).toContain(' ml até a 01:09, 2 h antes')
    expect(texto('agua-ritmo', 15 * 60, 250, '23:30')).toContain(' até as 17:00 (')
    expect(texto('jantar-cedo', 20 * 60 + 30, 3500, '23:30')).toContain('coma até as 21:30.')
  })
  it('dia passado só faz o balanço', () => {
    const { dados, dias } = base()
    const diario = { metas: METAS, agua: [{ dia: '2026-11-14', hora: '10:00', ml: 3500 }], refeicoes: [] }
    const l = lembretes({ diario, dados, noites: {}, dia: '2026-11-14', dias, agoraMin: null })
    expect(l.map(x => x.id)).toEqual(['agua-ok'])
  })
})

describe('padrões', () => {
  it('só falam com dias suficientes nos dois lados', () => {
    const { dados, dias } = base(40)
    const noites = noitesDe(dias, '23:30')
    const refeicoes = []
    dias.slice(0, 2 * MINIMO_PADRAO).forEach((d, i) => {
      const tarde = i % 2 === 0
      refeicoes.push({ id: `r${i}`, dia: d, hora: tarde ? '22:45' : '19:00', tipo: 'jantar', porcao: 'normal', itens: [] })
      dados.dias[somarDias(d, 1)].vfc = tarde ? 36 : 48                 // a manhã seguinte
    })
    const p = padroes({ diario: { metas: METAS, refeicoes, agua: [] }, dados, noites, dias })
    expect(p.diasComDiario).toBe(10)
    const j = p.padroes.find(x => x.chave === 'jantar-tarde' && x.medida === 'HRV')
    expect(j).toMatchObject({ comPadrao: 36, semPadrao: 48, diasCom: 5, diasSem: 5, pior: true })
    const poucos = padroes({ diario: { metas: METAS, refeicoes: refeicoes.slice(0, 4), agua: [] }, dados, noites, dias })
    expect(poucos.padroes).toEqual([])
    expect(poucos.faltam).toBe(6)
  })
})

describe('resumo para a IA', () => {
  it('nunca leva o texto do que a pessoa comeu', () => {
    const { dados, dias } = base()
    const diario = { metas: METAS, agua: [], alimentos: [],
      refeicoes: [{ id: 'r', dia: '2026-11-15', hora: '12:30', tipo: 'almoco', descricao: 'SEGREDO', porcao: 'normal', qualidade: 4,
        itens: [itemDe(ALIMENTOS[0], 150)] }] }
    const r = resumoDiarioParaIA({ diario, dados, noites: {}, dia: '2026-11-15', dias, agoraMin: 14 * 60, alertaNivel: 'calmo' })
    expect(JSON.stringify(r)).not.toContain('SEGREDO')
    expect(JSON.stringify(r)).not.toContain('Arroz')
    expect(r.refeicoes[0]).toEqual({ tipo: 'almoco', hora: '12:30', porcao: 'normal', qualidade: 4, kcal: 192 })
    expect(r.totais.kcal).toBe(192)
  })
})

describe('alimentos', () => {
  it('busca sem acento e por palavras; os do dono primeiro', () => {
    expect(buscarAlimentos('feijao')[0].nome).toMatch(/^Feijão/)
    expect(buscarAlimentos('pao frances')[0].id).toBe('pao-frances')
    const meus = [{ id: 'abc', nome: 'Pão de fermentação natural', kcal: 260, prot: 9, carb: 50, gord: 2, porcoes: [] }]
    expect(buscarAlimentos('pao', meus)[0].meu).toBe(true)
    expect(buscarAlimentos('')).toEqual([])
  })
  it('ids únicos e números coerentes', () => {
    expect(new Set(ALIMENTOS.map(a => a.id)).size).toBe(ALIMENTOS.length)
    for (const a of ALIMENTOS) {
      expect(a.prot + a.carb + a.gord).toBeLessThanOrEqual(101)
      // energia ≈ 4·prot + 4·carb + 9·gord (álcool fica de fora: cerveja e vinho)
      if (!['cerveja', 'vinho-tinto'].includes(a.id) && a.kcal > 20) {
        const est = 4 * a.prot + 4 * a.carb + 9 * a.gord
        expect(Math.abs(est - a.kcal) / a.kcal, a.nome).toBeLessThan(0.3)
      }
    }
  })
  it('itens somam', () => {
    const t = totaisDe([{ itens: [itemDe(ALIMENTOS[0], 100), itemDe(ALIMENTOS[0], 50)] }])
    expect(t.kcal).toBe(192)
  })
})

describe('peso registrado à mão', () => {
  const { dados, dias } = base()                         // 98 kg do app Saúde no primeiro dia
  const [primeiro, ontem] = [dias[0], '2026-11-14']
  it('vale por cima do app Saúde no dia, e o mais recente é o que conta', () => {
    const d = juntarPesos(dados, [{ dia: primeiro, kg: 97 }, { dia: ontem, kg: 90 }])
    expect(d.dias[primeiro].pesoKg).toBe(97)
    expect(pesoAte(d, '2026-11-13', dias)).toMatchObject({ kg: 97, de: 'manual', saude: 98 })
    expect(metaAgua(METAS, d, '2026-11-15', dias)).toMatchObject({ baseMl: 3150, pesoDe: 'manual', pesoDia: ontem })
    expect(dados.dias[primeiro].pesoKg).toBe(98)         // o retrato original não é tocado
  })
  it('ignorar tira a pesagem errada de todas as contas', () => {
    const d = juntarPesos(dados, [{ dia: primeiro, kg: null }])
    expect('pesoKg' in d.dias[primeiro]).toBe(false)
    expect(pesoAte(d, '2026-11-15', dias)).toBe(null)
    expect(metaAgua(METAS, d, '2026-11-15', dias).baseMl).toBe(2500)
    expect(d.pesos).toEqual([{ dia: primeiro, kg: null, de: 'manual', saude: 98 }])
  })
  it('peso de um dia sem relógio conta, sem inventar um dia na faixa', () => {
    const d = juntarPesos(dados, [{ dia: '2026-11-16', kg: 88 }])
    expect(d.dias['2026-11-16']).toBe(undefined)
    expect(pesoAte(d, '2026-11-16', dias).kg).toBe(88)
    expect(pesoAte(d, '2026-11-15', dias).kg).toBe(98)
  })
  it('ganha do peso fixo das metas; sem registro, o fixo continua valendo', () => {
    expect(metaAgua({ ...METAS, pesoKg: 80 }, juntarPesos(dados, [{ dia: ontem, kg: 90 }]), '2026-11-15', dias).pesoKg).toBe(90)
    expect(metaAgua({ ...METAS, pesoKg: 80 }, juntarPesos(dados), '2026-11-15', dias).pesoKg).toBe(80)
  })
})
