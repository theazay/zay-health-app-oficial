// "BEBI E COMI BEM?": a resposta em cada situação do dia, o que as seções dizem e as contas do formulário da refeição.
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador, textoDe } from './apoio.js'

// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
const { desenhados, tela, gravou } = vi.hoisted(() => ({ desenhados: [], tela: { e: null }, gravou: { alimento: null, refeicao: null } }))
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('../src/interface/loja.js', async original => {
  const l = await original()
  return { ...l, useLoja: () => tela.e || l.estado(), acoes: { ...l.acoes, alimento: (...a) => gravou.alimento(...a), refeicao: (...a) => gravou.refeicao(...a) } }
})

let R, L, I, F, M, A, C, T, area, mascaraHora
beforeAll(async () => {
  fingirNavegador(vi)
  R = await import('../src/interface/areas/alimentacao/respostas.js')
  L = await import('../src/interface/areas/alimentacao/leituras.js')
  I = await import('../src/interface/areas/alimentacao/itens.js')
  F = await import('../src/interface/areas/alimentacao/refeicao.jsx')
  ;({ mascaraHora } = await import('../src/interface/controles.jsx'))
  M = await import('../src/interface/areas/alimentacao/metas.jsx')
  A = await import('../src/interface/areas/alimentacao/agua.jsx')
  C = await import('../src/interface/areas/alimentacao/alimentos.jsx')
  T = await import('../src/nucleo/rascunho.js')
  area = (await import('../src/interface/areas/alimentacao/index.jsx')).default
}, 30000)

const HOJE = '2026-12-20'
const ONTEM = '2026-12-19'
/** Na tela número e unidade não se separam ('2\u00a0h'); aqui a frase se lê com espaço comum. */
const lisa = t => t.replace(/\u00a0/g, ' ')
const copo = (ml, dia = HOJE, hora = '10:00') => ({ id: `a${dia}${hora}`, dia, hora, ml })
const prato = (m = {}) => ({ id: 'r1', dia: HOJE, hora: '12:30', tipo: 'almoco', descricao: 'Arroz e feijão', porcao: 'normal', qualidade: null, itens: [], ...m })
/** Meta fixa de 3 L: a conta da resposta fica à vista no teste. */
const com = ({ agua = [], refeicoes = [], metas = {}, ...resto } = {}) => fazerEstado({ diario: { agua, refeicoes, metas: { aguaModo: 'fixa', aguaFixaMl: 3000, ...metas } }, ...resto })
/** O dia virou e já tem passos, mas a noite dele não chegou: a nota ainda é a de ontem (`hoje`), e o dia novo também se abre. `dia`: o que se olha. */
const AMANHA = '2026-12-21'
const viradaSemNoite = ({ dia = HOJE, ...resto } = {}) => {
  const semNoite = (o, d) => { if (d === AMANHA) { delete o.vfc; delete o.fcRepouso } }
  return { ...com({ ate: AMANHA, mudar: semNoite, sono: d => (d === AMANHA ? null : {}), ...resto }), hoje: HOJE, dia }
}

