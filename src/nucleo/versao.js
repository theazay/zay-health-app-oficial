// Versão do Zay Health e o HISTÓRICO (quem mostra é Sistema · Sobre).
// Regra da família: funcionalidade nova visível = bump aqui + entrada no TOPO do histórico.
// A versão do receptor (servidor.py, VERSAO_APP) anda junto: é o mesmo app.
export const ZAY_HEALTH_VERSAO = '1.5.0'

export const HISTORICO = [
  {
    versao: '1.5.0', data: '15/12/2026', titulo: 'Treino completo, evolução e idade biológica',
    itens: [
      'Treinos: cada treino mostra o que o app da Apple mostra e o relógio já mandava: curva de batimentos, tempo em cada zona, parciais por km, ritmo, cadência, esforço, calorias ativas e totais, tempo, recuperação em 1 e 2 minutos e recordes.',
      'Estou evoluindo? Compara só treinos iguais (dentro com dentro, rua com rua), separa o antes e o depois de uma pausa longa e diz o veredito com os números ao lado. Com poucos treinos, diz que ainda é cedo.',
      'Idade biológica: nove medidas do relógio e do diário (fôlego, FC em repouso, HRV, sono, regularidade, passos, exercício, IMC e recuperação) viram uma estimativa em anos, com margem de erro e o peso de cada uma. Precisa do seu nascimento, sexo e altura, que ficam só neste computador. Não é diagnóstico.',
      'Receptor: além do IP, dá para vincular o iPhone pelo nome do PC na Tailscale, que não muda com o roteador e vale fora de casa.',
      'Telas ajustadas para o tamanho de celular.',
    ],
  },
  {
    versao: '1.4.1', data: '01/12/2026', titulo: 'A água do Hub aparece na tela',
    itens: [
      'A água anotada pelo Zay Hub (Discord) entrava no diário, mas a janela aberta do app continuava mostrando o número de antes — o cartão de Água ficava em 0 ml até o app ser reiniciado. A tela só lia o diário ao abrir.',
      'Agora ela confere a cada 30 segundos (e ao voltar para a janela) se o diário mudou por fora, e relê: o copo que você marcou pelo celular aparece sozinho, com o ritmo e a meta já recalculados. O Desfazer do Hub também.',
      'Nada muda para quem não usa o Hub.',
    ],
  },
  {
    versao: '1.4.0', data: '30/11/2026', titulo: 'Aviso de água pelo Zay Hub (opcional)',
    itens: [
      'O Zay Hub (o bot do Discord da família) passa a poder avisar a hora de beber água e anotar o copo pelo celular. O que você anota por lá cai no mesmo diário desta tela, com a mesma meta (peso e treino, ou a fixa).',
      'Nasce DESLIGADO. Só liga com "api_externa": true no health-config.json (bandeja · Abrir configurações) e reiniciando o app. Sem isso nada muda e as rotas novas nem existem.',
      'Por ali só sai ÁGUA, e só em números: quanto foi bebido, a meta e quanto falta. Peso, sono, coração, treino e refeições continuam só nesta máquina — o peso e o treino entram na conta da meta, mas não vão na resposta.',
      'Continua valendo só para este computador: ligar a opção não abre nada para a rede.',
    ],
  },
  {
    versao: '1.3.5', data: '30/11/2026', titulo: 'Suas metas dos anéis',
    itens: [
      'Hábitos · Anéis · "ajustar metas": digite as metas de Mover, Exercício e Em pé (as do Fitness no iPhone) e de quando elas valem. Valem dali em diante, nas Missões do dia e nos Hábitos.',
      'Entre a sua meta e a do relógio (de um export do app Saúde), vale a mais recente; o dia que trouxe a meta do relógio usa a dele. Dá para remover uma meta sua e voltar à do relógio.',
      'As metas ficam no banco do diário, que entra no backup diário.',
    ],
  },
  {
    versao: '1.3.4', data: '30/11/2026', titulo: 'Os anéis voltam a acender',
    itens: [
      'O Health Auto Export manda quanto você se moveu, mas não as metas dos anéis — elas só vinham do export do app Saúde. Desde o último export, todo dia aparecia "sem meta registrada" e os anéis ficavam apagados.',
      'Agora o dia sem meta usa a última meta conhecida do relógio (as Missões do dia e os Hábitos dizem de que dia ela é). Importar um export novo do app Saúde atualiza as metas.',
    ],
  },
  {
    versao: '1.3.3', data: '19/11/2026', titulo: 'Vincular o iPhone volta a aceitar o código',
    itens: [
      'No Safari do iPhone, a página de vincular recusava até o código certo com "Abra a página pelo endereço que o painel mostra". A página agora diz ao Safari de onde o formulário vem, e o código certo passa — páginas de fora continuam barradas.',
    ],
  },
  {
    versao: '1.3.2', data: '15/11/2026', titulo: 'O app avisa quando o Firewall barra o iPhone',
    itens: [
      'O app confere (só lendo) se o Firewall do Windows deixa o iPhone chegar até ele. Se estiver barrando, avisa na bandeja ao abrir e mostra na tela Receptor do iPhone o motivo e o comando exato para resolver, com botão de copiar.',
      'Nasceu de hoje: a regra do Firewall ficou presa ao receptor antigo (Python) e, com o app instalado, nenhum envio entrou por horas sem aviso nenhum.',
      'O Status da bandeja e o Sistema dizem se o Firewall libera o iPhone.',
    ],
  },
  {
    versao: '1.3.1', data: '15/11/2026', titulo: 'Barra de rolagem no tema',
    itens: ['A barra de rolagem ficou fina e discreta, na luz do tema escolhido (nada do cinza do Windows), como nos irmãos.'],
  },
  {
    versao: '1.3', data: '15/11/2026', titulo: 'No padrão da família',
    itens: [
      'Resgate dos dados: se o app achar os seus dados numa cópia que o Windows guardou dentro do app Claude (onde o receptor rodava antes), ele pergunta e os traz para o lugar certo — a pasta atual vira backup, nada é apagado.',
      'O painel do receptor virou a tela Receptor do iPhone, dentro do app e no tema: vincular o iPhone (com botões de copiar), o código de pareamento, os envios recusados e os últimos envios.',
      'A janela ganhou a moldura da família: sem a barra do Windows, botões no tema e a borda acesa na luz do tema escolhido.',
      'A bandeja é a mesma dos irmãos: Abrir, Receptor do iPhone, Status do servidor, Relatório de diagnóstico, Reiniciar, as pastas (dados, backups, logs, configurações), Iniciar com o Windows e Encerrar.',
      'Dados e backups: um backup automático por dia (diário, marcas, tema, IA e configuração; os 30 mais recentes e o último de cada mês) e a chave "sqlite" no config para guardar o banco onde você quiser (ex.: D:/Databases/zay-health).',
      'A configuração mora na pasta config, como nos irmãos (a bandeja abre).',
      'Encerrou pela bandeja? A tela avisa "O Zay Health foi encerrado" e para de gravar, com Tentar reconectar.',
    ],
  },
  {
    versao: '1.2', data: '15/11/2026', titulo: 'O aplicativo',
    itens: [
      'O Zay Health virou um programa de verdade: janela própria (não abre mais no navegador), ícone na bandeja do Windows e instalador com atalho no menu Iniciar e na área de trabalho.',
      'Fechar a janela só a esconde: o app continua na bandeja recebendo do iPhone. Para sair de vez, bandeja → Encerrar.',
      'Abrir de novo traz a janela que já está aberta (uma instância só).',
      'Iniciar com o Windows agora abre o app escondido na bandeja; também dá para ligar pelo menu da bandeja.',
      'Barra de título escura, combinando com o app.',
      'Maximizado numa tela larga, o app ocupa a janela inteira: acabou a faixa vazia à direita da Central.',
    ],
  },
  {
    versao: '1.1', data: '15/11/2026', titulo: 'Alimentação e água',
    itens: [
      'Nova área Alimentação: o diário de água (copo, garrafa ou outra quantidade) e de refeições.',
      'Refeição em dois níveis: rápida (o que comeu, porção leve/normal/pesada e uma nota de qualidade) ou detalhada em alimentos e gramas, com calorias e macros por uma tabela embutida de alimentos brasileiros (valores aproximados) e os seus próprios alimentos.',
      'Meta de água pelo peso (35 ml por kg, ajustável) mais um acréscimo nos dias de treino, ou uma meta fixa; meta de calorias opcional.',
      'Lembretes para bater as metas: o ritmo da água ao longo do dia (fechando 2 h antes da sua hora de deitar de costume), refeições pelo horário, jantar perto de dormir e o alerta do corpo.',
      'Padrões do seu histórico: jantar tarde, pouca água e noite pesada comparados com o sono e a HRV seguintes (aparecem com dias suficientes de diário).',
      'A IA opcional também comenta o dia do diário — vai só o resumo em números, nunca o que você escreveu.',
      'Na Central, o cartão Água e refeições com os botões rápidos.',
    ],
  },
  {
    versao: '1.0', data: '15/11/2026', titulo: 'A interface',
    itens: [
      'O app ganha a interface desenhada no laboratório (a "fusão"): Central do dia com a nota de prontidão, Sono, Coração, Hábitos, Treinos, Tendências e Sistema, nos seis temas da família.',
      'Os dados vêm direto do receptor e a tela se atualiza sozinha quando chega envio novo do iPhone (confere a cada 30 segundos e ao voltar para a aba).',
      'Alerta do corpo: a chance de você estar "ficando mal", calculada com os seus sinais contra o seu normal. Suas respostas ("bem", "fiquei mal") calibram a conta e ficam guardadas neste PC.',
      'IA opcional e desligada por padrão para explicar o alerta em texto; com o Ollama, nada sai do computador.',
      '"O que é isso?" nas medidas importantes, com exemplos do que é bom e do que pede atenção.',
      'Iniciar com o Windows (opcional, desligado por padrão): o receptor sobe sozinho e o iPhone sempre tem para onde mandar.',
      'O painel de diagnóstico do receptor continua em /painel (vincular o iPhone, envios recusados, cabeçalhos).',
    ],
  },
  {
    versao: '0.4', data: '15/11/2026', titulo: 'IA no receptor',
    itens: ['Rotas locais da IA (/api/ia/*), chave no Gerenciador de Credenciais do Windows, resumo do alerta validado campo a campo.'],
  },
  {
    versao: '0.3', data: '14/11/2026', titulo: 'Receptor e importador',
    itens: [
      'O iPhone manda os dados do relógio pela rede de casa (Health Auto Export); o bruto é guardado antes de responder e o banco é reconstruível.',
      'O export.zip do app Saúde entra no banco: quatro anos de histórico ao lado do que chega do iPhone.',
    ],
  },
]

export const PROJETO = 'https://github.com/theazay/zay-health-app'
export const OWNER = { nome: 'AZAY', github: 'https://github.com/theazay' }
export const CO_OWNERS = []      // colaboradores entram aqui (e no Sobre) quando aparecerem no git
