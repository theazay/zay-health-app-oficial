# Histórico

O Zay Health começou como um aplicativo para um computador só, sem login. Na 1.5.0 ele ganhou uma versão com contas, para
um servidor próprio, que recomeçou a contagem em 0.1.0 e é a deste repositório. Os commits dos dois estão aqui; o último da
versão de um computador só tem a etiqueta `local-v1.5.0`.

## Versão com contas

### 0.9.4 · 26/12/2026 · O toque com o teclado aberto

- No iPhone, com o teclado aberto, o toque em “Enviar”, em “Corrigir peso” e no X das janelas vale na primeira vez. Na 0.9.3 esse primeiro toque podia se perder.

### 0.9.3 · 26/12/2026 · O campo de perguntar no pé da tela

- No iPhone, o campo “Perguntar outra coisa” e o botão de registrar ficam no pé da tela quando você volta de outro app. Antes, depois de digitar em outro app e voltar, os dois podiam ficar parados no meio da tela.
- Se você sair do app com o teclado aberto, ele volta com o teclado fechado. O que estava escrito continua no campo.

### 0.9.2 · 26/12/2026 · Avisos que continuam chegando

- Avisos no iPhone: se o aparelho deixar de receber, o app tenta ligar os avisos de novo quando você o abre. Se não conseguir, Ajustes > Avisos mostra “Avisos desligados”, e “Ligar avisos” resolve. Antes a tela dizia “ligado” e nada chegava.
- O aparelho que você desliga pela lista, em Ajustes > Avisos, fica desligado até você tocar em “Ligar avisos” nele. Antes ele voltava sozinho quando o app era aberto nele.
- Com o iPhone deitado, a resposta de “Mandar um teste” aparece na tela. Antes ela ficava abaixo do que se via.

### 0.9.1 · 26/12/2026 · O nome do app ao lado da logo

- Ao lado da logo agora está escrito “ZAY HEALTH”, com “status window” embaixo, como nos outros apps da casa. A tela de entrar também leva o nome.

### 0.9.0 · 25/12/2026 · Um treino de cada vez

- A conversa e os agentes agora veem os seus números um a um: cada treino, cada noite, cada dia e cada pesagem, e o que você comeu em calorias e nutrientes. O treino mais novo já vem comparado com os anteriores iguais a ele.
- O termo do cadastro mudou para dizer isso, e o app pergunta a quem já tem conta. Sem aceitar, tudo funciona igual e a IA recebe só o resumo. Continuam sem sair o seu nome, o e-mail, o lugar dos treinos, o texto das refeições e a medição minuto a minuto.
- Avisos no iPhone: corrigido o envio que a Apple recusava. O teste em Ajustes > Avisos agora diz quando não deu certo.
- Idade biológica: o VO₂ máx agora é a mediana dos últimos 30 dias, com a data à vista. Sem medida nova, ele conta cada vez menos a partir do dia 31 e sai da conta aos 90.
- O VO₂ máx é comparado com uma referência da Apple para a sua idade e sexo, medida pelo relógio, e pesa menos na conta. O peso das metas, que não tem data, conta pela metade, e dormir mais de 8 horas pesa um pouco mais.
- Por isso a idade biológica de quase todo mundo muda sem o corpo ter mudado, em geral para menos. O mês a mês foi refeito com a conta nova.
- A HRV da idade biológica agora é a da noite. Quem não dorme com o relógio fica sem esse fator, e pode ficar sem a resposta se tiver poucas medidas.
- Automação nova no iPhone, “VO₂ máx e peso (reforço)”: a cada 6 horas busca as duas medidas dos últimos 7 dias e recupera a que não chegou. Quem já ligou o iPhone cria só ela, em Ajustes > iPhone > Ligar um iPhone, sem desvincular o aparelho de hoje.
- A FC máxima das zonas agora também baixa, quando você marca esforço 9 ou 10 em três treinos aeróbicos no ano e o coração não chega à da fórmula da idade. A janela do treino diz de onde veio o número.
- Em “O que é VO₂ máx?”, as faixas são as da sua idade e sexo.
- Na janela do treino, as zonas dizem que quem calcula é o app e mostram os números para pôr no relógio, se você quiser as mesmas zonas nos dois.
- Marca nova: a linha de baixo do Z vira batimento. No iPhone, o ícone só troca se você tirar o app da Tela de Início e pôr de novo.

