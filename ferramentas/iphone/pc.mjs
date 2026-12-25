// O computador: fotografa cada tela em 1440 e 3840 de largura (e cada trecho do que rola), para olhar uma a uma, e acusa o
// que dá para medir sem olho (página que rola de lado, erro no console). Também compara duas levas de fotos ponto a ponto: é assim que se prova
// que uma mudança feita para o celular não mexeu no computador.
//
//   node ferramentas/iphone/pc.mjs --saida PASTA            fotografa (o servidor de conferência no ar, porta 8140)
//   node ferramentas/iphone/pc.mjs --comparar ANTES DEPOIS  diz quais fotos mudaram e em quantos pontos
//
// As fotos ficam fora do repositório. O relógio do navegador é fixo no "hoje" dos dados inventados.
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(process.env.ZAY_COMUM || new URL('../../../comum/', import.meta.url))
const { chromium } = require('playwright')
const arg = (nome, padrao) => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : padrao }
const TAMANHOS = [[1440, 900], [3840, 2160]]
const PERGUNTAS = ['', 'doente', 'dormi', 'horario', 'coracao', 'treinar', 'evoluindo', 'falta', 'comi', 'idade', 'mudou']
const ASSUNTOS = ['iphone', 'conta', 'seguranca', 'avisos', 'aparencia', 'ia', 'administracao', 'sobre']
const ROTAS = {
  dona: [...PERGUNTAS, 'perfil', ...ASSUNTOS], exagero: [...PERGUNTAS, 'perfil', 'avisos'],
  pouco: ['', 'dormi', 'mudou'], falha: ['', 'dormi', 'treinar'], vazia: [''], nova: [''], fora: [''],
}
/** Janelas abertas a partir de uma rota, pelo nome do botão (ou pelo seletor, se começar com ponto). */
const JANELAS = [['', 'Registrar', 'registrar'], ['', 'A conta inteira', 'nota'], ['', '.dn-d', 'calendario'], ['mudou', 'Todas as medidas', 'medidas'],
  ['comi', /Registrar refeição|Continuar a refeição/, 'refeicao'], ['dormi', '.z-info', 'guia'], ['perfil', 'Editar', 'perfil-editar']]

