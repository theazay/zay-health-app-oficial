# Segurança

Dado de saúde é dado pessoal sensível (LGPD, art. 5º, II). Este documento diz o que o sistema protege, como, e o que
ele **não** protege.

## O que acontece se...

| Situação | Resultado |
|---|---|
| Alguém leva um backup | Não lê nada: os dados estão cifrados e a chave não vai junto |
| Alguém leva o disco do container | O mesmo. A chave-mestra mora no Proxmox, fora do disco do container |
| Alguém leva **o mini PC inteiro** | **Lê tudo**, se o disco do Proxmox não for criptografado: a chave está lá |
| Invasor com root no servidor ligado | **Lê tudo**: o servidor precisa abrir os dados para mostrar |
| Falha que deixa ler arquivos de outra conta | Vêm cifrados com a chave daquela conta |
| Alguém de fora da rede Tailscale | Não alcança o servidor: nenhuma porta aberta na internet |
| Outro aparelho na rede de casa | Não alcança: o programa só escuta dentro do próprio container |
| Roubam o token do iPhone | Não lê nada, mas pode enviar medida falsa e gastar o espaço daquela conta. Desvincula-se em Ajustes > iPhone |
| Uma pessoa envia um arquivo feito para travar o servidor | Há teto de memória, de disco e de tentativas; o envio é recusado ou marcado com erro |
| O banco de uma pessoa se estraga | Só a conta dela para. Os envios originais continuam lá para refazê-lo |
| Duas pessoas usam o mesmo navegador | A aba de quem saiu não lê nem grava na conta de quem entrou |
| Roubam o celular com a sessão aberta | Entra. Encerra-se em Ajustes > Segurança, de outro aparelho |
| Alguém olha a tela bloqueada do iPhone | Lê só "Um agente terminou.": o aviso não leva número, medida nem nome |
| Roubam o e-mail da pessoa | Entra: o e-mail é a identidade dela. Use duas etapas no e-mail |
| Quem administra o servidor | **Consegue ler**, tecnicamente. É a consequência de a chave ficar no servidor |

O último ponto merece ser dito a quem você convidar. A alternativa, cifrar no aparelho de cada pessoa, impediria o
servidor de calcular treinos, idade biológica e tendências, e uma senha perdida seria dado perdido.

## Chaves

```
chave-mestra (chaves.json: só o root lê; o systemd entrega ao serviço)
 ├─ banco de contas (guarda também a chave que assina os avisos no aparelho; ela nasce no servidor)
 └─ chave de cada pessoa (no banco só existe embrulhada, AES-256-GCM)
     ├─ bancos dela      SQLCipher (AES-256 + HMAC por página)
     └─ arquivos dela    AES-256-GCM em blocos, com ordem e fim conferidos
```

Trocar a mestra leva segundos, porque só reembrulha as chaves das pessoas. A antiga continua no arquivo enquanto houver
backup que dependa dela. Se a suspeita for vazamento da mestra, trocar **não basta** para os backups antigos: apague-os.

## Entrar

- Sem senha própria: não há senha para vazar. Google (e Apple, quando ligada) por OpenID Connect com PKCE, `state` e
  `nonce`; ou código de seis dígitos, válido por 10 minutos, com 5 erros no máximo.
- Uma conta só é ligada a outra pelo e-mail quando o provedor é a autoridade daquele e-mail. Ligar um login novo
  exige ter entrado há menos de 10 minutos, assim como exportar ou apagar a conta.
- Sessão em cookie `__Host-`, `HttpOnly`, `Secure`. Cai com 30 dias parada e, em qualquer caso, com 180. No banco só
  existe o resumo dela.
- O aplicativo do PC abre o navegador do sistema para entrar (RFC 8252): nunca vê a senha do Google.
- Pedido que altera algo precisa vir do próprio site (`Origin` e um cabeçalho próprio). O site só executa o próprio
  código (CSP) e não abre dentro de outra página.

- Trocar o e-mail pede login de menos de 10 minutos e um código enviado ao e-mail novo. Esse código não serve para entrar,
  nem o de entrar serve para trocar.

## No iPhone (site na Tela de Início)

- O arquivo que deixa o app abrir sem rede (`sw.js`) só guarda a casca: a página vazia e o que mora em `/assets/`.
  Ele nunca responde por `/api/`, `/hae`, `/entrar/` nem por gravação: dado de pessoa não fica no aparelho.
