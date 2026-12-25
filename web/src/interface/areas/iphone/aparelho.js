// Onde esta tela está aberta. Perguntado na hora (e não ao carregar): os testes e a janela do PC respondem diferente.
/** Um iPhone ou iPad (o iPad se apresenta como Mac, mas tem tela de vários toques). */
export function noIphone(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false
  return /iPhone|iPad/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}
