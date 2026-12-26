// Os passos do roteiro: cada um abre uma tela, janela ou estado e chama `medir`. A conta diz com que dados (ver servidor.py):
//   dona     uso normal          exagero  nomes compridos, números enormes, listas longas
//   pouco    quatro dias         falha    dados com buracos
//   vazia    conta sem envio     nova     entrou e ainda não fez o cadastro          (sem conta: as telas de entrar)
// O que um passo cria ele desfaz (o gole, o vínculo, a chave do silêncio): todo aparelho vê os mesmos dados.
const PERGUNTAS = ['hoje', 'doente', 'dormi', 'horario', 'coracao', 'treinar', 'evoluindo', 'falta', 'comi', 'idade', 'mudou']
const ASSUNTOS = ['iphone', 'conta', 'seguranca', 'avisos', 'aparencia', 'ia', 'sobre']
const JANELA = '.z-jan-j'

/** Uma tela por endereço. `''` é a lista de perguntas; `hoje` é a primeira resposta aberta. */
const tela = (rota, conta) => ({
  nome: `telas-${rota || 'inicio'}-${conta}`, conta,
  fazer: async ({ ir, medir, pagina }) => {
    await ir(rota)
    await pagina.waitForSelector('[data-tela]', { timeout: 15000 })
    await medir(`${rota || 'inicio'}-${conta}`)
  },
})
const TELAS = []
for (const conta of ['dona', 'exagero', 'pouco', 'falha']) {
  for (const rota of ['', ...PERGUNTAS, 'perfil', ...ASSUNTOS]) TELAS.push(tela(rota, conta))
}
TELAS.push(tela('administracao', 'dona'))                  // só quem administra tem este assunto

const botao = (pagina, nome) => pagina.getByRole('button', { name: nome }).first()
const tituloDaJanela = pagina => pagina.evaluate(() => { const j = document.querySelector('.z-jan-j'); return j ? j.getAttribute('aria-label') || '' : null })
/** Toca em `alvo` e espera outra janela (ou folha) estar aberta: só a de cima é desenhada, as de baixo ficam na fila. */
async function abrirPor(pagina, alvo) {
  const antes = await tituloDaJanela(pagina)
  await alvo.scrollIntoViewIfNeeded()
  await alvo.click()
  await pagina.waitForFunction(a => { const j = document.querySelector('.z-jan-j'); return !!j && (j.getAttribute('aria-label') || '') !== a }, antes, { timeout: 8000 })
  await pagina.waitForTimeout(350)
}
/** Fecha as janelas abertas, a de cima primeiro, pelo X de cada uma: a tela de trás volta a rolar. */
async function fechar(pagina) {
  for (let k = 0; k < 5 && await pagina.locator(JANELA).count(); k++) {
    const x = pagina.locator(JANELA).last().locator('.z-fechar').first()
    if (await x.count()) await x.click(); else await pagina.keyboard.press('Escape')
    await pagina.waitForTimeout(300)
  }
  if (await pagina.locator(JANELA).count()) throw new Error('a janela não fechou')
  if (await pagina.evaluate(() => document.documentElement.classList.contains('zh-janela-aberta'))) throw new Error('a janela fechou e o fundo continuou travado')
}
/** Desvincula o aparelho que o passo acabou de ligar (o único que ainda não enviou nada), medindo a pergunta de confirmação. */
async function desvincular(pagina, medir, nome) {
  const todos = pagina.locator('button[aria-label^="Desvincular "]')
  const antes = await todos.count()
  const k = await todos.evaluateAll(bs => bs.findIndex(b => {
    for (let p = b.parentElement, n = 0; p && n < 5; p = p.parentElement, n++) {
      if (p.querySelectorAll('button[aria-label^="Desvincular "]').length > 1) return false
      if (/ainda não\s+enviou/.test(p.innerText)) return true
    }
    return false
  }))
  if (k < 0) throw new Error('não achei o aparelho recém-ligado para desvincular')
  await todos.nth(k).scrollIntoViewIfNeeded()
  await todos.nth(k).click()
  await pagina.locator('.z-confirma').waitFor()
  await medir(nome)
  await pagina.locator('.z-confirma').getByRole('button', { name: 'Desvincular', exact: true }).click()
  await pagina.waitForFunction(n => document.querySelectorAll('button[aria-label^="Desvincular "]').length === n - 1 && !document.querySelector('.z-confirma'), antes, { timeout: 8000 })
}
/** Um passo que parte de uma rota. */
const passo = (nome, rota, fazer, conta = 'dona', mais = {}) => ({ nome: `janelas-${nome}`, conta, ...mais, fazer: async t => {
  await t.ir(rota)
  await t.pagina.waitForSelector('[data-tela]', { timeout: 15000 })
  await fazer(t)
} })