### 0.8.0 · 25/12/2026 · Onze perguntas

- O app agora responde perguntas: "Como estou hoje?", "Dormi bem?", "Posso treinar pesado?" e mais oito. Cada uma tem uma resposta curta, o porquê e, embaixo, os gráficos e as medidas que a sustentam.
- O que se chamava Sistema agora é Ajustes, com um assunto por aba. Os seus dados e o peso ficam em Sobre mim.
- "Perguntar outra coisa" abre a conversa com a IA que você escolheu, onde também chegam os recados dos agentes.
- No iPhone, o app pode ir para a Tela de Início e abre em tela inteira, em pé ou deitado. O passo a passo está em Ajustes > iPhone.
- Avisos no iPhone: em Ajustes > Avisos, você pode ser avisado quando um agente termina. Nasce desligado, e o aviso nunca leva medida, nome de agente nem recado. O termo do cadastro mudou para dizer isso.
- O que você estava escrevendo não se perde: refeição, agente e pergunta continuam onde pararam se a janela fechar ou a conexão cair.
- Apagar uma refeição vale na hora e oferece Desfazer.
- Uma medida sai do "seu normal" no mesmo ponto em que começa a tirar pontos da nota. Algumas respostas de dias passados podem mudar; a nota, não.
- No alerta do corpo, o termômetro saiu. Ficaram a chance, o que está fora do seu normal e o gráfico dos últimos 90 dias.

### 0.7.0 · 24/12/2026 · Agentes e conversa

- Agentes: tarefas que você cria e que olham os seus números no horário combinado (resumo da semana, água abaixo da meta, treino contra recuperação, meta da semana) e deixam um recado.
- Conversa: um ícone no topo abre o painel onde chegam os recados e onde você pergunta sobre sono, treinos, água, recuperação, peso e movimento. Ela só lê: não grava nem apaga nada.
- Você cria um agente por um modelo pronto, do zero ou pedindo na conversa. Ele nasce pausado, e "Testar agora" mostra como responde.
- Em Ajustes > IA: a chave "Agentes podem trabalhar sozinhos", que nasce desligada, e os limites de agentes, de execuções por dia e de tokens por mês.
- À IA que você escolheu vão o que você escreve na conversa ou num agente e, do app, só resumos em números. O termo do cadastro mudou para dizer isso. O recado fica no app: não vai para o Discord.

### 0.6.2 · 16/12/2026 · Campos alinhados

- Nas metas da Água e dos Anéis, os campos da mesma linha ficam na mesma altura, no computador e no celular.

### 0.6.1 · 15/12/2026 · Configurações em ordem

- Em Sistema, o iPhone vem primeiro e separado; depois, o que é do sistema: Conta, Segurança, Aparência, IA, Administração e Sobre.

### 0.6.0 · 15/12/2026 · A água pelo Discord

- Ajustes > Conta > Zay Hub: crie uma chave e o bot do Discord avisa a hora de beber água e anota o copo.
- A chave é só sua e alcança só a água. Peso, sono e treinos não saem do servidor.

### 0.5.0 · 15/12/2026 · O convite chega por e-mail

- Ao convidar alguém, a pessoa recebe um e-mail com os passos: entrar na rede da Tailscale, o endereço, o aplicativo para baixar e com qual e-mail entrar.
- Dá para colar o link de acesso da Tailscale, que vai junto, e mandar o convite de novo.
- Os e-mails do convite e do código ganharam a marca Zay.

### 0.4.0 · 15/12/2026 · IA com a sua chave

