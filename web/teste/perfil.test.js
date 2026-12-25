// "SOBRE MIM": os números de quem a pessoa é, o peso no tempo e o que os dois formulários aceitam. E o que vale para todo formulário
// que grava pela loja: uma gravação por vez, e nada do que se escreveu com o servidor devagar se perde (com a refeição, que é o caso maior).
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fazerEstado, fingirNavegador } from './apoio.js'

// o que a tela desenhou, com as funções que o HTML não mostra: [tipo, props]
const { desenhados, tela, gravou } = vi.hoisted(() => ({ desenhados: [], tela: { e: null }, gravou: { peso: null, demora: null } }))
vi.mock('react/jsx-dev-runtime', async original => {
  const r = await original()
  return { ...r, jsxDEV: (tipo, props, ...x) => { desenhados.push([tipo, props]); return r.jsxDEV(tipo, props, ...x) } }
})
vi.mock('../src/nucleo/rascunho.js', async original => {
  const r = await original()
  const porFazer = []                                       // como no React: `mudar` só acontece no desenho seguinte, depois do `largar` dado na mesma hora
  const useRascunho = (chave, inicial) => {
    const ler = () => r.lerRascunho(chave) ?? (typeof inicial === 'function' ? inicial() : inicial)
    porFazer.splice(0).forEach(f => f())
    return [ler(), novo => porFazer.push(() => r.guardarRascunho(chave, typeof novo === 'function' ? novo(ler()) : novo)), () => r.largarRascunho(chave)]
  }
  return { ...r, useRascunho }
})
vi.mock('../src/interface/loja.js', async original => {
  const l = await original()
  const demora = nome => (...a) => gravou.demora(nome, ...a)
  return { ...l, useLoja: () => tela.e, estado: () => tela.e || l.estado(),
    acoes: { ...l.acoes, peso: (...a) => gravou.peso(...a), refeicao: demora('refeicao'), metasDiario: demora('metas'), perfil: demora('perfil'), fechar: () => { tela.e.janela = null } } }
})

let L, P, Q, A, R, F, I, M, ponte, pesoEm
beforeAll(async () => {
  fingirNavegador(vi)
  L = await import('../src/interface/areas/perfil/leituras.js')
  ;({ pesoEm } = await import('../src/interface/leituras/idade.js'))
  P = await import('../src/interface/areas/perfil/peso.jsx')
  Q = await import('../src/interface/areas/perfil/quem.jsx')
  A = await import('../src/interface/acao.js')
  R = await import('../src/nucleo/rascunho.js')
  F = await import('../src/interface/areas/alimentacao/refeicao.jsx')
  M = await import('../src/interface/areas/alimentacao/metas.jsx')
  I = await import('../src/interface/areas/alimentacao/itens.js')
  ponte = await import('../src/nucleo/ponte.js')
}, 30000)

const HOJE = '2026-12-20'
const numero = (e, nome) => L.numeros(e).find(x => x.nome === nome)

describe('quem é', () => {
  it('a idade muda no dia do aniversário, sem fração', () => {
    expect(L.anosFeitos('1990-12-20', HOJE)).toBe(36)
    expect(L.anosFeitos('1990-12-21', HOJE)).toBe(35)
  })
  it('a altura da pessoa vale mais que a do app Saúde, com a fração que ela tiver, e a tela diz de onde veio', () => {
    const mudar = o => { o.alturaCm = 171.6 }
    expect(L.altura(fazerEstado({ mudar }))).toEqual({ cm: 170, de: 'voce' })
    expect(L.altura(fazerEstado({ mudar, perfil: { alturaCm: null } }))).toEqual({ cm: 171.6, de: 'saude' })
    expect(L.altura(fazerEstado({ perfil: { alturaCm: null } }))).toBe(null)
  })
  it('o IMC é o mesmo da idade do corpo, também com altura quebrada: arredondar os centímetros mudava o número', () => {
    for (const cm of [174.6, 171.4, 168.5]) {
      const e = fazerEstado({ mudar: o => { o.alturaCm = cm; o.pesoKg = 71 }, perfil: { alturaCm: null } })
      const daIdade = 71 / (cm / 100) ** 2
      expect(numero(e, 'IMC').v, String(cm)).toBe(daIdade.toFixed(1).replace('.', ','))
      expect(numero(e, 'Altura').v).toBe(`${Math.round(cm)} cm`)
    }
  })
  it('sem cadastro nem peso nada quebra: cada número diz o que falta', () => {
    const e = fazerEstado({ perfil: { nascimento: null, sexo: null, alturaCm: null } })
    expect(L.numeros(e).map(x => x.v)).toEqual(['—', '—', '—', '—'])
    expect(numero(e, 'Idade').nota).toBe('falta o nascimento')
    expect(numero(e, 'IMC').nota).toBe('precisa do peso e da altura')
  })
  it('conta sem nenhum dia de medida também abre', () => {
    const e = { ...fazerEstado({ n: 0 }), dia: null, hoje: null, dias: [] }
    expect(L.numeros(e)).toHaveLength(4)
    expect(L.pesos(e)).toMatchObject({ atual: null, lista: [], grafico: [] })
  })
  it('o peso da conta da idade: o medido até 90 dias, depois o fixo das metas, depois o velho', () => {
    const e = (pesos, metas = {}) => fazerEstado({ n: 200, diario: { pesos, metas } })
    expect(pesoEm(e([{ dia: '2026-12-01', kg: 80 }], { pesoKg: 90 }), HOJE)).toMatchObject({ valor: 80, ha: 19 })
    expect(pesoEm(e([{ dia: '2026-06-01', kg: 80 }], { pesoKg: 90 }), HOJE)).toMatchObject({ valor: 90 })
    expect(pesoEm(e([{ dia: '2026-06-01', kg: 80 }]), HOJE)).toMatchObject({ valor: 80 })
    expect(pesoEm(e([]), HOJE)).toBe(null)
  })
})