describe('a resposta', () => {
  it('sem nada anotado não é "não": é sem registro, e o botão de um copo continua lá', () => {
    const q = R.comi(com())
    expect(q).toMatchObject({ r: 'Sem registro', tom: 'sem' })
    expect(q.rapido.rotulo).toBe('+250 ml')
  })
  it('meta batida com refeição é Sim; sem refeição nenhuma, só a água tem resposta', () => {
    expect(R.comi(com({ agua: [copo(3000)], refeicoes: [prato()] }))).toMatchObject({ r: 'Sim', tom: 'bom' })
    const q = R.comi(com({ agua: [copo(3000)] }))
    expect(q).toMatchObject({ r: 'Água, sim', tom: 'normal' })
    expect(q.por).toContain('Nenhuma refeição anotada ainda.')
  })
  it('refeição anotada e água não: falta anotar, em vez de "bebeu pouco"', () => {
    expect(R.comi(com({ refeicoes: [prato()] }))).toMatchObject({ r: 'Falta anotar', tom: 'sem' })
  })
  it('atrás do ritmo diz quanto beber e até que horas; em dia, diz até quando', () => {
    const atras = R.comi(com({ agua: [copo(1500)], refeicoes: [prato()] }))
    expect(atras).toMatchObject({ r: 'Falta água', tom: 'ruim' })
    expect(lisa(atras.por)).toMatch(/beba uns \d+ ml até as 17:20: \d copos?\./)
    const emDia = R.comi(com({ agua: [copo(2200)], refeicoes: [prato()] }))
    expect(emDia).toMatchObject({ r: 'No ritmo', tom: 'bom' })
    expect(lisa(emDia.por)).toMatch(/Faltam 800 ml até as \d\d:\d\d, 2 h antes de você costumar deitar\./)
  })
  it('perto da hora de deitar não manda beber a meta inteira', () => {
    const q = R.comi(com({ agua: [copo(1000)], refeicoes: [prato()], agoraMin: 23 * 60 }))
    expect(q.r).toBe('Faltou água')
    expect(q.por).toContain('não precisa compensar agora')
  })
  it('dia que passou: abaixo de 70% bebeu pouco; perto da meta, quase', () => {
    const dia = ONTEM
    const r = [prato({ dia })]
    expect(R.comi(com({ dia, agua: [copo(2000, dia)], refeicoes: r }))).toMatchObject({ r: 'Bebeu pouco', tom: 'ruim', rapido: null })
    expect(R.comi(com({ dia, agua: [copo(2200, dia)], refeicoes: r }))).toMatchObject({ r: 'Quase', tom: 'normal' })
  })
  it('a nota baixa que a pessoa deu à comida tira o Sim', () => {
    const q = R.comi(com({ agua: [copo(3000)], refeicoes: [prato({ qualidade: 1 })] }))
    expect(q).toMatchObject({ r: 'Em parte', tom: 'normal' })
    expect(q.por).toContain('pela nota que você deu')
  })
  it('o relógio ainda não mandou hoje: o diário já é de hoje, e a resposta avisa', () => {
    const real = '2026-12-21'
    const q = R.comi(com({ real, agua: [copo(2500, real)] }))
    expect(q.r).not.toBe('Sem registro')
    expect(q.rodape).toContain('o diário já está no dia de hoje')
  })
  it('o dia de hoje já tem passos e só falta a noite: a resposta não diz que o relógio não mandou nada', () => {
    const q = R.comi(viradaSemNoite({ agua: [copo(2500, AMANHA)] }))
    expect(q.rodape).toBe('A noite de hoje ainda não chegou; o diário já está no dia de hoje.')
  })
  it('número e unidade ficam na mesma linha', () => {
    const q = R.comi(com({ agua: [copo(2200)], refeicoes: [prato()] }))
    expect(q.por).toMatch(/800\u00a0ml até/)
    expect(q.por).toMatch(/2\u00a0h antes/)
  })
  it('a área entrega o botão de um copo pronto para tocar', () => {
    expect(typeof area.respostas.comi(com()).rapido.fazer).toBe('function')
    expect(area.respostas.comi(com({ dia: ONTEM })).rapido).toBe(null)
  })
})

describe('de onde vem a meta', () => {
  const origem = e => lisa(L.origemDaMeta(L.agua(e).meta))
  it('peso registrado, app Saúde, sem peso e meta fixa são ditos cada um do seu jeito', () => {
    expect(origem(fazerEstado({ diario: { pesos: [{ dia: '2026-12-11', kg: 78 }] } }))).toContain('35 ml por kg, com 78,0 kg (seu registro de 11 dez)')
    expect(origem(fazerEstado({ mudar: (o, _, __, faltam) => { if (faltam === 5) o.pesoKg = 80 } }))).toContain('(app Saúde, 15 dez)')
    expect(origem(fazerEstado())).toContain('Sem peso registrado, a meta parte de 2,5 L')
    expect(origem(com())).toBe('Meta fixa, escolhida por você.')
  })
})

