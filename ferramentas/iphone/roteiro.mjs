// Roteiro de conferência do iPhone: abre cada tela, janela e estado do Zay Health nos tamanhos de iPhone e mede.
//
//   1) npm run build (em web/)   2) python ferramentas/iphone/servidor.py 8140   3) node ferramentas/iphone/roteiro.mjs
//
//   --porta 8140            o servidor de conferência (só dados inventados)
//   --motor webkit|chromium (o contrato pede webkit em todos os aparelhos e chromium em dois)
//   --aparelhos se-zoom,15  (padrão: os oito do conferidor; 15-deitado e se-deitado só entram pedidos pelo nome)
//   --so telas,janelas      só os passos cujo nome começa assim (telas, janelas, avisos, fora)
//   --fotos PASTA           onde vão as fotos (fora do repositório; padrão: a pasta temporária do servidor)
//
// O conferidor é o comum (../../../comum/conferir.mjs, fora deste repositório): não muda o app, só abre, mede e fotografa.
// Um navegador por vez: cada aparelho abre o seu e fecha antes do próximo.
import { readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PASSOS } from './passos.mjs'

const COMUM = process.env.ZAY_CONFERIR || new URL('../../../comum/conferir.mjs', import.meta.url).href   // a pasta "comum" fica ao lado da pasta do app
const { abrirIphone, conferir, relatorio, APARELHOS } = await import(COMUM)

const arg = (nome, padrao) => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : padrao }
const porta = arg('porta', '8140')
const motor = arg('motor', 'webkit')
const aparelhos = arg('aparelhos', Object.keys(APARELHOS).join(',')).split(',')
// Fora da lista do conferidor comum, que só tem um aparelho deitado (o maior): os iPhones menores deitados, onde cabe menos.
Object.assign(APARELHOS, { '15-deitado': { l: 852, a: 393, sat: 0, sab: 21, sal: 59, sar: 59 }, 'se-deitado': { l: 667, a: 375, sat: 0, sab: 0 } })
const so = arg('so', '').split(',').filter(Boolean)
const pasta = join(tmpdir(), `zay-health-iphone-${porta}`)
const fotos = arg('fotos', join(pasta, 'fotos', motor))
const { base, hoje, sessoes, avisos = {} } = JSON.parse(readFileSync(join(pasta, 'sessoes.json'), 'utf8'))
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
mkdirSync(fotos, { recursive: true })

/** O último código de entrada que o servidor "mandou" para este e-mail. */
export const codigoDe = email => JSON.parse(readFileSync(join(pasta, 'codigos.json'), 'utf8'))[email]

async function abrir(aparelho, conta) {
  return abrirIphone(aparelho, {
    motor, contexto: { userAgent: IPHONE, serviceWorkers: 'block' },
    antes: async ctx => {
      await ctx.clock.setFixedTime(new Date(`${hoje}T15:20:00-03:00`))      // o "hoje" dos dados inventados
      if (conta) await ctx.addCookies([{ name: '__Host-zh', value: sessoes[conta], url: motor === 'webkit' ? base : base.replace('http://', 'https://'), secure: true, httpOnly: true, sameSite: 'Lax' }])
    },
  })
}

const extras = []                                           // o que este roteiro mede além do conferidor comum
const perdoados = new Set()                                 // folhas em que algo passava sob a barra no meio da rolagem (alarme falso ignorado)
/**
 * Mede a tela no alto e, rolando, até o fim: o que fica preso (topo, pé) é conferido contra cada trecho.
 * Com uma janela aberta, quem rola é o corpo dela: mede cada trecho dele também.
 */