- Ajustes > IA: escolha a empresa, guarde a sua chave e ligue. Ela explica em texto o alerta do corpo e comenta o dia de alimentação e água.
- Administração: uma chave para o site central, que vai cuidar de todos os apps Zay num lugar só.
- A chave de IA fica cifrada na sua conta e a tela mostra só os quatro últimos caracteres. A IA nasce desligada, e só um resumo em números sai do servidor.

### 0.3.0 · 15/12/2026 · Um perfil só e telas grandes

- Perfil: nome, nascimento, tabela de referência, altura e peso num lugar só, com o resumo do corpo no alto. Alimentação e Idade biológica passam a ler de lá.
- Em monitor grande a interface inteira cresce, com os gráficos: em 4K a letra deixava de ser confortável.
- Sistema em abas, cada uma com um assunto: iPhone, Conta, Segurança, Aparência e Sobre. A troca do e-mail fica em Conta, junto das outras formas de entrar.
- Na Tela de Início do iPhone, o atalho mostra a marca do Zay Health em vez de uma letra.
- App e site abertos juntos: marcar dias no alerta do corpo em um não apaga mais o que foi marcado no outro, e a página avisa quando o servidor foi atualizado.
- iPhone: as automações pedem envio a cada 5 minutos (treinos e sono, 15), e a aba iPhone explica como manter tudo atualizado.
- No celular, as dicas dos gráficos aparecem inteiras, e o Perfil abre pelo ícone no alto.

### 0.2.0 · 15/12/2026 · Perfil e administração

- Meu perfil: corrigir nome, nascimento, tabela de referência e altura, e trocar o e-mail com um código enviado para o novo.
- Administração, só para quem cuida do servidor: convidar, suspender e apagar contas, ver o estado e fazer um backup na hora.
- Peso: registrar, corrigir e ignorar uma pesagem errada, em Alimentação. Vale por cima do que vem do app Saúde.
- As datas ganharam um campo próprio: dá para digitar direto, e o calendário começa pelo ano.
- A caixa do termo segue o visual do app.

### 0.1.0 · 15/12/2026 · O Zay Health com conta

- Cadastro no primeiro uso, com Google ou código por e-mail. O login da Apple está pronto e liga quando houver a conta de desenvolvedor.
- Os seus dados moram no servidor, cifrados com uma chave só sua. O aplicativo do PC e o site mostram a mesma coisa.
- Conta: aparelhos e acessos, sair de todos, baixar tudo o que é seu e apagar a conta.
- Meu iPhone: vincular com um toque e importar o histórico do app Saúde pela própria tela.
- As telas e as contas vêm do Zay Health 1.5.

## Versão para um computador só

### 1.5.0 · 15/12/2026 · Treino completo, evolução e idade biológica

- Treinos: cada treino mostra o que o app da Apple mostra e o relógio já mandava: curva de batimentos, tempo em cada zona, parciais por km, ritmo, cadência, esforço, calorias ativas e totais, tempo, recuperação em 1 e 2 minutos e recordes.
- Estou evoluindo? Compara só treinos iguais (dentro com dentro, rua com rua), separa o antes e o depois de uma pausa longa e diz o veredito com os números ao lado. Com poucos treinos, diz que ainda é cedo.
- Idade biológica: nove medidas do relógio e do diário (fôlego, FC em repouso, HRV, sono, regularidade, passos, exercício, IMC e recuperação) viram uma estimativa em anos, com margem de erro e o peso de cada uma. Precisa do seu nascimento, sexo e altura, que ficam só neste computador. Não é diagnóstico.
- Receptor: além do IP, dá para vincular o iPhone pelo nome do PC na Tailscale, que não muda com o roteador e vale fora de casa.
- Telas ajustadas para o tamanho de celular.

### 1.4.1 · 01/12/2026 · A água do Hub aparece na tela