describe('o peso', () => {
  const doIphone = (o, _, __, faltam) => { if (faltam === 40) o.pesoKg = 80; if (faltam === 10) o.pesoKg = 79 }
  it('compara com o peso de cerca de um mês antes', () => {
    const p = L.pesos(fazerEstado({ mudar: doIphone }))
    expect(p.atual.kg).toBe(79)
    expect(p.frase).toBe('−1,0 kg desde 10 nov')
  })
  it('cada linha diz de onde veio, e o ignorado sai do gráfico mas fica na lista', () => {
    const e = fazerEstado({ mudar: doIphone, diario: { pesos: [{ dia: '2026-12-10', kg: 78 }, { dia: '2026-11-10', kg: null }, { dia: '2026-12-18', kg: 77.5 }] } })
    const p = L.pesos(e)
    expect(p.lista.map(L.origemDoPeso)).toEqual(['você', 'você, no lugar de 79,0\u00a0kg', 'ignorado'])
    expect(p.grafico.map(x => x.v)).toEqual([78, 77.5])
  })
  it('de 30 a 300 kg, com dia', () => {
    expect(P.faltaNoPeso({ kg: '29', dia: HOJE }).texto).toBe('O peso precisa ficar entre 30 e 300 kg.')
    expect(P.faltaNoPeso({ kg: '70,5', dia: '' }).texto).toBe('Preencha o dia da pesagem.')
    expect(P.faltaNoPeso({ kg: '70,5', dia: HOJE })).toBe(null)
  })
  it('corrigir traz as duas casas que foram gravadas: confirmar sem mexer não muda o peso', () => {
    expect([70.25, 70.5, 71, 70.249].map(P.kgNoCampo)).toEqual(['70,25', '70,5', '71', '70,25'])
  })
})

describe('registrar o peso', () => {
  beforeEach(() => { desenhados.length = 0; R.limparRascunhos(); gravou.peso = vi.fn(async () => true) })
  /** Desenha a janela no dia `real` do calendário e devolve o formulário e o que há nos dois campos. */
  const abrir = real => {
    desenhados.length = 0
    tela.e = fazerEstado({ n: 3, ate: '2026-12-18', dia: '2026-12-18', real })
    renderToString(React.createElement(P.JanelaPeso))
    const [form] = desenhados.filter(([t, p]) => t === 'form' && p.onSubmit).map(([, p]) => p)
    const daData = desenhados.find(([, p]) => p.rotulo === 'Dia' && 'max' in p)[1]
    const doPeso = desenhados.find(([, p]) => p.un === 'kg' && 'valor' in p)[1]
    return { enviar: () => form.onSubmit({ preventDefault() {} }), dia: daData, kg: doPeso }
  }
  it('o dia é hoje, qualquer que seja: não fica preso ao do registro anterior', async () => {
    const domingo = abrir('2026-12-20')
    domingo.kg.onChange('70,5')
    await abrir('2026-12-20').enviar()
    expect(gravou.peso.mock.calls).toEqual([['2026-12-20', 70.5]])
    const segunda = abrir('2026-12-21')
    expect([segunda.dia.valor, segunda.kg.valor]).toEqual(['2026-12-21', ''])
    segunda.kg.onChange('70')
    await abrir('2026-12-21').enviar()
    expect(gravou.peso.mock.calls[1]).toEqual(['2026-12-21', 70])
  })
  it('com a janela aberta na virada, o dia acompanha; o que a pessoa escolheu fica', () => {
    abrir('2026-12-20').kg.onChange('70,5')
    expect(abrir('2026-12-21').dia.valor).toBe('2026-12-21')
    abrir('2026-12-21').dia.aoMudar('2026-12-19')
    expect(abrir('2026-12-22').dia.valor).toBe('2026-12-19')
  })
  it('data ainda pela metade não vira hoje', async () => {
    abrir('2026-12-20').kg.onChange('70,5')
    abrir('2026-12-20').dia.aoMudar('')
    await abrir('2026-12-20').enviar()
    expect(gravou.peso).not.toHaveBeenCalled()
  })
  it('Enter duas vezes grava uma vez, e o que se digitou durante a gravação não some', async () => {
    let soltar
    gravou.peso = vi.fn(() => new Promise(ok => { soltar = () => ok(true) }))
    abrir('2026-12-20').kg.onChange('70,5')
    const f = abrir('2026-12-20')
    const indo = [f.enviar(), f.enviar()]
    f.kg.onChange('71')
    abrir('2026-12-20')
    soltar()
    await Promise.all(indo)
    expect(gravou.peso).toHaveBeenCalledTimes(1)
    expect(R.lerRascunho('peso')).toMatchObject({ kg: '71' })
  })
  it('gravado pela janela Peso, o campo de "Sobre mim" também se limpa ao registrar', async () => {
    abrir(HOJE).kg.onChange('75')
    const [secao, janela] = [abrir(HOJE), abrir(HOJE)]
    await janela.enviar()
    abrir(HOJE)
    expect(R.lerRascunho('peso').kg).toBe('')               // o que a janela deixou ao se limpar não é outro peso
    await secao.enviar()
    expect(R.lerRascunho('peso')).toBe(undefined)
    abrir(HOJE)
    expect(R.lerRascunho('peso').kg).toBe('')
    R.largarRascunho('peso')
    await secao.enviar()                                    // nem quando não sobrou rascunho nenhum
    abrir(HOJE)
    expect(R.lerRascunho('peso').kg).toBe('')
  })
})

