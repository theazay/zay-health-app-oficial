// O TERMO DO CADASTRO, palavra por palavra, e o que se diz a quem aceitou uma versão anterior. A conta guarda a versão que a
// pessoa aceitou: mudou uma vírgula aqui, muda VERSAO_DO_TERMO e TERMO em servidor/zay/web.py (teste/entrada.test.js cobra as três).
import React from 'react'
import { aceitarTermo, useSessao } from '../nucleo/sessao.js'
import { useAcao } from './acao.js'
import { B } from './controles.jsx'

/** Mora junto do texto porque é ela que a página manda ao aceitar: a versão do que a pessoa LEU, e não a que o servidor já pede. */
export const VERSAO_DO_TERMO = '2026-12-25.2'

export const TERMO = [
  ['O que guardamos', 'as medidas que o seu iPhone enviar (coração, sono, treinos, atividade, peso), o que você anotar de comida e água, e este cadastro.'],
  ['Para quê', 'só para mostrar a você os seus números. Nada vai para propaganda, e para outra empresa só vai o que você ligar: a IA, o Zay Hub ou os avisos no aparelho.'],
  ['IA', 'nasce desligada. Se você ligar e guardar a sua própria chave, um resumo em números do dia vai à empresa de IA que você escolher, e só quando você pedir. '
    + 'Dá para desligar quando quiser.'],
  ['Agentes', 'são tarefas que você cria. Só trabalham sozinhos se você ligar isso, à parte: aí, no horário de cada um, os números das consultas dele vão à mesma '
    + 'empresa de IA, mesmo com o app fechado. O que você escreve na conversa ou num agente (a mensagem, a descrição e o pedido dele) também vai a essa empresa, com a sua '
    + 'chave: não escreva ali o que não quer que ela leia. O que eles respondem fica aqui dentro.'],
  ['O que a conversa e os agentes mandam', 'só números: totais, médias e, quando a pergunta ou o agente pede, um a um. De cada treino, o dia, a hora, o tipo, a duração, a distância, '
    + 'o ritmo, as calorias, os batimentos, a subida e o esforço. De cada noite, a hora de deitar e de acordar e o tempo dormido, em sono profundo, em REM e acordado. De cada dia, '
    + 'a variação dos batimentos (HRV), o batimento em repouso, o oxigênio, a respiração, o VO₂ máx, os passos, o exercício, as calorias, a água e a meta dela, o peso e os nutrientes do que você '
    + 'comeu. Do que o app guarda, nunca vão o seu nome, o seu e-mail, o lugar do treino, o texto das refeições nem a medição minuto a minuto.'],
  ['Avisos no aparelho', 'nascem desligados. Se você ligar, quando um agente termina, o servidor manda ao serviço de notificações do seu aparelho (Apple, Google, Mozilla ou '
    + 'Microsoft) só um aviso fixo (“Um agente terminou”), a hora e quantos avisos você ainda não viu, cifrados. Nenhuma medida nem nome vai junto.'],
  ['Zay Hub', 'nasce desligado. Se você criar a chave, a sua água do dia, só em números, passa pelo Discord para avisar e anotar. Nenhuma outra medida vai.'],
  ['Onde', 'em um servidor particular, cifrados com uma chave só da sua conta.'],
  ['Quem pode ver', 'você. Quem administra o servidor guarda a chave-mestra e, tecnicamente, conseguiria abrir: entre só se confia nessa pessoa. Na tela dela aparecem só o '
    + 'seu nome, o e-mail e a data da conta.'],
  ['Você manda', 'em Conta dá para baixar tudo ou apagar tudo na hora. As cópias de segurança vencem depois, no prazo de quem administra o servidor.'],
]
export const ACEITE = 'Li e concordo em guardar os meus dados de saúde neste servidor, para as finalidades acima.'