describe('perto da meta sem chegar', () => {
  const faltando = (ml, meta) => L.agua(com({ agua: [copo(ml)], metas: { aguaFixaMl: meta } }))
  const PERTO = [[2990, 3000], [2960, 3000], [3090, 3100], [995, 1000], [2999, 3000]]
  it('o que se bebeu e a meta não aparecem com o mesmo número', () => {
    for (const [ml, meta] of PERTO) {
      const [a, b] = L.bebidoEMeta(ml, meta)
      expect(a, `${ml} de ${meta}`).not.toBe(b)
    }
    expect(L.bebidoEMeta(2990, 3000)).toEqual(['2.990 ml', '3.000 ml'])
    // quando os dois números já se distinguem, ou a meta foi batida, continua em litros
    expect(L.bebidoEMeta(1500, 3000)).toEqual(['1,5 L', '3,0 L'])
    expect(L.bebidoEMeta(3000, 3000)).toEqual(['3,0 L', '3,0 L'])
    expect(L.bebidoEMeta(3020, 3000)).toEqual(['3,0 L', '3,0 L'])
  })
  it('100% é só de quem chegou', () => {
    for (const [ml, meta] of PERTO) expect(L.porCentoDaMeta(faltando(ml, meta)), `${ml} de ${meta}`).toBe(99)
    expect([1500, 3000, 3600].map(ml => L.porCentoDaMeta(faltando(ml, 3000)))).toEqual([50, 100, 120])
  })
  it('é o que a seção da água escreve', () => {
    tela.e = com({ agua: [copo(2990)] })
    const t = textoDe(renderToString(React.createElement(A.Agua)))
    expect(t).toContain('2.990 ml de 3.000 ml')
    expect(t).toContain('99% da meta.')
    tela.e = null
  })
})

describe('a hora em que a meta fecha, e o conselho do ritmo', () => {
  const noCopo = e => lisa(A.sobreOCopo(e, L.agua(e), R.comi(e).por))
  const ritmo = e => { const l = L.lembretesDoDia(e).find(x => x.id === 'agua-ritmo'); return l ? lisa(l.texto) : null }
  const FECHA = /A meta fecha às \d\d:\d\d, 2 h antes de você costumar deitar\.$/
  it('sem água anotada, a seção diz até que horas e o lembrete diz quanto, sem afirmar que a pessoa não bebeu', () => {
    const e = com({ refeicoes: [prato()] })
    expect(noCopo(e)).toMatch(/^Nenhuma água anotada\. A linha no copo é o ritmo a esta hora\. A meta fecha/)
    expect(noCopo(e)).toMatch(FECHA)
    expect(ritmo(e)).toMatch(/^Pelo ritmo, já seriam \d,\d L a esta hora\. Se ainda não bebeu, beba aos poucos\.$/)
    expect(ritmo(com({ agoraMin: 9 * 60 + 30 }))).toMatch(/^Para ficar no ritmo, beba uns \d+ ml até as 11:30: \d copos?\.$/)
  })
  it('muito atrás do ritmo a resposta não tem hora, e a seção tem', () => {
    const e = com({ agua: [copo(500)] })
    expect(R.comi(e).por).toContain('atrás do ritmo')
    expect(noCopo(e)).toMatch(FECHA)
    expect(ritmo(e)).toBe(null)
  })
  it('a hora que a resposta já disse não se repete na seção', () => {
    for (const e of [com({ agua: [copo(2200)] }), com({ agua: [copo(2400)], agoraMin: 20 * 60 })]) {
      const [hora] = /\d\d:\d\d/.exec(R.comi(e).por)
      expect(noCopo(e)).not.toContain(hora)
      expect(noCopo(e)).not.toContain('fecha')
    }
  })
  it('meta batida, meta já fechada ou dia que passou: nem hora nem conselho', () => {
    for (const e of [com({ agua: [copo(3000)] }), com({ agoraMin: 23 * 60 }), com({ agua: [copo(500)], agoraMin: 23 * 60 }), com({ dia: ONTEM })]) {
      expect(noCopo(e)).not.toContain('fecha')
      expect(ritmo(e)).toBe(null)
    }
  })
  it('quem acordou tarde tem seis horas para beber: aí a meta não fecha duas horas antes de deitar', () => {
    const e = com({ sono: (d, i, faltam) => (faltam ? { deitou: -150 } : { deitou: 6 * 60 + 50, horas: 8 }), agua: [copo(500)] })
    expect(lisa(R.comi(e).por)).toMatch(/^Faltam 2,5 L até as 20:50\. /)
  })
  it('a meta que fecha à 1 da manhã é "até a 01:09", na resposta e no conselho', () => {
    const tarde = agua => com({ agua, refeicoes: [prato()], sono: () => ({ deitou: 189, horas: 7.4 }), agoraMin: 23 * 60 + 20 })
    expect(lisa(R.comi(tarde([copo(2900)])).por)).toMatch(/^Faltam 100 ml até a 01:09, 2 h antes/)
    const atras = R.comi(tarde([copo(2000)]))
    expect(atras.r).toBe('Falta água')
    expect(lisa(atras.por)).toMatch(/beba uns \d+ ml até a 01:09: /)
  })
})

