# Montar o servidor

Do zero até o site no ar, no mini PC com Proxmox. Cada passo diz onde fazer e como saber que deu certo.
Pode parar em qualquer um e continuar depois: os scripts aproveitam o que já existe.

> Os scripts foram ensaiados com um Proxmox e um Debian simulados, nunca num Linux de verdade. Se um passo parar, copie a
> mensagem inteira e rode o mesmo comando de novo depois de resolver: ele continua de onde parou.

## 1. Ligar o HTTPS da sua rede Tailscale

No painel da Tailscale (`console.tailscale.com/admin/dns`), na página **DNS**:

1. Confira que o **MagicDNS** está ligado.
2. Em **HTTPS Certificates**, escolha **Enable HTTPS**.

Isso publica num registro aberto (Certificate Transparency) o nome da sua rede e o nome das máquinas que pedirem
certificado, neste caso `zay-health`. Só o nome: ninguém ganha acesso a nada.

## 2. Escolher como as pessoas entram

Pelo menos um dos dois precisa existir. **Comece pelo e-mail**: ele não depende de o Google aceitar o endereço.

### Código por e-mail

Serve qualquer SMTP. No Gmail é preciso ter a verificação em duas etapas e criar uma **senha de app**
(`myaccount.google.com/apppasswords`). Anote: servidor `smtp.gmail.com`, porta `465`, o seu endereço, a senha de app.

### Google

No Google Cloud, em **Google Auth Platform** (`console.developers.google.com/auth/clients`):

1. Crie um projeto e registre o aplicativo (nome e e-mail de contato). Tipo de usuário: **External**.
2. Em **Clients**, **Create client**, tipo **Web application**.
3. Em **Authorized redirect URIs**, ponha exatamente `https://zay-health.SUAREDE.ts.net/entrar/google/volta`.
4. Guarde o **ID do cliente** e a **chave secreta**.

O app pede só `openid` e `email`. Para esses escopos o modo **Testing** não exige lista de usuários de teste nem
expira a autorização em sete dias. A mudança do endereço pode levar de cinco minutos a algumas horas para valer.

**Ainda não confirmado:** se o Google aceita um domínio `ts.net` que você não verificou. Se ele recusar, deixe o
Google desligado e use o e-mail; dá para ligar depois com um domínio seu.

### Apple

Está programada e desligada. Exige a conta paga do Apple Developer. Com ela: `apple_id`, `apple_time` e
`apple_chave_id` no `config.json`, e o conteúdo do arquivo `.p8` em `"apple"` no `segredos.json`.

## 3. Instalar

No PC, dentro da pasta do projeto:

```powershell
.\implantar\enviar.ps1
```

Sem mais nada, o container ganha o próximo número livre. Para escolher, na primeira vez:
`.\implantar\enviar.ps1 -Ctid 201 -Deposito nome-do-armazenamento`.

Pede a senha do root do Proxmox duas vezes (enviar e instalar). Depois ele:

- cria o container `zay-health` (Debian, sem privilégio, 2 GB de memória, 32 GB de disco);
- mostra um link da Tailscale: abra e entre com a sua conta;
- pergunta quem pode criar conta, os dados do Google e os do e-mail (senhas não aparecem ao digitar);
- cria a chave-mestra, sobe o serviço e publica em `https://zay-health.SUAREDE.ts.net`.

**Deu certo se** terminar com `No ar: https://...` e o endereço abrir no navegador deste PC.

Depois, no painel da Tailscale, em **Machines**, menu da `zay-health`, **Disable key expiry**. Sem isso a máquina
sai da rede sozinha quando a chave dela vencer.

### Conferir uma vez

O limite de tentativas depende de o servidor enxergar o IP verdadeiro. De um PC da sua rede Tailscale, peça um código com
um IP inventado, seis vezes:

```powershell
1..6 | ForEach-Object { curl.exe -s -o NUL -w "%{http_code} " -X POST https://zay-health.SUAREDE.ts.net/api/entrar/email -H "Origin: https://zay-health.SUAREDE.ts.net" -H "X-Zay-Painel: 1" -H "X-Forwarded-For: 10.9.9.$_" -H "Content-Type: application/json" -d '{\"email\":\"ninguem@exemplo.com\"}' }
```

Tem que sair `200 200 200 200 429 429`: o IP inventado foi ignorado. Seis `200` querem dizer que ele foi aceito; avise quem
mantém o código antes de convidar alguém. (`ninguem@exemplo.com` não tem convite: nenhum e-mail sai.)

## 4. Guardar a chave-mestra

**Faça isto antes de pôr qualquer dado.** Sem esta chave ninguém abre os dados, nem você, nem com backup.

No shell do Proxmox:

```bash
cat /var/lib/zay-segredos/zay-health/chaves.json
```

Guarde o conteúdo num gerenciador de senhas. Não guarde junto com os backups.

## 5. Criar a sua conta e trazer o histórico

