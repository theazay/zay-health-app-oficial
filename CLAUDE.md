# Zay Health — contexto para o Claude

Sétimo app da oficina. Dados de saúde do **Apple Watch Ultra 2** do dono.
**Versão 1.1 (15/11/2026): o receptor + a interface + o diário de alimentação e água.** A interface (React/Vite, como os
irmãos) nasceu no laboratório de UI (worktree `../zay-health-ui-lab`, branch `ui-lab`,
proposta `fusao`; briefs em `lab/briefs/`) e foi migrada para `src/interface/`. O
receptor (`servidor.py`, Python puro) serve o build em `/` e o painel de diagnóstico
em `/painel`.

## Por que existe um receptor (e não uma chamada de API)

A Apple não tem API web para o HealthKit: o relógio sincroniza com o iPhone e só
um app iOS lê os dados. O app **Health Auto Export** (plano Premium, pago pelo
dono) lê o HealthKit e faz `POST` de um JSON (export **v2**) para este servidor,
pela rede de casa. Não há nada a buscar — só a receber. Formato de referência,
com fontes: `docs/formato-hae.md` (pesquisa de 14/11/2026).

## Comandos

- `python servidor.py` — sobe o receptor na porta **8810** e abre o app (`/`; painel em `/painel`)
- `npm run build` — interface em `dist/` (gitignorado; sem ele `/` cai no painel)
- `npm run dev` — Vite em :5184 com proxy de `/api` para o receptor (dados reais, hot-reload)
- `npm run teste` — Vitest do motor (`teste/motor.test.js`). **Rode sempre** ao mexer em `src/motor/`
- `npm run verificar` — motor + build + testes do receptor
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
   **Única exceção (decisão do dono, 15/11/2026): a IA opcional** (`ia.py`). Ela nasce
   DESLIGADA; só depois que o dono liga em Sistema · IA o botão "Explicar com IA" manda
   ao provedor o RESUMO do alerta do corpo (5 sinais arredondados + chance dos 7 dias),
   validado campo a campo no servidor. Nunca bruto, nunca o banco. Com o Ollama, nada sai.
   Desde a 1.1 vale o mesmo para o "Comentar o dia com IA" do diário: só o resumo em números
   (`ia.validar_resumo_diario`); o texto do que o dono comeu NUNCA vai, nem que a tela mande.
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
8. **Só biblioteca padrão do Python**, compatível com 3.8+. (A interface é JS/React; o
   `node_modules/` e o `dist/` ficam fora do git.)
9. Textos em pt-BR; todo texto vindo do iPhone passa por escape no painel; nenhum
   caminho de pasta da máquina aparece no painel.
10. **A interface só fala com o receptor pela ponte** (`src/nucleo/ponte.js`): nenhuma
    regra nasce nela; a conta é do motor (`src/motor/`, lógica pura, sem DOM — é o que os
    testes rodam em Node). Toda gravação da tela é rota LOCAL com `X-Zay-Painel: 1`.
11. **Versionamento:** funcionalidade nova visível = bump em `ZAY_HEALTH_VERSAO` + entrada
    no topo do `HISTORICO` (`src/nucleo/versao.js`, mostrado em Sistema · Sobre) e em
    `VERSAO_APP` do `servidor.py` (é o que a troca de versão na porta compara).
    Colaborador novo entra em `CO_OWNERS` (o Sobre mostra).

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
- `ia.py` — a IA opcional (padrão da família, como o `ia.py` do Track): perfis
  anthropic/deepseek/openai/gemini/openrouter/ollama, transporte urllib (formato
  Anthropic + chat/completions), chave no Gerenciador de Credenciais do Windows
  ("Zay Health/<VAR>"; `ZAY_CHAVES_SEM_WINDOWS=1` usa um JSON — é o que os testes fazem),
  escolhas da tela em `dados/ia.json`. A IA devolve TEXTO; nada dela entra no banco.
  Rotas: `GET /api/ia/perfis` e `POST /api/ia/{ligar,selecao,modelo,chave,explicar}` —
  só 127.0.0.1 com Host local e `X-Zay-Painel: 1`. Testes: `teste/test_ia.py`.
- `painel.py` — HTML gerado no servidor (em `/painel`): vincular o iPhone, recusas
  recentes, o que chegou, e os cabeçalhos que o app mandou em cada envio.