- O `sw.js`, o manifesto e os ícones são os únicos arquivos servidos na raiz, sempre conferidos com o servidor (`no-cache`).
- A CSP ganhou só `worker-src 'self'`. Detalhes em `docs/iphone.md`.

### Avisos no aparelho

Quem liga os avisos (Ajustes > Avisos, no app instalado) recebe uma notificação quando um agente seu termina. O motor
(`servidor/zay/avisos.py`) é igual em todos os apps Zay; o que é do Health fica em `servidor/zay/avisos_app.py`.

- **O que sai do servidor:** a frase fixa "Um agente terminou." (ou "Seus agentes terminaram."), o nome do app, o caminho
  da conversa, a hora e quantos avisos a pessoa ainda não viu (o número no ícone). Nenhuma medida, nome de agente ou título de recado, e não existe "Mostrar detalhes": a tela bloqueada
  é pública. Não é um caminho novo para dado de saúde.
- **Para quem:** só para o serviço de notificações do próprio aparelho (Apple, Google, Mozilla ou Microsoft), por https,
  sem seguir redirecionamento. Endereço de qualquer outro lugar é recusado na porta: sem isso, quem cadastra um aparelho
  faria o servidor bater onde quisesse. O conteúdo vai cifrado para o aparelho; o serviço não o lê, mas sabe que este
  servidor mandou algo àquele aparelho, e quando.
- **Quem é quem:** a pessoa, a sessão e o nome do aparelho vêm da sessão conferida, nunca do pedido. Uma conta não vê, não
  desliga nem testa o aparelho de outra. O aparelho fica preso à sessão que o ligou: sair, encerrar a sessão, sessão
  vencida, conta suspensa ou apagada, e ele deixa de receber. Até 10 por conta; o que o serviço diz que não existe mais é
  apagado.
- **Onde fica:** aparelho, preferências e o que foi avisado moram no banco cifrado da pessoa. A chave que assina os avisos
  nasce no servidor e mora no banco de contas, cifrado pela mestra: entra no backup, não vai para registro, tela, git nem
  "Baixar tudo". Quem a assina se identifica pelo endereço público do repositório, nunca por e-mail nem pelo endereço do
  servidor. O "Baixar tudo" leva as preferências, o nome e as datas dos aparelhos e o que foi avisado, sem endereço nem chave.
- **O que fica do aparelho que saiu:** da assinatura que o serviço deu como morta, só uma marca de 16 dígitos (resumo do
  endereço e da chave pública dela, em `avisos_mortas`), para ela não ser ligada de novo; do aparelho desligado pela lista,
  o id que a lista já mostrava (`avisos_desligadas`), para ele não religar sozinho ao abrir o app. As 40 mais recentes de
  cada, no banco cifrado da pessoa. Endereço e chave, não: pela marca não se chega ao aparelho.
- **No aparelho:** a parte dos avisos do `sw.js` não ouve `fetch` e não guarda nada. Só mostra o aviso, abre o app ao toque
  e avisa o servidor quando o aparelho troca de assinatura.
- A cifra do aviso (RFC 8291) é a única que mora fora de `cofre.py`, por ser do motor comum. Usa só o que o servidor já
  tinha: `cryptography`, `httpx` e `PyJWT`.

## IA

É um dos dois caminhos por onde um dado de saúde sai do servidor (o outro é o Zay Hub, abaixo), e nasce desligado.

- Cada pessoa usa a própria chave. Ela mora no `diario.db` dela (SQLCipher, com a chave só daquela conta), vai apenas ao
  provedor escolhido e nunca volta para a tela, nem no "Baixar tudo". Quem administra o servidor com root consegue lê-la.
- Ligar e desligar fica no histórico da conta. Ter chave guardada não liga nada.
- Nos botões de explicar, dos dados do app vai só um resumo em números, reconstruído campo a campo em `servidor/zay/ia.py`: nome, e-mail, texto de
  refeição e medida bruta não passam nem que a tela mande. O que a pessoa escreve a um agente também vai (ver Agentes). Os endereços dos provedores são fixos no código.
- O que a empresa de IA faz com o resumo segue os termos dela, não os nossos.

### Agentes