describe('o relógio virou o dia', () => {
  it('olhando a última noite ou o dia novo, o diário é o do calendário, com ritmo e sem contradição', () => {
    const agua = [copo(1500, AMANHA), copo(3000, HOJE)]
    const refeicoes = [prato({ dia: AMANHA }), prato({ id: 'r2', dia: HOJE })]
    for (const dia of [HOJE, AMANHA]) {
      const e = viradaSemNoite({ dia, agua, refeicoes })
      expect(L.agua(e)).toMatchObject({ dia: AMANHA, ml: 1500 })
      expect(L.comida(e).lista.map(r => r.id)).toEqual(['r1'])
      expect(L.diaPassado(e)).toBe(false)
      expect(F.refeicaoNova(e).hora).toBe('15:20')
      expect(L.historico(e).dias.at(-1)).toMatchObject({ dia: AMANHA, ml: 1500, abre: true })
      expect(L.resumoParaIA(e)).toMatchObject({ dia: AMANHA, hora: '15:20' })
    }
    expect(R.comi(viradaSemNoite({ dia: AMANHA, agua, refeicoes })).rodape).toBe(null)
  })
})

describe('as seções', () => {
  it('o que a resposta já disse não volta nos lembretes', () => {
    const ids = L.lembretesDoDia(com({ agua: [copo(500)] })).map(l => l.id)
    expect(ids.some(i => i.startsWith('agua'))).toBe(false)
    expect(ids).toContain('sem-almoco')
  })
  it('refeição sem itens não vira 0 kcal, e a de 0 kcal não some', () => {
    const agua0 = { nome: 'Água com gás', gramas: 300, kcal: 0, prot: 0, carb: 0, gord: 0 }
    const c = L.comida(com({ refeicoes: [prato(), prato({ id: 'r2', hora: '16:00', itens: [agua0] })] }))
    expect(c.lista.map(r => r.kcal)).toEqual([null, 0])
    expect(c.todasDetalhadas).toBe(false)
  })
  it('sem dias que bastem, diz quantos há e do que precisa', () => {
    expect(lisa(L.padroesDoDiario(com()).frase)).toMatch(/^O diário ainda está vazio\. A partir de uns 10 dias/)
    expect(L.padroesDoDiario(com({ agua: [copo(500)] })).frase).toMatch(/^Com 1\u00a0dia de diário ainda não dá/)       // número e unidade juntos na quebra
  })
  it('semanas de diário e nada do relógio: diz que faltam medidas, e não que nada mudou o sono', () => {
    const dias = Array.from({ length: 19 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
    const refeicoes = dias.map((d, i) => prato({ id: d, dia: d, tipo: 'jantar', hora: i % 2 ? '22:50' : '19:00' }))
    const semRelogio = o => { delete o.vfc; delete o.fcRepouso }
    const { grupos, frase } = L.padroesDoDiario(com({ refeicoes, mudar: semRelogio, sono: () => null }))
    expect(grupos).toEqual([])
    expect(frase).toBe('Ainda não dá para ver padrão: faltam noites e medidas do relógio.')
    // com noites e medidas de sobra, aí sim foi comparado
    expect(L.padroesDoDiario(com({ refeicoes, sono: () => ({ deitou: -30, horas: 7.5 }), mudar: o => { o.vfc = 50; o.fcRepouso = 55 } })).frase).toMatch(/^Nenhum padrão claro ainda/)
  })
  it('jantar tarde que encurtou o sono aparece, com os dias de cada lado', () => {
    const dias = Array.from({ length: 24 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`).filter(d => d < HOJE)
    const tarde = d => Number(d.slice(8)) % 2 === 0
    const refeicoes = dias.map(d => prato({ id: d, dia: d, tipo: 'jantar', hora: tarde(d) ? '22:50' : '19:00' }))
    const e = com({ refeicoes, sono: d => ({ deitou: -30, horas: tarde(`2026-12-${String(Number(d.slice(8)) - 1).padStart(2, '0')}`) ? 5.5 : 8 }) })
    const { grupos } = L.padroesDoDiario(e)
    const sono = grupos.find(g => g.chave === 'jantar-tarde').medidas.find(m => m.medida === 'sono')
    expect(sono).toMatchObject({ quando: 'Sono da noite seguinte', pior: true })
    expect(sono.dias).toMatch(/^\d+ dias com, \d+ sem$/)
  })
  it('os 14 dias contam as metas batidas e só abrem dia que tem medida', () => {
    const e = com({ agua: [copo(3000, ONTEM), copo(200)], n: 5 })
    const h = L.historico(e)
    expect(h.dias).toHaveLength(14)
    expect(h.frase).toBe('Meta de água batida em 1 de 14\u00a0dias; 12\u00a0dias sem água anotada.')
    expect(h.dias.filter(d => d.abre)).toHaveLength(5)
  })
})

describe('o formulário da refeição', () => {
  const arroz = () => I.alimentoDe('arroz-branco-cozido', [])
  it('a hora digitada sem dois-pontos vira hora, também a de um dígito', () => {
    expect(['1230', '930', '07:4', '9', '2359'].map(mascaraHora)).toEqual(['12:30', '09:30', '07:4', '9', '23:59'])
  })
  it('num dia que passou a hora é meio-dia e a refeição, almoço', () => {
    expect(F.refeicaoNova(com({ dia: ONTEM }))).toMatchObject({ hora: '12:00', tipo: 'almoco' })
    expect(F.refeicaoNova(com(), { tipoRef: 'jantar' })).toMatchObject({ hora: '15:20', tipo: 'jantar' })
  })
  it('vazio, com hora ruim ou com gramas ruins não envia', () => {
    const f = F.refeicaoNova(com())
    expect(F.faltaNaRefeicao(f).campo).toBe('descricao')
    expect(F.faltaNaRefeicao({ ...f, descricao: 'pão', hora: '25:00' }).campo).toBe('hora')
    const itens = I.escreverGramas(I.somarItem([], arroz(), 45), 0, '', [])
    expect(F.faltaNaRefeicao({ ...f, detalhar: true, itens }).texto).toContain('Arroz branco cozido')
    expect(F.faltaNaRefeicao({ ...f, descricao: 'pão', detalhar: false, itens })).toBe(null)
  })
  it('a mesma comida soma nas gramas; a porção tocada de novo põe mais uma', () => {
    let itens = I.somarItem([], arroz(), 45)
    itens = I.somarItem(itens, arroz(), 45)
    expect(itens).toHaveLength(1)
    expect(itens[0]).toMatchObject({ gramas: 90, txt: '90' })
    expect(I.porPorcao(itens, 0, 45, [])[0].gramas).toBe(135)
    expect(I.porPorcao(I.escreverGramas(itens, 0, '100', []), 0, 45, [])[0].gramas).toBe(45)
  })
  it('apagar o número para digitar outro não zera a conta, e o texto não vai para o servidor', () => {
    const itens = I.somarItem([], arroz(), 100)
    const sem = I.escreverGramas(itens, 0, '', [])
    expect(sem[0]).toMatchObject({ gramas: 100, kcal: 128, txt: '' })
    const dobro = I.escreverGramas(sem, 0, '200', [])
    expect(dobro[0].kcal).toBe(256)
    expect(I.paraServidor(dobro)[0]).toEqual({ nome: 'Arroz branco cozido', gramas: 200, alimento: 'arroz-branco-cozido', kcal: 256, prot: 5, carb: 56.2, gord: 0.4 })
  })
  it('alimento que não existe mais: vale a proporção do que estava gravado, sem acumular erro', () => {
    const velho = [{ nome: 'Bolo da tia', alimento: 'sumiu', gramas: 60, kcal: 200, prot: 3, carb: 30, gord: 6 }]
    let itens = velho
    for (const t of ['1', '12', '120']) itens = I.escreverGramas(itens, 0, t, [])
    expect(itens[0]).toMatchObject({ gramas: 120, kcal: 400 })
    expect(I.paraServidor(itens)[0]).not.toHaveProperty('de')
  })
  it('cadastrar alimento: confere o rótulo, e a porção precisa de nome e peso', () => {
    const f = { ...I.NOVO, nome: ' Bolo ', kcal: '330' }
    expect(I.lerAlimento(f)).toEqual({ alimento: { nome: 'Bolo', kcal: 330, prot: 0, carb: 0, gord: 0, porcoes: [] }, gramas: 100 })
    expect(I.lerAlimento({ ...f, kcal: '' }).erro.campo).toBe('kcal')
    expect(I.lerAlimento({ ...f, prot: '120' }).erro.campo).toBe('prot')
    expect(I.lerAlimento({ ...f, porcaoG: '60' }).erro.campo).toBe('porcao')
    expect(I.lerAlimento({ ...f, porcao: 'fatia' }).erro.campo).toBe('porcaoG')
    expect(I.lerAlimento({ ...f, porcao: 'fatia', porcaoG: '60' })).toMatchObject({ gramas: 60, alimento: { porcoes: [{ rotulo: 'fatia', gramas: 60 }] } })
  })
})

describe('o Enter em "O que você comeu"', () => {
  const tecla = m => ({ key: 'Enter', shiftKey: false, keyCode: 13, nativeEvent: { isComposing: false }, ...m })
  it('registra; com Shift quebra a linha; com um acento aberto, nenhum dos dois', () => {
    expect(F.enterRegistra(tecla())).toBe(true)
    expect(F.enterRegistra(tecla({ shiftKey: true }))).toBe(false)
    expect(F.enterRegistra(tecla({ nativeEvent: { isComposing: true } }))).toBe(false)
    expect(F.enterRegistra(tecla({ keyCode: 229 }))).toBe(false)
    expect(F.enterRegistra(tecla({ key: 'a', keyCode: 65 }))).toBe(false)
  })
})

describe('Enter duas vezes, e a gravação demorada', () => {
  beforeEach(() => { desenhados.length = 0; tela.e = com(); T.limparRascunhos(); return () => { tela.e = null } })
  const enter = { key: 'Enter', shiftKey: false, keyCode: 13, nativeEvent: { isComposing: false }, target: { tagName: 'INPUT' }, preventDefault() {} }
  const lento = resposta => { let soltar; const f = vi.fn(() => new Promise(ok => { soltar = () => ok(resposta) })); return { f, soltar: () => soltar() } }
  it('cadastrar um alimento grava um só', async () => {
    const a = lento({ id: 'c9', nome: 'Bolo', kcal: 330, porcoes: [] })
    gravou.alimento = a.f
    renderToString(React.createElement(C.Detalhe, { f: { itens: [], cadastro: { ...I.NOVO, novo: 'c9', nome: 'Bolo', kcal: '330' } }, mudar() {}, receber() {}, ocupar() {} }))
    const grupo = desenhados.findLast(([, p]) => p.className === 'ali-novo')[1]
    grupo.onKeyDown(enter)
    grupo.onKeyDown(enter)
    a.soltar()
    await new Promise(f => setTimeout(f))
    expect(a.f).toHaveBeenCalledTimes(1)
    expect(a.f.mock.calls[0][0].id).toBe('c9')               // o id nasce com o cadastro: quem fecha, volta e toca de novo guarda o mesmo
  })
  it('com a refeição cheia não se cadastra mais um, que ela não levaria', () => {
    const botao = quantos => {
      desenhados.length = 0
      renderToString(React.createElement(C.Detalhe, { f: { itens: Array.from({ length: quantos }, (_, i) => ({ nome: `a${i}`, gramas: 10, kcal: 1 })) }, mudar() {}, receber() {}, ocupar() {} }))
      return desenhados.findLast(([, p]) => p.className === 'ali-cad')[1].disabled
    }
    expect([botao(I.MAX_ITENS - 1), botao(I.MAX_ITENS)]).toEqual([false, true])
  })
  const abrirRefeicao = m => { desenhados.length = 0; renderToString(React.createElement(F.JanelaRefeicao, { n: 1, ...m })); return desenhados.findLast(([t, p]) => t === 'form' && p.onSubmit)[1] }
  it('registrar a refeição grava uma só', async () => {
    const a = lento(true)
    gravou.refeicao = a.f
    T.guardarRascunho(`ali-ref:nova:${HOJE}`, { id: 'r-nova', ...F.refeicaoNova(tela.e), descricao: 'pão' })
    const f = abrirRefeicao()
    const indo = [f.onSubmit(enter), f.onSubmit(enter)]
    a.soltar()
    await Promise.all(indo)
    expect(a.f).toHaveBeenCalledTimes(1)
    expect(a.f.mock.calls[0][0]).toMatchObject({ id: 'r-nova', dia: HOJE, descricao: 'pão' })
  })
  it('a refeição nova já nasce com o id no rascunho: fechar com ela no ar, voltar e registrar de novo grava a mesma', () => {
    abrirRefeicao()
    const inicial = desenhados.find(([, p]) => p.inicial)[1].inicial
    expect(inicial.id).toMatch(/.{8,}/)
    tela.e = com({ refeicoes: [prato()] })
    abrirRefeicao({ id: 'r1' })
    expect(desenhados.find(([, p]) => p.inicial)[1].inicial.id).toBe('r1')
  })
})

describe('as classes do estilo', () => {
  const AREAS = resolve(import.meta.dirname, '..', 'src', 'interface', 'areas')
  const DA_TELA = new Set(['p-perguntas', 'pp-pc', 'estreita', 'pc', 'media', 'larga', 'mini', 'deitado'])
  /** As classes que uma área estiliza sozinhas, sem prender a outra: valem no app inteiro. */
  const soltas = css => css.replace(/\/\*[\s\S]*?\*\//g, '').split(/[{}]/).filter((_, i) => i % 2 === 0).join(',').split(',')
    .map(s => [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]).filter(c => !DA_TELA.has(c))).filter(cs => cs.length === 1).map(cs => cs[0])
  it('nenhuma classe tem dois donos: o cadastro de alimento já saiu com a cara do selo "novo" da conversa', () => {
    const donos = new Map()
    for (const area of readdirSync(AREAS, { withFileTypes: true }).filter(d => d.isDirectory())) {
      for (const f of readdirSync(join(AREAS, area.name)).filter(x => x.endsWith('.css'))) {
        for (const c of soltas(readFileSync(join(AREAS, area.name, f), 'utf8'))) donos.set(c, (donos.get(c) || new Set()).add(area.name))
      }
    }
    expect(donos.size).toBeGreaterThan(100)
    expect([...donos].filter(([, d]) => d.size > 1).map(([c, d]) => `.${c}: ${[...d].join(' e ')}`)).toEqual([])
  })
})

describe('as metas', () => {
  it('os limites são os do servidor; calorias e peso fixo podem ficar em branco', () => {
    const f = M.doDiario({})
    expect(f).toMatchObject({ aguaModo: 'peso', aguaMlKg: '35', extraTreinoMl: '500', aguaFixaMl: '3000', kcalMeta: '', pesoKg: '' })
    expect(M.errosDasMetas(f)).toEqual({})
    expect(Object.keys(M.errosDasMetas({ ...f, aguaMlKg: '10', kcalMeta: '99' }))).toEqual(['aguaMlKg', 'kcalMeta'])
    expect(M.errosDasMetas({ ...f, aguaModo: 'fixa', aguaMlKg: '10', aguaFixaMl: '9000' })).toEqual({ aguaFixaMl: 'Use de 500 a 8.000.' })
  })
  it('a prévia promete o que o servidor vai guardar: inteiro em tudo, menos no peso', () => {
    const f = { ...M.doDiario({ pesoKg: 77.5 }), aguaMlKg: '33,5', extraTreinoMl: '249,6', kcalMeta: '1.900,4' }
    expect(M.paraGravar(f)).toMatchObject({ aguaMlKg: 34, extraTreinoMl: 250, kcalMeta: 1900, pesoKg: 77.5 })
    expect(M.paraGravar(M.doDiario({}))).toMatchObject({ kcalMeta: null, pesoKg: null })
  })
  it('o que está escondido e não vale não vai junto', () => {
    const m = M.paraGravar({ ...M.doDiario({}), aguaModo: 'fixa', aguaMlKg: '', aguaFixaMl: '2.500' })
    expect(m).toMatchObject({ aguaModo: 'fixa', aguaFixaMl: 2500, kcalMeta: null })
    expect(m).not.toHaveProperty('aguaMlKg')
  })
})
