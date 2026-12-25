// ENTREGAR UM ARQUIVO À PESSOA (o "Baixar tudo" da Conta).
const telaDeToque = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: none)').matches

function baixar(arquivo, nome) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(arquivo)
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

/** O .zip com tudo. No PC é um download. No iPhone (ainda mais no app instalado) um download não leva a lugar nenhum:
 *  o arquivo sai pela folha de compartilhar do aparelho (Salvar em Arquivos, AirDrop...). O Safari só abre a folha logo
 *  depois de um toque; se o arquivo demorou a chegar, `guardar` deixa o arquivo pronto e um segundo toque o entrega.
 *  Onde a folha não existe ou não aceita arquivo, vale o download. Devolve true quando a pessoa já recebeu (ou desistiu). */
export async function entregarArquivo(arquivo, nome, { nav = navigator, toque = telaDeToque(), guardar = () => {} } = {}) {
  let f = null
  try { f = toque && nav.canShare && nav.share ? new File([arquivo], nome, { type: arquivo.type || 'application/zip' }) : null } catch { f = null }
  if (!f || !nav.canShare({ files: [f] })) { baixar(arquivo, nome); return true }
  try { await nav.share({ files: [f], title: 'Zay Health' }); return true } catch (e) {
    if (e && e.name === 'AbortError') return true                    // a pessoa fechou a folha
    if (e && e.name === 'NotAllowedError') { guardar(f); return false } // o toque já venceu: o arquivo fica pronto para o próximo
    baixar(arquivo, nome)
    return true
  }
}
