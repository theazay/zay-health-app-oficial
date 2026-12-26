// Versão do Zay Health e o HISTÓRICO (quem mostra é Ajustes · Sobre).
// Regra da família: funcionalidade nova visível = bump aqui + entrada no TOPO do histórico.
// A versão do servidor (servidor/zay/__init__.py) anda junto: servidor/teste/test_app.py confere.
export const ZAY_HEALTH_VERSAO = '0.9.4'

export const HISTORICO = [
  {
    versao: '0.9.4', data: '26/12/2026', titulo: 'O toque com o teclado aberto',
    itens: [
      'No iPhone, com o teclado aberto, o toque em “Enviar”, em “Corrigir peso” e no X das janelas vale na primeira vez. Na 0.9.3 esse primeiro toque podia se perder.',
    ],
  },
  {
    versao: '0.9.3', data: '26/12/2026', titulo: 'O campo de perguntar no pé da tela',
    itens: [
      'No iPhone, o campo “Perguntar outra coisa” e o botão de registrar ficam no pé da tela quando você volta de outro app. Antes, depois de digitar em outro app e voltar, os dois podiam ficar parados no meio da tela.',
      'Se você sair do app com o teclado aberto, ele volta com o teclado fechado. O que estava escrito continua no campo.',
    ],
  },
  {
    versao: '0.9.2', data: '26/12/2026', titulo: 'Avisos que continuam chegando',
    itens: [
      'Avisos no iPhone: se o aparelho deixar de receber, o app tenta ligar os avisos de novo quando você o abre. Se não conseguir, Ajustes > Avisos mostra “Avisos desligados”, e “Ligar avisos” resolve. Antes a tela dizia “ligado” e nada chegava.',
      'O aparelho que você desliga pela lista, em Ajustes > Avisos, fica desligado até você tocar em “Ligar avisos” nele. Antes ele voltava sozinho quando o app era aberto nele.',
      'Com o iPhone deitado, a resposta de “Mandar um teste” aparece na tela. Antes ela ficava abaixo do que se via.',
    ],
  },
  {
    versao: '0.9.1', data: '26/12/2026', titulo: 'O nome do app ao lado da logo',
    itens: [
      'Ao lado da logo agora está escrito “ZAY HEALTH”, com “status window” embaixo, como nos outros apps da casa. A tela de entrar também leva o nome.',
    ],
  },
  {
    versao: '0.9.0', data: '25/12/2026', titulo: 'Um treino de cada vez',
    itens: [
      'A conversa e os agentes agora veem os seus números um a um: cada treino, cada noite, cada dia e cada pesagem, e o que você comeu em calorias e nutrientes. O treino mais novo já vem comparado com os anteriores iguais a ele.',
      'O termo do cadastro mudou para dizer isso, e o app pergunta a quem já tem conta. Sem aceitar, tudo funciona igual e a IA recebe só o resumo. Continuam sem sair o seu nome, o e-mail, o lugar dos treinos, o texto das refeições e a medição minuto a minuto.',
      'Avisos no iPhone: corrigido o envio que a Apple recusava. O teste em Ajustes > Avisos agora diz quando não deu certo.',
      'Idade biológica: o VO₂ máx agora é a mediana dos últimos 30 dias, com a data à vista. Sem medida nova, ele conta cada vez menos a partir do dia 31 e sai da conta aos 90.',
      'O VO₂ máx é comparado com uma referência da Apple para a sua idade e sexo, medida pelo relógio, e pesa menos na conta. O peso das metas, que não tem data, conta pela metade, e dormir mais de 8 horas pesa um pouco mais.',
      'Por isso a idade biológica de quase todo mundo muda sem o corpo ter mudado, em geral para menos. O mês a mês foi refeito com a conta nova.',
      'A HRV da idade biológica agora é a da noite. Quem não dorme com o relógio fica sem esse fator, e pode ficar sem a resposta se tiver poucas medidas.',
      'Automação nova no iPhone, “VO₂ máx e peso (reforço)”: a cada 6 horas busca as duas medidas dos últimos 7 dias e recupera a que não chegou. Quem já ligou o iPhone cria só ela, em Ajustes > iPhone > Ligar um iPhone, sem desvincular o aparelho de hoje.',
      'A FC máxima das zonas agora também baixa, quando você marca esforço 9 ou 10 em três treinos aeróbicos no ano e o coração não chega à da fórmula da idade. A janela do treino diz de onde veio o número.',
      'Em “O que é VO₂ máx?”, as faixas são as da sua idade e sexo.',
      'Na janela do treino, as zonas dizem que quem calcula é o app e mostram os números para pôr no relógio, se você quiser as mesmas zonas nos dois.',
      'Marca nova: a linha de baixo do Z vira batimento. No iPhone, o ícone só troca se você tirar o app da Tela de Início e pôr de novo.',
    ],
  },
  {
    versao: '0.8.0', data: '25/12/2026', titulo: 'Onze perguntas',
    itens: [
      'O app agora responde perguntas: "Como estou hoje?", "Dormi bem?", "Posso treinar pesado?" e mais oito. Cada uma tem uma resposta curta, o porquê e, embaixo, os gráficos e as medidas que a sustentam.',
      'O que se chamava Sistema agora é Ajustes, com um assunto por aba. Os seus dados e o peso ficam em Sobre mim.',
      '"Perguntar outra coisa" abre a conversa com a IA que você escolheu, onde também chegam os recados dos agentes.',
      'No iPhone, o app pode ir para a Tela de Início e abre em tela inteira, em pé ou deitado. O passo a passo está em Ajustes > iPhone.',
      'Avisos no iPhone: em Ajustes > Avisos, você pode ser avisado quando um agente termina. Nasce desligado, e o aviso nunca leva medida, nome de agente nem recado. O termo do cadastro mudou para dizer isso.',
      'O que você estava escrevendo não se perde: refeição, agente e pergunta continuam onde pararam se a janela fechar ou a conexão cair.',
      'Apagar uma refeição vale na hora e oferece Desfazer.',
      'Uma medida sai do "seu normal" no mesmo ponto em que começa a tirar pontos da nota. Algumas respostas de dias passados podem mudar; a nota, não.',
      'No alerta do corpo, o termômetro saiu. Ficaram a chance, o que está fora do seu normal e o gráfico dos últimos 90 dias.',
    ],
  },
  {
    versao: '0.7.0', data: '24/12/2026', titulo: 'Agentes e conversa',
    itens: [
      'Agentes: tarefas que você cria e que olham os seus números no horário combinado (resumo da semana, água abaixo da meta, treino contra recuperação, meta da semana) e deixam um recado.',
      'Conversa: um ícone no topo abre o painel onde chegam os recados e onde você pergunta sobre sono, treinos, água, recuperação, peso e movimento. Ela só lê: não grava nem apaga nada.',
      'Você cria um agente por um modelo pronto, do zero ou pedindo na conversa. Ele nasce pausado, e "Testar agora" mostra como responde.',
      'Em Ajustes > IA: a chave "Agentes podem trabalhar sozinhos", que nasce desligada, e os limites de agentes, de execuções por dia e de tokens por mês.',
      'À IA que você escolheu vão o que você escreve na conversa ou num agente e, do app, só resumos em números. O termo do cadastro mudou para dizer isso. O recado fica no app: não vai para o Discord.',
    ],
  },
  {
    versao: '0.6.2', data: '16/12/2026', titulo: 'Campos alinhados',
    itens: [
      'Nas metas da Água e dos Anéis, os campos da mesma linha ficam na mesma altura, no computador e no celular.',
    ],
  },
  {
    versao: '0.6.1', data: '15/12/2026', titulo: 'Configurações em ordem',
    itens: [
      'Em Sistema, o iPhone vem primeiro e separado; depois, o que é do sistema: Conta, Segurança, Aparência, IA, Administração e Sobre.',
    ],
  },
  {
    versao: '0.6.0', data: '15/12/2026', titulo: 'A água pelo Discord',
    itens: [
      'Ajustes > Conta > Zay Hub: crie uma chave e o bot do Discord avisa a hora de beber água e anota o copo.',
      'A chave é só sua e alcança só a água. Peso, sono e treinos não saem do servidor.',
    ],
  },
  {
    versao: '0.5.0', data: '15/12/2026', titulo: 'O convite chega por e-mail',
    itens: [
      'Ao convidar alguém, a pessoa recebe um e-mail com os passos: entrar na rede da Tailscale, o endereço, o aplicativo para baixar e com qual e-mail entrar.',
      'Dá para colar o link de acesso da Tailscale, que vai junto, e mandar o convite de novo.',
      'Os e-mails do convite e do código ganharam a marca Zay.',
    ],
  },
  {
    versao: '0.4.0', data: '15/12/2026', titulo: 'IA com a sua chave',
    itens: [
      'Ajustes > IA: escolha a empresa, guarde a sua chave e ligue. Ela explica em texto o alerta do corpo e comenta o dia de alimentação e água.',
      'Administração: uma chave para o site central, que vai cuidar de todos os apps Zay num lugar só.',
      'A chave de IA fica cifrada na sua conta e a tela mostra só os quatro últimos caracteres. A IA nasce desligada, e só um resumo em números sai do servidor.',
    ],
  },
  {
    versao: '0.3.0', data: '15/12/2026', titulo: 'Um perfil só e telas grandes',
    itens: [
      'Perfil: nome, nascimento, tabela de referência, altura e peso num lugar só, com o resumo do corpo no alto. Alimentação e Idade biológica passam a ler de lá.',
      'Em monitor grande a interface inteira cresce, com os gráficos: em 4K a letra deixava de ser confortável.',
      'Sistema em abas, cada uma com um assunto: iPhone, Conta, Segurança, Aparência e Sobre. A troca do e-mail fica em Conta, junto das outras formas de entrar.',
      'Na Tela de Início do iPhone, o atalho mostra a marca do Zay Health em vez de uma letra.',
      'App e site abertos juntos: marcar dias no alerta do corpo em um não apaga mais o que foi marcado no outro, e a página avisa quando o servidor foi atualizado.',
      'iPhone: as automações pedem envio a cada 5 minutos (treinos e sono, 15), e a aba iPhone explica como manter tudo atualizado.',
      'No celular, as dicas dos gráficos aparecem inteiras, e o Perfil abre pelo ícone no alto.',
    ],
  },
  {
    versao: '0.2.0', data: '15/12/2026', titulo: 'Perfil e administração',
    itens: [
      'Meu perfil: corrigir nome, nascimento, tabela de referência e altura, e trocar o e-mail com um código enviado para o novo.',
      'Administração, só para quem cuida do servidor: convidar, suspender e apagar contas, ver o estado e fazer um backup na hora.',
      'Peso: registrar, corrigir e ignorar uma pesagem errada, em Alimentação. Vale por cima do que vem do app Saúde.',
      'As datas ganharam um campo próprio: dá para digitar direto, e o calendário começa pelo ano.',
      'A caixa do termo segue o visual do app.',
    ],
  },
  {
    versao: '0.1.0', data: '15/12/2026', titulo: 'O Zay Health com conta',
    itens: [
      'Cadastro no primeiro uso, com Google ou código por e-mail. O login da Apple está pronto e liga quando houver a conta de desenvolvedor.',
      'Os seus dados moram no servidor, cifrados com uma chave só sua. O aplicativo do PC e o site mostram a mesma coisa.',
      'Conta: aparelhos e acessos, sair de todos, baixar tudo o que é seu e apagar a conta.',
      'Meu iPhone: vincular com um toque e importar o histórico do app Saúde pela própria tela.',
      'As telas e as contas vêm do Zay Health 1.5.',
    ],
  },
]

export const PROJETO = 'https://github.com/theazay/zay-health-app-oficial'
export const OWNER = { nome: 'AZAY', github: 'https://github.com/theazay' }
export const CO_OWNERS = []      // colaboradores entram aqui (e no Sobre) quando aparecerem no git
