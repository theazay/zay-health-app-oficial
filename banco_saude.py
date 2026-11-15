# -*- coding: utf-8 -*-
"""
Zay Health — banco SQLite (<casa>/dados/saude.db)

O banco é DERIVADO: a verdade são os envios brutos em dados/recebidos/. Se o
parser mudar, `python servidor.py reprocessar` reconstrói tudo a partir deles.

Deduplicação: o Health Auto Export reenvia períodos que se sobrepõem (o
intervalo padrão é "ontem + hoje até agora"), o JSON não é byte a byte igual
entre envios, e o valor de hoje muda ao longo do dia. Por isso toda tabela tem
chave natural e o upsert é "o mais recente vence" — com uma exceção: noite de
sono menor nunca substitui uma maior (o app reenvia a noite cortada).
"""
import json
import sqlite3
from pathlib import Path

import ingestao

VERSAO_SCHEMA = 3

SCHEMA = """
CREATE TABLE IF NOT EXISTS recebimentos (
    id            INTEGER PRIMARY KEY,
    recebido_em   TEXT NOT NULL,
    arquivo       TEXT NOT NULL,
    bytes         INTEGER NOT NULL,
    sha256        TEXT NOT NULL,
    origem        TEXT,
    cabecalhos    TEXT,
    status        TEXT NOT NULL,
    erro          TEXT,
    contagens     TEXT
);
CREATE INDEX IF NOT EXISTS idx_receb_sha ON recebimentos (sha256);
CREATE INDEX IF NOT EXISTS idx_receb_status ON recebimentos (status);

CREATE TABLE IF NOT EXISTS amostras (
    metrica        TEXT NOT NULL,
    agrupamento    TEXT NOT NULL DEFAULT '',
    chave_tempo    TEXT NOT NULL,   -- instante UTC; relógio local p/ dia/semana/mês
    fim_utc        TEXT NOT NULL DEFAULT '',
    fonte          TEXT NOT NULL DEFAULT '',   -- normalizada (ver ingestao.normalizar_fonte)
    inicio_utc     TEXT,
    inicio_local   TEXT,
    fim_local      TEXT,
    fonte_original TEXT,
    unidade        TEXT,
    valor          REAL,
    minimo         REAL,
    media          REAL,
    maximo         REAL,
    extra          TEXT,
    recebimento_id INTEGER,
    PRIMARY KEY (metrica, agrupamento, chave_tempo, fim_utc, fonte)
);
CREATE INDEX IF NOT EXISTS idx_amostras_tempo ON amostras (metrica, inicio_utc);

CREATE TABLE IF NOT EXISTS sono_noites (
    noite          TEXT NOT NULL,   -- dia local (AAAA-MM-DD) em que a noite termina
    fonte          TEXT NOT NULL DEFAULT '',
    data_original  TEXT,
    unidade        TEXT,
    total          REAL,
    dormindo       REAL,
    core           REAL,
    profundo       REAL,
    rem            REAL,
    acordado       REAL,
    na_cama        REAL,
    inicio_sono    TEXT,
    fim_sono       TEXT,
    inicio_cama    TEXT,
    fim_cama       TEXT,
    tamanho        REAL,            -- ingestao.tamanho_noite: a menor nunca substitui a maior
    extra          TEXT,
    recebimento_id INTEGER,
    PRIMARY KEY (noite, fonte)
);

CREATE TABLE IF NOT EXISTS sono_segmentos (
    inicio_utc     TEXT NOT NULL,
    fim_utc        TEXT NOT NULL,
    estagio        TEXT NOT NULL,
    fonte          TEXT NOT NULL DEFAULT '',
    inicio_local   TEXT,
    fim_local      TEXT,
    horas          REAL,
    extra          TEXT,
    recebimento_id INTEGER,
    PRIMARY KEY (inicio_utc, fim_utc, estagio, fonte)
);

CREATE TABLE IF NOT EXISTS treinos (
    id             TEXT PRIMARY KEY,
    nome           TEXT,
    tipo_codigo    TEXT,
    inicio_utc     TEXT,
    fim_utc        TEXT,
    inicio_local   TEXT,
    duracao_s      REAL,
    local          TEXT,
    energia        REAL,
    energia_unid   TEXT,
    distancia      REAL,
    distancia_unid TEXT,
    fc_media       REAL,
    fc_maxima      REAL,
    pontos_rota    INTEGER,
    bruto          TEXT NOT NULL,
    recebimento_id INTEGER
);

CREATE TABLE IF NOT EXISTS eventos (
    secao          TEXT NOT NULL,
    chave          TEXT NOT NULL,
    inicio_utc     TEXT,
    inicio_local   TEXT,
    resumo         TEXT,
    bruto          TEXT NOT NULL,
    recebimento_id INTEGER,
    PRIMARY KEY (secao, chave)
);
"""

