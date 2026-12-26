// O TOQUE NUM AVISO DO APARELHO. O aviso do Health pede sempre a conversa (/#/conversa), onde o recado do agente está.
// A conversa não é uma tela: é o painel que abre por cima. Então:
//  - app fechado: o aparelho abre /#/conversa; o painel abre e o endereço volta a ser o da tela inicial;
//  - app aberto: o service worker manda o caminho; o painel abre por cima da tela em que a pessoa está, sem tirá-la de lá;
//  - app aberto numa tela de fora (o termo que mudou, a carga): o caminho espera no endereço até a interface abrir.
// Caminho que não é a conversa (o aviso de teste pede "/") segue como endereço comum do app.
import { useEffect } from 'react'
import { ouvirToque } from '../avisos/avisos.js'
import { acoesDosAgentes } from './agentes-loja.js'

export const CONVERSA = 'conversa'

/** Só o endereço. É o que dá para fazer antes de a interface existir ("O termo mudou", "Abrindo…"): ela o lê quando abre. */
export function guardarToque(caminho, janela = window) {
  const alvo = String(caminho || '/').replace(/^\//, '') || '#/'
  if (janela.location.hash !== alvo) janela.location.hash = alvo
}
/** Leva a pessoa aonde o aviso pede. `janela` só muda no teste. */
export function irPeloAviso(caminho, janela = window) {
  if (caminho === `/#/${CONVERSA}`) acoesDosAgentes.abrir('conversa')
  else guardarToque(caminho, janela)
}
/** Para a casca do app: ouve enquanto a interface não está na tela. */
export const useToqueForaDaInterface = fora => useEffect(() => (fora ? ouvirToque(guardarToque) : undefined), [fora])

/** Uma vez só, na raiz da interface, DEPOIS de useAgentes (que fecha o painel quando a conta muda). */
export function useToqueNoAviso(rota) {
  useEffect(() => {
    if (String(rota).split('/')[0] !== CONVERSA) return
    window.history.replaceState(null, '', '#/')
    window.dispatchEvent(new Event('hashchange'))
    acoesDosAgentes.abrir('conversa')
  }, [rota])
  useEffect(() => ouvirToque(irPeloAviso), [])
}