describe('o que se escreve enquanto o servidor não responde', () => {
  const CHAVE = `ali-ref:nova:${HOJE}`
  let mandou                                                // o que saiu, na ordem: { dados, volta(resposta) }
  beforeEach(() => {
    ponte.esquecerTudo()
    mandou = []
    gravou.demora = (_, dados) => new Promise(ok => mandou.push({ dados, volta: async r => { ok(r); await new Promise(f => setTimeout(f)) } }))
    tela.e = fazerEstado({ n: 3, janela: { n: 1 } })
    tela.e.janelas = []
  })
  /** Desenha a janela `n` com o que há no rascunho: escrever e registrar, como a pessoa os tem à mão naquele momento. */
  const janela = (n, id, tipoRef) => {
    desenhados.length = 0
    tela.e.janela = { n }
    renderToString(React.createElement(F.JanelaRefeicao, { n, id, tipoRef }))
    const [, form] = desenhados.find(([t, p]) => t === 'form' && p.onSubmit)
    const [, campo] = desenhados.find(([, p]) => p.maxLength === 300 && 'valor' in p)
    const cancelar = () => desenhados.find(([, p]) => p.children === 'Cancelar')[1].onClick()
    return { texto: campo.valor, cancelar, registrar: () => { form.onSubmit({ preventDefault() {} }) }, escrever: (...textos) => { textos.forEach(t => campo.onChange(t)); return janela(n, id) } }
  }
  const saiu = () => mandou.map(m => m.dados.descricao)
  const ids = () => new Set(mandou.map(m => m.dados.id)).size
  const rascunho = () => (R.lerRascunho(CHAVE) || {}).descricao

  it('fechou, voltou e registrou o mesmo: é uma refeição só', async () => {
    janela(1).escrever('sopa').registrar()
    const dois = janela(2)
    expect(dois.texto).toBe('sopa')
    dois.escrever('sopa e pão', 'sopa').registrar()   // mudou de ideia e voltou ao que estava
    expect([saiu(), ids()]).toEqual([['sopa', 'sopa'], 1])
    await mandou[0].volta('ok')
    await mandou[1].volta('ok')
    expect(rascunho()).toBe(undefined)
  })
  it('fechou, voltou e trocou o texto, antes ou depois de a primeira ser gravada: são duas', async () => {
    janela(1).escrever('sopa').registrar()
    janela(2).escrever('pudim')
    await mandou[0].volta('ok')
    expect(rascunho()).toBe('pudim')                         // a resposta da primeira não apaga nem fecha a segunda
    expect(tela.e.janela).toEqual({ n: 2 })
    janela(2).registrar()
    await mandou[1].volta('ok')
    expect([saiu(), ids(), rascunho()]).toEqual([['sopa', 'pudim'], 2, undefined])
    janela(3).escrever('café').registrar()
    const quatro = janela(4)
    await mandou[2].volta('ok')
    quatro.escrever('bolo').registrar()
    expect(ids()).toBe(4)
  })
  it('registrar, fechar e registrar outra igual: são duas', async () => {
    for (const n of [1, 2]) { janela(n).escrever('banana').registrar(); await mandou[n - 1].volta('ok') }
    expect([saiu(), ids()]).toEqual([['banana', 'banana'], 2])
  })
  it('a primeira falhou: o texto e o id ficam, e registrar de novo grava a mesma', async () => {
    janela(1).escrever('sopa').registrar()
    await mandou[0].volta(null)
    const dois = janela(2)
    expect(dois.texto).toBe('sopa')
    dois.escrever('sopa e pão').registrar()
    expect([saiu(), ids()]).toEqual([['sopa', 'sopa e pão'], 1])
  })
  it('a primeira falhou com outra no lugar dela: volta no próximo formulário, quando a outra sai, antes ou depois da falha', async () => {
    janela(1).escrever('sopa').registrar()
    janela(2).escrever('pudim')
    await mandou[0].volta(null)
    expect(rascunho()).toBe('pudim')
    janela(2).registrar()
    await mandou[1].volta('ok')
    expect(F.pelaMetade(HOJE)).toBe(true)
    const tres = janela(3)
    expect(tres.texto).toBe('sopa')
    tres.registrar()
    janela(4).escrever('bolo').registrar()
    await mandou[3].volta('ok')
    expect([rascunho(), F.pelaMetade(HOJE)]).toEqual([undefined, false])
    await mandou[2].volta(null)
    expect([F.pelaMetade(HOJE), janela(5).texto]).toEqual([true, 'sopa'])
    expect(mandou[2].dados.id).toBe(mandou[0].dados.id)
  })
  it('escreveu mais na mesma janela: ela fica com o que escreveu, e registrar de novo atualiza a mesma refeição', async () => {
    janela(1).escrever('arroz').registrar()
    janela(1).escrever('arroz e feijão')
    await mandou[0].volta('ok')
    expect([rascunho(), tela.e.janela]).toEqual(['arroz e feijão', { n: 1 }])
    janela(1).registrar()
    await mandou[1].volta('ok')
    expect([saiu(), ids(), rascunho(), tela.e.janela]).toEqual([['arroz', 'arroz e feijão'], 1, undefined, null])
  })
  it('fechou com mais coisa escrita e a gravação voltou: continuar e completar muda a mesma, sem somar a comida duas vezes', async () => {
    janela(1).escrever('sopa').registrar()
    janela(1).escrever('sopa e pão')
    await mandou[0].volta('ok')
    janela(2).escrever('sopa, pão e suco').registrar()
    expect([saiu(), ids()]).toEqual([['sopa', 'sopa, pão e suco'], 1])
    await mandou[1].volta('ok')
    janela(3).escrever('bolo').registrar()
    await mandou[2].volta('ok')
    expect(ids()).toBe(2)
    janela(4).escrever('café').registrar()
    janela(4).escrever('café e pão')
    janela(5).escrever('café, pão e queijo').registrar()     // e com a primeira ainda no ar também
    await mandou[3].volta('ok')
    await mandou[4].volta('ok')
    expect([saiu().slice(3), ids(), rascunho()]).toEqual([['café', 'café, pão e queijo'], 3, undefined])
  })
  /** O servidor gravou: a refeição entra no diário que a tela vê. */
  const gravou1 = async k => { const { dia, id, ...r } = mandou[k].dados; tela.e.diario.refeicoes = [...tela.e.diario.refeicoes.filter(x => x.id !== id), { id, dia, ...r }]; await mandou[k].volta('ok') }
  it('fechou com mais coisa escrita e ela já está no diário: a próxima começa em branco, e o que sobrou espera na edição dela', async () => {
    janela(1).escrever('arroz').registrar()
    janela(1).escrever('arroz e suco')
    await gravou1(0)
    const { id } = mandou[0].dados
    expect([F.pelaMetade(HOJE), F.porSalvar(id, HOJE)]).toEqual([false, true])
    const outra = janela(2, undefined, 'jantar')
    expect(outra.texto).toBe('')
    outra.escrever('sopa').registrar()
    await gravou1(1)
    expect([saiu(), ids()]).toEqual([['arroz', 'sopa'], 2])
    const dela = janela(3, id)
    expect(dela.texto).toBe('arroz e suco')
    dela.registrar()
    await gravou1(2)
    expect([mandou[2].dados.id, F.porSalvar(id, HOJE), janela(4, id).texto]).toEqual([id, false, 'arroz e suco'])
  })
  it('a resposta se perdeu, mas a refeição está no diário: ela não volta como rascunho, e outra não passa por cima dela', async () => {
    janela(1).escrever('sopa').registrar()
    await mandou[0].volta(null)
    expect(F.pelaMetade(HOJE)).toBe(true)
    tela.e.diario.refeicoes = [mandou[0].dados]                // a conferida trouxe
    expect([F.pelaMetade(HOJE), F.porSalvar(mandou[0].dados.id, HOJE)]).toEqual([false, false])
    const outra = janela(2)
    expect(outra.texto).toBe('')
    outra.escrever('pudim').registrar()
    expect(ids()).toBe(2)
  })
  it('tocou em Jantar com o almoço no ar, já com mais coisa escrita: são duas, e se o almoço falhar ele volta inteiro', async () => {
    for (const falha of [false, true]) {
      ponte.esquecerTudo()
      mandou = []
      tela.e.diario.refeicoes = []
      janela(1).escrever('arroz').registrar()
      janela(1).escrever('arroz e suco')
      const jantar = janela(2, undefined, 'jantar')
      expect(jantar.texto).toBe('')
      jantar.escrever('sopa').registrar()
      expect([saiu(), ids()]).toEqual([['arroz', 'sopa'], 2])
      await (falha ? mandou[0].volta(null) : gravou1(0))
      expect(rascunho()).toBe('sopa')
      await gravou1(1)
      expect(F.pelaMetade(HOJE)).toBe(falha)
      if (falha) expect(janela(3).texto).toBe('arroz e suco')
      else expect(janela(3, mandou[0].dados.id).texto).toBe('arroz e suco')
    }
  })
  it('a que falhou espera enquanto há um formulário aberto no lugar dela: escrever ou cancelar ali não a apaga', async () => {
    for (const cancela of [false, true]) {
      ponte.esquecerTudo()
      mandou = []
      tela.e.diario.refeicoes = []
      janela(1).escrever('almoço').registrar()
      janela(2, undefined, 'jantar').escrever('sopa').registrar()
      await mandou[0].volta(null)
      const tres = janela(3)                                  // reaberta com o jantar ainda no ar
      expect(tres.texto).toBe('sopa')
      const jantar = R.lerRascunho(CHAVE)
      tela.e.diario.refeicoes = [mandou[1].dados]
      await mandou[1].volta('ok')
      if (cancela) tres.cancelar()
      else R.guardarRascunho(CHAVE, { ...jantar, id: 'outra', descricao: 'sopa e pão' })   // com a janela aberta, sem desenhar de novo
      expect(F.pelaMetade(HOJE)).toBe(true)
      if (!cancela) {                                         // trocou o texto do jantar já gravado: é outra, e a vez é dela
        const quatro = janela(4)
        expect(quatro.texto).toBe('sopa e pão')
        quatro.cancelar()
      }
      expect(janela(5).texto).toBe('almoço')
    }
  })
  it('Desfazer de uma refeição com a edição pela metade: o que se escreveu volta a ser de uma nova', async () => {
    janela(1).escrever('base').registrar()
    tela.e.diario.refeicoes = [mandou[0].dados]
    await mandou[0].volta('ok')
    const { id } = mandou[0].dados
    janela(2, id).escrever('base e o que veio depois')
    expect(F.porSalvar(id, HOJE)).toBe(true)
    tela.e.diario.refeicoes = []
    expect([F.pelaMetade(HOJE), janela(3).texto]).toEqual([true, 'base e o que veio depois'])
  })
  describe('o alimento sendo cadastrado e a busca são da refeição em que se abriram', () => {
    const BOLO = { ...{ nome: 'Bolo', kcal: '321', prot: '', carb: '', gord: '', porcao: '', porcaoG: '' }, novo: 'c1' }
    const detalhe = () => desenhados.findLast(([, p]) => 'receber' in p)[1]
    const gravada = { id: 'r8', dia: HOJE, hora: '12:30', tipo: 'almoco', descricao: 'arroz', porcao: 'normal', qualidade: null, itens: [] }
    beforeEach(() => { tela.e.diario.refeicoes = [gravada] })
    it('salvar ou cancelar outra refeição não o leva, e ele não aparece dentro dela', () => {
      janela(1).escrever('almoço')
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), detalhar: true, cadastro: BOLO })
      const outra = janela(2, 'r8')
      expect(R.lerRascunho(`ali-ref:r8:${HOJE}`)).toBe(undefined)
      outra.cancelar()
      janela(3)
      expect(detalhe().f.cadastro).toEqual(BOLO)
    })
    it('só ele escrito já é uma refeição pela metade, e não vai na gravação', () => {
      janela(1)
      expect(F.pelaMetade(HOJE)).toBe(false)
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), detalhar: true, cadastro: { ...BOLO, nome: '', kcal: '' } })
      expect(F.pelaMetade(HOJE)).toBe(false)                 // aberto e em branco não é nada
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), cadastro: BOLO, busca: 'pão', descricao: 'café' })
      expect(F.pelaMetade(HOJE)).toBe(true)
      janela(2).registrar()
      expect(mandou).toHaveLength(0)                         // registrar agora jogaria o alimento fora sem dizer
      expect(F.faltaNaRefeicao(R.lerRascunho(CHAVE))).toMatchObject({ campo: 'cadastro' })
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), detalhar: false })
      janela(2).registrar()                                  // com o detalhe fechado a tela já diz que ele fica de fora
      expect(mandou[0].dados).not.toHaveProperty('cadastro')
      expect(mandou[0].dados).not.toHaveProperty('busca')
    })
    it('começado enquanto a refeição ainda gravava: a resposta não o leva, e ele espera na edição dela', async () => {
      janela(1).escrever('marmita').registrar()
      janela(2)
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), detalhar: true, cadastro: BOLO })
      const { id } = R.lerRascunho(CHAVE)
      tela.e.diario.refeicoes = [gravada, mandou[0].dados]
      await mandou[0].volta('ok')
      expect(janela(3).texto).toBe('')                       // a nova é outra
      expect(R.lerRascunho(`ali-ref:${id}:${HOJE}`)).toMatchObject({ descricao: 'marmita', cadastro: { nome: 'Bolo' } })
      expect(F.porSalvar(id, HOJE)).toBe(true)
    })
    it('a refeição deixou de existir: o que se escreve depois na edição, ou o alimento pela metade, volta como uma nova', () => {
      const chave = `ali-ref:r8:${HOJE}`
      R.guardarRascunho(chave, { ...F.refeicaoGravada(gravada), id: 'r8', detalhar: true })
      janela(1, 'r8')
      const d = detalhe()                                    // a janela segue aberta, e a refeição some por baixo dela
      const mudar = fazer => { d.mudar(fazer); R.useRascunho('nenhum', null) }      // o desenho seguinte, que aplica a mudança
      tela.e.diario.refeicoes = []
      mudar(x => ({ ...x, descricao: 'arroz e mais' }))
      expect(F.pelaMetade(HOJE)).toBe(true)
      mudar(x => ({ ...x, descricao: 'arroz' }))
      expect(F.pelaMetade(HOJE)).toBe(false)                 // voltou ao que era: nada a perder
      tela.e.diario.refeicoes = [gravada]
      mudar(x => ({ ...x, cadastro: BOLO }))
      expect(F.pelaMetade(HOJE)).toBe(false)                 // é da edição, que ainda existe
      tela.e.diario.refeicoes = []
      expect(F.pelaMetade(HOJE)).toBe(true)
      janela(3)
      expect(R.lerRascunho(CHAVE)).toMatchObject({ descricao: 'arroz', cadastro: { nome: 'Bolo' } })
      expect(R.lerRascunho(chave)).toBe(undefined)
    })
    it('a janela fechou antes de ele ser guardado: entra na refeição que ficou no rascunho, e em nenhuma outra', () => {
      const alimento = { id: 'c1', nome: 'Bolo', kcal: 321, prot: 0, carb: 0, gord: 0, porcoes: [] }
      janela(1).escrever('almoço')
      R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), detalhar: true, cadastro: BOLO })
      expect(I.somarItem([], alimento, 100)).toHaveLength(1)
      const { id } = R.lerRascunho(CHAVE)
      const entra = x => ({ ...x, itens: I.somarItem(x.itens, alimento, 100), cadastro: null })
      F.receberFechada(CHAVE, id, entra)
      expect(R.lerRascunho(CHAVE)).toMatchObject({ descricao: 'almoço', cadastro: null, itens: [{ nome: 'Bolo' }] })
      F.receberFechada(CHAVE, 'outra', entra)
      expect(R.lerRascunho(CHAVE).itens).toHaveLength(1)
    })
  })
  it('escreveu e apagou tudo, ou só abriu e fechou o detalhe: não há nada para continuar', () => {
    janela(1).escrever('a')
    expect(F.pelaMetade(HOJE)).toBe(true)
    janela(1).escrever('')
    expect(F.pelaMetade(HOJE)).toBe(false)
    R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), hora: '03:15' })
    expect(F.pelaMetade(HOJE)).toBe(true)                    // a hora escolhida é dela
  })
  it('Desfazer, ou apagar, sem nada escrito a mais: a refeição não volta como uma nova', async () => {
    janela(1).escrever('base').registrar()
    tela.e.diario.refeicoes = [mandou[0].dados]
    await mandou[0].volta('ok')
    const { id } = mandou[0].dados
    janela(2, id).escrever('base!')
    janela(2, id).escrever('base')
    tela.e.diario.refeicoes = []
    expect([F.pelaMetade(HOJE), janela(3).texto]).toEqual([false, ''])
  })
  it('as gramas vão com duas casas, como o servidor as guarda: a que volta é a mesma', () => {
    expect(I.paraServidor([{ nome: 'Banana', gramas: 33.333, txt: '33,333' }])).toEqual([{ nome: 'Banana', gramas: 33.33 }])
  })
  it('almoço no ar, Jantar aberto e fechado sem escrever nada: se o almoço falhar, continuar abre o almoço', async () => {
    janela(1).escrever('arroz').registrar()
    expect(janela(2, undefined, 'jantar').texto).toBe('')
    expect(F.pelaMetade(HOJE)).toBe(false)                   // um formulário em branco não é uma refeição pela metade
    await mandou[0].volta(null)
    expect(F.pelaMetade(HOJE)).toBe(true)
    expect(janela(3).texto).toBe('arroz')
    janela(3).registrar()
    expect(ids()).toBe(1)
  })
  it('a que falhou com o Jantar em branco aberto não toma o lugar do que se escreve nele', async () => {
    janela(1).escrever('arroz').registrar()
    expect(janela(2).texto).toBe('arroz')                      // o almoço continua no lugar dele
    expect(janela(3, undefined, 'jantar').texto).toBe('')
    await mandou[0].volta(null)
    R.guardarRascunho(CHAVE, { ...R.lerRascunho(CHAVE), descricao: 'sopa' })      // com a janela 3 ainda aberta
    janela(3).registrar()
    await gravou1(1)
    expect([saiu(), ids(), janela(4).texto]).toEqual([['arroz', 'sopa'], 2, 'arroz'])
  })
  it('Desfazer o registro devolve o que se tinha escrito a mais; apagar de propósito não', async () => {
    janela(1).escrever('base').registrar()
    janela(1).escrever('base e o resto')
    await gravou1(0)
    expect(janela(2).texto).toBe('')                         // o que sobrou foi para a edição dela
    const { id } = mandou[0].dados
    expect([F.pelaMetade(HOJE), F.porSalvar(id, HOJE)]).toEqual([false, true])
    tela.e.diario.refeicoes = []                               // Desfazer
    expect(F.pelaMetade(HOJE)).toBe(true)
    expect(janela(3).texto).toBe('base e o resto')
    R.largarRascunho(CHAVE)
    expect([F.pelaMetade(HOJE), janela(4).texto]).toEqual([false, ''])
  })
  it('sem resposta, com outra no lugar, e depois no diário: não volta como nova, e o que tem a mais vai para a edição', async () => {
    janela(1).escrever('arroz').registrar()
    janela(1).escrever('arroz e suco')
    janela(2, undefined, 'jantar').escrever('sopa')
    await mandou[0].volta(null)
    tela.e.diario.refeicoes = [mandou[0].dados]                // a conferida trouxe
    janela(3).registrar()
    await gravou1(1)
    expect(janela(4).texto).toBe('')
    expect([F.pelaMetade(HOJE), janela(5, mandou[0].dados.id).texto]).toEqual([false, 'arroz e suco'])
  })
  it('com alimentos, a refeição igual à gravada não tem mudanças por salvar: o servidor devolve os campos em outra ordem', () => {
    const item = { nome: 'Banana', gramas: 100, alimento: 'banana', kcal: 98, prot: 1.3, carb: 26, gord: 0.1 }
    const naOrdemDele = { nome: 'Banana', gramas: 100, kcal: 98, prot: 1.3, carb: 26, gord: 0.1, alimento: 'banana' }
    tela.e.diario.refeicoes = [{ id: 'r8', dia: HOJE, hora: '12:00', tipo: 'almoco', descricao: '', porcao: 'normal', qualidade: null, itens: [naOrdemDele] }]
    const meu = { id: 'r8', hora: '12:00', tipo: 'almoco', descricao: '', porcao: 'normal', qualidade: null, detalhar: true, itens: [{ ...item, txt: '100' }] }
    R.guardarRascunho(`ali-ref:r8:${HOJE}`, meu)
    expect(F.porSalvar('r8', HOJE)).toBe(false)
    R.guardarRascunho(`ali-ref:r8:${HOJE}`, { ...meu, itens: [{ ...item, gramas: 120, txt: '120' }] })
    expect(F.porSalvar('r8', HOJE)).toBe(true)
  })
  it('editar uma refeição criada há pouco muda a mesma, e não cria outra', async () => {
    janela(1).escrever('tapioca').registrar()
    await mandou[0].volta('ok')
    tela.e.diario.refeicoes = [mandou[0].dados]
    janela(2, mandou[0].dados.id).escrever('tapioca com queijo').registrar()
    expect([saiu(), ids()]).toEqual([['tapioca', 'tapioca com queijo'], 1])
  })
  it('saiu da conta com a refeição no ar: a falha não a devolve ao rascunho de quem entrou', async () => {
    janela(1).escrever('sopa').registrar()
    ponte.esquecerTudo()
    await mandou[0].volta(null)
    expect(rascunho()).toBe(undefined)
  })
  it('as metas e o perfil também ficam abertos, com o que se mudou depois', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})   // o React avisa que aqui não há tela para medir
    const casos = [[M.FormMetas, 'ali-metas', p => p.rotulo === 'Por quilo de peso', '41', '42'], [Q.FormPerfil, 'perfil', p => p.autoComplete === 'given-name', 'Bia', 'Beatriz']]
    for (const [Form, chave, ehCampo, um, dois] of casos) {
      const abrir = () => {
        desenhados.length = 0
        tela.e.janela = { n: 1 }
        renderToString(React.createElement(Form, { n: 1 }))
        const [, form] = desenhados.find(([t, p]) => t === 'form' && p.onSubmit)
        const [, campo] = desenhados.find(([, p]) => 'valor' in p && p.onChange && ehCampo(p))
        return { salvar: () => { form.onSubmit({ preventDefault() {} }) }, escrever: t => { campo.onChange(t); return abrir() } }
      }
      mandou = []
      abrir().escrever(um).salvar()
      abrir().escrever(dois)
      await mandou[0].volta('ok')
      expect(JSON.stringify(R.lerRascunho(chave)), chave).toContain(dois)
      expect(tela.e.janela, chave).toEqual({ n: 1 })
      abrir().salvar()
      await mandou[1].volta('ok')
      expect([JSON.stringify(mandou[1].dados).includes(dois), R.lerRascunho(chave), tela.e.janela], chave).toEqual([true, undefined, null])
      abrir().escrever(um).salvar()                            // mudou e voltou ao que mandou: não ficou nada de fora
      abrir().escrever(dois).escrever(um)
      await mandou[2].volta('ok')
      expect([R.lerRascunho(chave), tela.e.janela], chave).toEqual([undefined, null])
    }
  })
})

