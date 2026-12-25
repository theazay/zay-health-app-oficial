// AJUSTES, os assuntos da conta e do sistema: Conta, Segurança, Aparência, Administração e Sobre. (iPhone, Avisos e IA são
// de outras áreas.) Cada aba devolve blocos; a moldura, com o título e a fita de assuntos, é da casca (interface/index.jsx).
import Administracao from './administracao.jsx'
import Aparencia from './aparencia.jsx'
import Conta from './conta.jsx'
import janelas from './janelas.jsx'
import Seguranca from './seguranca.jsx'
import Sobre from './sobre.jsx'
import './estilo.css'

export default { id: 'ajustes', janelas, abas: { conta: Conta, seguranca: Seguranca, aparencia: Aparencia, administracao: Administracao, sobre: Sobre } }
