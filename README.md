# Zay Health

Dados de saúde do Apple Watch (Ultra 2) dentro da família Zay. O receptor recebe o que o
iPhone manda e a interface (1.0) mostra: a nota de prontidão do dia, sono, coração, hábitos,
treinos, tendências, o alerta do corpo e (1.1) o diário de alimentação e água, com metas e
lembretes — tudo neste PC, sem nuvem.

## Como os dados chegam

A Apple não tem API na nuvem para o Apple Watch. O caminho é:

```
Apple Watch ──sincroniza──▶ iPhone (app Saúde / HealthKit)
                               │
                 Health Auto Export (Premium) — automações REST API
                               │  POST JSON pela rede de casa
                               ▼
              este PC: python servidor.py  (porta 8810, rota /hae)
                               │
         %LOCALAPPDATA%\ZayHealth\dados\recebidos\  (bruto, a verdade)
         %LOCALAPPDATA%\ZayHealth\dados\saude.db    (SQLite, derivado)
```

Nada passa por servidor de terceiros: o iPhone fala direto com o PC, na rede de casa.
Os dados **não** ficam na pasta do projeto (que está no OneDrive) — dado de saúde
não sobe para a nuvem. Para mudar o lugar: variável de ambiente `ZAY_HEALTH_CASA`.

## Instalar o aplicativo

