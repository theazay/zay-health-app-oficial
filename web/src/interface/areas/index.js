// AS ÁREAS: cada pasta cuida de um assunto e exporta por padrão o que tem, sempre com estas chaves (todas opcionais):
//   id         o nome da pasta
//   respostas  { idDaPergunta: e => { p, r, tom, por, fatos?, capa?, rodape?, rapido?, fora? } }    a resposta, pura
//   partes     { idDaPergunta | 'perfil': (e, t) => [{ id, nome, info?, nota?, frase?, toda?, corpo }] }   as seções embaixo dela
//   botoes     { idDaPergunta: Componente({ q }) }    o que dá para fazer com esta resposta, dentro do bloco de cor
//   janelas    { tipo: (j, e) => ({ titulo, corpo, classe?, presa? }) }    o que `acoes.abrir(tipo, …)` mostra
//   abas       { idDoAssunto: Componente }    os assuntos de Ajustes
// Uma área não importa de dentro de outra: o que duas usam mora em interface/ (pecas, leituras, graficos). De fora daqui só se
// entra numa área por três portas, que não cabem nestas chaves: main.jsx abre as telas de antes da interface (entrada/index.jsx,
// que por isso não está em AREAS, e iphone/primeiros.jsx), e a casca põe o campo de perguntar no lugar dele (conversa/perguntar.jsx).
import central from './central/index.jsx'
import sono from './sono/index.jsx'
import alerta from './alerta/index.jsx'
import coracao from './coracao/index.jsx'
import treinos from './treinos/index.jsx'
import habitos from './habitos/index.jsx'
import alimentacao from './alimentacao/index.jsx'
import idade from './idade/index.jsx'
import tendencias from './tendencias/index.jsx'
import perfil from './perfil/index.jsx'
import conversa from './conversa/index.jsx'
import ia from './ia/index.jsx'
import iphone from './iphone/index.jsx'
import ajustes from './ajustes/index.jsx'

export const AREAS = [central, sono, alerta, coracao, treinos, habitos, alimentacao, idade, tendencias, perfil, conversa, ia, iphone, ajustes]
const reunir = chave => Object.assign({}, ...AREAS.map(a => a[chave] || {}))
export const RESPOSTAS = reunir('respostas')
export const PARTES = reunir('partes')
export const BOTOES = reunir('botoes')
export const JANELAS = reunir('janelas')
export const ABAS_AJUSTES = reunir('abas')
