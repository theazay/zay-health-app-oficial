# Zay Health no iPhone

O mesmo site, posto na Tela de Início do iPhone: abre sem as barras do Safari, ocupa a tela inteira e tem o ícone da marca.
Não é outro app nem outra conta. Tudo o que existe no computador existe aqui.

No telefone o app é uma lista de perguntas ("Como estou hoje?", "Dormi bem?"…). Tocar numa pergunta abre a resposta; a
seta de cima volta para a lista. No fim da lista ficam **Sobre mim** e **Ajustes**. Neste texto, "Ajustes" é sempre o do
app; quando for o do aparelho, está escrito "Ajustes do iPhone".

## Como instalar

1. Ligue a Tailscale no iPhone.
2. Abra o endereço do Zay Health no **Safari** e entre.
3. Toque em **Compartilhar** e em **Adicionar à Tela de Início**.
4. Abra pelo ícone novo e entre de novo: o app instalado não aproveita o login do Safari. O **código por e-mail** funciona
   inteiro dentro dele. Google e Apple podem abrir uma folha à parte; se a volta não entrar, a tela oferece o código.

Depois disso:

- Versão nova entra sozinha: com rede, a página vem sempre do servidor. O aviso de versão nova continua valendo.
- Sem rede (Tailscale desligada), o app abre e diz **Sem conexão com o servidor**, em vez de uma tela branca. Nenhum dado
  fica guardado no aparelho: só a casca (a página vazia, o código e as letras).
- O vínculo com o Health Auto Export não muda: continua em **Ajustes > iPhone**, e os envios seguem para o mesmo endereço.
- No aplicativo do Windows e no navegador do computador nada disso aparece: lá não há o que instalar.

## Avisos

O Zay Health manda **um aviso só**: um agente seu terminou na hora marcada e tem algo a dizer. Nasce desligado.

Como ligar, no app instalado (pelo Safari comum o iPhone não deixa; a tela explica como instalar):

1. Abra **Ajustes > Avisos**.
2. Toque em **Ligar avisos** e escolha **Permitir** quando o iPhone perguntar.
3. Toque em **Mandar um teste**: a notificação chega em alguns segundos.

O que saber:

- O aviso diz sempre a mesma frase: **"Um agente terminou."** (ou "Seus agentes terminaram."). Com ela vão só a hora e
  quantos avisos você ainda não viu (o número no ícone). Nenhuma medida, nome de agente ou trecho do recado vai junto, e
  aqui **não existe a opção "Mostrar detalhes"**. O recado fica na conversa.
- Tocar no aviso abre o app na conversa. O número no ícone conta os avisos ainda não vistos e zera ao abrir.
- O aviso sai **em até 5 minutos** depois de o agente terminar. Teste de agente, agente que falhou e agente que não teve
  o que dizer não avisam. O que você já leu na conversa também não.
- **Silêncio** das 22h às 8h ("Não avisar nesse horário"), que dá para mudar ou desligar: o que acontecer nesse horário
  sai junto, num aviso só, quando ele acaba.
- Até 10 aparelhos por conta, cada um com o próprio "Desligar". **Sair da conta** desliga os avisos daquele aparelho;
  conta suspensa ou apagada não recebe nada.
- O aparelho desligado pela lista, de outro aparelho, fica desligado até alguém tocar em "Ligar avisos" nele.
- Se o aparelho deixar de receber (o serviço de notificações dá a assinatura dele como morta), o app tenta ligar de novo
  ao abrir. Se não conseguir, a tela mostra "Avisos desligados" e "Ligar avisos" resolve num toque.
- O aviso passa pelo serviço de notificações do próprio aparelho (Apple, Google, Mozilla ou Microsoft), cifrado de ponta a
  ponta. Para isso o **servidor precisa alcançar a internet** (https). O iPhone recebe mesmo com a Tailscale desligada;
  para abrir o app ela continua sendo necessária.
- Se a permissão foi negada, a tela diz onde religar: Ajustes do iPhone > Notificações > Zay Health.
- O recado dos agentes continua sem ir para o Discord.

## O que conferir no aparelho

A conferência automática usa o motor do Safari no computador. Isto aqui só o iPhone de verdade confirma:

1. **Instalar e abrir pelo ícone:** o ícone é o da marca (o Z com o batimento no pé, em fundo escuro); abre sem as
   barras do Safari; nada escondido atrás do recorte de cima nem da barra de baixo.