describe('uma gravação por vez, em todo formulário (interface/acao.js)', () => {
  /** O que um hook devolve, sem navegador: o que ele guarda entre um desenho e outro (a trava) continua valendo. */
  const usar = hook => { let x; renderToString(React.createElement(() => { x = hook(); return null })); return x }
  const lento = () => { let soltar; const f = vi.fn(() => new Promise(ok => { soltar = ok })); return { f, soltar: v => soltar(v) } }
  it('a segunda, com a primeira no ar, não sai; depois dela, sai', async () => {
    const [, rodar] = usar(A.useAcao)
    const { gravar } = usar(A.useGravar)
    for (const vez of [rodar, gravar]) {
      const a = lento()
      const [um, dois] = [vez(a.f), vez(a.f)]
      a.soltar('gravou')
      expect(await Promise.all([um, dois])).toEqual(['gravou', null])
      expect(a.f).toHaveBeenCalledTimes(1)
      expect(await vez(async () => 'outra')).toBe('outra')
    }
  })
  it('recusada, a trava solta: dá para tentar de novo', async () => {
    const [, rodar] = usar(A.useAcao)
    expect(await rodar(async () => { throw new Error('não deu') })).toBe(null)
    expect(await rodar(async () => 'agora foi')).toBe('agora foi')
    const { gravar } = usar(A.useGravar)
    expect(await gravar(async () => null)).toBe(null)
    expect(await gravar(async () => 'agora foi')).toBe('agora foi')
  })
  it('uma leitura não espera a gravação nem a destrava', async () => {
    const [, rodar] = usar(A.useAcao)
    const a = lento()
    const indo = rodar(a.f)
    expect(await rodar(async () => 'lido', { junto: true })).toBe('lido')
    expect(await rodar(async () => 'outra')).toBe(null)
    a.soltar('gravou')
    expect(await indo).toBe('gravou')
  })
})

