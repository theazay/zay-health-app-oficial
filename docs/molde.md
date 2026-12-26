# O molde dos apps Zay no servidor

O `zay-health-cloud` (GitHub: `zay-health-app-oficial`) é o modelo. Cada app ganha uma versão oficial com a mesma
estrutura; a versão local continua existindo, sem login, e não é alterada.

## Nomes, portas e containers

Cada app tem os seus, sem repetir. Exemplo:

| App | Pasta | Container | Nome na Tailscale | Porta no PC (dev) |
|---|---|---|---|---|
| Health | `zay-health-cloud` | 201 | `zay-health` | 8850 |
| Outro | `zay-outro-cloud` | 202 | `zay-outro` | 8851 |

Repositórios: a versão local vira `zay-<app>-app-local` e a nova nasce `zay-<app>-app-oficial`, privados. Renomear, criar,
commitar e publicar só quando o dono pedir. Um container por app, porque cookie não se separa por porta.
RAM baixa: o servidor é dividido com outras máquinas. Meça o uso e escolha o menor valor que funcione (512 MB a 1 GB).

## O que se copia igual

Estes arquivos são a segurança do conjunto. Copie, troque só nome/prefixo/porta, e não redesenhe:

- `servidor/zay/cofre.py`, `contas.py`, `identidades.py`, `correio.py`, `cartas.py`, `config.py`, `configurar.py`, `__main__.py`
- de `web.py`: portaria, sessão, entrar, conta, administração, site central, Zay Hub, IA e a entrega do site
- os e-mails: todos no modelo de `cartas.py`. Troque `NOME`, `COR`, `BAIXAR` e as frases do convite, e desenhe o banner do app
  com `ferramentas/banner.ps1 -Nome Outro -Cor '#b99cff'` (sai em `servidor/zay/cartas_img/banner.png` e vai dentro do e-mail)
- `implantar/`, `app/` (janela do PC e instalador), `ferramentas/dev.py` e `assinatura.ps1`
- de `web/src/interface/`: `areas/entrada/`, `areas/ajustes/`, `areas/ia/`, `areas/iphone/avisos.jsx`, `termo.jsx` e `acao.js`; de `web/src/nucleo/`: `ponte.js` e
  `sessao.js` (até a 0.7.0 as telas de conta moravam em `web/src/conta/`)
- os testes de contas, acesso, administração, cofre, IA e implantação

Achou um defeito no que veio copiado? Conserte no seu projeto e diga no relatório final, para ir aos outros. Não edite o Health.

## O que muda por app

- `motor/`: as regras do app, trazidas da versão local **sem reescrever**, com os testes dela
- `pessoa.py`: os bancos da pessoa, sempre abertos pelo cofre. Um SQLCipher por pessoa
- as telas do app, trazidas da versão local com a identidade visual dela
- o termo do cadastro: diz a verdade sobre os dados daquele app (`VERSAO_DO_TERMO` e `TERMO` mudam juntos, e `NOVIDADES` diz o que entrou)
- `ia.py`: o que vai para a IA e como é validado

## Regras de produto

1. **Tudo se configura na tela.** Ninguém abre nem edita arquivo.
2. **Sobre mim** guarda o que é da pessoa e vale para o app todo. **Ajustes** é em abas por assunto: Conta, Segurança, IA,
   Aparência, Sobre, Administração (só quem administra), mais as próprias do app. Nada de botão solto.
3. Site e aplicativo são a mesma tela e podem ficar abertos juntos: grava-se só a mudança, nunca a lista inteira por cima.
   A tela confere novidade a cada 30 s e ao voltar a ela, e avisa quando o servidor foi atualizado.
4. Telas conferidas com imagem em 390, 1440 e 3840 px. Ícone da Tela de Início do iPhone incluído.
5. Textos em português simples, para quem não é técnico.

## Regras de segurança

1. Toda rota de dados parte da sessão; o id da pessoa nunca vem do pedido.
2. Nada em claro no disco, nem em arquivo temporário. Nada pessoal nos registros.
3. Nenhuma porta na internet: só Tailscale. A chave-mestra mora no Proxmox, fora do container.
4. **IA desligada por padrão.** A chave é da pessoa, fica cifrada no banco dela, a tela mostra só os 4 últimos caracteres,
   e não entra no "Baixar tudo". Ligar é uma escolha separada de ter chave. Endereços dos provedores fixos no código.
5. Outros segredos da pessoa (tokens de sites externos, por exemplo) seguem a mesma regra da chave de IA.
6. Senha, chave e token reais só o dono digita. Testes usam valores inventados.
7. Regra de segurança nova tem teste que falha sem ela.

## Trazer os dados

`ferramentas/levar.py`, rodado pelo dono no PC dele. Só lê a versão local, pode ser repetido, mostra quanto levou de cada
coisa e diz de qual arquivo leu. `--so-chaves` leva as chaves de IA do cofre do Windows sem mostrá-las; o prefixo muda por
app (`Zay Finance/`, `Zay TimeSheet/`, ...). Confira os totais contra a versão local.

## Contrato do site central (versão 1)

Quem administra cria a chave em Ajustes > Administração. O site central a manda no cabeçalho `X-Zay-Central`.

| Pedido | Resposta |
|---|---|
| `GET /api/central` | `contrato`, `app`, `nome`, `endereco`, `aberto`, `pessoas`, `convites`, `servidor`, `backups`, `backup` |
| `POST /api/central/convidar` | `{email, vale, tailscale}`; `vale: false` cancela; `tailscale` é o link de acesso, opcional. Manda o e-mail do convite e responde `email`: `enviado`, `falhou` ou `desligado` |
| `POST /api/central/suspender` | `{email, sim}`; `sim: false` devolve o acesso |
| `POST /api/central/backup` | começa um backup |

401 é chave recusada. Apagar conta não faz parte: continua dentro do app, com login recente. Nunca passa dado do app por aqui.

## Pronto quer dizer

Testes do servidor, da tela e o build passando; `ruff` limpo em py311; telas conferidas em imagem; `docs/` atualizados; e o
comando de instalação escrito para o dono. Instalar, criar chave no Google e mexer na Tailscale é com ele.
