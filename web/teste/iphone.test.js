// GUARDA DO IPHONE (docs/iphone.md). O que se vê no aparelho quem confere é ferramentas/iphone/roteiro.mjs, que abre
// cada tela em oito tamanhos de iPhone. Aqui ficam as regras que dá para ler no código, para ninguém desfazer sem ver:
// recuos, altura, :hover, rolagem presa em gráfico, o PC fora das regras do celular, e a leitura dos gráficos com o dedo.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { abrirNoSegundoToque, aoSairComMouse, eventosDeLeitura, fingirPonteiro, paraToque } from '../src/interface/toque.js'
import { rotulosAEsconder } from '../src/interface/eixos.js'
import { CELULAR } from '../src/interface/movimento.js'
import { PERGUNTAS } from '../src/interface/rotas.js'
import { entregarArquivo } from '../src/nucleo/arquivo.js'

const SRC = join(import.meta.dirname, '..', 'src')
const CSS = readdirSync(SRC, { recursive: true }).map(String).filter(f => f.endsWith('.css')).map(f => f.replace(/\\/g, '/'))
const ler = f => readFileSync(join(SRC, f), 'utf8')
const semComentario = t => t.replace(/\/\*[\s\S]*?\*\//g, '')

/** Os blocos de primeiro nível de um CSS: [{ antes: 'seletor ou @regra', corpo }] */
function blocos(texto) {
  const t = semComentario(texto)
  const saida = []
  let i = 0
  while (i < t.length) {
    const abre = t.indexOf('{', i)
    if (abre < 0) break
    let nivel = 1, j = abre + 1
    while (j < t.length && nivel) { if (t[j] === '{') nivel++; else if (t[j] === '}') nivel--; j++ }
    saida.push({ antes: t.slice(i, abre).trim(), corpo: t.slice(abre + 1, j - 1) })
    i = j
  }
  return saida
}
/** Todas as regras, também as de dentro de @media: [{ antes: seletor, corpo }] */
const regras = texto => blocos(texto).flatMap(b => (b.antes.startsWith('@media') ? blocos(b.corpo) : [b]))
/** O texto de um CSS sem os blocos `@media (hover: hover) { ... }`. */
function semHover(texto) {
  let t = semComentario(texto)
  for (;;) {
    const i = t.indexOf('@media (hover: hover)')
    if (i < 0) return t
    let j = t.indexOf('{', i) + 1, nivel = 1
    while (j < t.length && nivel) { if (t[j] === '{') nivel++; else if (t[j] === '}') nivel--; j++ }
    t = t.slice(0, i) + t.slice(j)
  }
}

describe('iPhone: regras que o código cumpre', () => {
  const EM_PE = '@media (max-width: 640px)'
  const DEITADO = '@media (max-height: 500px) and (hover: none) and (pointer: coarse)'
  const OS_DOIS = '@media (max-width: 640px), (max-height: 500px) and (hover: none) and (pointer: coarse)'
  const DEDO = '@media (max-width: 640px), (hover: none) and (pointer: coarse)'                      // o iPad inclusive

  it('os recuos do aparelho passam só por --sat, --sar, --sab e --sal', () => {
    for (const f of CSS) {
      const usos = [...semComentario(ler(f)).matchAll(/env\(/g)].length
      expect(usos, f).toBe(f === 'casca-app.css' ? 4 : 0)
    }
    const raiz = blocos(ler('casca-app.css')).find(b => b.antes === ':root')
    for (const v of ['--sat: env(safe-area-inset-top, 0px)', '--sar: env(safe-area-inset-right, 0px)', '--sab: env(safe-area-inset-bottom, 0px)', '--sal: env(safe-area-inset-left, 0px)']) {
      expect(raiz.corpo).toContain(v)
    }
  })

  it('iphone.css só tem regra dentro das consultas do celular: o PC não muda', () => {
    const permitidas = [EM_PE, DEITADO, OS_DOIS, '@media (max-width: 391px)', '@media (max-width: 351px)', DEDO]
    const b = blocos(ler('interface/iphone.css'))
    expect(b.length).toBeGreaterThan(3)
    for (const { antes } of b) expect(permitidas, antes).toContain(antes)
    // a consulta do JavaScript (movimento.js) é a mesma do CSS
    expect(`@media ${CELULAR}`).toBe(OS_DOIS)
    // a janela do aplicativo do PC não chega a nenhuma delas: mínimo de 420 × 640, com mouse
    const janela = readFileSync(join(SRC, '..', '..', 'app', 'launcher.py'), 'utf8')
    expect(janela).toMatch(/min_size=\(420, 640\)/)
  })

  it('iphone.css mede a tela em dvh (acompanha as barras do Safari e o teclado), nunca em vh', () => {
    expect(semComentario(ler('interface/iphone.css'))).not.toMatch(/\d(?:vh|svh|lvh)\b/)
    expect(semComentario(ler('interface/iphone.css'))).toContain('100dvh')
  })

  it('iphone.css é o último estilo a entrar: vence as regras de mesma força', () => {
    const imports = [...readFileSync(join(SRC, 'main.jsx'), 'utf8').matchAll(/^import '(.+\.css)'/gm)].map(m => m[1])
    expect(imports.at(-1)).toBe('./interface/iphone.css')
  })

  it('todo :hover mora em @media (hover: hover): no toque, nada fica "aceso" depois do dedo sair', () => {
    for (const f of CSS) expect(semHover(ler(f)), f).not.toContain(':hover')
  })

  it('nenhum gráfico prende a rolagem da página', () => {
    for (const f of CSS) expect(semComentario(ler(f)), f).not.toMatch(/touch-action:\s*none/)
    expect(semComentario(ler('interface/estilo/graficos.css'))).toMatch(/\.g svg \{[^}]*touch-action: pan-y/)
    expect(semComentario(ler('interface/iphone.css'))).toMatch(/\.g svg \{[^}]*touch-action: pan-y/)
  })

  it('os gráficos ouvem o ponteiro (dedo e mouse), não só o mouse', () => {
    const telas = readdirSync(join(SRC, 'interface'), { recursive: true }).map(String).filter(f => f.endsWith('.jsx') && !f.includes('moldura'))
    for (const f of telas) expect(readFileSync(join(SRC, 'interface', f), 'utf8'), f).not.toMatch(/onMouse(Move|Leave|Enter|Over|Down)=/)
  })

  it('campo de digitar tem 16 px no celular e a página pode ser ampliada', () => {
    expect(semComentario(ler('interface/iphone.css'))).toMatch(/\.p-perguntas input, \.p-perguntas textarea \{ font-size: 16px; \}/)
    // nenhuma regra mais forte volta a encolher o que se digita: letra de campo só em var(--corpo) (16,5 px no celular) ou de 16 px para cima
    for (const f of CSS) {
      for (const { antes, corpo } of regras(ler(f))) {
        if (!/\b(input|textarea)\b/.test(antes)) continue
        for (const m of corpo.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)) expect(Number(m[1]), `${f}: ${antes}`).toBeGreaterThanOrEqual(16)
      }
    }
    const pagina = readFileSync(join(SRC, '..', 'index.html'), 'utf8')
    expect(pagina).toContain('viewport-fit=cover')
    expect(pagina).not.toMatch(/user-scalable|maximum-scale/)
  })

  it('os dias dos dois calendários têm 44 px de largura até no iPhone de 320', () => {
    const css = semComentario(ler('interface/iphone.css'))
    const [, largura, recuo] = /\.dt-pop \{ width: min\((\d+)px, 100dvw\); padding: \d+px (\d+)px/.exec(css)
    expect((Math.min(320, Number(largura)) - 2 * Number(recuo)) / 7).toBeGreaterThanOrEqual(44)
    expect(css).toMatch(/\.dt-grade \{ gap: 0; \}/)
    // escolher o dia: a grade avança sobre o recuo da folha, que é de 18 px de cada lado
    const [, avanco] = /\.z-mes-g \{ gap: 0; margin-inline: -(\d+)px; \}/.exec(blocos(css).find(b => b.antes === '@media (max-width: 351px)').corpo)
    expect((320 - 36 + 2 * Number(avanco)) / 7).toBeGreaterThanOrEqual(44)
  })

  it('o que se toca tem 44 px também no iPad, em pé (as abas) e deitado, quando ele tem a forma do computador', () => {
    const dedo = regras(blocos(ler('interface/iphone.css')).find(b => b.antes === DEDO).corpo)
    const alto = sel => Math.max(0, ...dedo.filter(b => b.antes.split(',').some(s => s.trim() === `.p-perguntas${sel}`)).map(b => Number((/(?:min-height|--alto): (\d+)px/.exec(b.corpo) || [])[1] || 0)))
    // `--alto` é a altura dos botões, dos campos, das setas dos treinos e do que mais não está nesta lista
    for (const s of ['.pc', ' .z-seg button', ' .z-fichas button', ' .dn button', ' .conta button', ' .ot-a button', ' .z-mes-g button', ' .dt-op', ' .z-recado button', ' .aj-fora']) {
      expect(alto(s), s).toBeGreaterThanOrEqual(44)
    }
  })

  it('o seletor que não cabe avisa: com o dedo a ponta se desfaz, com o mouse (que não corre de lado) as opções descem de linha', () => {
    const css = ler('interface/estilo/controles.css')
    expect(css).toMatch(/\.z-seg\[data-depois\] \{ --depois: \d+px; \}/)
    expect(css).toMatch(/\.z-seg:is\(\[data-antes\], \[data-depois\]\) \{[^}]*mask-image/)
    expect(blocos(css).find(b => b.antes === '@media (hover: hover)').corpo).toContain('.p-perguntas .z-seg { flex-wrap: wrap; }')
    expect(ler('interface/controles.jsx')).toMatch(/onScroll=\{ev => marcarPontas\(ev\.currentTarget\)\}/)
  })

  it('o app são onze perguntas, e a lista não ganha item: agentes moram na conversa, avisos em Ajustes (regra do dono)', () => {
    expect(PERGUNTAS.map(p => p[0])).toEqual(['hoje', 'doente', 'dormi', 'horario', 'coracao', 'treinar', 'evoluindo', 'falta', 'comi', 'idade', 'mudou'])
    const casca = ler('interface/index.jsx')
    expect(casca).toMatch(/const LUGARES = \[\['perfil', 'Sobre mim'\], \['iphone', 'Ajustes'\]\]/)
  })

  it('com uma janela aberta o recado fica no lugar do título dela: não chega ao X nem ao corpo, onde estão os botões e os campos', () => {
    const css = semComentario(ler('interface/estilo/janelas.css'))
    const pe = regras(css).find(b => b.antes === 'html.zh-janela-aberta .p-perguntas.estreita .z-pe').corpo
    const [, cima, direita, baixo] = /\.z-jan-folha \.z-jan-j > header \{ padding: (\d+)px calc\(var\(--dir\) \+ (\d+)px\) (\d+)px/.exec(css).map(Number)
    const x = Number(/\.z-fechar \{\s*width: (\d+)px; height: \1px;/.exec(semComentario(ler('interface/estilo/controles.css')))[1])
    // o fim dele, contado do alto da folha, fica dentro do cabeçalho; e a ponta direita, antes do X
    expect(css).toMatch(/\.z-jan-folha \.z-jan-j \{[^}]*anchor-name: --janela;/)
    expect(Number(/bottom: calc\(anchor\(--janela top\) - (\d+)px\)/.exec(pe)[1])).toBeLessThanOrEqual(cima + x + baixo)
    expect(Number(/right: calc\(max\(var\(--lado\), var\(--sar\)\) \+ (\d+)px\)/.exec(pe)[1])).toBeGreaterThan(direita + x)
    // sem anchor() (antes do iOS 26): o alto da tela, onde está o cabeçalho da folha mais alta
    const folga = Number(/max-height: calc\(100% - var\(--sat\) - (\d+)px\)/.exec(css)[1])
    expect(Number(/bottom: calc\(100% - var\(--topo-visivel, 0px\) - var\(--sat\) - (\d+)px\); bottom: calc\(anchor/.exec(pe)[1])).toBeLessThanOrEqual(folga + cima + x + baixo)
    // em 320 px sobram 95 do alto da tela ao pé do título: cabem quatro linhas de erro, com o recuo de 4 em cima e embaixo
    const [, letra, linha] = /\.estreita \.z-recado span \{ font-size: (\d+)px; line-height: ([\d.]+); \}/.exec(css).map(Number)
    expect(4 * letra * linha + 8).toBeLessThanOrEqual(95)
    // o recuo do recorte entra uma vez só: a folha centrada já abre longe dele, e por dentro vai apenas o que faltar
    expect(css).toMatch(/\.z-jan-folha \{\s*--fora: max\(0px, \(100vw - 720px\) \/ 2\); --esq: max\(0px, var\(--sal\) - var\(--fora\)\); --dir: max\(0px, var\(--sar\) - var\(--fora\)\);/)
    expect(css).not.toMatch(/\.z-jan-folha \.[^{]*\{[^}]*var\(--sa[lr]\)/)
    // e a folha tem no telefone deitado e na janela larga a largura com que o recado conta
    expect(Number(/\.z-jan-folha \.z-jan-j \{[^}]*max-width: (\d+)px/.exec(css)[1])).toBe(Number(/--lado: max\(0px, \(100% - (\d+)px\) \/ 2\)/.exec(pe)[1]))
  })

  it('onde não há barra de perguntar o recado desce até a beira, e o fim da página rola até ficar livre dele', () => {
    const css = semComentario(ler('interface/estilo/janelas.css'))
    expect(css).toContain('.p-perguntas.estreita:not(:has(.fo-p)) .z-pe { bottom: calc(12px + var(--sab) + var(--teclado, 0px)); }')
    // o recado de uma linha tem 52 px. No início também: "Sobre mim" e "Ajustes" são a última linha da página
    expect(Number(/\.estreita:where\(:has\(\.z-recado > div\)\) \{ padding-bottom: (\d+)px; \}/.exec(css)[1])).toBeGreaterThanOrEqual(12 + 52)
    const folga = sel => Number(regras(css).find(b => b.antes === `.p-perguntas.estreita${sel}`).corpo.match(/padding-bottom: (\d+)px/)[1])
    expect(folga(':has(.z-velha):has(.z-recado > div)')).toBeGreaterThanOrEqual(folga(':has(.z-velha)') + 8 + 52)   // os dois empilhados
  })

  it('o anel de foco aparece inteiro: na lista de perguntas e nos seletores, que cortam o que passa da borda, e no que chega pelo pé', () => {
    const regra = (arq, sel) => regras(semComentario(ler(arq))).find(b => b.antes.split(',').map(s => s.trim()).includes(sel)).corpo
    const fora = c => Number(/outline-offset: (-?\d+)px/.exec(c)[1])
    const grosso = Number(/outline: (\d+)px/.exec(regra('interface/estilo/base.css', '.p-perguntas :focus-visible'))[1])
    expect(fora(regra('interface/estilo/casca.css', '.p-perguntas aside li button:focus-visible')) + grosso).toBeLessThanOrEqual(0)
    const seg = regra('interface/estilo/controles.css', '.p-perguntas .z-seg')
    expect(fora(regra('interface/estilo/controles.css', '.p-perguntas .z-seg button:focus-visible')) + grosso).toBeLessThanOrEqual(Number(/ padding: (\d+)px/.exec(seg)[1]))
    // o gráfico tem o anel mais afastado: 4 + 2. Quem rola para um pouco antes da borda, na página, na janela e no telefone
    for (const [arq, sel] of [['interface/estilo/base.css', '.p-perguntas .rola'], ['interface/estilo/janelas.css', '.p-perguntas .z-jan-c']]) {
      expect(Number(/scroll-padding-block: (\d+)px/.exec(regra(arq, sel))[1]), arq).toBeGreaterThanOrEqual(6)
    }
    expect(ler('interface/estilo/casca.css')).toMatch(/html:has\(\.p-perguntas\.estreita\) \{ scroll-padding: calc\(var\(--sat\) \+ 66px\) 0 calc\(var\(--sab\) \+ 8px\); \}/)
  })

  it('"Reduzir movimento" desliga as transições; uma duração mínima ligaria a de tudo, e o campo tocado ficava atrás do teclado', () => {
    const [regra] = blocos(blocos(ler('interface/estilo/base.css')).find(b => b.antes.includes('prefers-reduced-motion')).corpo)
    expect(regra.antes).toBe('.p-perguntas *, .p-perguntas *::before, .p-perguntas *::after')
    expect(regra.corpo).toContain('transition: none !important;')
    expect(regra.corpo).toContain('animation-iteration-count: 1 !important;')
    expect(regra.corpo).not.toContain('transition-duration')
  })

  it('o Safari recorta pelo canto arredondado o rótulo que passa da borda do gráfico: o desenho não tem canto', () => {
    const doDesenho = regras(ler('interface/estilo/graficos.css')).filter(b => /\.g svg$/.test(b.antes))
    expect(doDesenho.length).toBeGreaterThan(0)
    for (const b of doDesenho) expect(b.corpo).not.toContain('border-radius')
  })

  it('o link no meio da frase tem 44 px de altura para o dedo, sem mexer na linha', () => {
    const css = regras(ler('interface/areas/idade/estilo.css'))
    const link = css.find(b => b.antes === '.p-perguntas .b-fat a, .p-perguntas .b-como a').corpo
    expect(2 * Number(/padding: (\d+)px 0;/.exec(link)[1]) + 19).toBeGreaterThanOrEqual(44)    // 19: a altura das letras no menor corpo
    expect(link).not.toMatch(/display|line-height/)                    // em linha, o recuo de cima e de baixo não empurra nada
    expect(link).toContain('position: relative;')                      // no Safari a linha de baixo cobriria a área que cresceu
    // os links de Ajustes, Sobre, um embaixo do outro: cada linha tem a altura do seu
    const ficha = semComentario(ler('interface/areas/ajustes/estilo.css'))
    const [, alto, sai] = /\.estreita \.aj-fora \{[^}]*min-height: (\d+)px; margin: -(\d+)px 0;/.exec(ficha).map(Number)
    expect(alto).toBeGreaterThanOrEqual(44)
    expect(Number(/\.estreita \.aj-ficha > div \{ padding: (\d+)px 0; \}/.exec(ficha)[1])).toBeGreaterThanOrEqual(sai)
  })

  it('deitado, três medidas por linha só quando elas enchem as linhas: nenhuma fica sozinha', () => {
    const deitado = blocos(blocos(ler('interface/iphone.css')).find(b => b.antes === DEITADO).corpo).filter(b => b.antes.includes('.b-meds'))
    expect(deitado.map(b => b.antes)).toEqual(['.p-perguntas.estreita .b-meds:has(> :nth-child(3n):last-child)'])
  })

  it('no celular quem rola é a página, e o que fica preso no pé sobe com o teclado', () => {
    const base = semComentario(ler('interface/estilo/base.css'))
    expect(base).toMatch(/\.p-perguntas\.estreita \{[^}]*position: relative;[^}]*overflow: visible;[^}]*min-height: 100dvh;/)
    expect(semComentario(ler('interface/estilo/casca.css'))).toMatch(/\.fo-p \{[^}]*position: fixed;[^}]*bottom: var\(--teclado, 0px\)/)
    expect(semComentario(ler('interface/estilo/janelas.css'))).toMatch(/\.z-jan \{ position: fixed; inset: var\(--topo-visivel, 0px\) 0 var\(--teclado, 0px\)/)
  })
})

describe('gráfico lido com o dedo', () => {
  beforeEach(() => fingirPonteiro('mouse'))

  it('com mouse, o clique abre na hora', () => {
    const abrir = vi.fn()
    expect(abrirNoSegundoToque('g:3', abrir)).toBe(true)
    expect(abrir).toHaveBeenCalledTimes(1)
  })

  it('com o dedo, o primeiro toque só lê; o segundo no mesmo ponto abre', () => {
    fingirPonteiro('touch')
    const abrir = vi.fn()
    expect(abrirNoSegundoToque('g:3', abrir)).toBe(false)
    expect(abrir).not.toHaveBeenCalled()
    expect(abrirNoSegundoToque('g:4', abrir)).toBe(false)        // outro ponto: lê de novo, não abre
    expect(abrirNoSegundoToque('h:4', abrir)).toBe(false)        // mesmo índice em OUTRO gráfico também não abre
    expect(abrirNoSegundoToque('h:4', abrir)).toBe(true)
    expect(abrir).toHaveBeenCalledTimes(1)
    expect(abrirNoSegundoToque('h:4', abrir)).toBe(false)        // depois de abrir, recomeça
  })

  it('o mouse que sai apaga a leitura; o dedo que levanta deixa a leitura na tela', () => {
    const apagar = vi.fn()
    aoSairComMouse(apagar)({ pointerType: 'touch' })
    aoSairComMouse(apagar)({ pointerType: 'pen' })
    expect(apagar).not.toHaveBeenCalled()
    aoSairComMouse(apagar)({ pointerType: 'mouse' })
    expect(apagar).toHaveBeenCalledTimes(1)
  })

  it('os eventos de um gráfico: mover lê; clicar lê e abre conforme o ponteiro', () => {
    const lidos = [], abertos = []
    const ev = eventosDeLeitura('g', e => { lidos.push(e.i); return e.i }, () => lidos.push('apagou'), k => abertos.push(k))
    ev.onPointerMove({ i: 2 })
    ev.onClick({ i: 2 })
    expect(abertos).toEqual([2])                                  // mouse: abre o ponto sob o ponteiro
    fingirPonteiro('touch')
    ev.onClick({ i: 5 })
    expect(abertos).toEqual([2])                                  // dedo: leu o 5, não abriu
    expect(lidos.at(-1)).toBe(5)
    ev.onClick({ i: 5 })
    expect(abertos).toEqual([2, 5])
    ev.onClick({ i: -1 })                                         // fora de qualquer ponto: nada abre
    expect(abertos).toEqual([2, 5])
    ev.onPointerLeave({ pointerType: 'touch' })
    expect(lidos).not.toContain('apagou')
    // gráfico que só lê (sem dia para abrir) não quebra no clique
    expect(() => eventosDeLeitura('h', () => 1, () => {}).onClick({})).not.toThrow()
  })

  it('as frases falam em toque na tela de toque', () => {
    expect(paraToque('passe o mouse para ler · clique para abrir o dia')).toBe('toque para ler · toque de novo para abrir o dia')
    expect(paraToque('passe o mouse numa noite para ler · clique para abrir o dia')).toBe('toque numa noite para ler · toque de novo para abrir o dia')
    expect(paraToque('passe o cursor num glifo para ler · clique para abrir o dia')).toBe('toque num glifo para ler · toque de novo para abrir o dia')
    expect(paraToque('20 dez · passe o mouse para ler cada hora')).toBe('20 dez · toque para ler cada hora')
    expect(paraToque('um ponto por treino · clique para abrir')).toBe('um ponto por treino · toque para ler, de novo para abrir')
    expect(paraToque('média 141 bpm')).toBe('média 141 bpm')
    // nenhuma frase de gráfico fica falando em mouse: todas passam por paraToque ou têm a versão de toque ao lado (telaDeToque, useToque)
    const telas = readdirSync(join(SRC, 'interface'), { recursive: true }).map(String).filter(f => f.endsWith('.jsx'))
    for (const f of telas) {
      for (const linha of readFileSync(join(SRC, 'interface', f), 'utf8').split('\n')) {
        if (!/(passe o (mouse|cursor)|[cC]lique (para|abre|num))/.test(linha) || /^\s*(\/\/|\*|\/\*)/.test(linha)) continue
        expect(/[tT]oque/.test(linha), `${f}: ${linha.trim().slice(0, 90)}`).toBe(true)
      }
    }
  })
})

describe('rótulos de eixo que não se encavalam', () => {
  const c = (esq, larg, topo = 100) => ({ esq, dir: esq + larg, topo })
  it('rótulos que cabem ficam todos', () => {
    expect(rotulosAEsconder([c(0, 30), c(50, 30), c(100, 30)])).toEqual([])
  })
  it('quando se tocam, fica o mais recente (o da direita) e os que couberem a partir dele', () => {
    expect(rotulosAEsconder([c(0, 40), c(30, 40), c(60, 40), c(90, 40), c(120, 40)])).toEqual([1, 3])
  })
  it('linhas diferentes não se misturam, e um rótulo sozinho na linha nunca some', () => {
    expect(rotulosAEsconder([c(0, 40, 10), c(10, 40, 50), c(20, 40, 90)])).toEqual([])
    expect(rotulosAEsconder([c(0, 40, 100), c(20, 40, 101.5), c(200, 40, 300)])).toEqual([0])
  })
  it('lista vazia e ordem qualquer', () => {
    expect(rotulosAEsconder([])).toEqual([])
    expect(rotulosAEsconder([c(120, 40), c(0, 40), c(100, 40)])).toEqual([2])
  })
})

describe('a resposta no celular em pé', () => {
  it('a letra da resposta acompanha a largura do aparelho: "Pegue leve" cabe numa linha do SE ao Pro Max', () => {
    const css = semComentario(ler('interface/estilo/casca.css'))
    const [, grande, k] = /\.estreita \.faixa strong \{ font-size: min\((\d+)px, calc\(\(100vw - 44px\) \* (\.\d+)\)\)/.exec(css)
    for (const l of [320, 375, 390, 402, 430, 440]) expect(Math.min(Number(grande), (l - 44) * Number(k)) * 4.78).toBeLessThanOrEqual(l - 44)   // 4,78: a largura de "Pegue leve" em letras
  })
})

describe('"Baixar tudo": a folha de compartilhar no iPhone, o download no PC', () => {
  const arquivo = new Blob(['zip'], { type: 'application/zip' })
  let baixados
  beforeEach(() => {
    baixados = []
    vi.stubGlobal('document', { createElement: () => ({ click() { baixados.push(this.download) } }) })
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL() {} })
  })
  const nav = (share, aceita = true) => ({ canShare: () => aceita, share })

  it('no PC (sem toque) é o download de sempre', async () => {
    const share = vi.fn()
    expect(await entregarArquivo(arquivo, 'a.zip', { nav: nav(share), toque: false })).toBe(true)
    expect(baixados).toEqual(['a.zip'])
    expect(share).not.toHaveBeenCalled()
  })
  it('no iPhone o arquivo vai para a folha de compartilhar, com o nome certo', async () => {
    const share = vi.fn(async () => {})
    expect(await entregarArquivo(arquivo, 'a.zip', { nav: nav(share), toque: true })).toBe(true)
    expect(share.mock.calls[0][0].files[0].name).toBe('a.zip')
    expect(baixados).toEqual([])
  })
  it('fechar a folha não vira download nem erro', async () => {
    const share = vi.fn(async () => { throw Object.assign(new Error('fechou'), { name: 'AbortError' }) })
    expect(await entregarArquivo(arquivo, 'a.zip', { nav: nav(share), toque: true })).toBe(true)
    expect(baixados).toEqual([])
  })
  it('se o toque já venceu, o arquivo fica pronto para o próximo toque', async () => {
    const guardados = []
    const share = vi.fn(async () => { throw Object.assign(new Error('sem toque'), { name: 'NotAllowedError' }) })
    expect(await entregarArquivo(arquivo, 'a.zip', { nav: nav(share), toque: true, guardar: f => guardados.push(f.name) })).toBe(false)
    expect(guardados).toEqual(['a.zip'])
    expect(baixados).toEqual([])
  })
  it('onde não há folha, ou ela não aceita arquivo, vale o download', async () => {
    expect(await entregarArquivo(arquivo, 'a.zip', { nav: {}, toque: true })).toBe(true)
    expect(await entregarArquivo(arquivo, 'b.zip', { nav: nav(vi.fn(), false), toque: true })).toBe(true)
    const quebrada = vi.fn(async () => { throw new Error('outro erro') })
    expect(await entregarArquivo(arquivo, 'c.zip', { nav: nav(quebrada), toque: true })).toBe(true)
    expect(baixados).toEqual(['a.zip', 'b.zip', 'c.zip'])
  })
})
