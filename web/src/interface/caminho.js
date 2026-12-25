// O CAMINHO DE VOLTA. No iPhone instalado não há botão de voltar: volta-se com o gesto da borda, que anda no histórico.
// Aqui o histórico diz a verdade: cada janela que abre é uma entrada (o gesto fecha a janela, não troca a tela) e cada
// tela guarda a que distância está do começo (o botão "Voltar para as perguntas" desfaz o caminho em vez de esticá-lo).
// Cada entrada leva { fundo, janelas }: quantas telas acima do começo, e quantas janelas abertas.
// Andar para trás no histórico é assíncrono: quem pede outra coisa no meio espera a volta terminar (`depois`).

export function criarCaminho({ janela = typeof window === 'undefined' ? null : window, aoMudar, espera = 400 }) {
  let depois = null
  let timer = 0
  const ficha = () => (janela && janela.history.state) || {}
  const fundo = () => ficha().fundo || 0
  const janelas = () => ficha().janelas || 0
  const por = (f, j, hash) => janela.history.pushState({ fundo: f, janelas: j }, '', hash || janela.location.hash || '#/')

  const chegou = () => {
    clearTimeout(timer)
    const f = depois
    depois = null
    // volta pedida por nós: quem pediu já sabe o que mudou. Volta da pessoa (gesto, botão): a tela é que precisa saber.
    if (f) f()
    else aoMudar(janela.location.hash, janelas())
  }
  const voltar = (n, f) => {
    depois = f || (() => {})
    clearTimeout(timer)
    timer = setTimeout(chegou, espera)                 // o navegador não avisou (não havia para onde voltar): segue assim mesmo
    janela.history.go(-n)
  }
  /** Roda agora, ou logo depois da volta que está no ar. */
  const quandoParar = f => {
    if (!depois) { f(); return }
    const antes = depois
    depois = () => { antes(); quandoParar(f) }         // o que esperava pode ter pedido outra volta: `f` espera por ela também
  }

  if (janela) {
    janela.addEventListener('popstate', chegou)
    janela.addEventListener('hashchange', () => { if (!depois) aoMudar(janela.location.hash, janelas()) })
  }
  return {
    /** Vai para outra tela. Ir ao começo desfaz o caminho inteiro. As janelas abertas saem junto. */
    ir(hash, noComeco) {
      quandoParar(() => {
        const j = janelas()
        const f = fundo()
        if (noComeco && f > 0) {
          voltar(f + j, () => {
            if (janela.location.hash !== hash) janela.history.replaceState({ fundo: 0, janelas: 0 }, '', hash)
            aoMudar(hash, 0)
          })
          return
        }
        const seguir = () => {
          const jaEsta = janela.location.hash === hash || (noComeco && !janela.location.hash)
          if (!jaEsta) por(noComeco ? 0 : fundo() + 1, 0, hash)
          aoMudar(hash, 0)
        }
        if (j > 0) voltar(j, seguir)
        else seguir()
      })
    },
    abriu() { quandoParar(() => por(fundo(), janelas() + 1)) },
    fechou() { quandoParar(() => { if (janelas() > 0) voltar(1) }) },
    /**
     * A tela só tem `j` janelas, e a entrada de agora diz que tem mais: a página foi recarregada com uma aberta, a pessoa voltou
     * para uma tela de onde saiu pelo endereço, ou a conta saiu. Volta até a entrada que diz a verdade; senão um "voltar" não faria nada.
     */
    acertar(j) {
      quandoParar(() => {
        if (janelas() <= j) return
        voltar(janelas() - j, () => { if (janelas() > j) janela.history.replaceState({ fundo: fundo(), janelas: j }, '', janela.location.hash) })
      })
    },
    parado: () => !depois,
  }
}