**Só quer usar?** Baixe o `Zay-Health-Setup-<versão>.exe` em
[Releases](https://github.com/theazay/zay-health-app/releases) e abra. Não precisa do repositório, do
Python nem do Node (o repositório é privado: entre no GitHub com a conta que tem acesso).

Para gerar o instalador a partir do código:

Duplo clique em **`Gerar instalador.bat`** (confere Node, Python e o que falta, roda os testes e
gera tudo). Sai em `empacotamento\dist\instalador\Zay-Health-Setup-<versão>.exe`: instala por
usuário, sem pedir administrador, com atalho no menu Iniciar (e na área de trabalho, se quiser).
O **Zay Health** abre numa janela própria e fica na **bandeja** do Windows: fechar a janela só a
esconde — o app continua recebendo do iPhone. Sair de vez é bandeja → **Encerrar**. Atualizar é
rodar o instalador novo; desinstalar nunca apaga os dados.

Na primeira vez, se o Windows perguntar sobre o **Firewall** para o "Zay Health", clique em
**Permitir acesso** (nunca em *Cancelar*: isso cria uma regra de bloqueio).

## Ligar pela primeira vez (do código-fonte)

1. **Liberar a porta no Firewall do Windows** (uma vez só). A rede deste PC está
   marcada como *Pública*, então o Windows barra o iPhone. No PowerShell **como
   administrador**:

   ```powershell
   New-NetFirewallRule -DisplayName "Zay Health - receptor (8810)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8810 -RemoteAddress LocalSubnet -Profile Any
   ```

   Libera só a porta 8810 e só para aparelhos da mesma rede local (nada da internet).

2. **Subir o receptor:** `npm install` e `npm run build` (uma vez, e de novo a cada
   atualização da interface); depois `python servidor.py` nesta pasta. O app abre em
   `http://localhost:8810` e o painel do receptor (vincular o iPhone, envios recusados)
   em `http://localhost:8810/painel`. Se o Windows mostrar o aviso do Firewall, clique em
   **Permitir acesso** — nunca em *Cancelar* (o Cancelar cria uma regra de bloqueio
   que vence a do passo 1).

3. **Vincular o iPhone** (o painel mostra tudo isto com botões de copiar):
   - no Safari do iPhone, abra `http://meupc.local:8810/parear` (se não abrir, o
     endereço por IP que o painel mostra);
   - digite o código de 6 dígitos do painel (vale 10 min; 5 erros e ele troca);
   - toque em **Criar no Health Auto Export** em cada automação: o app abre com a
     automação pronta — endereço, token e ajustes já preenchidos.

4. Em cada automação no app: **Export Existing Data → Manual Upload**, de ontem até
   hoje. Se o iOS pedir acesso à **Rede Local**, permita. O envio aparece no painel.

### O que as automações vêm configuradas

| Automação | Tipo | Ajustes |
|---|---|---|
| Métricas de saúde (recomendada) | Health Metrics, todas | JSON v2 · intervalo Default · resumo **por hora** · sono resumido · a cada 1 h |
| Treinos (recomendada) | Workouts | JSON v2 · rota GPS · métricas do treino por minuto · a cada 2 h |
| Fases do sono | só Sleep Analysis | sem resumo (cada trecho core/profundo/REM) · a cada 6 h |
| ECG / Alertas de FC / Estado de espírito / Medicamentos | um tipo cada | a cada 6 h |

Por que assim (detalhes e fontes em `docs/formato-hae.md`): o intervalo *Default*
(ontem + hoje) reenvia a sobreposição e o banco deduplica — *Since Last Sync* perde
amostras gravadas com atraso (a FC de repouso chega ~11 h depois) e corta a noite de
sono; resumo *por dia* joga a VFC da madrugada para a noite anterior; *por minuto* já
perdeu somas em dias com VO₂ máx. O app exige uma automação por tipo de dado.

Recomendações do formato: idioma do app em inglês e *Localize Units* desligado (os
nomes de treino e algumas unidades vêm traduzidos), iPhone em 24 horas.

## Comandos

| Comando | O que faz |
|---|---|
| `python servidor.py` | sobe o receptor e abre o app (o painel do receptor fica em `/painel`) |
| `python servidor.py --silencioso` | sobe sem abrir o navegador |
| `python servidor.py reprocessar` | reconstrói o banco a partir dos brutos (com o servidor desligado; o atual vira `.bak`) |
| `python -m unittest discover -s teste -v` | testes do receptor |
| `npm run build` | gera a interface em `dist/` (é o que o receptor serve em `/`) |
| `npm run dev` | Vite em :5184 com proxy de `/api` para o receptor — mexer na interface com hot-reload |
| `npm run teste` | testes do motor (Vitest) |
| `npm run verificar` | motor + build + receptor |
| `python teste/servidor_sandbox.py` | servidor de teste (8820) sobre uma cópia descartável da base; com `npx vite --mode sandbox` |
| `python teste/demo_painel.py` | painel de demonstração com dados de exemplo (porta 8811, só local) |

## Subir junto com o Windows

O receptor não sobe sozinho depois que o PC desliga — e sem ele o iPhone não tem para onde
mandar. Em **Sistema · Iniciar com o Windows** (desligado por padrão) o app põe um atalho na
pasta Inicializar do Windows que roda `pythonw servidor.py --silencioso` (sem janela, sem
abrir o navegador). Desligar lá apaga o atalho.

## Aviso de água pelo Zay Hub (opcional, desligado por padrão)

Desde a 1.4 o **Zay Hub** (o bot do Discord da família) pode avisar a hora de beber água e
anotar o copo pelo celular — o que entra por lá cai no mesmo diário da tela Alimentação.

Nasce **desligado**. Para ligar: bandeja · **Abrir configurações**, no `health-config.json`
troque `"api_externa": false` por `true` e reinicie o app pela bandeja (a flag é lida quando
ele abre). Sem isso as rotas nem existem.

É uma exceção estreita à regra "dado de saúde não sai desta máquina": por ali só passa
**água, em números** — quanto foi bebido, a meta, quanto falta e a hora de cada copo. Peso,
sono, coração, treino e refeições continuam só aqui (o peso e o treino entram na conta da
meta, mas não vão na resposta). E continua valendo só para este computador: ligar a opção
não abre nada para a rede.

| Rota | O que faz |
|---|---|
| `GET /api/agua[?dia=AAAA-MM-DD]` | bebido, meta, falta e os lançamentos do dia |
| `POST /api/agua` `{"ml": 250}` | anota (cabeçalho `X-Zay-Hub: 1`) |
| `POST /api/agua/remover` `{"id": "…"}` | desfaz **aquele** lançamento, só pelo id |

## Limites conhecidos

- **A noite chega depois do resto.** As fases do sono dependem do relógio passar o sono
  ao iPhone, o que pode levar horas depois de acordar; a automação *Fases do sono* roda a
  cada 6 h. O app mostra o dia sem a noite e avisa "a noite ainda não chegou".

- **iPhone bloqueado = dados trancados.** O iOS só deixa ler o HealthKit com o
  aparelho desbloqueado; a sincronização automática é "quando der" e os dados
  chegam depois do próximo desbloqueio.
- **http para IP:** desde o iOS 17 a política ATS barra http para endereço IP em
  apps que não pediram exceção. Por isso o pareamento prefere `meupc.local`; se o
  app acusar erro de conexão usando o IP, refaça o pareamento pelo nome.
- Fora de casa o iPhone não alcança o PC; os envios voltam na rede de casa (o
  intervalo *Default* reenvia ontem e hoje, então nada se perde em um dia fora).