1. Abra o endereço, entre e termine o cadastro com nascimento, sexo e altura reais.
2. No PC onde está o Zay Health local:

```powershell
python ferramentas\levar.py https://zay-health.SUAREDE.ts.net
```

Ele só lê a pasta local. Pode parar e rodar de novo. Leva envios, exports, diário e marcas; o perfil é o do cadastro.

## 6. Ligar o iPhone

Com a Tailscale ligada no iPhone, abra o endereço no Safari, entre e vá em **Sistema > iPhone**. Enquanto
compara os dois, mantenha também as automações do app local: uma não atrapalha a outra.

## 7. Convidar alguém

1. Na Tailscale, em **Machines**, menu da `zay-health`, **Share**, **Copy invite link**. Compartilhe **só esta máquina**,
   não convide a pessoa para a sua rede: assim ela não enxerga o Proxmox nem os seus computadores.
2. No app, em **Sistema > Administração**, convide o e-mail dela e cole o link. Suspender e apagar contas também é lá.

Ela recebe um e-mail com tudo: a Tailscale, o link de acesso, o endereço, o aplicativo do Windows e com qual e-mail entrar.
O link vale 30 dias sem uso e não fica guardado no servidor: para mandar de novo, gere outro.

Quem recebe precisa ter conta na Tailscale e ver o endereço completo (`...ts.net`). A documentação deles não diz se o
HTTPS funciona por compartilhamento: teste com uma pessoa antes de convidar as outras.

## Trocar o endereço

A Tailscale só aceita nomes `maquina.rede.ts.net`. A parte da máquina você escolhe; a da rede, só entre as opções que ela
sorteia. Faça antes de convidar gente: todo endereço salvo muda.

1. Rede: em **DNS**, **Rename tailnet**, e escolha uma das opções.
2. Máquina: em **Machines**, menu da `zay-health`, **Edit machine name**.
3. Rode `.\implantar\enviar.ps1` de novo. O servidor reconhece o endereço novo e mostra `No ar: https://...`.
4. Entre outra vez e, em **Sistema > iPhone**, refaça o vínculo: as automações apontam para o endereço antigo. No
   aplicativo do Windows, digite o novo.

## Dia a dia

No shell do Proxmox, com o número do container no lugar de `<id>`:

| Para | Comando |
|---|---|
| Ver se está tudo bem | `pct exec <id> -- zay-health estado` |
| Ver os registros | `pct exec <id> -- zay-health registros` |
| Fazer um backup agora | `pct exec <id> -- zay-health backup`, ou em Sistema > Administração |
| Conferir a integridade | `pct exec <id> -- zay-health conferir` |
| Trocar a chave-mestra | `pct exec <id> -- zay-health trocar-chave` (e repita o passo 4) |
| Mudar os logins (Google, e-mail) | `pct exec <id> -- zay-health configurar` |
| Repor o endereço https no ar | `pct exec <id> -- zay-health publicar` |

**Atualizar:** rode `.\implantar\enviar.ps1` de novo. Faz backup, troca a versão e volta para a anterior se a nova não
responder. Se o backup falhar, ele pergunta antes de continuar.

**Backup fora do mini PC:** o backup diário (4h15, 3 cópias) fica no mesmo disco; se o disco morrer, vai junto. Se o seu
Proxmox já copia todos os containers para outro lugar (PBS), este entra sozinho, **sem a chave-mestra**: confira se ele
aparece lá depois da primeira noite. Para trazer uma cópia ao PC:

```powershell
.\implantar\guardar.ps1 -Pasta E:\backups\zay-health
```

**Restaurar:** leve o arquivo ao container e escolha-o. O que havia fica guardado ao lado.

```bash
pct push <id> backup.tar /root/backup.tar
pct exec <id> -- zay-health restaurar /root/backup.tar
```

**Recomeçar em outra máquina:** antes de rodar o `enviar.ps1`, ponha o `chaves.json` guardado em
`/var/lib/zay-segredos/zay-health/` (dono `100000:100000`, permissão 600). Depois, restaure.

## Se algo der errado

| O que aparece | O que é |
|---|---|
| O scp não acha `pve` | Use o IP: `.\implantar\enviar.ps1 -Servidor 192.168.0.10` |
| `status=226/NAMESPACE` nos registros | O container recusou uma das travas do systemd. Guarde a mensagem; ela diz qual |
| No ar por dentro, mas o `https://` não abre | O passo 1 não foi feito, ou o certificado ainda está saindo (espere um minuto) |
| `abra pelo endereço do Zay Health` | Abriu pelo IP ou nome curto: use o endereço completo |
| Google: `redirect_uri_mismatch` | O endereço do passo 2 tem que ser idêntico, sem barra no fim |
| Muita gente bloqueada por "muitas tentativas" ao mesmo tempo | O servidor pode estar vendo todos com o mesmo IP; avise quem mantém o código |