- `retrato.py` — `montar(arq_banco)`: o saude.db (só leitura) no formato que o motor
  espera (dias, horas, trechos de sono, treinos, eventos). `GET /api/retrato` serve em JSON,
  guardado em memória até a MARCA mudar (`Contexto.marca_dados`: nº de envios, último id,
  pendentes — muda com envio novo, fim da tradução e importação). `GET /api/marca` é o
  que a tela pergunta a cada 30 s.
- `marcas.py` — as marcas do alerta do corpo (`{dia: 'mal'|'bem'}` + episódios dispensados)
  em `<casa>/dados/marcas.json`; `GET/POST /api/marcas`. É o que calibra `src/motor/alerta.js`.
- `diario.py` — o DIÁRIO de alimentação e água (1.1), em `<casa>/dados/diario.db`, um banco
  PRÓPRIO: o saude.db é derivado e o `reprocessar` o refaz do zero; o diário é digitado pelo
  dono e não tem bruto de onde voltar — nunca pôr tabela do diário no saude.db. Tabelas
  refeicoes (itens detalhados em JSON), agua, alimentos (os do dono, por 100 g), ajustes (metas).
  `GET /api/diario` (tudo) e `POST /api/diario {acao, dados}` (refeicao, apagar-refeicao, agua,
  apagar-agua, alimento, apagar-alimento, metas), validado campo a campo. Testes: `teste/test_diario.py`.
- `inicio.py` — "Iniciar com o Windows": `Zay Health.vbs` na pasta Inicializar
  (`pythonw servidor.py --silencioso`), desligado por padrão; `GET/POST /api/inicio`.
  `ZAY_HEALTH_INICIO_DIR` desvia a pasta (os testes usam).
- **Arquivos da interface:** `/` e `/assets/<nome>` (só arquivos diretos de `dist/assets`,
  nome validado por regex, tipos conhecidos, cache imutável — o nome tem hash), CSP
  `script-src 'self'`. Tudo só para 127.0.0.1 com Host local, como o painel.
- `src/` — a interface: `main.jsx` (casca: abrindo / receptor fora do ar / sem dados),
  `nucleo/ponte.js` (`usePonte()`, o mesmo formato do `useLab()` do laboratório + marcas e
  recepção), `nucleo/consultas.js` (o motor reexportado + vocabulário pt-BR),
  `nucleo/versao.js`, `motor/` (prontidão, sono, base, alerta, `diario.js` — meta de água pelo
  peso+treino, ritmo até 2 h antes da hora de deitar de costume, lembretes, padrões com o sono/HRV,
  resumo para a IA — e `alimentos.js`, a tabela embutida APROXIMADA por 100 g; Vitest em
  `teste/diario.test.js`) e `interface/` (a fusão:
  `index.jsx` com trilho, faixa de dias e as telas em `telas/` e `st/`; CSS sob `.p-fusao`;
  a Alimentação é `telas/Alimentacao.jsx` + `alimentacao.css`, com o cartão `AguaCartao` na
  Central — o diário fica no dia de VERDADE quando o relógio ainda não mandou o de hoje).
  Rota pelo hash (`#/coracao`, `#/sistema`). Testes do HTTP da interface: `teste/test_app.py`.

## Armadilhas conhecidas

- **iPhone bloqueado = HealthKit trancado.** Sincronização "melhor esforço": os
  dados chegam depois do próximo desbloqueio. Não é bug do receptor.
- **O receptor não sobe sozinho** depois que o PC desliga, a não ser que o dono ligue
  Sistema · Iniciar com o Windows (ainda não há bandeja): com ele fora do ar o iPhone não
  tem para onde mandar. Em 15/11/2026 o dia só entrou às
  14h35, quando o receptor voltou. E a **noite chega depois do resto**: as fases do sono
  dependem do relógio sincronizar com o iPhone; a temperatura do pulso da madrugada pode
  chegar antes delas. O app mostra o dia sem a noite e avisa "a noite ainda não chegou"; a automação
  "Fases do sono" do Health Auto Export roda a cada 6 h.
- **Cache por base de dados na interface:** as memorizações por dia (`prontidao`,
  `primeiroDia`...) são `WeakMap` pelo objeto `dados` — envio novo = objeto novo = conta
  refeita. Cache só por dia (como no lab, onde o retrato era imutável) mostraria número velho.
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
