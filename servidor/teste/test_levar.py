"""O levar.py e o diário: a água digitada à mão não tem de onde voltar, então não pode ficar para trás calada."""
import importlib.util
import json
import sqlite3
import sys
from pathlib import Path

import pytest
from conftest import CAB, Mundo

ARQ = Path(__file__).resolve().parents[2] / "ferramentas" / "levar.py"


@pytest.fixture
def levar():
    spec = importlib.util.spec_from_file_location("levar", ARQ)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class Servidor:
    """O `Servidor` do levar.py, falando com o servidor de teste em vez da rede."""

    def __init__(self, navegador):
        self.n = navegador

    def pedir(self, rota, corpo=None, cabecalhos=None, tamanho=None):
        r = self.n.get(rota) if corpo is None else self.n.post(rota, json=corpo, headers=CAB)
        if r.status_code >= 400:
            raise RuntimeError(r.json().get("erro"))
        return r.json()


def diario(arq, aguas, refeicoes=()):
    """Um diario.db como o do app local."""
    arq.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(arq)
    con.executescript("""
        CREATE TABLE refeicoes (id TEXT PRIMARY KEY, dia TEXT, hora TEXT, tipo TEXT, descricao TEXT, porcao TEXT,
                                qualidade INTEGER, itens TEXT, criado_em TEXT, atualizado_em TEXT);
        CREATE TABLE agua (id TEXT PRIMARY KEY, dia TEXT, hora TEXT, ml INTEGER, criado_em TEXT);
        CREATE TABLE alimentos (id TEXT PRIMARY KEY, nome TEXT, kcal REAL, prot REAL, carb REAL, gord REAL,
                                porcoes TEXT, criado_em TEXT);
        CREATE TABLE ajustes (chave TEXT PRIMARY KEY, valor TEXT);""")
    con.executemany("INSERT INTO agua VALUES (?,?,?,?,'x')", aguas)
    con.executemany("INSERT INTO refeicoes VALUES (?,?,?,'almoco',?,'normal',4,'[]','x','x')", refeicoes)
    con.execute("INSERT INTO ajustes VALUES ('metas', ?)", (json.dumps({"aguaModo": "fixa", "aguaFixaMl": 2500}),))
    con.commit()
    con.close()


def config(casa, sqlite, codificacao="utf-8"):
    (casa / "config").mkdir(parents=True)
    (casa / "config" / "health-config.json").write_text(json.dumps({"sqlite": sqlite}), encoding=codificacao)


@pytest.fixture
def s(tmp_path):
    (tmp_path / "m").mkdir()
    return Servidor(Mundo(tmp_path / "m").por_email("ana@exemplo.com"))


def test_leva_agua_refeicao_e_metas_uma_vez_so(levar, s, tmp_path, capsys):
    casa = tmp_path / "ZayHealth"
    diario(casa / "dados" / "diario.db", [("a1", "2026-12-01", "08:00", 300), ("a2", "2026-12-02", "09:30", 750)],
           [("r1", "2026-12-01", "12:30", "arroz e feijão")])
    levar.levar_diario(s, casa)
    la = s.pedir("/api/diario")
    assert [(a["dia"], a["hora"], a["ml"]) for a in la["agua"]] == [("2026-12-01", "08:00", 300), ("2026-12-02", "09:30", 750)]
    assert la["refeicoes"][0]["descricao"] == "arroz e feijão" and la["metas"]["aguaFixaMl"] == 2500
    assert "água 2 de 2" in capsys.readouterr().out
    levar.levar_diario(s, casa)
    assert "água 0 de 2" in capsys.readouterr().out and len(s.pedir("/api/diario")["agua"]) == 2