describe('editar o perfil', () => {
  const f = { nome: ' Ana ', nascimento: '1990-05-10', sexo: 'F', alturaCm: '' }
  it('nome, nascimento e tabela são obrigatórios; a altura não', () => {
    expect(Q.faltaNoPerfil(f)).toBe(null)
    expect(Q.faltaNoPerfil({ ...f, nome: '  ' }).texto).toBe('Preencha o seu nome.')
    expect(Q.faltaNoPerfil({ ...f, nascimento: '' }).texto).toBe('Preencha a data de nascimento.')
    expect(Q.faltaNoPerfil({ ...f, sexo: '' }).texto).toBe('Escolha a tabela de referência.')
    expect(Q.faltaNoPerfil({ ...f, alturaCm: '90' }).campo).toBe('altura')
  })
  it('vai aparado, e altura em branco vai como nula', () => {
    expect(Q.paraEnviar(f)).toEqual({ nome: 'Ana', nascimento: '1990-05-10', sexo: 'F', alturaCm: null })
  })
})

describe('o que se toca no meio de uma frase', () => {
  it('o link para Ajustes, iPhone tem 44 px de área de toque: a letra (21 px) mais 12 para cada lado', () => {
    const css = readFileSync(new URL('../src/interface/areas/perfil/estilo.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.pf-link \{ position: relative;/)
    const [, y] = /\.pf-link::after \{ content: ''; position: absolute; inset: -(\d+)px/.exec(css)
    expect(Number(y)).toBeGreaterThanOrEqual(12)
  })
})