const conversa = (sufixo, conta) => passo(`conversa${sufixo}`, 'dormi', async ({ pagina, medir }) => {
  await abrirPor(pagina, pagina.locator('.bt-conv').first())
  await medir(`conversa${sufixo}`)
  const texto = pagina.locator(`${JANELA} textarea[aria-label="Mensagem"]`)
  if (await texto.count() && await texto.isEnabled()) {
    await texto.fill('Como foi o meu sono nesta semana, comparado com o mês passado? Quero um resumo curto, com o que mudou e o que eu posso fazer hoje.')
    await medir(`conversa-escrevendo${sufixo}`)
    await texto.fill('')
  }
  const limpar = pagina.locator(`${JANELA} button[aria-label="Limpar conversa"]`)
  if (await limpar.count()) {                                         // "Limpar" pergunta antes; a gravação cai de propósito e nada é apagado
    await limpar.click()
    await pagina.locator(`${JANELA} .z-confirma`).waitFor()
    await medir(`conversa-limpar${sufixo}`)
    await pagina.route('**/api/**', r => (r.request().method() === 'GET' ? r.continue() : r.abort()))
    await pagina.locator(`${JANELA} .z-confirma`).getByRole('button', { name: 'Apagar', exact: true }).click()
    await pagina.locator('.z-recado .erro').first().waitFor()
    await medir(`conversa-recado${sufixo}`)                           // o recado com a conversa aberta: deitado, ele cai onde ficam as abas
    await pagina.unroute('**/api/**')
    await pagina.locator('.z-recado button.x').first().click()        // o X do recado: o próximo passo começa sem ele na tela
    await pagina.locator('.z-recado .erro').first().waitFor({ state: 'detached', timeout: 5000 })
  }
  await pagina.locator(JANELA).getByRole('tab', { name: /Agentes/ }).click()
  await pagina.waitForSelector('.z-agentes')
  await medir(`agentes${sufixo}`)
  const criar = botao(pagina, 'Criar agente')
  if (await criar.count() && await criar.isEnabled()) {
    await abrirPor(pagina, criar)                                     // o formulário abre por cima da conversa
    await medir(`agente-novo${sufixo}`)
  }
  await fechar(pagina)
}, conta)
const treino = (sufixo, conta) => passo(`treino${sufixo}`, 'treinar', async ({ pagina, medir }) => {
  await abrirPor(pagina, pagina.locator('[data-tela="treinar"] li > button:has(.n)').first())
  await medir(`treino${sufixo}`)
  await fechar(pagina)
}, conta)
const medidas = (sufixo, conta) => passo(`medidas${sufixo}`, 'mudou', async ({ pagina, medir }) => {
  await abrirPor(pagina, botao(pagina, 'Todas as medidas'))
  await medir(`medidas${sufixo}`)
  await fechar(pagina)
}, conta)

// O TECLADO DO IPHONE. O navegador de teste não tem teclado: a área visível (`visualViewport`) é trocada por uma de mentira, que
// encolhe quando o passo manda (`window.__teclado(px)`). Nada disto muda o app: é só o que o navegador responde a ele.
async function fingirTeclado(pagina) {
  await pagina.addInitScript(() => {
    let coberto = 0
    const vv = new EventTarget()
    Object.defineProperties(vv, {
      height: { get: () => window.innerHeight - coberto }, width: { get: () => window.innerWidth },
      offsetTop: { value: 0 }, offsetLeft: { value: 0 }, pageTop: { get: () => window.scrollY }, pageLeft: { value: 0 }, scale: { value: 1 },
    })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    window.__teclado = px => { coberto = px; vv.dispatchEvent(new Event('resize')) }
  })
}
/** O pé de `seletor` tem de estar a `quanto` px do pé da tela, `espera` ms depois. */
async function noPe(pagina, seletor, quanto, quando, espera = 200) {
  await pagina.waitForTimeout(espera)
  const d = await pagina.evaluate(s => Math.round(window.innerHeight - document.querySelector(s).getBoundingClientRect().bottom), seletor)
  if (d !== quanto) throw new Error(`${quando}: ${seletor} ficou a ${d} px do pé da tela, e não a ${quanto}`)
}
/** O toque como o dedo o faz: desce e sobe no mesmo ponto. O clique pronto do Playwright rola a tela e espera ela parar, e esconderia
 *  o botão que sai de baixo do dedo entre o descer e o subir. Devolve `false` se o alvo não está inteiro na parte que se vê. */