2. **Entrar pelo código por e-mail** dentro do app instalado: teclado de números e o código sugerido em cima do teclado.
3. **Entrar pelo Google ou pela Apple:** se abrir uma folha, ao voltar o app tem de estar dentro, ou oferecer o código.
4. **Lista de perguntas:** rola com o dedo; o pé ("Perguntar outra coisa" e o "+") fica preso acima da barra de baixo
   do iPhone e sobe junto com o teclado.
5. **Teclado:** ao perguntar, na conversa, em Registrar (outro valor de água, peso, refeição), nas metas e em Sobre mim >
   Editar, o teclado não cobre o campo nem o botão de salvar, e a página não amplia sozinha ao tocar num campo.
6. **Água:** na lista, um toque em "+250 ml" soma na hora e o recado oferece "Desfazer".
7. **Folhas** (as janelas, que no telefone sobem de baixo): rolam por dentro sem arrastar a página de trás; o último
   botão para acima da barra de baixo do iPhone; o X fecha e a página de trás volta a rolar.
8. **Gráficos:** tocar lê o ponto e a leitura fica; tocar de novo no mesmo ponto abre o dia; com o dedo em cima do
   gráfico a página continua rolando para cima e para baixo.
9. **Deitado:** a mesma coluna, com tudo fora do recorte dos dois lados.
10. **Gesto de voltar** pela borda: volta da resposta para a lista sem perder o que estava digitado.
11. **Ajustes > Conta > Baixar tudo:** abre a folha de compartilhar do iPhone (Salvar em Arquivos).
12. **Modo avião:** o app abre e diz "Sem conexão com o servidor"; ao voltar a rede, "Tentar de novo" entra.
13. **Health Auto Export:** depois de instalar, os envios continuam chegando (Ajustes > iPhone mostra o último).
14. **Ligar avisos:** em Ajustes > Avisos, o toque em "Ligar avisos" faz o iPhone perguntar na hora; depois de permitir,
    a tela mostra "Avisos ligados" e o aparelho na lista.
15. **Mandar um teste:** a notificação chega com o app fechado e com o iPhone bloqueado, com o nome e o ícone do app.
16. **Aviso de agente:** um agente com hora marcada termina e, em até 5 minutos, chega "Um agente terminou.", sem medida
    nem nome. Tocar nele abre o app na conversa, com o recado.
17. **Número no ícone:** aparece com o aviso e some ao abrir o app.
18. **Silêncio e sair:** dentro do horário de silêncio nada chega; depois de sair da conta, também não.
19. **Desligar pela lista:** com os avisos ligados no iPhone e em outro aparelho, desligue o iPhone pela lista do outro.
    Ao abrir o app no iPhone, Ajustes > Avisos mostra "Avisos desligados", e fica assim até o toque em "Ligar avisos".
20. **Mandar um teste, deitado:** com o iPhone deitado, a resposta do teste aparece sem precisar rolar.
21. **Voltar de outro app:** digite alguma coisa em outro app e volte para o Health pela troca de apps. O campo
    "Perguntar outra coisa" e o "+" continuam no pé da tela, também depois de rolar a lista.
22. **Tocar com o teclado aberto:** escreva uma pergunta e toque no botão de enviar (não na tecla do teclado): a
    conversa abre no primeiro toque. Em Registrar > Registrar peso, com o teclado aberto, o X fecha no primeiro toque.

## O que ficou de fora

- **Outros avisos:** só existe o de resultado de agente. Sono, treino, água e alerta do corpo não avisam.
- **Detalhes no aviso:** nunca. A tela bloqueada é pública.
- **Aviso na mesma hora:** ele é conferido a cada 5 minutos, não no instante em que o agente termina.
- **Aviso no aplicativo do Windows:** a janela do aplicativo não recebe; no navegador do computador a tela de avisos
  aparece, mas só o iPhone foi o alvo desta versão.
- **Usar sem rede:** de propósito. Dado de saúde não fica guardado no aparelho.
- **Convite para instalar** dentro do app: não existe. Instala quem quer, pelo Safari.
- **Tela de abertura própria** (a imagem que o iPhone mostra por um instante ao abrir): fica a cor de fundo do app.
- **iPad:** a interface tem forma para ele, mas o roteiro daqui só mede tamanhos de iPhone.

