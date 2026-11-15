# Zay Health

Dados de saúde do Apple Watch (Ultra 2) dentro da família Zay — **fase de prova**:
por enquanto o app só recebe e mostra o que chegou.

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

## Ligar pela primeira vez

1. **Liberar a porta no Firewall do Windows** (uma vez só). A rede deste PC está
   marcada como *Pública*, então o Windows barra o iPhone. No PowerShell **como
   administrador**:

   ```powershell
   New-NetFirewallRule -DisplayName "Zay Health - receptor (8810)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8810 -RemoteAddress LocalSubnet -Profile Any
   ```

   Libera só a porta 8810 e só para aparelhos da mesma rede local (nada da internet).

2. **Subir o receptor:** `python servidor.py` nesta pasta. O painel abre em
   `http://localhost:8810`. Se o Windows mostrar o aviso do Firewall, clique em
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
| `python servidor.py` | sobe o receptor e abre o painel |
| `python servidor.py --silencioso` | sobe sem abrir o navegador |
| `python servidor.py reprocessar` | reconstrói o banco a partir dos brutos (com o servidor desligado; o atual vira `.bak`) |
| `python -m unittest discover -s teste -v` | testes |
| `python teste/demo_painel.py` | painel de demonstração com dados de exemplo (porta 8811, só local) |

## Limites conhecidos

- **iPhone bloqueado = dados trancados.** O iOS só deixa ler o HealthKit com o
  aparelho desbloqueado; a sincronização automática é "quando der" e os dados
  chegam depois do próximo desbloqueio.
- **http para IP:** desde o iOS 17 a política ATS barra http para endereço IP em
  apps que não pediram exceção. Por isso o pareamento prefere `meupc.local`; se o
  app acusar erro de conexão usando o IP, refaça o pareamento pelo nome.
- Fora de casa o iPhone não alcança o PC; os envios voltam na rede de casa (o
  intervalo *Default* reenvia ontem e hoje, então nada se perde em um dia fora).