TABELAS = ("amostras", "sono_noites", "sono_segmentos", "treinos", "eventos",
           "recebimentos")


def conectar(arq):
    Path(arq).parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(arq), timeout=30)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    versao = con.execute("PRAGMA user_version").fetchone()[0]
    if versao > VERSAO_SCHEMA:
        con.close()
        raise RuntimeError(f"saude.db é de uma versão MAIS NOVA do app (schema v{versao}; "
                           f"este usa v{VERSAO_SCHEMA}). Atualize o app; não reprocesse.")
    if versao not in (0, VERSAO_SCHEMA):
        con.close()
        raise RuntimeError(f"saude.db tem schema v{versao}; este app usa v{VERSAO_SCHEMA}. "
                           "Rode 'python servidor.py reprocessar' para reconstruir.")
    if versao == 0:
        tem_tabelas = con.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='amostras'"
        ).fetchone()[0]
        if tem_tabelas:      # banco da fase 0.1 (sem user_version): reconstruir
            con.close()
            raise RuntimeError("saude.db é de uma versão anterior do receptor. Rode "
                               "'python servidor.py reprocessar' para reconstruir.")
        # tudo numa transação só: dois processos abrindo o banco novo ao mesmo
        # tempo não veem schema pela metade (executescript faz COMMIT antes)
        con.executescript("BEGIN IMMEDIATE;\n" + SCHEMA +
                          f"\nPRAGMA user_version = {VERSAO_SCHEMA};\nCOMMIT;")
    return con


def esvaziar(con):
    """Apaga todas as linhas. Os brutos não são tocados."""
    with con:
        for t in TABELAS:
            con.execute(f"DELETE FROM {t}")


# ------------------------------------------------------------ recebimentos ---

def recebimento_com_sha(con, sha256):
    """Id de um envio idêntico já processado ou na fila (ou None)."""
    linha = con.execute(
        "SELECT id FROM recebimentos WHERE sha256 = ? AND status IN ('ok', 'pendente')"
        " ORDER BY id LIMIT 1", (sha256,)).fetchone()
    return linha["id"] if linha else None


def abrir_recebimento(con, recebido_em, arquivo, tamanho, sha256, origem, cabecalhos):
    cur = con.execute(
        "INSERT INTO recebimentos (recebido_em, arquivo, bytes, sha256, origem,"
        " cabecalhos, status) VALUES (?, ?, ?, ?, ?, ?, 'pendente')",
        (recebido_em, arquivo, tamanho, sha256, origem,
         json.dumps(cabecalhos, ensure_ascii=False)))
    con.commit()
    return cur.lastrowid


def fechar_recebimento(con, rid, status, erro=None, contagens=None):
    con.execute(
        "UPDATE recebimentos SET status = ?, erro = ?, contagens = ? WHERE id = ?",
        (status, erro, json.dumps(contagens or {}, ensure_ascii=False), rid))
    con.commit()


def pendentes(con):
    """Envios aceitos que não chegaram a ser traduzidos (processo parou no meio)."""
    return [dict(r) for r in con.execute(
        "SELECT id, arquivo, cabecalhos FROM recebimentos WHERE status = 'pendente'"
        " ORDER BY id")]