## Para quem mexe no código

| O quê | Onde |
|---|---|
| A forma do telefone (uma coluna, a página rola, janela em folha): classe `.estreita`, abaixo de 860 px ou deitado | `web/src/interface/tela.js`, com o estilo em `web/src/interface/estilo/` |
| O que é do dedo e do aparelho (em pé até 640 px; deitado é tela baixa de toque) | `web/src/interface/iphone.css`, sempre o último estilo a entrar |
| Recuos do aparelho (`--sat`, `--sar`, `--sab`, `--sal`) | `web/src/casca-app.css`; o resto só usa as variáveis |
| Gráfico lido com o dedo (tocar lê, tocar de novo abre) | `web/src/interface/toque.js` |
| A altura do teclado, para o que fica preso no pé (`--teclado`, `--topo-visivel`) | `web/src/interface/teclado.js` |
| Rótulos de eixo que não se encavalam | `web/src/interface/eixos.js` |
| Arquivo pela folha de compartilhar | `web/src/nucleo/arquivo.js` |
| Casca guardada e "Sem conexão" | `web/src/sw.js` (registrado por `web/src/nucleo/instalado.js`) |
| O `/sw.js` servido: a casca mais a parte dos avisos | montado no build por `web/pwa.js` |
| Motor de avisos, comum aos apps Zay (não se altera aqui) | `servidor/zay/avisos.py`, `web/src/avisos/` |
| O que é do Health nos avisos: o tipo, a frase fixa, sem detalhes | `servidor/zay/avisos_app.py` |
| Tela de avisos, o toque no aviso, entrar e sair | `web/src/interface/areas/iphone/avisos.jsx`, `web/src/nucleo/toque-aviso.js`, `web/src/nucleo/aparelho.js` |
| Nome, cores e ícones da instalação | `web/publico/manifest.webmanifest`, `web/publico/icone-*.png` |
| Rotas da raiz e CSP | `servidor/zay/web.py` (`NA_RAIZ`) |

Regras que os testes cobram (`web/teste/iphone.test.js`, `web/teste/sw.test.js`, `web/teste/avisos-health.test.js`,
`servidor/teste/test_iphone.py`, `servidor/teste/test_avisos.py`; os do motor comum são `test_avisos_motor.py` e
`avisos.test.js`):

- `iphone.css` só tem regra dentro das consultas do celular e do toque, mede a tela em `dvh` e é o último estilo a entrar.
- Todo `:hover` mora em `@media (hover: hover)`. Nenhum gráfico usa `touch-action: none`.
- Campo de digitar com 16 px no celular; a página pode ser ampliada com dois dedos. O que se toca tem 44 px.
- No celular quem rola é a página, e o que fica preso no pé sobe com o teclado. Com uma janela aberta, o recado fica no
  lugar do título dela.
- O teclado só conta com um campo em edição (`web/teste/teclado.test.js`): o iPhone às vezes devolve o app com a área
  visível encolhida do tamanho de um teclado que não está na tela, e o pé não sobe por isso. A conta é refeita quando o
  foco muda e quando a pessoa volta ao app; quem sai com o teclado aberto larga o campo. Largar o campo não desce nada na
  hora (300 ms): o toque num botão tira o foco do campo antes de o clique sair, e o botão tem de continuar debaixo do dedo.
- O `sw.js` só responde pela página e por `/assets/`. `/api/`, `/hae`, `/entrar/` e qualquer gravação passam direto para a rede.
- Os ícones saem do mesmo desenho da marca (`node ferramentas/iphone/icones.mjs`, a partir de `web/src/favicon.svg`); não
  se redesenha. Mudou a marca, rode de novo.
- A parte dos avisos do `sw.js` não ouve `fetch` nem guarda nada; a única chamada dela é avisar o servidor da troca de
  assinatura do aparelho.
- O aviso do Health é uma frase fixa, com a hora e a contagem de não vistos: nenhuma medida, nome de agente ou título de
  recado sai do servidor.
- O servidor só fala com serviço de notificação conhecido; a pessoa do aviso vem da sessão, nunca do pedido; sair,
  encerrar a sessão, suspender ou apagar a conta desliga.
- A assinatura que o serviço deu como morta não volta pela porta, e a lembrança dela é de cada pessoa; o aparelho desligado
  pela lista vai em `desligadas`, e o que se desliga sozinho ou sai da conta, não. Este aparelho se desliga com `desligar`
  e os outros com `desligarOutro(id)`. A resposta de "Mandar um teste" rola até a vista.
