import AbaAvisos from './avisos.jsx'
import AbaIphone from './iphone.jsx'
import { janelaDaChave } from './chave.jsx'
import { vinculoAtual } from './vinculo.js'
import './estilo.css'

export default { id: 'iphone', janelas: { vinculo: () => janelaDaChave(!!vinculoAtual()) }, abas: { iphone: AbaIphone, avisos: AbaAvisos } }
