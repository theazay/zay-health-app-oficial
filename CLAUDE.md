# Zay Health Cloud: regras da casa

Leia `docs/arquitetura.md` e `docs/seguranca.md` antes de mudar o servidor. `docs/molde.md` diz o que os outros apps copiam daqui.

## Não negociável

- Cifra e chave só em `servidor/zay/cofre.py`. Nada de saúde vai para o disco em claro, nem em arquivo temporário.
- Toda rota de dados parte de `_sessao`/`_dona`: o id da pessoa vem da sessão, nunca do pedido.
- Nada pessoal em registro: nem e-mail, nem valor, nem token. Erro é anotado só pelo tipo.
- Segredo, chave, `config.json`, banco e `app/servidor.json` ficam fora do git. Nenhum endereço real nos arquivos.
- Um processo só (fila e limite de tentativas moram na memória).
- Dado de saúde só sai do servidor por dois caminhos, os dois desligados até a pessoa ligar: `servidor/zay/ia.py`, como resumo validado
  campo a campo, e `servidor/zay/hub.py`, só a água e só em números.
- O bruto nunca é apagado, a não ser com a conta.
- Mudou o que o termo do cadastro diz? Mude a data em `TERMO` (`web.py`).
- No PC é aplicativo com janela própria, não atalho de navegador. A marca na tela é "ZAY status window".

## Antes de dizer que está pronto

```powershell
cd servidor; ..\.venv\Scripts\python -m pytest -q teste; cd ..
cd web; npx vitest run; npm run build; cd ..
```

Regra de segurança nova precisa de um teste que falhe sem ela: desfaça a regra, veja o teste cair, refaça.
Mudança de tela se confere com imagem em 390 px e 1440 px.

A versão mora em `servidor/zay/__init__.py`, `app/launcher.py`, `app/instalador.iss`, `app/versao-info.txt`,
`web/package.json` e `web/src/nucleo/versao.js`; um teste cobra que sejam iguais.

O servidor roda Python 3.11 ou 3.13 (Debian 12 ou 13): confira com `ruff check --target-version py311`.