- O app são onze perguntas, e a lista não ganha item: agentes moram na conversa, avisos em Ajustes.

### Conferir as telas

O roteiro abre todas as telas, janelas e estados com dados inventados, nos tamanhos de iPhone, e mede: rolagem de lado,
texto cortado, letra pequena, campo que amplia, toque menor que 44 px, botão encoberto e controle no recorte. O conferidor
é o comum dos apps Zay e fica numa pasta `comum` ao lado da pasta do app (ou no caminho de `ZAY_CONFERIR`; para
`icones.mjs` e `pc.mjs`, a pasta vai em `ZAY_COMUM`).

```powershell
cd web; npm run build; cd ..
.venv\Scripts\python ferramentas\iphone\servidor.py 8140
node ferramentas\iphone\roteiro.mjs
node ferramentas\iphone\roteiro.mjs --aparelhos 15-deitado,se-deitado
node ferramentas\iphone\roteiro.mjs --motor chromium --aparelhos se-zoom,17-pro-max
node ferramentas\iphone\pc.mjs --saida PASTA
```

O servidor de conferência cria seis contas e medidas de mentira numa pasta temporária (uso normal, exagero, poucos dias,
dados com buracos, conta vazia e conta sem cadastro) e não toca em banco nem configuração de verdade. Os aparelhos de
aviso que ele liga têm endereço inventado e o serviço de notificação é de mentira: nada sai da máquina. O navegador de
teste não instala o app nem recebe notificação; o roteiro só o faz responder como um iPhone com o app instalado, para a
tela mostrar cada estado (pronto para ligar, permissão negada, ligado, teste enviado). Na conta de poucos dias quem liga
é o toque em "Ligar avisos", com uma assinatura inventada que o servidor guarda como guardaria a de um iPhone; o começo
do endereço inventado diz o que o serviço de mentira responde, e assim a tela chega ao teste recusado, à assinatura
morta, ao religado e ao desligado pela lista. Em todo teste o botão é posto no pé da tela antes do toque, e o roteiro
falha se a resposta nascer fora do que se vê. Teclado ele também não tem: num passo a área visível é trocada por uma de
mentira, que encolhe sem nada em foco, com o campo em edição e na volta ao app, e o roteiro falha se o pé da lista sair
do pé da tela quando não há teclado. No mesmo passo, com o teclado aberto, o dedo desce e sobe num botão ao lado do campo
e no X de uma folha, e o roteiro falha se o toque não chegar. O que um passo cria ele desfaz (o gole de água, o vínculo novo, o aparelho
ligado), para todo aparelho ver os mesmos dados. As fotos saem fora do repositório.

Os oito aparelhos do conferidor têm um só deitado, o maior. `15-deitado` (852 × 393) e `se-deitado` (667 × 375) são
deste roteiro e só entram pedidos pelo nome.

**Um alarme falso, ignorado de propósito.** Numa folha, o que ainda vai rolar passa por baixo da barra de baixo do iPhone.
O conferidor comum acusa isso como controle no recorte, porque só perdoa o que rola com a página. O roteiro ignora só
esses botões, só naquele trecho e só enquanto a folha ainda tem para onde rolar; e mede por conta própria que, no fim da
rolagem, nenhum botão fica sob a barra. O relatório diz em quantas folhas isso aconteceu e lista o que ele mesmo mediu
("Medidas a mais do roteiro"). O roteiro sai com erro se um passo falhar ou se sobrar botão sob a barra.

`pc.mjs` fotografa o computador em 1440 e 3840 px, cada tela como cabe na janela e, quando algo rola, trecho a trecho
até o fim; o que dá para acusar sem olho ele acusa (página que rola de lado, erro no console). O resto é olhar as fotos. Ele também
compara duas levas ponto a ponto (`--comparar ANTES DEPOIS`), que é como se prova que uma mudança feita para o celular
não mexeu no computador. Para essa comparação, suba o servidor uma vez só, com `--sem-avisos` e `--site PASTA`, e troque
apenas o conteúdo da pasta entre as duas levas: as datas dos dados inventados mudam cada vez que o servidor sobe.
Diferença de poucos pontos, de 1 em 255 na cor, é ruído do navegador.
