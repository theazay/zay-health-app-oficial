// MEDIÇÃO DA JANELA LARGA — roda DENTRO da página (navegador do Vite dev ou a janela do app),
// porque só um motor de layout de verdade sabe onde os painéis caem. Nasceu do print do dono
// (15/11/2026): com o app maximizado sobrava uma faixa morta à direita da Central.
//
// Uso (console da página, com o `npm run dev` no ar):
//   const t = await (await fetch('/teste/layout-janela.js')).text(); (0, eval)(t)
//   await window.__medirJanela(['central', 'sono', ...])
// → { tela: { largura, esquerda, direita, ok, porque } } — `esquerda`/`direita` são as faixas
// vazias (px) entre o conteúdo e as bordas do palco, já descontado o respiro do miolo.
// Regra: nenhuma faixa vazia passa da tolerância, em lado nenhum (o app ocupa a janela toda).
window.__medirJanela = async function (telas, { tolerancia = 40 } = {}) {
  const espera = ms => new Promise(r => setTimeout(r, ms))
  const saida = {}
  for (const tela of telas) {
    const alvo = tela === 'central' ? '#/' : `#/${tela}`
    if (location.hash !== alvo) { location.hash = alvo; await espera(1500) }
    document.getAnimations().forEach(a => { try { a.finish() } catch (e) { /* já acabou */ } })
    await espera(80)
    const palco = document.querySelector('.palco')
    const miolo = document.querySelector('.miolo')
    if (!palco || !miolo) { saida[tela] = { ok: false, porque: 'sem palco/miolo' }; continue }
    const rp = palco.getBoundingClientRect()
    const cs = getComputedStyle(miolo)
    const respiroE = parseFloat(cs.paddingLeft) || 0
    const respiroD = parseFloat(cs.paddingRight) || 0
    let min = Infinity
    let max = -Infinity
    miolo.querySelectorAll('.painel, .st-jan, section, header, .veredito, .duas > *, .tres > *').forEach(e => {
      const r = e.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) return
      min = Math.min(min, r.left)
      max = Math.max(max, r.right)
    })
    const esquerda = Math.round(min - rp.left - respiroE)
    const direita = Math.round(rp.right - max - respiroD)
    let ok = true
    let porque = ''
    if (esquerda > tolerancia || direita > tolerancia) {
      ok = false
      porque = esquerda > tolerancia && direita > tolerancia ? 'faixa vazia dos dois lados'
        : `faixa vazia à ${direita > esquerda ? 'direita' : 'esquerda'}`
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) { ok = false; porque = 'rolagem horizontal' }
    saida[tela] = { largura: innerWidth, esquerda, direita, ok, ...(porque ? { porque } : {}) }
  }
  return saida
}
'medição pronta'
