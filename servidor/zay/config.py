"""Configuração em três arquivos, separados de propósito:

  config.json              o que não é segredo (endereço, ids públicos dos logins)
  segredos/segredos.json   segredo do Google, chave da Apple, senha do e-mail
  segredos/chaves.json     as chaves-mestras (só zay/cofre.py lê)

No servidor os dois últimos são do root (0600) e chegam ao serviço pelo LoadCredential do systemd: o
usuário que roda o programa nem tem permissão de ler os originais.
"""
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path

_RE_ENDERECO = re.compile(r"^(https://[a-z0-9.-]+(?::\d{1,5})?|http://localhost:\d{1,5})$")


class ErroConfig(Exception):
    pass


@dataclass
class Config:
    endereco: str                                   # https://nome.tailnet.ts.net, sem barra no fim
    dados: Path
    chaves: Path
    site: Path
    porta: int = 8000
    cadastro: str = "aberto"                        # "aberto" | "convidados" (só os e-mails da lista)
    convidados: frozenset = frozenset()             # os da instalação; os outros se convidam pela tela
    dono: str = ""                                  # o e-mail de quem administra
    limite_gb: float = 5
    google_id: str = ""
    apple_id: str = ""                              # Services ID (ex.: br.com.voce.zayhealth)
    apple_time: str = ""
    apple_chave_id: str = ""
    smtp_host: str = ""
    smtp_porta: int = 465
    smtp_usuario: str = ""
    smtp_de: str = ""
    segredos: dict = field(default_factory=dict, repr=False)

    @property
    def local(self):
        """Rodando no computador de quem desenvolve: o código do e-mail sai no terminal."""
        return self.endereco.startswith("http://localhost:")

    def google(self):
        return bool(self.google_id and self.segredos.get("google"))

    def apple(self):
        return bool(self.apple_id and self.apple_time and self.apple_chave_id and self.segredos.get("apple"))

    def email(self):
        return self.local or bool(self.smtp_host and self.smtp_de)


def _json(arq, padrao=None):
    try:
        d = json.loads(Path(arq).read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        if padrao is not None:
            return padrao
        raise ErroConfig(f"falta o {Path(arq).name}") from None
    except ValueError as e:
        raise ErroConfig(f"{Path(arq).name} não é JSON válido ({e})") from None
    if not isinstance(d, dict):
        raise ErroConfig(f"{Path(arq).name} deve ser um objeto JSON")
    return d


def carregar(pasta=None):
    pasta = Path(pasta or os.environ.get("ZAY_CONFIG") or "/etc/zay-health")
    cofre = Path(os.environ.get("CREDENTIALS_DIRECTORY") or pasta / "segredos")     # posto pelo systemd
    c = _json(pasta / "config.json")
    conhecidas = {k for k in Config.__dataclass_fields__ if k not in ("segredos", "chaves")}
    estranhas = set(c) - conhecidas
    if estranhas:                                   # "cadastros": "convidados" calado deixaria aberto
        raise ErroConfig(f"config.json tem chave que não conheço: {', '.join(sorted(estranhas))}")
    if not _RE_ENDERECO.match(str(c.get("endereco"))):
        raise ErroConfig('"endereco" deve ser como https://zay-health.suarede.ts.net')
    if c.get("cadastro", "aberto") not in ("aberto", "convidados"):
        raise ErroConfig('"cadastro" deve ser "aberto" ou "convidados"')
    c["dados"] = Path(c.get("dados") or "/var/lib/zay-health")
    c["site"] = Path(c.get("site") or "/opt/zay-health/atual/site")
    c["dono"] = str(c.get("dono") or "").strip().lower()
    c["convidados"] = frozenset(str(e).strip().lower() for e in c.get("convidados") or [])
    return Config(**c, chaves=cofre / "chaves.json", segredos=_json(cofre / "segredos.json", {}))