- A água anotada pelo Zay Hub (Discord) entrava no diário, mas a janela aberta do app continuava mostrando o número de antes — o cartão de Água ficava em 0 ml até o app ser reiniciado. A tela só lia o diário ao abrir.
- Agora ela confere a cada 30 segundos (e ao voltar para a janela) se o diário mudou por fora, e relê: o copo que você marcou pelo celular aparece sozinho, com o ritmo e a meta já recalculados. O Desfazer do Hub também.
- Nada muda para quem não usa o Hub.

### 1.4.0 · 30/11/2026 · Aviso de água pelo Zay Hub (opcional)

- O Zay Hub (o bot do Discord da família) passa a poder avisar a hora de beber água e anotar o copo pelo celular. O que você anota por lá cai no mesmo diário desta tela, com a mesma meta (peso e treino, ou a fixa).
- Nasce DESLIGADO. Só liga com "api_externa": true no health-config.json (bandeja · Abrir configurações) e reiniciando o app. Sem isso nada muda e as rotas novas nem existem.
- Por ali só sai ÁGUA, e só em números: quanto foi bebido, a meta e quanto falta. Peso, sono, coração, treino e refeições continuam só nesta máquina — o peso e o treino entram na conta da meta, mas não vão na resposta.
- Continua valendo só para este computador: ligar a opção não abre nada para a rede.

### 1.3.5 · 30/11/2026 · Suas metas dos anéis

- Hábitos · Anéis · "ajustar metas": digite as metas de Mover, Exercício e Em pé (as do Fitness no iPhone) e de quando elas valem. Valem dali em diante, nas Missões do dia e nos Hábitos.
- Entre a sua meta e a do relógio (de um export do app Saúde), vale a mais recente; o dia que trouxe a meta do relógio usa a dele. Dá para remover uma meta sua e voltar à do relógio.
- As metas ficam no banco do diário, que entra no backup diário.

### 1.3.4 · 30/11/2026 · Os anéis voltam a acender

- O Health Auto Export manda quanto você se moveu, mas não as metas dos anéis — elas só vinham do export do app Saúde. Desde o último export, todo dia aparecia "sem meta registrada" e os anéis ficavam apagados.
- Agora o dia sem meta usa a última meta conhecida do relógio (as Missões do dia e os Hábitos dizem de que dia ela é). Importar um export novo do app Saúde atualiza as metas.

### 1.3.3 · 19/11/2026 · Vincular o iPhone volta a aceitar o código

- No Safari do iPhone, a página de vincular recusava até o código certo com "Abra a página pelo endereço que o painel mostra". A página agora diz ao Safari de onde o formulário vem, e o código certo passa — páginas de fora continuam barradas.

### 1.3.2 · 15/11/2026 · O app avisa quando o Firewall barra o iPhone

- O app confere (só lendo) se o Firewall do Windows deixa o iPhone chegar até ele. Se estiver barrando, avisa na bandeja ao abrir e mostra na tela Receptor do iPhone o motivo e o comando exato para resolver, com botão de copiar.
- Nasceu de hoje: a regra do Firewall ficou presa ao receptor antigo (Python) e, com o app instalado, nenhum envio entrou por horas sem aviso nenhum.
- O Status da bandeja e o Sistema dizem se o Firewall libera o iPhone.

### 1.3.1 · 15/11/2026 · Barra de rolagem no tema

- A barra de rolagem ficou fina e discreta, na luz do tema escolhido (nada do cinza do Windows), como nos irmãos.

### 1.3 · 15/11/2026 · No padrão da família

- Resgate dos dados: se o app achar os seus dados numa cópia que o Windows guardou dentro do app Claude (onde o receptor rodava antes), ele pergunta e os traz para o lugar certo — a pasta atual vira backup, nada é apagado.
- O painel do receptor virou a tela Receptor do iPhone, dentro do app e no tema: vincular o iPhone (com botões de copiar), o código de pareamento, os envios recusados e os últimos envios.
- A janela ganhou a moldura da família: sem a barra do Windows, botões no tema e a borda acesa na luz do tema escolhido.
- A bandeja é a mesma dos irmãos: Abrir, Receptor do iPhone, Status do servidor, Relatório de diagnóstico, Reiniciar, as pastas (dados, backups, logs, configurações), Iniciar com o Windows e Encerrar.
- Dados e backups: um backup automático por dia (diário, marcas, tema, IA e configuração; os 30 mais recentes e o último de cada mês) e a chave "sqlite" no config para guardar o banco onde você quiser (ex.: D:/Databases/zay-health).
- A configuração mora na pasta config, como nos irmãos (a bandeja abre).
- Encerrou pela bandeja? A tela avisa "O Zay Health foi encerrado" e para de gravar, com Tentar reconectar.

