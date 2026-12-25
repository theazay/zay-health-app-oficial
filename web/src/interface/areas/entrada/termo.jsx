// O TERMO DO CADASTRO, palavra por palavra. A conta guarda a versão que a pessoa aceitou: mudou uma vírgula aqui, muda
// TERMO em servidor/zay/web.py (teste/entrada.test.js cobra as duas coisas).
import React from 'react'

export const TERMO = [
  ['O que guardamos', 'as medidas que o seu iPhone enviar (coração, sono, treinos, atividade, peso), o que você anotar de comida e água, e este cadastro.'],
  ['Para quê', 'só para mostrar a você os seus números. Nada vai para propaganda, e para outra empresa só vai o que você ligar: a IA, o Zay Hub ou os avisos no aparelho.'],
  ['IA', 'nasce desligada. Se você ligar e guardar a sua própria chave, um resumo em números do dia vai à empresa de IA que você escolher, e só quando você pedir. '
    + 'Dá para desligar quando quiser.'],
  ['Agentes', 'são tarefas que você cria. Só trabalham sozinhos se você ligar isso, à parte: aí, no horário de cada um, o resumo em números das consultas dele vai à mesma '
    + 'empresa de IA, mesmo com o app fechado. O que você escreve na conversa ou num agente (a mensagem, a descrição e o pedido dele) também vai a essa empresa, com a sua '
    + 'chave: não escreva ali o que não quer que ela leia. O que eles respondem fica aqui dentro.'],
  ['Avisos no aparelho', 'nascem desligados. Se você ligar, quando um agente termina, o servidor manda ao serviço de notificações do seu aparelho (Apple, Google, Mozilla ou '
    + 'Microsoft) só um aviso fixo (“Um agente terminou”), a hora e quantos avisos você ainda não viu, cifrados. Nenhuma medida nem nome vai junto.'],
  ['Zay Hub', 'nasce desligado. Se você criar a chave, a sua água do dia, só em números, passa pelo Discord para avisar e anotar. Nenhuma outra medida vai.'],
  ['Onde', 'em um servidor particular, cifrados com uma chave só da sua conta.'],
  ['Quem pode ver', 'você. Quem administra o servidor guarda a chave-mestra e, tecnicamente, conseguiria abrir: entre só se confia nessa pessoa. Na tela dela aparecem só o '
    + 'seu nome, o e-mail e a data da conta.'],
  ['Você manda', 'em Conta dá para baixar tudo ou apagar tudo na hora. As cópias de segurança vencem depois, no prazo de quem administra o servidor.'],
]
export const ACEITE = 'Li e concordo em guardar os meus dados de saúde neste servidor, para as finalidades acima.'

export default function Termo({ children }) {
  return (
    <section className="z-termo" aria-label="O que acontece com os seus dados">
      <h2>O que acontece com os seus dados</h2>
      <ul>{TERMO.map(([oque, texto]) => <li key={oque}><b>{oque}:</b> {texto}</li>)}</ul>
      {children}
    </section>
  )
}
