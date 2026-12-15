# Zay Health — contexto para o Claude

Sétimo app da oficina. Dados de saúde do **Apple Watch Ultra 2** do dono.
**Versão atual: 1.5 (15/12/2026).** Este repositório é o LOCAL (um dono, um PC, sem login); a versão
com cadastro, servidor e várias pessoas é outro repositório, `../zay-health-cloud` (decisão do dono,
15/12/2026): nada de login ou multiusuário entra aqui.
**1.3 (15/11/2026): um APLICATIVO no padrão da família** (1.2 virou app; 1.3 alinhou
bandeja, moldura, receptor como tela, backups, config\ e a chave "sqlite" aos irmãos) — ("eu não quero versão de navegador") —
`Zay Health.exe` com janela própria (WebView2), bandeja e instalador, rodando o receptor por
dentro; a interface e (1.1) o diário de alimentação e água. A interface (React/Vite, como os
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

- `python launcher.py` — **o app** do código-fonte: janela nativa + bandeja + o receptor dentro
  (`--bandeja` sobe escondido; `--sem-janela` cai no navegador). Instância única (mutex `ZayHealth`):
  abrir de novo chama `GET /api/janela` e só traz a janela. Assume um `python servidor.py` avulso
  da mesma casa (`subir_receptor(..., assumir_mesma_versao=True)`).
- `Gerar instalador.bat` / `.\empacotamentouild.ps1` — régua + `Zay Health.exe` (PyInstaller,
  onedir, oficina em `%LOCALAPPDATA%\zay-ferramentas\zay-health-desktop`, fora do OneDrive) +
  `empacotamento\dist\instalador\Zay-Health-Setup-<v>.exe` (Inno Setup, por usuário, sem admin,
  programa em `%LOCALAPPDATA%\Programs\Zay Health`; dados NUNCA no pacote nem no desinstalar)
- `python servidor.py` — o receptor avulso, sem janela (porta **8810**; o app em `/`)
- `python teste/servidor_sandbox.py` + `npx vite --mode sandbox` — o servidor de TESTE (8820, fechado
  para a rede) sobre uma CÓPIA descartável da base, e o Vite (5184) apontando para ele. É assim que se
  olha a interface pelo Claude (previews `zay-health-sandbox` e `zay-health-dev-sandbox`)
- **NUNCA subir o receptor/app com a base REAL pelo Claude** (preview, Start-Process, pythonw): o
  Claude desktop é pacote da Microsoft Store e o Windows DESVIA as gravações em `%LOCALAPPDATA%` dos
  processos que ele lança para `Packages\Claude_*\LocalCache\Local\` — de 14 a 15/11/2026 todos os
  envios foram parar lá e o app do dono viu a pasta vazia. O app tem `oferecer_resgate` para isso.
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
   **Segunda exceção (decisão do dono, 30/11/2026): o aviso de água do Zay Hub** (`api_externa.py`,
   1.4). Também nasce DESLIGADA (`"api_externa": true` no config, lida no início) e é estreita:
   o Hub, nesta mesma máquina, lê e anota a ÁGUA do diário e manda o aviso para o Discord. Por
   ali só saem números de água (bebido, meta, falta, hora e ml de cada copo). O peso e o treino
   ENTRAM na conta da meta e NÃO saem na resposta — `test_so_agua_sai` trava a lista de chaves.
   Rota que devolva outra coisa não cabe naquele arquivo sem o dono decidir de novo.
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
8. **O receptor é só biblioteca padrão do Python**, compatível com 3.8+ — `python servidor.py`
   sobe sem instalar nada. A CASCA do app (`launcher.py`: janela, bandeja) usa pywebview, pystray
   e Pillow, como os irmãos, e sem elas cai para o navegador sem parar de receber. A interface é
   JS/React; `node_modules/`, `dist/` e `empacotamento/dist/` ficam fora do git.
   **Versão em quatro lugares:** `VERSAO_APP` (servidor.py), `ZAY_HEALTH_VERSAO` (versao.js),
   `AppVersao` (empacotamento/instalador.iss) e `versao-info.txt`.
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
- `treino_rico.py` — (1.5) o treino completo: séries de FC/passos/kcal, parciais de 1 km, recuperação,
  esforço, clima; lido do bruto guardado em `treinos` por `retrato.py`. Testes: `teste/test_treino_rico.py`.
  A conta da tela é do motor: `src/motor/treinos.js` (zonas, carga, evolução por treinos COMPARÁVEIS
  — tipo + dentro/fora —, fases separadas por pausa de 45 dias, mínimo de 6 sessões) e
  `src/motor/idade.js` (idade biológica: 9 fatores com teto, fontes no código; precisa do `perfil` do
  diário — nascimento, sexo, altura). Testes: `teste/treinos.test.js`.
- **Receptor por nome (1.5):** `nome_tailscale()` acha o nome MagicDNS deste PC pela consulta reversa do IP
  100.x; `/parear` aceita o nome completo e o curto além do IP. O nome vai nos links da automação. Não
  testado a partir do iPhone: o iOS pode barrar http para nome completo (ATS) — o curto e o IP são a saída.
- **Opções desligadas por padrão (1.5):** `"endereco_publico"` (há um porteiro HTTPS na frente) e
  `"servidor_remoto"` (`remoto.py`: o app vira a janela de um Zay Health em outra máquina, sem banco aqui).
  Testes: `teste/test_remoto.py`.
- `diario.py` — o DIÁRIO de alimentação e água (1.1), em `<casa>/dados/diario.db`, um banco
  PRÓPRIO: o saude.db é derivado e o `reprocessar` o refaz do zero; o diário é digitado pelo
  dono e não tem bruto de onde voltar — nunca pôr tabela do diário no saude.db. Tabelas
  refeicoes (itens detalhados em JSON), agua, alimentos (os do dono, por 100 g), ajustes (metas).
  `GET /api/diario` (tudo) e `POST /api/diario {acao, dados}` (refeicao, apagar-refeicao, agua,
  apagar-agua, alimento, apagar-alimento, metas), validado campo a campo. Testes: `teste/test_diario.py`.
- `api_externa.py` — **API externa OPCIONAL, nasce desligada** (1.4; padrão dos irmãos Finance e
  Timesheet): `GET /api/agua`, `POST /api/agua`, `POST /api/agua/remover`, para o `zay-hub` (o bot
  do Discord) avisar a hora da água e anotar o copo. O `servidor.py` só IMPORTA o módulo com
  `"api_externa": true` (`Contexto.api_externa`); sem a flag as rotas dão o 404 de sempre — **não
  torne obrigatório**. Só local com Host local (regra 6), e os POST exigem `X-Zay-Hub: 1` (o papel
  do `X-Zay-Painel`: site nenhum põe cabeçalho sem preflight). Grava pelo `diario.agir` (a mesma
  validação da tela); remover é só por `id`. `meta_agua`/`peso_ate` são **port fiel** de
  `metaAgua`/`pesoAte` de `src/motor/diario.js` — mudou um, atualize o outro (mesmos casos de
  `teste/diario.test.js`). O RITMO não é portado: depende das noites de sono, e quem decide a hora
  de avisar é o Hub. O peso e o treino vêm de `Contexto.dias_do_retrato()` (o cache do retrato).
  O módulo está nos `hiddenimports` do `.spec` (import condicional). Testes: `teste/test_api_externa.py`.
  **A tela tem que ficar sabendo do que entra por fora (1.4.1):** a interface lia o diário UMA vez, ao
  abrir, e só o atualizava quando ela mesma gravava — o dono anotou 750 ml pelo Discord e o cartão de
  Água ficou em 0 ml (01/12/2026). `diario.marca()` (contador em memória, sobe a cada `agir` com commit)
  sai no `GET /api/marca` como `diario`, À PARTE de `marca` (essa é a chave do cache do retrato); a
  ponte (`conferirDiario`) relê o diário quando ela muda. Toda gravação nova no diário passa por
  `agir` — gravar por outro caminho deixaria a tela cega de novo. Teste da ponte: `teste/ponte.test.js`.
- `launcher.py` — o APLICATIVO (1.2/1.3): `JanelaApp` (pywebview; fechar = esconder, o app segue na
  bandeja recebendo) com a MOLDURA da família (`_Moldura`/`_ApiJanela`, porte do Track; a borda acende
  na luz do tema — `pintarBorda` em `src/interface/moldura/`, como o Finance), bandeja IGUAL à dos
  irmãos + "Receptor do iPhone" (abre `#/receptor` na janela; `teste/test_launcher.py` confere a
  ordem e o que cada item faz), Status/diagnóstico/Reiniciar, `oferecer_resgate` (cópia presa no
  cache do Claude → pergunta, backup da casa, traz), mutex, logs em `<casa>\logs\` (`launcher.log` e
  `receptor.log` — sem console, o print do receptor vai para lá), `desenhar_marca` (bandeja e .ico).
  Encerrar: `/api/encerrar` com o token derruba o serve_forever e o vigia fecha o app inteiro.
- `firewall.py` — (1.3.2) o Firewall do Windows deixa o iPhone chegar até ESTE programa? Só LÊ, pela
  interface COM `HNetCfg.FwPolicy2` (rápida e sem administrador; `Get-NetFirewallPortFilter` leva ~20 s
  e nega parte das regras). Regras de app da Store/serviço (com `LocalUserOwner`/`LocalAppPackageId`)
  não valem para um .exe comum. `avaliar` é puro (`teste/test_firewall.py`); `Conferidor` guarda 60 s.
  `GET /api/firewall[?novo=1]`, linha no Status, aviso na bandeja ao abrir e na tela Receptor. Nunca
  mexe no Firewall — devolve o comando (`Set-NetFirewallRule ... -Program Any` para a regra presa a
  outro programa; `New-NetFirewallRule` sem regra). 15/11/2026: a regra estava presa ao python.exe e o
  `Zay Health.exe` ficou barrado por horas, em silêncio.
- `inicio.py` — "Iniciar com o Windows": `Zay Health.vbs` na pasta Inicializar que abre o APP
  na bandeja (`Zay Health.exe --bandeja`; do código-fonte, `pythonw launcher.py --bandeja`),
  desligado por padrão; `GET/POST /api/inicio` e o item da bandeja.
  `ZAY_HEALTH_INICIO_DIR` desvia a pasta (os testes usam).
- **Padrão da família (1.3):** config em `<casa>\config\health-config.json` (`arquivo_config`,
  `realocar_config` — o launcher move o da raiz uma vez); a chave `"sqlite"` (null = `dados\saude.db`;
  um caminho = lá, com o `diario.db` ao lado; caminho novo vazio recebe uma CÓPIA do banco atual no
  início; OneDrive é recusado) em `banco_da_casa`; `backups.py` (um zip por dia em `<casa>ackups\`:
  diario.db, marcas, tema, IA, config — o saude.db não, ele se refaz dos brutos; poda: 30 + o último de
  cada mês); `GET /api/vivo` (+ `marcar_encerrando`), `/api/saude` (Status, Dados e backups — sem
  pasta da máquina), `/api/receptor` (a tela Receptor) e `POST /api/sistema/abrir` (só no app).
  O `/painel` HTML ficou só para o `python servidor.py` sem build — a interface usa a tela Receptor.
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
- **Janela larga (1.2):** o miolo NÃO tem teto de largura (tinha 1480 px e o app maximizado
  deixava uma faixa morta à direita — print do dono, 15/11/2026). `teste/layout.test.js` (Vitest)
  reprova se um max-width voltar; `teste/layout-janela.js` mede de verdade na página (com o
  `npm run dev`: `fetch('/teste/layout-janela.js')` + eval + `__medirJanela([...telas])`) — rodar em
  1280, 1600, 1920, 2000, 2560 e 3440 px ao mexer em casca/grade.
- **Cache por base de dados na interface:** as memorizações por dia (`prontidao`,
  `primeiroDia`...) são `WeakMap` pelo objeto `dados` — envio novo = objeto novo = conta
  refeita. Cache só por dia (como no lab, onde o retrato era imutável) mostraria número velho.
- A rede do PC está como **Pública** no Windows: o Firewall barra a entrada até o
  dono liberar a porta 8810 para `LocalSubnet` (comando no README e no painel).
- **Nesta casa o nome `meupc.local` NÃO chega ao iPhone** (provável VMware anunciando
  endereços das placas virtuais): o pareamento usa o IP (era 192.168.0.207; depois mudou), e o Health Auto Export
  (iOS 27.2) aceitou http para IP. O IP vem do DHCP — fixar no roteador (mudou e as automações velhas ficaram apontando para o IP antigo).
- **Safari e o `/parear` (1.3.3):** com `Referrer-Policy: no-referrer` o Safari manda `Origin: null` no POST do formulário e a trava de CSRF recusava até o código certo. As páginas do `/parear` saem com `same-origin` (`_html_parear`); `null` só passa com `Sec-Fetch-Site: same-origin`.
- Resumo: no agrupamento por hora/dia a fonte NÃO entra na chave (o app muda a lista de
  fontes do balde ao longo do dia); amostra crua (export, Default) mantém a fonte.
- Bug do Ultra 2: `heartRateData` com a série de recuperação no lugar — detectado em
  `ingestao._fc_trocada`, marcado `zay_fc_trocada` e nunca sobrescreve treino bom.
- **Metas dos anéis (1.3.4):** o Health Auto Export NÃO manda as metas (só mover/exercício/em pé); elas vêm
  do `activitySummary` do export do app Saúde. Dia sem meta usa a última conhecida (`metasVigentes`/`aneisDe` em
  `src/motor/atividade.js`; a tela diz de que dia é). Use sempre `aneisDe(dados, dia, diario.metasAneis)`, não
  `aneisDoDia(d)` sozinho. (1.3.5) O dono também DIGITA metas (Hábitos · Anéis · ajustar metas): `metasAneis` no
  `diario.db` (ajustes, uma por data, `metas-aneis`/`apagar-metas-aneis`); entre a dele e a do relógio vale a mais recente.
- Totais diários e baldes por hora da mesma métrica são granularidades
  diferentes: `agrupamento` (cabeçalho `automation-aggregation`) entra na chave.