### 1.2 · 15/11/2026 · O aplicativo

- O Zay Health virou um programa de verdade: janela própria (não abre mais no navegador), ícone na bandeja do Windows e instalador com atalho no menu Iniciar e na área de trabalho.
- Fechar a janela só a esconde: o app continua na bandeja recebendo do iPhone. Para sair de vez, bandeja → Encerrar.
- Abrir de novo traz a janela que já está aberta (uma instância só).
- Iniciar com o Windows agora abre o app escondido na bandeja; também dá para ligar pelo menu da bandeja.
- Barra de título escura, combinando com o app.
- Maximizado numa tela larga, o app ocupa a janela inteira: acabou a faixa vazia à direita da Central.

### 1.1 · 15/11/2026 · Alimentação e água

- Nova área Alimentação: o diário de água (copo, garrafa ou outra quantidade) e de refeições.
- Refeição em dois níveis: rápida (o que comeu, porção leve/normal/pesada e uma nota de qualidade) ou detalhada em alimentos e gramas, com calorias e macros por uma tabela embutida de alimentos brasileiros (valores aproximados) e os seus próprios alimentos.
- Meta de água pelo peso (35 ml por kg, ajustável) mais um acréscimo nos dias de treino, ou uma meta fixa; meta de calorias opcional.
- Lembretes para bater as metas: o ritmo da água ao longo do dia (fechando 2 h antes da sua hora de deitar de costume), refeições pelo horário, jantar perto de dormir e o alerta do corpo.
- Padrões do seu histórico: jantar tarde, pouca água e noite pesada comparados com o sono e a HRV seguintes (aparecem com dias suficientes de diário).
- A IA opcional também comenta o dia do diário — vai só o resumo em números, nunca o que você escreveu.
- Na Central, o cartão Água e refeições com os botões rápidos.

### 1.0 · 15/11/2026 · A interface

- O app ganha a interface desenhada no laboratório (a "fusão"): Central do dia com a nota de prontidão, Sono, Coração, Hábitos, Treinos, Tendências e Sistema, nos seis temas da família.
- Os dados vêm direto do receptor e a tela se atualiza sozinha quando chega envio novo do iPhone (confere a cada 30 segundos e ao voltar para a aba).
- Alerta do corpo: a chance de você estar "ficando mal", calculada com os seus sinais contra o seu normal. Suas respostas ("bem", "fiquei mal") calibram a conta e ficam guardadas neste PC.
- IA opcional e desligada por padrão para explicar o alerta em texto; com o Ollama, nada sai do computador.
- "O que é isso?" nas medidas importantes, com exemplos do que é bom e do que pede atenção.
- Iniciar com o Windows (opcional, desligado por padrão): o receptor sobe sozinho e o iPhone sempre tem para onde mandar.
- O painel de diagnóstico do receptor continua em /painel (vincular o iPhone, envios recusados, cabeçalhos).

### 0.4 · 15/11/2026 · IA no receptor

- Rotas locais da IA (/api/ia/*), chave no Gerenciador de Credenciais do Windows, resumo do alerta validado campo a campo.

### 0.3 · 14/11/2026 · Receptor e importador

- O iPhone manda os dados do relógio pela rede de casa (Health Auto Export); o bruto é guardado antes de responder e o banco é reconstruível.
- O export.zip do app Saúde entra no banco: quatro anos de histórico ao lado do que chega do iPhone.