Um agente é uma tarefa que a pessoa cria no painel de conversa: no horário combinado ele olha os números dela e deixa um
recado. O motor (`servidor/zay/agentes.py`) é igual em todos os apps Zay; o que ele enxerga no Health é só o que
`servidor/zay/agentes_app.py` deixa.

- **Não abrem um terceiro caminho de saída.** Falam com a IA pelo mesmo `ia.py`, com a chave e a escolha da própria pessoa,
  conferida na hora de cada pedido: IA desligada, nada sai.
- **O que muda: um resumo pode sair sem a pessoa estar olhando.** Por isso há um segundo interruptor, em Ajustes > IA,
  "Agentes podem trabalhar sozinhos", que nasce desligado. Sem ele, só o botão "Testar agora" chama a IA. Agente novo nasce
  pausado, e há teto de agentes, de execuções por dia e de tokens por mês. O termo do cadastro diz isto.
- **Vão só números, em dois tamanhos.** Cada consulta devolve uma forma fechada, conferida campo a campo. O resumo (sono,
  treinos, água, recuperação, peso, atividade) são totais, médias, a noite mais curta, as medidas mais recentes, a água e a
  meta dela, e o primeiro e o último peso do período. O um a um são as linhas de cada treino, noite, dia ou pesagem, com os campos que
  o termo lista, e só sai para quem aceitou esse termo (`TERMO_DO_DETALHE`): conta mais antiga continua mandando só o
  resumo até aceitar, e da comida, que não tem resumo, não manda nada. Não passam nome, e-mail, medida bruta, nome de
  treino, rota nem o texto do diário. Isto vale para os DADOS do app; o que a pessoa escreve é outro assunto (ver abaixo).
- **O aceite é do texto lido.** A página manda a versão que mora junto do texto que mostrou (`VERSAO_DO_TERMO`), e o servidor
  só guarda se for a de agora. A tela diz de quem é a conta antes de aceitar.
- **O recado fica no app.** `/api/hub/agentes` não existe aqui e `agentes_app.py` declara `DISCORD = False`: o motor recusa
  agente com `discord` e não entrega nada. Do Health, pelo Hub, só sai a água. Um teste garante.
- **Número inventado não aparece.** O texto da IA é conferido contra os resultados; número que não veio deles, ou resposta
  cortada, vira falha e não recado. O agente não dá diagnóstico nem sugere remédio ou dose, e em sinal preocupante orienta
  procurar um profissional.
- **O que a pessoa escreve ao agente vai à IA dela.** A mensagem na conversa (com as últimas como contexto, e nelas os
  recados e os nomes dos agentes), a descrição de um rascunho e o pedido próprio de um agente vão ao provedor que ela
  escolheu, com a chave dela. É texto livre: ali ela pode contar algo de saúde. O termo avisa, e a tela diz ao lado de cada
  campo de escrever. Fica no `diario.db` cifrado, vai no "Baixar tudo" e não entra em registro nem no histórico da conta.
  A conversa só lê: não grava no diário nem muda agente.
- **A chave disso é `TEXTO_DA_PESSOA_NA_IA`, em `agentes_app.py`.** Em `False`, duas trancas: na entrada, as rotas de
  conversa e de rascunho respondem 409 e o pedido de um agente é trocado pelo do modelo pronto (ou nenhum, e aí ele precisa
  de uma condição); na saída, só o pedido de execução de agente passa para o `ia.py`. Mudar o valor muda o termo e a data.
- **Isolamento e conta.** Agentes, recados e uso moram no `diario.db` cifrado de cada pessoa; toda rota parte da sessão.
  Vão no "Baixar tudo" (`agentes.json`) e somem com a conta. Conta suspensa não trabalha.
- `PUT` e `DELETE` existem só em `/api/agentes/`, e a origem do pedido é conferida em todo método que muda algo.

## Zay Hub (Discord)

O Hub avisa a hora de beber água e anota o copo pelo Discord. Nasce desligado: cada pessoa cria a própria chave em
Ajustes > Conta, com login recente, e a retira quando quiser.

- A chave alcança só a água daquela conta: ler o dia, lançar e desfazer um lançamento. Não abre sessão nem outra rota, e a do
  site central não serve aqui.