async function tocar(pagina, alvo, ate) {
  const r = await alvo.boundingBox()
  if (!r || r.y < 0 || r.y + r.height > ate) return false
  await pagina.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
  await pagina.mouse.down()
  await pagina.waitForTimeout(60)
  await pagina.mouse.up()
  return true
}

const JANELAS = [
  passo('agua-um-toque', '', async ({ pagina, medir }) => {            // registrar água é o gesto mais comum: um toque, direto da lista
    await pagina.locator('.bl-r').first().click()
    await botao(pagina, 'Desfazer').waitFor()
    await medir('agua-um-toque')                                      // o recado, com o Desfazer, por cima do pé da lista
    await botao(pagina, 'Desfazer').click()                           // desfaz o gole, para os dados ficarem iguais a cada rodada
    await pagina.waitForTimeout(600)
  }, 'dona', { limpo: true }),
  passo('registrar', '', async ({ pagina, medir }) => {
    await abrirPor(pagina, pagina.locator('.fo-r'))
    await medir('registrar')
    await abrirPor(pagina, botao(pagina, 'Registrar peso'))
    await medir('peso')
    await fechar(pagina)
    await abrirPor(pagina, pagina.locator('.fo-r'))
    await abrirPor(pagina, pagina.locator('.ali-tipos button').first())
    await medir('refeicao-nova')
    await fechar(pagina)
  }),
  passo('sem-rede', '', async ({ pagina, medir }) => {                // a gravação que cai: o recado fica no lugar do título da janela
    await abrirPor(pagina, pagina.locator('.fo-r'))
    await pagina.route('**/api/**', r => (r.request().method() === 'GET' ? r.continue() : r.abort()))
    await pagina.locator(JANELA).getByRole('button', { name: /250 ml/ }).first().click()
    await pagina.locator('.z-recado .erro').first().waitFor()
    await medir('recado-na-janela')
    await pagina.unroute('**/api/**')
    await fechar(pagina)
    await medir('recado-na-lista')
  }, 'dona', { limpo: true }),
  passo('calendario', '', async ({ pagina, medir }) => {
    await abrirPor(pagina, pagina.locator('.dn-d').first())
    await medir('calendario')
    const antes = pagina.locator(JANELA).getByRole('button', { name: 'Mês anterior' })
    if (await antes.count()) { await antes.first().click(); await pagina.waitForTimeout(250); await medir('calendario-mes-anterior') }
    await fechar(pagina)
  }),
  passo('outro-dia', '', async ({ pagina, medir }) => {
    await botao(pagina, 'Dia anterior').click()
    await pagina.waitForTimeout(400)
    await medir('inicio-ontem')                                       // aparece o botão "Hoje"
    await pagina.locator('[data-linha="dormi"]').click()
    await pagina.waitForSelector('[data-tela="dormi"]')
    await medir('dormi-ontem')
  }, 'dona', { limpo: true }),
  conversa('', 'dona'),
  passo('nota', 'hoje', async ({ pagina, medir }) => {
    await abrirPor(pagina, botao(pagina, 'A conta inteira'))
    await medir('nota')
    await fechar(pagina)
  }),
  passo('guia', 'dormi', async ({ pagina, medir }) => {
    await abrirPor(pagina, pagina.locator('.z-info').first())
    await medir('guia')
    await fechar(pagina)
  }),
  medidas('', 'dona'),
  treino('', 'dona'),
  passo('aneis', 'falta', async ({ pagina, medir }) => {
    await abrirPor(pagina, botao(pagina, /Mudar as metas|Continuar as metas/))
    await medir('aneis')
    await fechar(pagina)
  }),
  passo('agua', 'comi', async ({ pagina, medir }) => {
    await abrirPor(pagina, botao(pagina, 'Mudar a meta'))
    await medir('metas-agua')
    await fechar(pagina)
    await abrirPor(pagina, pagina.locator('.ali-outro').first())
    await medir('agua-outro-valor')
    await fechar(pagina)
    await abrirPor(pagina, botao(pagina, /Registrar refeição|Continuar a refeição/))
    await medir('refeicao')
    await fechar(pagina)
  }),
  passo('perfil', 'perfil', async ({ pagina, medir }) => {
    await abrirPor(pagina, botao(pagina, 'Editar'))
    await medir('perfil-editar')
    const cal = pagina.locator(JANELA).getByRole('button', { name: /^Abrir o calendário/ }).first()
    if (await cal.count()) { await cal.click(); await pagina.waitForSelector('.dt-pop'); await medir('perfil-calendario'); await pagina.keyboard.press('Escape'); await pagina.waitForTimeout(200) }
    await fechar(pagina)
  }),
  passo('email', 'conta', async ({ pagina, medir }) => {
    await abrirPor(pagina, botao(pagina, 'Trocar e-mail'))
    await medir('trocar-email')
    await fechar(pagina)
  }),
  passo('apagar-conta', 'conta', async ({ pagina, medir }) => {
    const campo = pagina.locator('form:has(.aj-email) input')              // o e-mail quase certo: o botão continua desligado, nada é apagado
    await campo.scrollIntoViewIfNeeded()
    await campo.fill('dono@exemplo.co')
    await medir('conta-apagar-digitando')
    await campo.fill('')
  }),
  passo('vinculo', 'iphone', async ({ pagina, medir }) => {
    const passos = botao(pagina, 'Ligar um iPhone')
    if (await passos.count()) { await passos.click(); await pagina.waitForTimeout(250); await medir('iphone-ligar') }
    await abrirPor(pagina, botao(pagina, /Vincular agora|Configurar à mão/))    // gera a chave: a janela que só aparece uma vez
    await medir('vinculo')
    const mao = pagina.locator(JANELA).getByRole('button', { name: 'Configurar à mão' })
    if (await mao.count()) { await mao.first().click(); await pagina.waitForTimeout(300); await medir('vinculo-a-mao') }
    await pagina.locator(JANELA).getByRole('button', { name: 'Concluir' }).click()
    await pagina.locator(JANELA).waitFor({ state: 'detached' })
    await desvincular(pagina, medir, 'iphone-desvincular')            // volta ao que era: só o aparelho de sempre
  }, 'dona', { limpo: true }),
  // O pé da lista (perguntar e registrar) e o teclado. O iPhone às vezes devolve o app, depois de a pessoa digitar noutro, com a
  // área visível encolhida do tamanho de um teclado e nada em foco (WebKit 323322): o pé não pode subir para o meio da tela.
  { nome: 'janelas-teclado', conta: 'dona', limpo: true, fazer: async ({ pagina, ir, medir }) => {
    await fingirTeclado(pagina)
    await ir('')
    await pagina.waitForSelector('.fo-p')
    const A = await pagina.evaluate(() => window.innerHeight)
    const [fantasma, teclado] = [Math.round(A * 0.38), Math.round(A * 0.35)]         // os dois passam de 120 px também no iPhone deitado
    const encolher = px => pagina.evaluate(px => window.__teclado(px), px)
    const campo = pagina.locator('.fo-p input')
    await encolher(fantasma)
    await noPe(pagina, '.fo-p', 0, 'área visível encolhida sem campo em edição')
    await medir('teclado-area-encolhida')
    await abrirPor(pagina, pagina.locator('.fo-r'))                   // a folha aberta nesse estado vai até o pé da tela
    await noPe(pagina, '.z-jan', 0, 'folha aberta com a área visível encolhida')
    await fechar(pagina)
    await campo.focus()                                               // o teclado de verdade: há um campo em edição
    await encolher(teclado)
    await noPe(pagina, '.fo-p', teclado, 'campo de perguntar em edição')
    await pagina.evaluate(() => document.activeElement.blur())        // largado o campo, a área continua encolhida e o iPhone não avisa nada
    await noPe(pagina, '.fo-p', teclado, 'campo recém-largado: o pé ainda não desce', 60)
    await noPe(pagina, '.fo-p', 0, 'campo largado sem aviso da área visível', 600)
    await campo.focus()
    await noPe(pagina, '.fo-p', teclado, 'campo de perguntar em edição outra vez')
    await pagina.evaluate(() => {                                     // sai do app com o teclado aberto e volta
      const dizer = v => { Object.defineProperty(document, 'visibilityState', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }
      dizer('hidden')
      dizer('visible')
      delete document.visibilityState
    })
    await noPe(pagina, '.fo-p', 0, 'volta ao app com a área ainda encolhida')
    if (await pagina.evaluate(() => document.activeElement !== document.body)) throw new Error('saiu do app com o teclado aberto e o campo continuou em edição')
    await encolher(0)
    // O toque num botão com o teclado aberto: o campo perde o foco antes de o clique sair, e o botão tem de continuar debaixo do
    // dedo. Sem texto no campo, o botão ao lado dele só abre a conversa; o X fecha a folha: nenhum dos dois grava nada.
    await campo.focus()
    await encolher(teclado)
    await noPe(pagina, '.fo-p', teclado, 'campo de perguntar em edição, antes do toque')
    if (await tocar(pagina, pagina.locator('.fo-p .perg button'), A - teclado)) {
      await pagina.locator(JANELA).waitFor({ timeout: 3000 }).catch(() => { throw new Error('com o teclado aberto, o toque no botão ao lado do campo de perguntar se perdeu') })
    }
    await encolher(0)
    await fechar(pagina)
    await abrirPor(pagina, pagina.locator('.fo-r'))
    await abrirPor(pagina, botao(pagina, 'Registrar peso'))
    await pagina.locator(`${JANELA} input:not([type=checkbox]):not([type=radio])`).first().focus()
    await encolher(teclado)
    await pagina.waitForTimeout(300)
    const titulo = await tituloDaJanela(pagina)
    if (await tocar(pagina, pagina.locator(JANELA).last().locator('.z-fechar').first(), A - teclado)) {
      await pagina.waitForFunction(a => { const j = document.querySelector('.z-jan-j'); return !j || (j.getAttribute('aria-label') || '') !== a }, titulo, { timeout: 3000 })
        .catch(() => { throw new Error('com o teclado aberto, o toque no X da folha se perdeu') })
    }
    await encolher(0)
    await pagina.waitForTimeout(300)
    await fechar(pagina)
  } },
  conversa('-exagero', 'exagero'),
  treino('-exagero', 'exagero'),
  medidas('-exagero', 'exagero'),
  passo('registrar-exagero', '', async ({ pagina, medir }) => {
    await abrirPor(pagina, pagina.locator('.fo-r'))
    await medir('registrar-exagero')
    await fechar(pagina)
  }, 'exagero'),
]

// AVISOS NO APARELHO. O navegador de teste não instala o app nem recebe push: a tela comum (o assunto "avisos", acima) sai como
// no Safari, explicando como instalar. Para os outros estados a página é levada a acreditar que está na Tela de Início, com a
// permissão dita e uma assinatura de mentira:
//   `endereco`  a do aparelho que o servidor de conferência já ligou para esta sessão (desfazê-la aqui não muda nada);
//   `novos`     os nomes dos endereços que "Ligar avisos" recebe, um a cada assinatura, com chave de verdade: o servidor liga o
//               aparelho como ligaria um iPhone, e o começo do nome diz o que o serviço de push de mentira responde
//               (servidor.py: recusa = 400, morta = 410). Esta se desfaz como a de verdade.
// Nada disto muda o app: é só o que o navegador responde a ele. Cada passo abre um navegador limpo (o fingimento não vaza).
async function fingirInstalado(pagina, { permissao = 'default', endereco = null, novos = null } = {}) {
  await pagina.addInitScript(({ permissao, endereco, novos }) => {
    const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    let atual = endereco ? { endpoint: endereco, options: {}, toJSON: () => ({ endpoint: endereco, keys: { p256dh: '', auth: '' } }), unsubscribe: async () => true } : null
    let n = 0
    async function assinar(opcoes) {
      if (!novos || n >= novos.length) throw new Error('sem push no navegador de teste')
      const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
      const keys = { p256dh: b64u(await crypto.subtle.exportKey('raw', par.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) }
      const endpoint = `https://web.push.apple.com/inventado-${novos[n++]}-${b64u(crypto.getRandomValues(new Uint8Array(9)))}`
      const sub = { endpoint, options: opcoes, toJSON: () => ({ endpoint, keys }), unsubscribe: async () => { if (atual === sub) atual = null; return true } }
      atual = sub
      return sub
    }
    const reg = { pushManager: { getSubscription: async () => atual, subscribe: assinar } }
    const sw = { getRegistration: async () => reg, ready: Promise.resolve(reg), register: async () => reg, addEventListener() {}, removeEventListener() {} }
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
    Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true })
    window.PushManager = window.PushManager || function PushManager() {}
    window.Notification = { permission: permissao, requestPermission: async () => permissao }
  }, { permissao, endereco, novos })
}
const avisos = (nome, fingir, fazer, conta = 'dona') => ({ nome: `avisos-${nome}`, conta, limpo: true, fazer: async t => {
  await fingirInstalado(t.pagina, fingir(t))
  await t.ir('avisos')
  await t.pagina.waitForSelector('.ip-grade')
  await fazer(t)
} })
/** O que o servidor diz dos avisos desta sessão, e o que o navegador de mentira ainda guarda. */
const comoFicou = pagina => pagina.evaluate(async () => {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg.pushManager.getSubscription()
  const e = await (await fetch('/api/avisos', { headers: { 'X-Zay-Painel': '1' } })).json()
  return { aparelhos: e.aparelhos.length, mortas: e.mortas.length, desligadas: e.desligadas.length, assinado: !!sub, lembrado: localStorage.getItem('zay-avisos-conta') }
})
/** Toca em "Mandar um teste" com o botão no pé da parte que se vê, que é onde a resposta mais facilmente nasce fora da tela, e
 *  cobra que ela esteja à vista (inteira, e não debaixo de uma barra). `papel`: 'status' (saiu) ou 'alert' (não saiu). */