async function medir(pagina, nome, { ignorar = [] } = {}) {
  await pagina.waitForTimeout(350)
  await pagina.screenshot({ path: join(fotos, `${nome}-${pagina.__zay.nome}-inteira.png`), fullPage: true, scale: 'css' }).catch(() => {})
  const folha = await pagina.evaluate(() => {
    const j = [...document.querySelectorAll('.z-jan-j')].pop()
    if (!j) return null
    const r = [j, ...j.querySelectorAll('*')].find(x => x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY))
    if (!r) return { total: 0, janela: 1 }
    r.setAttribute('data-roteiro-rola', '')
    return { total: r.scrollHeight, janela: r.clientHeight }
  })
  if (folha) {
    const passos = Math.min(10, Math.max(1, Math.ceil(folha.total / folha.janela)))
    for (let k = 0; k < passos; k++) {
      await pagina.evaluate(y => { const r = document.querySelector('[data-roteiro-rola]'); if (r) r.scrollTop = y }, k * folha.janela)
      await pagina.waitForTimeout(120)
      if (k) await pagina.screenshot({ path: join(fotos, `${nome}-${pagina.__zay.nome}-rola${k}.png`), scale: 'css' }).catch(() => {})   // a folha rolada: o que a foto de cima não mostra
      // ALARME FALSO do conferidor comum, ignorado do jeito mais estreito: o que se toca DENTRO do corpo que rola de uma folha e
      // está, neste trecho, passando por baixo da barra do iPhone enquanto ainda há para onde rolar. O conferidor só perdoa isso
      // na rolagem da página ("no-recorte" vale para tudo que tem um pai fixo, e a folha é fixa). O mesmo botão é medido inteiro
      // no trecho seguinte, e no fim da rolagem nada é ignorado (ver "folha-fim", abaixo).
      const sob = await pagina.evaluate(sab => {
        const rola = document.querySelector('[data-roteiro-rola]')
        if (!rola || !sab) return 0
        const A = window.innerHeight
        if (rola.scrollHeight - rola.clientHeight - rola.scrollTop <= 4) return 0
        let n = 0
        for (const e of rola.querySelectorAll('button,a[href],select,[role=button],[role=tab],[role=switch],input[type=checkbox],input[type=radio],summary')) {
          const b = e.getBoundingClientRect()
          if (b.width > 1 && b.height > 1 && b.top + b.height / 2 > A - sab) { e.setAttribute('data-roteiro-sob-a-barra', ''); n++ }
        }
        return n
      }, pagina.__zay.r.sab)
      if (sob) perdoados.add(`${nome} [${pagina.__zay.nome}]`)
      await conferir(pagina, nome, { ignorar: [...ignorar, '[data-roteiro-sob-a-barra]'], pasta: k ? undefined : fotos })
      await pagina.evaluate(() => { for (const e of document.querySelectorAll('[data-roteiro-sob-a-barra]')) e.removeAttribute('data-roteiro-sob-a-barra') })
    }
    // No fim da rolagem da folha nada tocável pode sobrar debaixo da barra do iPhone: ali não há mais para onde rolar.
    // (No meio da rolagem o conteúdo passa por baixo da barra de propósito; o conferidor comum acusa isso como "no-recorte".)
    const presos = await pagina.evaluate(sab => {
      const j = [...document.querySelectorAll('.z-jan-j')].pop()
      const A = window.innerHeight
      const fora = []
      if (!j || !sab) return fora
      for (const e of j.querySelectorAll('button, a[href], input, textarea, [role=switch], [role=tab], [role=radio], [role=checkbox]')) {
        const b = e.getBoundingClientRect()
        if (!b.width || !b.height) continue
        const x = b.left + b.width / 2, y = b.top + b.height / 2
        if (y <= A - sab || y >= A) continue
        const alvo = document.elementFromPoint(x, y)
        if (alvo && (alvo === e || e.contains(alvo) || alvo.contains(e))) fora.push((e.getAttribute('aria-label') || e.innerText || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40))
      }
      return fora
    }, pagina.__zay.r.sab)
    if (presos.length) process.exitCode = 1
    if (presos.length) extras.push(`folha-fim | ${nome} | no fim da rolagem ficam sob a barra: ${presos.join('; ')}  [${pagina.__zay.nome}]`)
    await pagina.evaluate(() => { const r = document.querySelector('[data-roteiro-rola]'); if (r) { r.scrollTop = 0; r.removeAttribute('data-roteiro-rola') } })
    return
  }
  const altura = await pagina.evaluate(() => ({ total: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight), janela: window.innerHeight }))
  const passos = Math.min(12, Math.max(1, Math.ceil(altura.total / altura.janela)))
  for (let k = 0; k < passos; k++) {
    await pagina.evaluate(y => window.scrollTo(0, y), k * altura.janela)
    await pagina.waitForTimeout(120)
    await conferir(pagina, nome, { ignorar, pasta: k ? undefined : fotos })
  }
  await pagina.evaluate(() => window.scrollTo(0, 0))
}

const falhas = []
for (const aparelho of aparelhos) {
  let aberto = null
  let contaAberta
  for (const passo of PASSOS) {
    if (so.length && !so.some(s => passo.nome.startsWith(s))) continue
    if (!aberto || contaAberta !== passo.conta || passo.limpo) {
      if (aberto) await aberto.fechar()
      aberto = await abrir(aparelho, passo.conta)
      contaAberta = passo.conta
    }
    const { pagina, ctx } = aberto
    const ir = async rota => {
      await pagina.goto(`${base}/#/${rota}`, { waitUntil: 'load' })
      await pagina.waitForSelector('#raiz > *, #root > *', { timeout: 15000 })
      await pagina.waitForFunction(() => !/Abrindo…/.test(document.body.innerText), null, { timeout: 15000 })
      await pagina.waitForTimeout(250)
    }
    try {
      await passo.fazer({ pagina, ctx, base, hoje, aparelho, codigoDe, avisos, ir, medir: (nome, o) => medir(pagina, nome, o) })
    } catch (e) {
      process.exitCode = 1
      const m = String(e.message || e).split('\n')[0]
      console.log(`FALHOU ${passo.nome} em ${aparelho}: ${m}`)
      falhas.push(`${passo.nome} [${aparelho}]: ${m}`)
      await pagina.screenshot({ path: join(fotos, `FALHOU-${passo.nome}-${aparelho}.png`), scale: 'css' }).catch(() => {})
      await aberto.fechar()
      aberto = null
    }
  }
  if (aberto) await aberto.fechar()
}
console.log(`\nPassos que falharam: ${falhas.length}`)
for (const f of falhas) console.log('  ' + f)
console.log(`\nMedidas a mais do roteiro: ${extras.length}`)
for (const x of extras) console.log('  ' + x)
console.log(`\nFolhas com botão passando sob a barra no meio da rolagem (ignorado, com motivo): ${perdoados.size}`)
if (perdoados.size) console.log('  ' + [...new Set([...perdoados].map(x => x.replace(/ \[.*$/, '')))].sort().join(', '))
relatorio()
