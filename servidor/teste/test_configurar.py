"""As perguntas da instalação e o que elas deixam no disco."""
import json

import pytest

from zay import configurar as mod
from zay.__main__ import main
from zay.cofre import Chaveiro
from zay.config import ErroConfig, carregar

BASE = "https://zay-health.teste.ts.net"


def responder(monkeypatch, *textos, segredos=()):
    t, s = iter(textos), iter(segredos)
    monkeypatch.setattr("builtins.input", lambda _: next(t))
    monkeypatch.setattr(mod.getpass, "getpass", lambda _: next(s))


def test_primeira_vez_e_repetir(tmp_path, monkeypatch, capsys):
    responder(monkeypatch, "", "Ana@Exemplo.com; bia@exemplo.com", "errado", "x.apps.googleusercontent.com",
              "smtp.exemplo.com", "25", "465", "ana@exemplo.com", "", segredos=["g-segredo", "abcd efgh"])
    mod.configurar(tmp_path, BASE)
    c = carregar(tmp_path)
    assert c.google() and c.email() and not c.apple() and not c.local
    assert c.cadastro == "convidados" and c.convidados == {"ana@exemplo.com", "bia@exemplo.com"} and c.dono == "ana@exemplo.com"
    assert c.segredos == {"google": "g-segredo", "smtp": "abcdefgh"}
    saida = capsys.readouterr().out
    assert "g-segredo" not in saida and "abcdefgh" not in saida and BASE + "/entrar/google/volta" in saida
    assert "segredo" not in (tmp_path / "config.json").read_text()
    # de novo, só com Enter: nada muda, e a chave-mestra é a mesma
    chaves = (tmp_path / "segredos" / "chaves.json").read_text()
    responder(monkeypatch, *[""] * 6, segredos=["", ""])
    mod.configurar(tmp_path, BASE)
    assert carregar(tmp_path) == c and (tmp_path / "segredos" / "chaves.json").read_text() == chaves
    Chaveiro.ler(tmp_path / "segredos" / "chaves.json")


@pytest.mark.parametrize("muda", [{"endereco": "http://zay.rede.ts.net"}, {"endereco": BASE + "/"}, {"cadastros": "convidados"}, {"cadastro": "fechado"}])
def test_config_errada_nao_sobe(tmp_path, muda):
    """Um erro de digitação no config.json não pode virar, calado, um servidor aberto."""
    (tmp_path / "config.json").write_text(json.dumps({"endereco": BASE, **muda}))
    with pytest.raises(ErroConfig):
        carregar(tmp_path)


def test_mudar_so_o_endereco(tmp_path, monkeypatch):
    antes = {"endereco": BASE, "cadastro": "convidados", "convidados": ["ana@exemplo.com"], "dono": "ana@exemplo.com"}
    (tmp_path / "config.json").write_text(json.dumps(antes))
    mod.mudar_endereco(tmp_path, "https://health.panda-azul.ts.net")
    assert json.loads((tmp_path / "config.json").read_text()) == {**antes, "endereco": "https://health.panda-azul.ts.net"}
    for ruim in ("https://", "http://health.panda-azul.ts.net", "https://health.panda-azul.ts.net/x"):
        with pytest.raises(ValueError):
            mod.mudar_endereco(tmp_path, ruim)
    monkeypatch.setenv("ZAY_CONFIG", str(tmp_path))
    assert main(["endereco", "https://outro.panda-azul.ts.net"]) == 0
    assert carregar(tmp_path).endereco == "https://outro.panda-azul.ts.net"
