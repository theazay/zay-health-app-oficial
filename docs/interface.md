# A interface: onze perguntas

O app responde perguntas, não mostra painéis. Cada pergunta tem uma resposta curta numa faixa de cor (o tom é o estado: bom,
normal ou ruim), uma ou duas frases de por quê e, embaixo, a prova: gráficos, medidas e registros. Em volta há só três lugares:
**Sobre mim** (o que é da pessoa), **Ajustes** (um assunto por aba) e a **conversa** com a IA e os agentes.

| Pergunta | Endereço | Área |
|---|---|---|
| Como estou hoje? | `#/` | `central` |
| Estou ficando doente? | `#/doente` | `alerta` |
| Dormi bem? · Durmo na mesma hora? | `#/dormi` · `#/horario` | `sono` |
| Meu coração está descansado? | `#/coracao` | `coracao` |
| Posso treinar pesado? · Estou evoluindo nos treinos? | `#/treinar` · `#/evoluindo` | `treinos` |
| O que falta hoje? | `#/falta` | `habitos` |
| Bebi e comi bem? | `#/comi` | `alimentacao` |
| Que idade tem o meu corpo? | `#/idade` | `idade` |
| O que mudou em mim? | `#/mudou` | `tendencias` |

Os endereços antigos (`#/sono`, `#/habitos`, `#/sistema`...) continuam valendo: `interface/rotas.js` leva cada um ao lugar novo.

## Onde fica o quê (`web/src/interface/`)

| Arquivo ou pasta | O que é |
|---|---|
| `index.jsx` | A casca: a lista de perguntas e a resposta no PC, a lista e a página no telefone, Ajustes e Sobre mim |
| `loja.js` | O estado da tela (`useLoja()`) e tudo que grava (`acoes`): avisa, mostra a recusa do servidor e oferece Desfazer |
| `rotas.js`, `caminho.js` | O endereço de cada tela e o histórico: uma janela aberta é uma entrada, então voltar fecha a janela |
| `areas/<area>/` | Um assunto por pasta: respostas, seções, botões, janelas e abas |
| `leituras/` | Dos dados para o que a tela diz, sem desenho: medidas, noite, prontidão, água, idade, textos |
| `controles.jsx`, `campo-data.jsx`, `pecas.jsx`, `graficos/` | Botão, campo, escolha, data, medida, gráfico. Nenhum controle nativo do navegador |
| `acao.js` | Um pedido feito por um botão: esperar, e dizer a recusa com as palavras do servidor |
| `termo.jsx` | O termo do cadastro, a versão dele e o que se diz a quem aceitou uma versão anterior |
| `janelas.jsx` | Janela no PC, folha no telefone, e o recado de baixo |
| `estilo/`, `iphone.css` | A base do desenho e, sempre por último, o que é só do celular |
| `moldura/` | A barra da janela do aplicativo do PC |

## Uma área (`areas/<area>/index.jsx`)

```jsx
export default {
  id,
  respostas: { pergunta: e => ({ p, r, tom, por, fatos, rodape?, rapido? }) },   // pura: do estado para a resposta
  partes:    { pergunta: (e, t) => [{ id, nome, info?, nota?, frase?, toda?, corpo }] },   // as seções da prova
  botoes:    { pergunta: Componente },                     // o que se faz direto na faixa
  janelas:   { tipo: (j, e) => ({ titulo, corpo, presa? }) },
  abas:      { assunto: Componente },                      // só quem tem aba em Ajustes
}
```

`presa` é para a janela que mostra algo uma vez só (a chave de envio, por exemplo): fundo, Esc e o voltar do telefone não a fecham,
só o botão dela.

Nada fora da pasta importa de dentro de uma área; o que duas áreas usam mora em `interface/`. As exceções são três pontas que a
casca põe na tela: `conversa/perguntar.jsx`, `iphone/primeiros.jsx` e `entrada/index.jsx`.

## O dia que se olha

| No estado | O que é |
|---|---|
| `e.dia` | O dia mostrado |
| `e.hoje` | O último dia com HRV ou FC em repouso. É nele que o app abre, porque dali sai a nota |
| `e.real` | O dia do calendário. Pode já ter passos e anéis sem ter a noite: a seta e o calendário chegam a ele (`ultimoDia`, `abreDia`) |
| `e.diaD` | O dia do diário, onde a água e a refeição entram. À espera da noite é o de hoje; quem abriu hoje e voltou para ontem fica no de ontem |