async function testar(pagina, papel, trecho) {
  const b = botao(pagina, 'Mandar um teste')
  await b.waitFor()
  await pagina.evaluate(sab => {
    const alvo = [...document.querySelectorAll('.ip-grade button')].find(x => /Mandar um teste/.test(x.innerText))
    window.scrollBy(0, alvo.getBoundingClientRect().bottom - (window.innerHeight - sab - 8))
  }, pagina.__zay.r.sab)
  await pagina.waitForTimeout(150)
  await b.click()
  const resposta = pagina.locator(`.ip-grade [role="${papel}"]`, { hasText: trecho }).first()
  await resposta.waitFor({ timeout: 10000 })
  await pagina.waitForTimeout(350)
  const fora = await resposta.evaluate(e => {
    const r = e.getBoundingClientRect()
    const visto = y => { const em = document.elementFromPoint(r.left + r.width / 2, y); return !!em && (em === e || e.contains(em)) }
    return visto(r.top + 2) && visto(r.bottom - 2) ? '' : `de ${Math.round(r.top)} a ${Math.round(r.bottom)} numa tela de ${window.innerHeight}`
  })
  if (fora) throw new Error(`a resposta do teste nasceu fora da parte que se vê (${fora})`)
}
const ligarAqui = async pagina => { await botao(pagina, 'Ligar avisos').click(); await pagina.getByText('Avisos ligados').waitFor({ timeout: 10000 }) }
/** Desfaz o que o passo ligou: a conta volta a não ter aparelho, e todo aparelho do roteiro a encontra igual. */
async function desligarAqui(pagina) {
  await botao(pagina, 'Desligar').click()
  await pagina.getByText('Avisos desligados').waitFor({ timeout: 10000 })
  const f = await comoFicou(pagina)
  if (f.aparelhos || f.assinado || f.lembrado) throw new Error(`"Desligar" deixou algo para trás: ${JSON.stringify(f)}`)
}
const AVISOS = [
  avisos('pronto', () => ({}), async ({ pagina, medir }) => {
    await medir('avisos-pronto')                                      // dá para ligar: o botão está vivo
    await botao(pagina, 'Ligar avisos').click()                       // o aparelho de mentira não dá a permissão: a tela diz o que fazer
    await pagina.locator('.ip-grade [role="alert"]').first().waitFor()
    await medir('avisos-sem-permissao')
  }),
  avisos('negada', () => ({ permissao: 'denied' }), async ({ medir }) => { await medir('avisos-negada') }),
  avisos('ligado', ({ avisos }) => ({ permissao: 'granted', endereco: avisos.dona }), async ({ pagina, medir }) => {
    await botao(pagina, 'Mandar um teste').waitFor()
    await medir('avisos-ligado')
    await testar(pagina, 'status', 'Teste enviado')
    await medir('avisos-teste')
  }),
  avisos('silencio', () => ({}), async ({ pagina, medir }) => {
    const chave = pagina.getByRole('switch', { name: 'Não avisar nesse horário' })
    await chave.click()
    await pagina.waitForSelector('.ip-horas', { state: 'detached' })
    await medir('avisos-sem-silencio')
    await chave.click()                                               // volta ao padrão, para os dados ficarem iguais a cada rodada
    await pagina.waitForSelector('.ip-horas')
  }),
  avisos('todos', ({ avisos }) => ({ permissao: 'granted', endereco: avisos.exagero }), async ({ pagina, medir }) => {
    await medir('avisos-exagero-ligado')                              // os dez aparelhos do limite: a lista mostra cinco
    const todos = botao(pagina, /^Ver todos/)
    await todos.scrollIntoViewIfNeeded()
    await todos.click()
    await pagina.waitForTimeout(300)
    await medir('avisos-exagero-todos')
  }, 'exagero'),
  // Daqui para baixo quem liga é o toque em "Ligar avisos", numa conta sem aparelho nenhum (a de poucos dias): o servidor de
  // verdade guarda o aparelho, manda o teste ao serviço de mentira e a tela mostra o que ele respondeu. Cada passo desliga no fim.
  avisos('recusado', () => ({ permissao: 'granted', novos: ['recusa'] }), async ({ pagina, medir }) => {
    await ligarAqui(pagina)
    await testar(pagina, 'alert', 'recusou o pedido')                 // o teste que não saiu é alerta, nunca "Teste enviado"
    if (await pagina.locator('.ip-grade [role="status"]').count()) throw new Error('o teste foi recusado e a tela diz que ele saiu')
    await medir('avisos-teste-recusado')
    await desligarAqui(pagina)
  }, 'pouco'),
  avisos('morta', () => ({ permissao: 'granted', novos: ['morta', 'boa'] }), async ({ pagina, medir }) => {
    await ligarAqui(pagina)
    await testar(pagina, 'alert', 'deixou de receber os avisos')      // o serviço deu a assinatura como morta: o servidor tirou o aparelho
    let f = await comoFicou(pagina)
    if (f.aparelhos || f.assinado || !f.mortas) throw new Error(`a assinatura morreu e ficou: ${JSON.stringify(f)}`)
    if (await botao(pagina, 'Ligar avisos').isDisabled()) throw new Error('a assinatura morreu e o botão "Ligar avisos" não voltou')
    await medir('avisos-teste-morto')
    await ligarAqui(pagina)                                           // o toque assina outra: a morta o servidor não aceitaria de volta
    await testar(pagina, 'status', 'Teste enviado')
    f = await comoFicou(pagina)
    if (f.aparelhos !== 1 || !f.assinado) throw new Error(`"Ligar avisos" não religou depois da assinatura morta: ${JSON.stringify(f)}`)
    await medir('avisos-religado')
    await desligarAqui(pagina)
  }, 'pouco'),
  avisos('desligado-pela-lista', () => ({ permissao: 'granted', novos: ['boa', 'boa'] }), async ({ pagina, ir, medir }) => {
    await ligarAqui(pagina)
    // outro aparelho da conta o desliga pela lista (pelo id, como a tela de lá faz). O navegador daqui continua com a assinatura.
    const antes = await pagina.evaluate(async () => {
      const cab = { 'X-Zay-Painel': '1', 'Content-Type': 'application/json' }
      const e = await (await fetch('/api/avisos', { headers: cab })).json()
      const id = e.aparelhos[0].id
      const r = await fetch('/api/avisos/aparelho/desligar', { method: 'POST', headers: cab, body: JSON.stringify({ id }) })
      const depois = await r.json()
      return { codigo: r.status, aparelhos: depois.aparelhos.length, lembrado: depois.desligadas.includes(id) }
    })
    if (antes.codigo !== 200 || antes.aparelhos || !antes.lembrado) throw new Error(`desligar pela lista: ${JSON.stringify(antes)}`)
    // a pessoa volta para o app: ele desfaz a assinatura e não religa sozinho
    const voltar = async () => {
      await pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      await pagina.waitForTimeout(900)
      return comoFicou(pagina)
    }
    let f = await voltar()
    if (f.aparelhos || f.assinado || f.lembrado) throw new Error(`desligado pela lista, o aparelho religou ao voltar para o app: ${JSON.stringify(f)}`)
    f = await voltar()                                                // e de novo: sem a etiqueta nada é religado
    if (f.aparelhos || f.assinado) throw new Error(`desligado pela lista, o aparelho religou na segunda volta: ${JSON.stringify(f)}`)
    await ir('conta')
    await ir('avisos')
    await pagina.getByText('Avisos desligados').waitFor({ timeout: 10000 })
    await medir('avisos-desligado-pela-lista')
    await ligarAqui(pagina)                                           // só o toque, neste aparelho, liga de novo (com outra assinatura)
    f = await comoFicou(pagina)
    if (f.aparelhos !== 1 || !f.assinado || !f.lembrado) throw new Error(`"Ligar avisos" depois de desligado pela lista: ${JSON.stringify(f)}`)
    await desligarAqui(pagina)
  }, 'pouco'),
]

