# Zay Health — contexto para o Claude

Sétimo app da oficina. Dados de saúde do **Apple Watch Ultra 2** do dono.
**Fase atual: prova de recepção** — só o receptor + um painel de diagnóstico.
A interface de verdade (React/Vite como os irmãos) vem depois, quando soubermos
o que chega do relógio.

## Por que existe um receptor (e não uma chamada de API)

A Apple não tem API web para o HealthKit: o relógio sincroniza com o iPhone e só
um app iOS lê os dados. O app **Health Auto Export** (plano Premium, pago pelo
dono) lê o HealthKit e faz `POST` de um JSON (export **v2**) para este servidor,
pela rede de casa. Não há nada a buscar — só a receber. Formato de referência,
com fontes: `docs/formato-hae.md` (pesquisa de 14/11/2026).

## Comandos

- `python servidor.py` — sobe o receptor na porta **8810** e abre o painel
- `python servidor.py --silencioso` — idem, sem abrir o navegador
- `python servidor.py reprocessar` — reconstrói o banco a partir dos brutos (servidor desligado)
- `python -m unittest discover -s teste -v` — testes (parser, banco, painel, HTTP real). **Rode sempre.**
- `python importador.py <export.zip>` — importa o histórico do export do app Saúde (o zip
  vira bruto em `dados/importacoes/`; pode rodar com o servidor no ar)
- `python teste/demo_painel.py` — painel com as amostras de `teste/amostras/` (8811, só local)
- `$env:ZAY_TESTE_REDE='1'` (PowerShell) ou `set ZAY_TESTE_REDE=1` (cmd) antes dos testes —
  inclui o teste pela rede (pode abrir o aviso do Firewall)

## Regras não negociáveis

1. **Dados de saúde não saem desta máquina.** Config, brutos e banco moram em
   `%LOCALAPPDATA%\ZayHealth` (ou `ZAY_HEALTH_CASA`), nunca na pasta do projeto —
   o projeto está no OneDrive. Nada de nuvem, nada de serviço externo.
2. **O bruto é a verdade.** Todo envio aceito é gravado comprimido (+ `.meta.json`
   com cabeçalhos e instante exato) ANTES do 200; o SQLite é derivado e
   `reprocessar` o reconstrói na ordem de chegada. Nunca apagar brutos.
3. **Responder rápido.** O iOS dá ~30 s para a execução inteira e o app desiste da
   parte que passa de 60 s: o 200 sai com o bruto no disco; a tradução vai para a
   fila (`Contexto.fila`, uma thread, ordem de chegada). Pendente que sobrou de um
   processo morto volta para a fila no próximo início (`retomar_pendentes`).
4. **Nada se perde no parser.** Decide pelo formato do ponto (as chaves), nunca por
   lista de nomes de métrica. Campo desconhecido → `extra`; seção desconhecida →
   evento genérico com aviso. Textos traduzidos pelo app ficam como vieram.
5. **Upsert, nunca duplicar.** O app reenvia períodos sobrepostos e o JSON não é
   byte a byte igual: chaves naturais (fonte normalizada; dia de calendário local
   para agrupamento diário) e "o mais recente vence" — exceto noite de sono, onde a
   menor nunca substitui a maior (o app reenvia a noite cortada).
6. **Rede:** painel e `/api/*` só respondem a 127.0.0.1 **com Host local** (barra
   DNS rebinding) e saem com CSP com nonce. Pela rede só `POST /hae` (alias
   `/api/receber/hae`, com token), `GET /hae` (diagnóstico) e `/parear` (código de 6
   dígitos do painel). O link de automação só usa endereço DESTE PC (lista branca:
   IPs das placas, nome .local, porta) — nunca o Host que o cliente mandar. 5 erros
   TRAVAM o pareamento até o dono clicar "Gerar novo código" (`POST /api/parear/novo`
   com `X-Zay-Painel: 1`, só local). Encerrar é `POST /api/encerrar` com o token.
   Vagas: 6 conexões por aparelho, 32 no total, o painel tem vaga reservada.
7. **Token e config fora do git.** Token curto, sem caracteres ambíguos e sem vírgula
   (o link do app separa cabeçalhos por vírgula).
8. **Só biblioteca padrão do Python**, compatível com 3.8+.
9. Textos em pt-BR; todo texto vindo do iPhone passa por escape no painel; nenhum
   caminho de pasta da máquina aparece no painel.

## Arquitetura em uma tela

- `servidor.py` — HTTP (ThreadingHTTPServer, teto de 16 conexões, internet barrada
  em `verify_request`), checagens antes do corpo (também no `Expect: 100-continue`),
  leitura de Content-Length/chunked/gzip com limite, recusa que responde antes de
  drenar (senão o Windows manda RST e o app não vê o código), `ingerir()` →
  bruto + fila, `reprocessar()` → banco novo + troca.
- `ingestao.py` — lógica pura: JSON do app → linhas. Datas viram UTC para a chave e
  guardam o texto original.
- `banco_saude.py` — schema SQLite v2 (`PRAGMA user_version`; banco antigo pede
  `reprocessar`), upserts e o `resumo()` do painel.
- `vinculo.py` — código de pareamento e os links `com.HealthExport://automation?...`
  que criam as automações no app já configuradas.
- `importador.py` — export.zip do app Saúde em fluxo (iterparse): amostras com
  agrupamento `export` (cruas, uma por registro), mesmo vocabulário de nomes do
  Health Auto Export; trechos de sono com a mesma chave (viram um só); treino do
  export (`x:<hash>`) cede lugar ao do app que começa no mesmo minuto. Nome e
  nascimento dos CSVs de ECG e o `<Me>` não são guardados.
- `trava.py` — lock entre processos: `servidor.lock` (receptor no ar, um por casa),
  `importacao.lock` (importador); o `reprocessar` toma os dois.
- `painel.py` — HTML gerado no servidor: vincular o iPhone, recusas recentes, o que
  chegou, e os cabeçalhos que o app mandou em cada envio.

## Armadilhas conhecidas

- **iPhone bloqueado = HealthKit trancado.** Sincronização "melhor esforço": os
  dados chegam depois do próximo desbloqueio. Não é bug do receptor.
- A rede do PC está como **Pública** no Windows: o Firewall barra a entrada até o
  dono liberar a porta 8810 para `LocalSubnet` (comando no README e no painel).
- **Nesta casa o nome `meupc.local` NÃO chega ao iPhone** (provável VMware anunciando
  endereços das placas virtuais): o pareamento usa o IP 192.168.0.207, e o Health Auto Export
  (iOS 27.2) aceitou http para IP. O IP vem do DHCP — fixar no roteador.
- Resumo: no agrupamento por hora/dia a fonte NÃO entra na chave (o app muda a lista de
  fontes do balde ao longo do dia); amostra crua (export, Default) mantém a fonte.
- Bug do Ultra 2: `heartRateData` com a série de recuperação no lugar — detectado em
  `ingestao._fc_trocada`, marcado `zay_fc_trocada` e nunca sobrescreve treino bom.
- Totais diários e baldes por hora da mesma métrica são granularidades
  diferentes: `agrupamento` (cabeçalho `automation-aggregation`) entra na chave.