`ultimo(e)` diz se a tela fala no presente: é o dia de hoje ou o da última medida de repouso. Um dia entre os dois já acabou e
fala no passado, com o botão Hoje à vista. `vivo(e)` é só o dia do calendário: só nele a véspera se chama "ontem". Quando a nota é
de um dia que já passou, `respostas.js` põe essa data no rodapé das cinco respostas que saem da noite (`atraso` em `leituras/base.js`).

Quem já abriu o dia de hoje e volta para ontem escolheu ontem: a tela e o diário ficam nele, mesmo que a noite de hoje chegue. A
escolha vale até a pessoa tocar em Hoje ou o relógio virar o dia.

O "seu normal" de uma medida mora em `leituras/medidas.js`, com o mesmo corte que a nota usa. Uma medida diz a mesma coisa em
toda tela; quem precisa de outra janela de dias passa `regra`, e o guia aberto dali usa a mesma. Conta guardada com `guardar()`
leva na chave, ou nas dependências, tudo que muda o resultado.

## Regras que valem para qualquer tela nova

- Sem dado, a resposta é "Ainda não sei", com o motivo. Sem o normal da pessoa formado, nunca é "bom" nem "sim". Nulo não é zero.
- O dia de hoje que ainda não acabou não é "ruim". Noite medida só pelo iPhone não é sono.
- O mesmo número não aparece duas vezes na mesma tela. Um ponto focal por tela: a resposta.
- Ação com volta oferece Desfazer; ação sem volta pergunta antes. Formulário longo guarda rascunho (só na memória).
- Servidor lento ou rede caindo não pode perder, trocar nem duplicar o que se escreveu. Dois formulários criam coisas e têm regra
  própria, com teste para cada caso:
  - Refeição (`alimentacao/refeicao.jsx`): há um lugar por dia para a refeição nova. A que gravou e ficou com texto a mais passa
    para a edição dela; a que falhou volta para o lugar, ou espera na fila se outra está sendo escrita ali. O alimento sendo
    cadastrado e o que se busca moram no rascunho da própria refeição: numa memória à parte, apareceriam dentro de outra.
    Com ele pela metade a refeição não grava: a tela pede para guardar ou cancelar o alimento antes.
  - Agente (`conversa/gravacoes.js`): se a resposta da criação se perde, a tela relê a lista e continua no agente que nasceu, em vez
    de criar outro. Cancelar solta essa ligação: o próximo é sempre outro agente. Com a gravação no ar o mesmo rascunho não abre.
    Nome e pedido iguais não bastam para reconhecer: quem ainda está como nasceu e difere em outro campo é outro agente. E o que
    outro aparelho mudou nele nunca é coberto sem a tela avisar antes.
- Comparar o que está escrito com o que está gravado é com `mesmos` (`nucleo/igual.js`): o servidor devolve os campos em outra ordem.
- Com o iPhone deitado a janela já abre longe do recorte: por dentro use `--esq` e `--dir` (`estilo/janelas.css`), e não `--sal` e
  `--sar`, que somariam o recuo duas vezes.
- Número e unidade não se separam na quebra de linha: `colado()` nas frases que a área monta.
- Gravar é um pedido com resposta: a tela só diz "feito" depois dela, uma resposta velha não passa por cima da nova, e o Desfazer que
  falhou continua à mão. Cor e preferências aparecem na hora e voltam atrás se não foram para a conta.
- O que a pessoa escreve durante o "Salvando…" não se perde: a janela fica aberta com o texto, e salvar de novo muda o mesmo registro.
- Um gesto faz uma coisa: o clique que chega até 500 ms depois de a tela trocar, no mesmo lugar, não vale (`useUmGesto`, `outroGesto`).
- Chave que só espera usa `aria-disabled`: `disabled` tiraria o foco dela.
- Trocar o dia não remonta as seções: o que está aberto continua aberto, e o que fala de um dia não pode ficar em `useState`.
- Quem guarda algo da pessoa fora da ponte se inscreve em `aoEsquecer()`: sair da conta esvazia a página inteira.
- Telefone e PC têm o mesmo peso: 320, 390, 440, 1440 e 3840 px. Toque de 44 px (no iPad também), letra de campo de 16 px,
  nenhuma letra abaixo de 11.
- `clientX` se divide pela largura medida na mesma linha: em monitor grande a interface inteira cresce com `zoom` (`tela.js`).
- Texto de pessoa e texto da IA entram como texto puro. Nenhum valor de saúde em endereço, registro ou armazenamento do navegador.

## Testar

`teste/apoio.js` monta o estado da tela com dados inventados (`fazerEstado`) e desenha sem navegador. Cada área tem o seu arquivo em
`web/teste/`, com a resposta em cada caso: sem dado, pouco histórico, dia passado, dia que não acabou, valores nulos.