const FORA = [
  { nome: 'fora-entrar', conta: null, fazer: async ({ pagina, ir, medir }) => {
    await ir('')
    await pagina.waitForSelector('.z-entrada')
    await medir('entrar')
    await pagina.locator('input[type=email]').fill('dono@exemplo.com')
    await botao(pagina, 'Receber um código').click()
    await pagina.waitForSelector('.z-codigo')
    await medir('codigo')
    await pagina.locator('.z-codigo').fill('00000')                   // incompleto: o campo cheio e o botão à vista
    await medir('codigo-digitando')
    await pagina.locator('.z-codigo').fill('000000')                  // errado: a mensagem de erro
    await pagina.waitForSelector('.z-campo.erro, .z-entrada [role="alert"]')
    await medir('codigo-errado')
  } },
  { nome: 'fora-cadastro', conta: 'nova', fazer: async ({ pagina, ir, medir }) => {
    await ir('')
    await pagina.waitForSelector('.z-entrada')
    await medir('cadastro')
    await pagina.getByRole('button', { name: /^Abrir o calendário/ }).click()
    await pagina.waitForSelector('.dt-pop')
    await medir('cadastro-calendario-ano')
    await pagina.locator('.dt-anos button[data-ano="1990"]').click()
    await medir('cadastro-calendario-mes')
    await pagina.locator('.dt-meses button').nth(4).click()
    await medir('cadastro-calendario-dia')
    await pagina.locator('.dt-dias:not(.dt-sem) button').nth(11).click()
    await pagina.waitForSelector('.dt-pop', { state: 'detached' })
    await botao(pagina, 'Criar a minha conta').click()                // falta o nome e o aceite: a mensagem do que falta
    await pagina.waitForTimeout(400)
    await medir('cadastro-falta')
  } },
  { nome: 'fora-primeiros', conta: 'vazia', limpo: true, fazer: async ({ pagina, ir, medir }) => {
    await ir('')
    await pagina.waitForSelector('[data-tela="primeiros"]')
    await medir('primeiros')
    await abrirPor(pagina, botao(pagina, 'Vincular agora'))           // gera a chave: a janela que só aparece uma vez
    await medir('primeiros-vinculo')
    await pagina.locator(JANELA).getByRole('button', { name: 'Concluir' }).click()
    await pagina.locator(JANELA).waitFor({ state: 'detached' })
    await medir('primeiros-esperando')                                // ligado, à espera do primeiro envio
    await desvincular(pagina, medir, 'primeiros-desvincular')         // volta ao começo: o próximo aparelho vê a mesma tela
  } },
  { nome: 'fora-sem-conexao', conta: 'dona', limpo: true, fazer: async ({ pagina, base, medir }) => {
    await pagina.route('**/api/sessao', r => r.abort())
    await pagina.goto(`${base}/`, { waitUntil: 'load' })
    await pagina.waitForSelector('.fora h1')
    await medir('fora-sem-conexao')
  } },
  { nome: 'fora-abrindo', conta: 'dona', limpo: true, fazer: async ({ pagina, base, medir }) => {
    await pagina.route('**/api/sessao', () => {})                     // nunca responde: a tela de "abrindo"
    await pagina.goto(`${base}/`, { waitUntil: 'load' })
    await pagina.waitForSelector('.fora')
    await medir('fora-abrindo')
  } },
  { nome: 'fora-erro', conta: 'dona', limpo: true, fazer: async ({ pagina, base, medir }) => {
    await pagina.route('**/api/retrato', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"erro":"o servidor não conseguiu montar o retrato agora"}' }))
    await pagina.goto(`${base}/`, { waitUntil: 'load' })
    await pagina.waitForSelector('.fora h1')
    await medir('fora-erro')
  } },
]

// A ordem junta os passos de cada conta: o roteiro só troca de navegador quando a conta muda (ou o passo pede um limpo).
const da = (lista, conta) => lista.filter(p => p.conta === conta)
export const PASSOS = [
  ...da(TELAS, 'dona'), ...da(JANELAS, 'dona'), ...da(AVISOS, 'dona'),
  ...da(TELAS, 'exagero'), ...da(JANELAS, 'exagero'), ...da(AVISOS, 'exagero'),
  ...da(TELAS, 'pouco'), ...da(AVISOS, 'pouco'), ...da(TELAS, 'falha'),
  ...FORA,
]
