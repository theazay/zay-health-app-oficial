# Zay Health Cloud: regras da casa

Leia `docs/arquitetura.md` e `docs/seguranca.md` antes de mudar o servidor, e `docs/interface.md` antes de mudar a tela. `docs/molde.md` diz o que os outros apps copiam daqui.

## Não negociável

- Cifra e chave só em `servidor/zay/cofre.py`. Nada de saúde vai para o disco em claro, nem em arquivo temporário.
  A única exceção é a cifra de transporte do aviso no aparelho (Web Push), que mora em `servidor/zay/avisos.py`: é o motor
  comum dos apps Zay, copiado sem mudança junto com o teste dele. O que é do Health fica em `avisos_app.py`.
- Toda rota de dados parte de `_sessao`/`_dona`: o id da pessoa vem da sessão, nunca do pedido.
- Nada pessoal em registro: nem e-mail, nem valor, nem token. Erro é anotado só pelo tipo.
- Segredo, chave, `config.json`, banco e `app/servidor.json` ficam fora do git. Nenhum endereço real nos arquivos.
- Um processo só (fila e limite de tentativas moram na memória).
- Dado de saúde só sai do servidor por dois caminhos, os dois desligados até a pessoa ligar: `servidor/zay/ia.py`, só números validados
  campo a campo, e `servidor/zay/hub.py`, só a água e só em números. Uma linha por treino, noite, dia ou pesagem (`"detalhe": True` em
  `agentes_app.py`) só sai para quem aceitou `TERMO_DO_DETALHE`; campo novo numa linha dessas pede termo novo.
- O aviso no aparelho não é um terceiro caminho: leva só a frase fixa de `avisos_app.py` ("Um agente terminou."), sem número,
  medida, nome de agente nem título de recado, e sem a opção "Mostrar detalhes". Nasce desligado.
- O bruto nunca é apagado, a não ser com a conta.
- Mudou o que o termo do cadastro diz (`web/src/interface/termo.jsx`)? Mude a data em `VERSAO_DO_TERMO`, ali, e em `TERMO` (`web.py`), e
  diga em `NOVIDADES` o que entrou: quem já tem conta é perguntado de novo. A página manda a versão do texto que mostrou.
- No PC é aplicativo com janela própria, não atalho de navegador. A marca na tela é "ZAY HEALTH", com "status window" embaixo.

## Antes de dizer que está pronto

```powershell
cd servidor; ..\.venv\Scripts\python -m pytest -q teste; cd ..
cd web; npx vitest run; npm run build; cd ..
```

Regra de segurança nova precisa de um teste que falhe sem ela: desfaça a regra, veja o teste cair, refaça.
Mudança de tela se confere com imagem em 390, 440, 1440 e 3840 px. No celular vale `docs/iphone.md`: o roteiro de `ferramentas/iphone/`
abre todas as telas nos tamanhos de iPhone e o estilo do celular mora em `web/src/interface/iphone.css`.

A versão mora em `servidor/zay/__init__.py`, `app/launcher.py`, `app/instalador.iss`, `app/versao-info.txt`,
`web/package.json` e `web/src/nucleo/versao.js`; um teste cobra que sejam iguais.

O servidor roda Python 3.11 ou 3.13 (Debian 12 ou 13): confira com `ruff check --target-version py311`.
