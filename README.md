# Zay Health Cloud

A versão com contas do Zay Health: cada pessoa entra com Google ou código por e-mail, e vê os próprios dados no site e no
aplicativo do PC. Roda num servidor próprio, alcançado só pela Tailscale, com os dados cifrados por pessoa.

Começou como um aplicativo para um computador só, sem login. O histórico daquela fase está neste repositório, até a etiqueta
`local-v1.5.0`. Veja [docs/historico.md](docs/historico.md).

É um projeto pessoal, sem garantia. Não é um produto médico e não faz diagnóstico.

**Baixar o aplicativo do Windows:** em [Releases](https://github.com/theazay/zay-health-app-oficial/releases). Na primeira vez
ele pergunta o endereço do seu servidor; sem um servidor montado, ele não tem o que mostrar.

| Quero | Leia |
|---|---|
| Montar o servidor, atualizar, fazer backup | [docs/servidor.md](docs/servidor.md) |
| Saber o que está protegido e o que não está | [docs/seguranca.md](docs/seguranca.md) |
| Entender ou mudar o código | [docs/arquitetura.md](docs/arquitetura.md) e [CLAUDE.md](CLAUDE.md) |

**Estado:** 0.9.2, feito para rodar num container do Proxmox.

## Desenvolver

```powershell
python -m venv .venv
.\.venv\Scripts\pip install --require-hashes -r servidor\requirements.txt
.\.venv\Scripts\pip install pytest httpx
cd web; npm ci; npm run build; cd ..
.\.venv\Scripts\python ferramentas\dev.py
```

Abra http://localhost:8850. O código de entrada aparece no terminal; nenhum e-mail sai. Os dados ficam numa pasta
temporária, e `--limpar` recomeça do zero.

## Gerar o instalador do aplicativo

Ponha o endereço do servidor em `app\servidor.json` (`{"endereco": "https://zay-health.suarede.ts.net"}`), para o app já
abrir nele, e rode:

```powershell
.\app\build.ps1
```

Precisa do PyInstaller (`app\requirements.txt`) e do Inno Setup 6. Sai em `app\dist\`, com o `.sha256` ao lado.