# ----------------------------------------------------------------- gravação --

def _json_ou_none(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True) if obj else None


def gravar_lote(con, lote, rid):
    """Grava o resultado de ingestao.normalizar() numa transação só.
    Upsert: reenvio do mesmo período atualiza a linha (o mais recente vence)."""
    with con:
        con.executemany(
            "INSERT INTO amostras (metrica, agrupamento, chave_tempo, fim_utc, fonte,"
            " inicio_utc, inicio_local, fim_local, fonte_original, unidade, valor, minimo,"
            " media, maximo, extra, recebimento_id)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
            " ON CONFLICT (metrica, agrupamento, chave_tempo, fim_utc, fonte) DO UPDATE SET"
            " inicio_utc=excluded.inicio_utc, inicio_local=excluded.inicio_local,"
            " fim_local=excluded.fim_local, fonte_original=excluded.fonte_original,"
            " unidade=excluded.unidade, valor=excluded.valor, minimo=excluded.minimo,"
            " media=excluded.media, maximo=excluded.maximo, extra=excluded.extra,"
            " recebimento_id=excluded.recebimento_id",
            [(a["metrica"], a["agrupamento"], a["chave_tempo"], a["fim_utc"], a["fonte"],
              a["inicio_utc"], a["inicio_local"], a["fim_local"], a["fonte_original"],
              a["unidade"], a["valor"], a["minimo"], a["media"], a["maximo"],
              _json_ou_none(a["extra"]), rid)
             for a in lote["amostras"]])

        # noite: o app reenvia a noite CORTADA (7 h, depois 3,6 h...) — a menor não
        # substitui a maior (régua: ingestao.tamanho_noite); empate ou maior → a mais recente
        con.executemany(
            "INSERT INTO sono_noites (noite, fonte, data_original, unidade, total, dormindo,"
            " core, profundo, rem, acordado, na_cama, inicio_sono, fim_sono, inicio_cama,"
            " fim_cama, tamanho, extra, recebimento_id)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
            " ON CONFLICT (noite, fonte) DO UPDATE SET"
            " data_original=excluded.data_original, unidade=excluded.unidade,"
            " total=excluded.total, dormindo=excluded.dormindo, core=excluded.core,"
            " profundo=excluded.profundo, rem=excluded.rem, acordado=excluded.acordado,"
            " na_cama=excluded.na_cama, inicio_sono=excluded.inicio_sono,"
            " fim_sono=excluded.fim_sono, inicio_cama=excluded.inicio_cama,"
            " fim_cama=excluded.fim_cama, tamanho=excluded.tamanho, extra=excluded.extra,"
            " recebimento_id=excluded.recebimento_id"
            " WHERE COALESCE(excluded.tamanho, 0) >= COALESCE(sono_noites.tamanho, 0)",
            [(n["noite"], n["fonte"], n["data_original"], n["unidade"], n["total"],
              n["dormindo"], n["core"], n["profundo"], n["rem"], n["acordado"], n["na_cama"],
              n["inicio_sono"], n["fim_sono"], n["inicio_cama"], n["fim_cama"],
              n.get("tamanho"), _json_ou_none(n["extra"]), rid)
             for n in lote["sono_noites"]])

        con.executemany(
            "INSERT INTO sono_segmentos (inicio_utc, fim_utc, estagio, fonte,"
            " inicio_local, fim_local, horas, extra, recebimento_id)"
            " VALUES (?,?,?,?,?,?,?,?,?)"
            " ON CONFLICT (inicio_utc, fim_utc, estagio, fonte) DO UPDATE SET"
            " inicio_local=excluded.inicio_local, fim_local=excluded.fim_local,"
            " horas=excluded.horas, extra=excluded.extra,"
            " recebimento_id=excluded.recebimento_id",
            [(s["inicio_utc"], s["fim_utc"], s["estagio"], s["fonte"], s["inicio_local"],
              s["fim_local"], s["horas"], _json_ou_none(s["extra"]), rid)
             for s in lote["sono_segmentos"]])

        # o mesmo treino pode vir do export do app Saúde (id "x:…", sem UUID) e do
        # Health Auto Export (UUID do HealthKit). Fica o do app, que é mais rico.
        perto = ("abs(julianday(inicio_utc) - julianday(?)) * 86400 < 90")
        mantidos = []
        for t in lote["treinos"]:
            if not t["inicio_utc"]:
                mantidos.append(t)
                continue
            if t["id"].startswith("x:"):
                if con.execute(f"SELECT 1 FROM treinos WHERE id NOT LIKE 'x:%' AND {perto}",
                               (t["inicio_utc"],)).fetchone():
                    continue
            else:
                con.execute(f"DELETE FROM treinos WHERE id LIKE 'x:%' AND {perto}",
                            (t["inicio_utc"],))
            mantidos.append(t)
        lote = dict(lote, treinos=mantidos)

        # reenvio com menos campos não apaga o que já chegou (ingestao.mesclar_treino)
        for i, tr in enumerate(lote["treinos"]):
            antigo = con.execute("SELECT * FROM treinos WHERE id = ?", (tr["id"],)).fetchone()
            if not antigo:
                continue
            linha = dict(antigo)
            try:
                linha["bruto"] = json.loads(linha["bruto"])
            except (TypeError, ValueError):
                continue
            lote["treinos"][i] = ingestao.mesclar_treino(tr, linha)

        con.executemany(
            "INSERT INTO treinos (id, nome, tipo_codigo, inicio_utc, fim_utc, inicio_local,"
            " duracao_s, local, energia, energia_unid, distancia, distancia_unid, fc_media,"
            " fc_maxima, pontos_rota, bruto, recebimento_id)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
            " ON CONFLICT (id) DO UPDATE SET nome=excluded.nome,"
            " tipo_codigo=excluded.tipo_codigo, inicio_utc=excluded.inicio_utc,"
            " fim_utc=excluded.fim_utc, inicio_local=excluded.inicio_local,"
            " duracao_s=excluded.duracao_s, local=excluded.local, energia=excluded.energia,"
            " energia_unid=excluded.energia_unid, distancia=excluded.distancia,"
            " distancia_unid=excluded.distancia_unid, fc_media=excluded.fc_media,"
            " fc_maxima=excluded.fc_maxima, pontos_rota=excluded.pontos_rota,"
            " bruto=excluded.bruto, recebimento_id=excluded.recebimento_id",
            [(t["id"], t["nome"], t["tipo_codigo"], t["inicio_utc"], t["fim_utc"],
              t["inicio_local"], t["duracao_s"], t["local"], t["energia"], t["energia_unid"],
              t["distancia"], t["distancia_unid"], t["fc_media"], t["fc_maxima"],
              t["pontos_rota"], json.dumps(t["bruto"], ensure_ascii=False), rid)
             for t in lote["treinos"]])

        con.executemany(
            "INSERT INTO eventos (secao, chave, inicio_utc, inicio_local, resumo, bruto,"
            " recebimento_id) VALUES (?,?,?,?,?,?,?)"
            " ON CONFLICT (secao, chave) DO UPDATE SET inicio_utc=excluded.inicio_utc,"
            " inicio_local=excluded.inicio_local, resumo=excluded.resumo,"
            " bruto=excluded.bruto, recebimento_id=excluded.recebimento_id",
            [(e["secao"], e["chave"], e["inicio_utc"], e["inicio_local"], e["resumo"],
              json.dumps(e["bruto"], ensure_ascii=False), rid)
             for e in lote["eventos"]])


