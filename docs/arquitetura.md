# Arquitetura

```
iPhone (Health Auto Export) ──┐
navegador ────────────────────┼─ Tailscale ─ HTTPS ─ tailscale serve ─ 127.0.0.1:8000 ─ python -m zay servir
aplicativo do PC (janela) ────┘                                                          ├ contas.db
                                                                                         └ pessoas/<id>/saude.db, diario.db, brutos/
```

Tudo mora no servidor. O site e o aplicativo são a mesma tela: o aplicativo é uma janela própria que guarda só o
endereço e a sessão.

| Pasta | O que é |
|---|---|
| `servidor/zay/cofre.py` | Toda cifra e toda chave passam por aqui, e só por aqui |
| `servidor/zay/contas.py` | Pessoas, convites, quem administra, logins, sessões, aparelhos, histórico de acesso |
| `servidor/zay/pessoa.py` | Os dados de uma pessoa e a fila que traduz os envios |
| `servidor/zay/motor/` | As contas de saúde, trazidas do `zay-health-app` |
| `servidor/zay/web.py` | As rotas e as regras de quem pode o quê |
| `servidor/zay/identidades.py` | Google e Apple |
| `web/` | A tela (React + Vite). Como ela se organiza: `docs/interface.md` |
| `app/` | A janela do PC e o instalador |
| `implantar/` | Container, systemd, instalação, atualização, backup |
| `ferramentas/` | `dev.py` (servidor de desenvolvimento), `levar.py` (traz os dados do app local) |

## Decisões

**Um banco SQLCipher por pessoa, não um Postgres com todos juntos.** Cada pessoa tem a própria chave, então um erro de
consulta não mistura contas, apagar uma conta é apagar uma pasta, e o motor do app local, que já era SQLite, veio quase
sem mudança. O preço: um servidor só, sem réplica. Para dezenas de pessoas num mini PC, é o tamanho certo. Com milhares,
ou com mais de um servidor, isto precisaria mudar.

**Um processo só.** A fila e o limite de tentativas ficam na memória. Subir um segundo processo quebraria os dois.

**Avisos no aparelho, no mesmo processo.** O motor (`servidor/zay/avisos.py`) também é o mesmo arquivo nos apps Zay; o que é do
Health fica em `avisos_app.py`: um tipo só (resultado de agente), lido da lista de recados do motor de agentes a cada 5 minutos,
sempre com a frase fixa. Não há fila nem processo novo. Ver `docs/iphone.md` e `docs/seguranca.md`.

**Agentes dentro do mesmo processo.** O motor (`servidor/zay/agentes.py`) é o mesmo arquivo nos apps Zay, copiado sem mudança junto com o
teste dele; o que é do Health fica em `agentes_app.py` (consultas em números, condições, modelos prontos) e nas ligações em
`web.py`. A agenda é uma thread ligada só em `servir` (nunca nos testes), e os agentes de cada pessoa moram no `diario.db`
dela. Na tela, a conversa mora em `web/src/interface/areas/conversa/`, e as regras em `web/src/nucleo/agentes.js`.

**Um container e um nome por app.** Cookie não se separa por porta: dois apps no mesmo nome enxergariam a sessão um do
outro. Por isso `zay-health`, e não `zay:8810`.

**A chave-mestra fora do container.** Assim o backup do Proxmox leva os dados e não leva a chave.

**Só pela Tailscale.** Nenhuma porta aberta. O login continua existindo porque estar na rede diz qual aparelho é, não
quem é a pessoa.

**O bruto é a verdade.** Cada envio do iPhone fica guardado como chegou (cifrado). O banco pode ser refeito a partir dele.

**Dois repositórios.** O `zay-health-app` segue local, sem login e sem servidor. Os dois não dividem código em tempo de
execução: melhoria no motor se leva de um para o outro de propósito, rodando os testes dos dois.