/* ------------------------------------------------ quem já tinha conta quando ele mudou */
/** O que entrou em cada versão, para dizer a cada pessoa o que mudou desde a que ELA aceitou. Versão nova do termo: mais uma linha no fim. */
const NOVIDADES = [
  ['2026-12-15.2', 'Quem pode ver', 'na tela de quem administra o servidor aparecem o seu nome, o e-\u2060mail e a data da conta.'],
  ['2026-12-15.3', 'IA', 'nasce desligada. Se você ligar, com a sua chave, um resumo do dia em números vai à empresa que você escolher, quando você pedir.'],
  ['2026-12-15.4', 'Zay Hub', 'nasce desligado. Se você criar a chave, a sua água do dia passa pelo Discord.'],
  ['2026-12-24.2', 'Conversa e agentes', 'com a IA ligada, os números que eles consultam e o que você escreve neles vão à mesma empresa. Um agente só trabalha sozinho se você ligar isso, à parte.'],
  ['2026-12-25.1', 'Avisos no aparelho', 'nascem desligados. Se você ligar, um aviso fixo, sem medida nem nome, passa pela Apple, pelo Google, pela Mozilla ou pela Microsoft.'],
  ['2026-12-25.2', 'Os seus números, um a um', 'com a IA ligada, a conversa e os agentes passam a poder mandar a ela cada treino, cada noite, cada dia e cada pesagem, e as calorias e os nutrientes do que você comeu em cada dia.'],
]
export const SEGUE = 'Continuam sem sair: o seu nome, o seu e-\u2060mail, o lugar dos treinos, o texto das refeições e a medição minuto a minuto.'
/** O que a conversa e os agentes mandam de quem não aceitou o um a um. */
export const SO_O_RESUMO = 'só o resumo: totais, médias, a noite mais curta, as medidas mais recentes, a água e a meta dela, e o primeiro e o último peso do período'
export const SEM_ACEITAR = `Sem aceitar, o app funciona igual, e a conversa e os agentes mandam ${SO_O_RESUMO}. Dá para aceitar depois, em Ajustes\u00a0>\u00a0IA.`

/** ".10" vem depois de ".2": comparar o texto não basta. */
const antesDe = (a, b) => String(a || '').localeCompare(b, 'en', { numeric: true }) < 0
export const novidadesDesde = aceito => NOVIDADES.filter(([versao]) => antesDe(aceito, versao))
/** Falta o aceite do um a um? É a mesma conta de TERMO_DO_DETALHE em servidor/zay/agentes_app.py, e quem decide o que sai é o servidor. */
export const TERMO_DO_DETALHE = '2026-12-25.2'
export const semDetalhe = pessoa => !!pessoa && pessoa.termo !== undefined && antesDe(pessoa.termo, TERMO_DO_DETALHE)

/** O que mudou e as duas respostas. Aparece ao abrir o app (areas/entrada) e numa janela, por Ajustes > IA (areas/ia). */
export function TermoMudou({ aceitou, depois }) {
  const { pessoa } = useSessao()
  const [s, rodar] = useAcao()
  const aceitar = () => rodar(async () => {
    await aceitarTermo(VERSAO_DO_TERMO)
    if (aceitou) aceitou()
  })
  return (
    <div className="z-mudou">
      <p className="z-p">Desde que você aceitou, mudou isto:</p>
      <ul>{novidadesDesde(pessoa && pessoa.termo).map(([versao, oque, texto]) => <li key={versao}><b>{oque}:</b> {texto}</li>)}</ul>
      <p className="z-p z-fraco">{SEGUE}</p>
      {s.erro && <p className="z-erro" role="alert">{s.erro}</p>}
      <div className="z-acoes">
        <B tom="cheio" disabled={s.indo} onClick={aceitar}>{s.indo ? 'Guardando…' : 'Li e aceito o termo'}</B>
        <B tom="texto" disabled={s.indo} onClick={depois}>Agora não</B>
      </div>
      <p className="z-nota">{SEM_ACEITAR}</p>
    </div>
  )
}

export default function Termo({ children }) {
  return (
    <section className="z-termo" aria-label="O que acontece com os seus dados">
      <h2>O que acontece com os seus dados</h2>
      <ul>{TERMO.map(([oque, texto]) => <li key={oque}><b>{oque}:</b> {texto}</li>)}</ul>
      {children}
    </section>
  )
}