async function fotografar(saida) {
  const porta = arg('porta', '8140')
  const { base, hoje, sessoes } = JSON.parse(readFileSync(join(tmpdir(), `zay-health-iphone-${porta}`, 'sessoes.json'), 'utf8'))
  mkdirSync(saida, { recursive: true })
  const navegador = await chromium.launch({ channel: 'chrome' })
  const achados = []
  let fotos = 0
  for (const [l, a] of TAMANHOS) {
    for (const [conta, rotas] of Object.entries(ROTAS)) {
      const ctx = await navegador.newContext({ viewport: { width: l, height: a }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo',
        colorScheme: 'dark', reducedMotion: 'reduce', serviceWorkers: 'block', acceptDownloads: false })
      await ctx.clock.setFixedTime(new Date(`${hoje}T15:20:00-03:00`))
      if (conta !== 'fora') await ctx.addCookies([{ name: '__Host-zh', value: sessoes[conta], url: base.replace('http://', 'https://'), secure: true, httpOnly: true, sameSite: 'Lax' }])
      const pagina = await ctx.newPage()
      let onde = '', tocou = false
      pagina.on('pageerror', e => achados.push(`erro-js | ${onde} | ${e.message}`))
      pagina.on('console', m => { if (m.type() === 'error') achados.push(`console | ${onde} | ${m.text().slice(0, 160)}`) })
      const ir = async rota => {
        await pagina.goto(`${base}/#/${rota}`, { waitUntil: 'load' })
        await pagina.waitForSelector('[data-tela], .z-entrada, .fora', { timeout: 15000 })
        await pagina.waitForFunction(() => !/Abrindo…/.test(document.body.innerText), null, { timeout: 15000 })
        // um clique de mouse no título da primeira tela: o app põe o foco no título a cada troca, e o navegador só deixa de
        // desenhar o contorno dele (que quem usa mouse não vê) se o foco anterior veio do mouse
        if (!tocou) { tocou = true; const h = pagina.locator('h1[tabindex="-1"]').first(); if (await h.count()) await h.click({ position: { x: 4, y: 4 } }) }
      }
      /** A tela como cabe na janela e, se algo rola (a janela aberta, a resposta ou a página), cada trecho até o fim. */
      const foto = async nome => {
        onde = `${nome}-${conta}-${l}`
        await pagina.evaluate(() => document.fonts.ready)
        await pagina.waitForTimeout(600)
        const lado = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (lado > 1) achados.push(`rola-de-lado | ${onde} | passa ${lado}px`)
        await pagina.screenshot({ path: join(saida, `${onde}.png`) })
        fotos++
        const trechos = await pagina.evaluate(() => {
          const rola = x => x && x.scrollHeight > x.clientHeight + 4
          // com janela aberta só se rola o que é dela: a página de trás está travada, e rolá-la daria uma foto que ninguém vê
          const jan = [...document.querySelectorAll('.z-jan-j')].pop()
          const r = jan
            ? [jan, ...jan.querySelectorAll('*')].find(k => rola(k) && /auto|scroll/.test(getComputedStyle(k).overflowY))
            : [document.querySelector('main .resp'), document.scrollingElement].find(rola)
          if (!r) return 0
          r.setAttribute('data-pc-rola', '')
          return Math.min(8, Math.ceil(r.scrollHeight / r.clientHeight) - 1)
        })
        for (let k = 1; k <= trechos; k++) {
          await pagina.evaluate(k => { const r = document.querySelector('[data-pc-rola]'); r.scrollTop = k * r.clientHeight }, k)
          await pagina.waitForTimeout(250)
          await pagina.screenshot({ path: join(saida, `${onde}-rola${k}.png`) })
          fotos++
        }
        await pagina.evaluate(() => { const r = document.querySelector('[data-pc-rola]'); if (r) { r.scrollTop = 0; r.removeAttribute('data-pc-rola') } })
      }
      for (const rota of rotas) { await ir(rota); await foto(rota || 'hoje') }
      if (conta === 'dona') {
        for (const [rota, alvo, nome] of JANELAS) {
          await ir(rota)
          const b = typeof alvo === 'string' && alvo.startsWith('.') ? pagina.locator(alvo).first() : pagina.getByRole('button', { name: alvo }).first()
          await b.click()
          await pagina.waitForSelector('.z-jan-j')
          await foto(nome)
        }
        await ir('dormi')
        await pagina.getByRole('button', { name: /^Conversa e agentes/ }).first().click()
        await pagina.waitForSelector('.z-jan-j')
        await foto('conversa')
        await pagina.locator('.z-jan-j').getByRole('tab', { name: /Agentes/ }).click()
        await foto('agentes')
      }
      await ctx.close()
    }
  }
  await navegador.close()
  console.log(`${fotos} telas fotografadas em ${saida}`)
  console.log(`Achados sem olho (rolagem de lado, erro no console): ${achados.length}`)
  for (const x of [...new Set(achados)]) console.log('  ' + x)
  process.exitCode = achados.length ? 1 : 0
}

async function comparar(antes, depois) {
  const navegador = await chromium.launch({ channel: 'chrome' })
  const pagina = await navegador.newPage()
  let mudou = 0
  const nomes = readdirSync(antes).filter(f => f.endsWith('.png')).sort()
  for (const nome of nomes) {
    const [a, b] = [antes, depois].map(p => { try { return readFileSync(join(p, nome)) } catch { return null } })
    if (!b) { console.log(`FALTA ${nome} no depois`); mudou++; continue }
    if (a.equals(b)) continue
    const r = await pagina.evaluate(async ([x, y]) => {
      const ler = async s => { const i = new Image(); i.src = `data:image/png;base64,${s}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height) }
      const [p, q] = [await ler(x), await ler(y)]
      if (p.width !== q.width || p.height !== q.height) return { tamanho: `${p.width}x${p.height} → ${q.width}x${q.height}` }
      let n = 0, y0 = p.height, y1 = 0, x0 = p.width, x1 = 0
      for (let k = 0; k < p.data.length; k += 4) {
        if (p.data[k] !== q.data[k] || p.data[k + 1] !== q.data[k + 1] || p.data[k + 2] !== q.data[k + 2]) {
          n++; const px = (k / 4) % p.width, py = Math.floor(k / 4 / p.width)
          if (py < y0) y0 = py; if (py > y1) y1 = py; if (px < x0) x0 = px; if (px > x1) x1 = px
        }
      }
      return { n, caixa: n ? `x ${x0}–${x1}, y ${y0}–${y1}` : '' }
    }, [a.toString('base64'), b.toString('base64')])
    if (r.tamanho || r.n) { mudou++; console.log(`MUDOU ${nome}: ${r.tamanho || `${r.n} pontos (${r.caixa})`}`) }
  }
  await navegador.close()
  console.log(`${nomes.length} fotos comparadas, ${mudou} diferentes.`)
  process.exitCode = mudou ? 1 : 0
}

const i = process.argv.indexOf('--comparar')
if (i > 0) await comparar(process.argv[i + 1], process.argv[i + 2])
else await fotografar(arg('saida', join(tmpdir(), 'zay-health-iphone-pc')))
