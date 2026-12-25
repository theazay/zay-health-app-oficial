// PRÉVIA da conversa e dos agentes, só para desenvolvimento (npm run dev → /previa-conversa.html). Não entra no build nem no app.
// É a interface de verdade, com um servidor de mentira na memória da página: dá para ver e mexer sem servidor nem conta.
//   ?aba=agentes   ?fechado=1 (só o campo "Perguntar outra coisa")   ?vazio=1   ?ia=0   ?sozinhos=0   ?texto=0 (o que a pessoa escreve não vai à IA)
import { criarServidor } from './servidor-conversa.js'

const q = new URLSearchParams(window.location.search)
const ligado = nome => q.get(nome) !== '0'

// antes de a interface nascer: o primeiro pedido dela já tem de cair aqui
window.fetch = criarServidor({ vazio: !!q.get('vazio'), ia: ligado('ia'), sozinhos: ligado('sozinhos'), textoLivre: ligado('texto'), demora: 600 }).fetch
await import('../main.jsx')

if (!q.get('fechado')) {
  const { acoes } = await import('../interface/loja.js')
  // a janela só pode abrir depois que a interface está na tela
  const abrir = () => (document.querySelector('.perg') ? acoes.abrir('conversa', { painel: q.get('aba') || 'conversa' }) : setTimeout(abrir, 50))
  abrir()
}