@pytest.mark.parametrize("codificacao", ["utf-8", "utf-8-sig", "utf-16"])
def test_vai_o_diario_que_o_app_usa_e_nao_a_copia_parada(levar, s, tmp_path, capsys, codificacao):
    casa, outra = tmp_path / "ZayHealth", tmp_path / "Databases"
    diario(casa / "dados" / "diario.db", [("velha", "2026-11-16", "08:00", 200)])
    diario(outra / "diario.db", [("velha", "2026-11-16", "08:00", 200), ("nova", "2026-12-14", "10:00", 500)])
    config(casa, str(outra / "saude.db"), codificacao)
    levar.levar_diario(s, casa)
    assert {a["id"] for a in s.pedir("/api/diario")["agua"]} == {"velha", "nova"}
    assert "há outro diário" in capsys.readouterr().out


def test_sem_diario_avisa_e_mostra_onde_ha_outro(levar, s, tmp_path, capsys):
    casa = tmp_path / "ZayHealth"
    (casa / "dados").mkdir(parents=True)
    desviado = tmp_path / "Packages" / "Claude_x" / "LocalCache" / "Local" / "ZayHealth" / "dados" / "diario.db"
    diario(desviado, [("a1", "2026-12-01", "08:00", 300)])
    levar.levar_diario(s, casa)
    saida = capsys.readouterr().out
    assert "ATENÇÃO" in saida and str(desviado) in saida and s.pedir("/api/diario")["agua"] == []
    levar.levar_diario(s, casa, str(desviado))
    assert len(s.pedir("/api/diario")["agua"]) == 1


def test_lancamento_recusado_nao_segura_os_outros(levar, s, tmp_path, capsys):
    casa = tmp_path / "ZayHealth"
    diario(casa / "dados" / "diario.db", [("a1", "2026-12-01", "08:00", 300), ("a2", "2026-12-01", "09:00", 99999),
                                          ("a3", "2026-12-01", "10:00", 400)])
    levar.levar_diario(s, casa)
    assert {a["id"] for a in s.pedir("/api/diario")["agua"]} == {"a1", "a3"}
    assert "água 2 de 3; 1 com problema" in capsys.readouterr().out


def test_o_diario_vai_antes_de_um_erro_nos_envios(levar, s, tmp_path, monkeypatch):
    casa = tmp_path / "ZayHealth"
    diario(casa / "dados" / "diario.db", [("a1", "2026-12-01", "08:00", 300)])

    def cai(*_):
        raise RuntimeError("a conexão caiu")
    monkeypatch.setattr(levar, "Servidor", lambda _: s)
    monkeypatch.setattr(levar, "entrar", lambda *_: None)
    monkeypatch.setattr(levar, "levar_envios", cai)
    monkeypatch.setattr(sys, "argv", ["levar.py", "https://x.ts.net", "--casa", str(casa)])
    agua = []
    sair = s.pedir
    monkeypatch.setattr(s, "pedir", lambda rota, *a: (agua.extend(sair("/api/diario")["agua"]) if rota == "/api/sair" else None) or sair(rota, *a))
    with pytest.raises(RuntimeError):
        levar.main()
    assert [a["id"] for a in agua] == ["a1"]


def test_chaves_de_ia_vao_sem_aparecer_na_tela(levar, s, tmp_path, capsys):
    """Saem do cofre do Windows direto para a conta; a que já está lá fica; e nada liga sozinho."""
    nova, outra = "sk-ant-nova-1234567890-AAAA", "sk-openai-1234567890-BBBB"
    s.pedir("/api/ia/chave", {"provedor": "openai", "chave": "sk-openai-a-de-la-00-CCCC"})
    (tmp_path / "ia.json").write_text(json.dumps({"ligada": True, "provedor": "anthropic", "modelo": "claude-opus-5-5"}), encoding="utf-8")
    levar.levar_chaves(s, tmp_path, {"Zay Health/ANTHROPIC_API_KEY": nova, "Zay Health/OPENAI_API_KEY": outra}.get)
    e = s.pedir("/api/ia")
    final = {p["id"]: p["final"] for p in e["perfis"]}
    assert (final["anthropic"], final["openai"], final["gemini"]) == ("AAAA", "CCCC", None)
    assert (e["ativo"], e["modelo"], e["ligada"]) == ("anthropic", "claude-opus-5-5", False)
    tela = capsys.readouterr().out
    assert "Anthropic" in tela and nova not in tela and outra not in tela and "AAAA" not in tela
