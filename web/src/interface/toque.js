// LER GRÁFICO COM O DEDO (iPhone). Com mouse nada muda: pairar lê, sair apaga a leitura, clicar abre o dia.
// Com o dedo não existe "pairar", então:
//   - tocar (ou arrastar de lado) num gráfico LÊ o ponto, e a leitura fica na tela depois que o dedo sai;
//   - tocar de novo no MESMO ponto abre o dia. Um toque só nunca troca o dia sem a pessoa ter lido o que tocou.
// A rolagem da página continua livre: os gráficos usam `touch-action: pan-y` (estilo/graficos.css e iphone.css).
import { TOQUE } from './movimento.js'

let ultimoPonteiro = 'mouse'
if (typeof window !== 'undefined') window.addEventListener('pointerdown', e => { ultimoPonteiro = e.pointerType || 'mouse' }, true)
/** O último toque na tela foi com o dedo (ou caneta), e não com o mouse? */
export const comDedo = () => ultimoPonteiro !== 'mouse'
/** Só para os testes. */
export const fingirPonteiro = tipo => { ultimoPonteiro = tipo; lido = null }

/** Para onPointerLeave: o mouse que sai apaga a leitura; o dedo que levanta não. */
export const aoSairComMouse = apagar => e => { if (!e || e.pointerType === 'mouse' || e.pointerType === undefined) apagar(e) }

let lido = null
/** O clique que abre o dia. Com mouse, abre na hora. Com o dedo, o primeiro toque num ponto só lê; o segundo, no mesmo ponto, abre.
 *  `chave` diz qual ponto de qual gráfico (por exemplo `${id}:${indice}`). Devolve true se abriu. */
export function abrirNoSegundoToque(chave, abrir) {
  if (comDedo() && lido !== chave) { lido = chave; return false }
  lido = null
  abrir()
  return true
}

/** Os eventos de um gráfico lido pela posição do ponteiro. `ler(e)` guarda o ponto que está sob o ponteiro e devolve o
 *  índice dele (negativo ou null = nenhum); `apagar()` tira a leitura; `abrir(indice)` abre o dia do ponto (opcional). */
export function eventosDeLeitura(id, ler, apagar, abrir) {
  return {
    onPointerMove: ler,
    onPointerLeave: aoSairComMouse(apagar),
    onClick: e => {
      const k = ler(e)
      if (abrir && k !== null && k !== undefined && k >= 0) abrirNoSegundoToque(`${id}:${k}`, () => abrir(k))
    },
  }
}

/** As frases dos gráficos falam em mouse e clique; na tela de toque, falam em toque. */
export function paraToque(texto) {
  const t = String(texto).replace(/passe o (?:mouse|cursor) (num|numa) /g, 'toque $1 ').replace(/passe o (?:mouse|cursor) para ler/g, 'toque para ler')
  return t.replace(/clique para abrir/g, t.includes('toque') ? 'toque de novo para abrir' : 'toque para ler, de novo para abrir').replace(/clique abre/g, 'toque de novo abre')
}

const casa = consulta => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(consulta).matches
/** Tela sem ponteiro que paira (iPhone)? Lido na hora, sem estado: serve para texto e medida de desenho. */
export const telaDeToque = () => casa(TOQUE)