- A resposta leva o bebido, a meta, quanto falta e os lançamentos. Peso e minutos de exercício entram na conta da meta e não
  saem, mas quem vê a meta de vários dias consegue estimá-los.
- No banco fica só o resumo da chave. Criar e retirar ficam no histórico da conta. Conta suspensa ou apagada: ela para na hora.
- O que passa pelo Discord segue os termos do Discord, não os nossos.

| Rota, com o cabeçalho `X-Zay-Hub` | Entrada |
|---|---|
| `GET /api/hub` | nada: serve para testar a chave |
| `GET /api/hub/agua` | `?dia=AAAA-MM-DD` |
| `POST /api/hub/agua` | `{ml, dia, hora}` |
| `POST /api/hub/agua/remover` | `{id}` |

## Quem administra

Uma conta só, marcada no banco. A instalação diz qual é (o primeiro e-mail da lista); ela cuida de convites, contas e
backup pela tela. O que a tela **não** faz, de propósito: mostrar dado de saúde, suspender ou apagar quem administra,
restaurar backup, mexer na chave-mestra ou nas senhas do Google e do e-mail. Apagar a conta de alguém pede login recente
e o e-mail digitado. Quem rouba a sessão de quem administra consegue convidar e suspender, mas não ler a saúde dos outros.

O **site central** entra com uma chave própria, criada e retirada na Administração com login recente. No banco fica só o
resumo dela. Quem a roubar vê nomes, e-mails e o estado do servidor, convida, suspende e pede backup; não lê dado de
saúde, não entra em conta nenhuma e não apaga ninguém.

## Direitos da pessoa (LGPD)

| Direito | Onde |
|---|---|
| Consentir | Cadastro, com a versão do termo e a data registradas. Termo novo: a tela mostra o que mudou e pergunta; sem aceitar, o que ele libera não sai |
| Ver e levar os dados | Ajustes > Conta > Baixar tudo. Vai tudo: resumo, diário, marcas, preferências, agentes e recados, avisos, conta e cada envio original |
| Corrigir | Nome, nascimento, sexo, altura e peso em Sobre mim; o diário, na própria tela. E-mail em Ajustes > Conta |
| Apagar | Conta > apagar (ou "Não concordo", no cadastro). Some do servidor na hora; ver abaixo os backups |

**Backups depois de uma exclusão.** O dado cifrado continua nas cópias até elas vencerem, e cada lugar tem o seu prazo:

- no servidor: as 3 últimas cópias, ou seja, 3 dias se o backup diário estiver funcionando;
- no backup do Proxmox (PBS): o prazo de retenção configurado lá;
- nas cópias feitas com `guardar.ps1`: até quem guarda apagar;
- na pasta `antes-da-restauracao-*`: 30 dias.

Restaurar um backup não traz de volta quem apagou a conta depois dele, desde que o banco de contas atual ainda abra. Para
isso o servidor guarda o id sorteado da conta apagada, sem nome nem e-mail.

## Limites conhecidos

- O contador de tentativas fica na memória: reiniciar o serviço o zera. Ele conta por IP, e por isso depende de o
  `tailscale serve` informar o IP verdadeiro de quem chega: confira na instalação (docs/servidor.md).
- Quem administra não tem uma tela com os acessos de todos. Cada pessoa vê os seus em Ajustes > Segurança.
- Não há aviso por e-mail quando alguém entra. O histórico em Ajustes > Segurança mostra.
- O aplicativo do PC não é assinado: o Windows avisa na primeira vez. Confira o `.sha256` que acompanha o instalador.
- As dependências têm versão e hash travados, mas atualizá-las é manual. Revise de tempos em tempos.
- Não houve teste de invasão por terceiros. **Antes de abrir na internet**, ou de aceitar gente que você não conhece,
  isso e uma revisão jurídica do termo são necessários.

## Se suspeitar de invasão

1. `tailscale serve reset` dentro do container tira o site do ar sem perder nada.
2. O histórico em Ajustes > Segurança mostra as entradas de cada pessoa. `zay-health registros 500` mostra só erros e códigos recusados,
   sem dizer de quem: os registros não levam dado pessoal.
3. Troque a chave-mestra, a chave secreta do Google e a senha de app do e-mail.
4. Avise as pessoas. Se houver risco a elas, a LGPD (art. 48) pede comunicação também à ANPD.