# ------------------------------------------------------------------ leitura --

def _linhas(con, sql, args=()):
    return [dict(r) for r in con.execute(sql, args).fetchall()]


def resumo(con, limite_recebimentos=15, limite_treinos=10, limite_noites=7):
    """Tudo o que o painel e /api/resumo mostram."""
    metricas = _linhas(con, """
        WITH ult AS (
            SELECT metrica, agrupamento, unidade, valor, media, extra, inicio_local,
                   ROW_NUMBER() OVER (PARTITION BY metrica, agrupamento
                                      ORDER BY inicio_utc DESC) AS n
            FROM amostras),
        pri AS (
            SELECT metrica, agrupamento, inicio_local,
                   ROW_NUMBER() OVER (PARTITION BY metrica, agrupamento
                                      ORDER BY inicio_utc ASC) AS n
            FROM amostras)
        SELECT a.metrica, a.agrupamento, COUNT(*) AS amostras,
               u.unidade, u.valor AS ultimo_valor, u.media AS ultima_media,
               u.extra AS ultimo_extra, u.inicio_local AS ultima_local,
               p.inicio_local AS primeira_local,
               GROUP_CONCAT(DISTINCT NULLIF(a.fonte, '')) AS fontes
        FROM amostras a
        JOIN ult u ON u.metrica = a.metrica AND u.agrupamento = a.agrupamento AND u.n = 1
        JOIN pri p ON p.metrica = a.metrica AND p.agrupamento = a.agrupamento AND p.n = 1
        GROUP BY a.metrica, a.agrupamento ORDER BY a.metrica""")
    for m in metricas:
        try:
            m["ultimo_extra"] = json.loads(m["ultimo_extra"]) if m["ultimo_extra"] else None
        except ValueError:
            m["ultimo_extra"] = None

    recebimentos = _linhas(con, """
        SELECT id, recebido_em, bytes, origem, status, erro, contagens, cabecalhos
        FROM recebimentos ORDER BY id DESC LIMIT ?""", (limite_recebimentos,))
    for r in recebimentos:
        for campo in ("contagens", "cabecalhos"):
            try:
                r[campo] = json.loads(r[campo]) if r[campo] else {}
            except ValueError:
                r[campo] = {}

    return {
        "totais": dict(con.execute("""
            SELECT (SELECT COUNT(*) FROM recebimentos) AS recebimentos,
                   (SELECT COUNT(*) FROM recebimentos WHERE status = 'erro') AS erros,
                   (SELECT COUNT(*) FROM recebimentos WHERE status = 'pendente') AS na_fila,
                   (SELECT COUNT(*) FROM amostras) AS amostras,
                   (SELECT COUNT(DISTINCT metrica) FROM amostras) AS metricas,
                   (SELECT COUNT(*) FROM sono_noites) AS noites,
                   (SELECT COUNT(*) FROM sono_segmentos) AS segmentos_sono,
                   (SELECT COUNT(*) FROM treinos) AS treinos,
                   (SELECT COUNT(*) FROM eventos) AS eventos""").fetchone()),
        "metricas": metricas,
        "noites": _linhas(con, """
            SELECT noite, fonte, unidade, total, dormindo, core, profundo, rem,
                   acordado, na_cama, inicio_sono, fim_sono
            FROM sono_noites ORDER BY noite DESC LIMIT ?""", (limite_noites,)),
        "segmentos_sono": _linhas(con, """
            SELECT estagio, COUNT(*) AS segmentos, ROUND(SUM(horas), 2) AS horas,
                   MIN(inicio_local) AS de, MAX(fim_local) AS ate
            FROM sono_segmentos GROUP BY estagio ORDER BY estagio"""),
        "treinos": _linhas(con, """
            SELECT id, nome, inicio_local, duracao_s, local, energia, energia_unid,
                   distancia, distancia_unid, fc_media, fc_maxima, pontos_rota
            FROM treinos ORDER BY inicio_utc DESC LIMIT ?""", (limite_treinos,)),
        "eventos": _linhas(con, """
            SELECT secao, COUNT(*) AS itens, MAX(inicio_local) AS ultimo,
                   (SELECT resumo FROM eventos e2 WHERE e2.secao = e.secao
                      ORDER BY e2.inicio_utc DESC LIMIT 1) AS ultimo_resumo
            FROM eventos e GROUP BY secao ORDER BY secao"""),
        "recebimentos": recebimentos,
    }
