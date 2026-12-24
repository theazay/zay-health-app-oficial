# -*- coding: utf-8 -*-
"""
O DIÁRIO de alimentação e água (1.1, 15/11/2026): o que o dono lança à mão no app.

Mora num banco PRÓPRIO, <casa>/dados/diario.db — nunca no saude.db: aquele é derivado
dos brutos e o `reprocessar` o reconstrói do zero; o diário é a verdade digitada pelo
dono e não tem bruto de onde voltar.

  refeicoes  um lançamento por refeição: hora, tipo, o que comeu (texto livre), porção
             (leve/normal/pesado), qualidade (1–5) e, se o dono detalhar, os ITENS com
             gramas e os números (kcal, proteína, carboidrato, gordura) já calculados na tela
  agua       um lançamento por copo/garrafa (ml)
  pesos      o peso que a pessoa registrou, um por dia. Vale por cima do que veio do app Saúde naquele
             dia; kg vazio = ignorar o do app Saúde (pesagem errada). O saude.db não é tocado
  alimentos  alimentos do próprio dono (por 100 g), além da tabela embutida na interface
  ajustes    as metas (água pelo peso/treino ou fixa, kcal opcional) e (1.3.5) as metas dos
             ANÉIS que o dono digitou — o Health Auto Export não manda as do relógio;
             (1.5) o PERFIL (nascimento, tabela de referência, altura) da idade biológica:
             o importador não guarda o <Me> do export de propósito, então o dono digita

Tudo validado campo a campo aqui; a tela só manda. Só biblioteca padrão.
"""
import json
import math
import re
import secrets
from datetime import date, datetime, timedelta

TIPOS = ("cafe", "almoco", "lanche", "jantar", "ceia", "outro")
PORCOES = ("leve", "normal", "pesado")
METAS_PADRAO = {
    "aguaModo": "peso",          # 'peso' (ml por kg + treino) | 'fixa'
    "aguaMlKg": 35,              # ml por kg de peso
    "aguaFixaMl": 3000,
    "pesoKg": None,              # None = o último peso do app Saúde
    "extraTreinoMl": 500,        # a cada 30 min de exercício (anel verde)
    "kcalMeta": None,            # None = sem meta de calorias
}
_LIMITES_METAS = {"aguaMlKg": (20, 60), "aguaFixaMl": (500, 8000), "pesoKg": (30, 300),
                  "extraTreinoMl": (0, 1500), "kcalMeta": (800, 6000)}
_RE_DIA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_RE_HORA = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_RE_ID = re.compile(r"^[a-z0-9]{1,32}$")
_CONTROLE = re.compile(r"[\x00-\x08\x0b-\x1f\x7f]")

# A MARCA do diário muda a cada gravação e mora no banco da pessoa: o app no PC e o site no celular
# perguntam por ela e, se mudou, releem. É o que faz os dois mostrarem a mesma coisa.


def marca(pessoa):
    con = _conectar(pessoa)
    try:
        r = con.execute("SELECT valor FROM ajustes WHERE chave = 'marca'").fetchone()
        return r["valor"] if r else "0"
    finally:
        con.close()


def _subir_marca(con):
    con.execute("INSERT INTO ajustes (chave, valor) VALUES ('marca', '1')"
                " ON CONFLICT(chave) DO UPDATE SET valor = CAST(valor AS INTEGER) + 1")


def ler_ajuste(pessoa, chave, padrao):
    con = _conectar(pessoa)
    try:
        r = con.execute("SELECT valor FROM ajustes WHERE chave = ?", (chave,)).fetchone()
        return json.loads(r["valor"]) if r else padrao
    finally:
        con.close()


def gravar_ajuste(pessoa, chave, valor):
    with pessoa.trava:
        con = _conectar(pessoa)
        try:
            con.execute("INSERT OR REPLACE INTO ajustes (chave, valor) VALUES (?, ?)",
                        (chave, json.dumps(valor, ensure_ascii=False)))
            _subir_marca(con)
            con.commit()
        finally:
            con.close()


_SCHEMA = """
CREATE TABLE IF NOT EXISTS refeicoes (
    id TEXT PRIMARY KEY, dia TEXT NOT NULL, hora TEXT NOT NULL, tipo TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '', porcao TEXT, qualidade INTEGER,
    itens TEXT NOT NULL DEFAULT '[]', criado_em TEXT, atualizado_em TEXT);
CREATE INDEX IF NOT EXISTS refeicoes_dia ON refeicoes(dia);
CREATE TABLE IF NOT EXISTS agua (
    id TEXT PRIMARY KEY, dia TEXT NOT NULL, hora TEXT NOT NULL, ml INTEGER NOT NULL,
    criado_em TEXT);
CREATE INDEX IF NOT EXISTS agua_dia ON agua(dia);
CREATE TABLE IF NOT EXISTS alimentos (
    id TEXT PRIMARY KEY, nome TEXT NOT NULL, kcal REAL NOT NULL, prot REAL NOT NULL,
    carb REAL NOT NULL, gord REAL NOT NULL, porcoes TEXT NOT NULL DEFAULT '[]', criado_em TEXT);
CREATE TABLE IF NOT EXISTS pesos (dia TEXT PRIMARY KEY, kg REAL, criado_em TEXT);
CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
"""


def _conectar(pessoa):
    con = pessoa.abrir("diario.db")          # decifrado com a chave DELA (zay/pessoa.py)
    con.executescript(_SCHEMA)
    return con


def abrir(pessoa):
    """A conexão aberta, para o motor dos agentes guardar as tabelas dele (agentes*) no mesmo banco cifrado."""
    return _conectar(pessoa)


def _agora():
    return datetime.now().isoformat(timespec="seconds")


# ------------------------------------------------------------- validação ---

def _texto(v, nome, maximo):
    if v is None:
        return ""
    if not isinstance(v, str):
        raise ValueError(f"{nome} deve ser texto")
    v = _CONTROLE.sub("", v).strip()
    if len(v) > maximo:
        raise ValueError(f"{nome} passa de {maximo} caracteres")
    return v


def _numero(v, nome, minimo, maximo, inteiro=False):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        raise ValueError(f"{nome} deve ser número")
    if v < minimo or v > maximo:
        raise ValueError(f"{nome} fora da faixa ({minimo}–{maximo})")
    return int(round(v)) if inteiro else round(float(v), 2)


def _dia_hora(o):
    dia, hora = o.get("dia"), o.get("hora")
    if not (isinstance(dia, str) and _RE_DIA.match(dia)):
        raise ValueError("dia inválido (AAAA-MM-DD)")
    if not (isinstance(hora, str) and _RE_HORA.match(hora)):
        raise ValueError("hora inválida (HH:MM)")
    return dia, hora


def _id(o):
    i = o.get("id")
    if i is None or i == "":
        return secrets.token_hex(8)
    if not (isinstance(i, str) and _RE_ID.match(i)):
        raise ValueError("id inválido")
    return i


def validar_refeicao(o):
    if not isinstance(o, dict):
        raise ValueError("refeição deve ser um objeto")
    dia, hora = _dia_hora(o)
    tipo = o.get("tipo")
    if tipo not in TIPOS:
        raise ValueError("tipo de refeição inválido")
    porcao = o.get("porcao")
    if porcao is not None and porcao not in PORCOES:
        raise ValueError("porção inválida (leve, normal ou pesado)")
    qualidade = o.get("qualidade")
    if qualidade is not None:
        qualidade = _numero(qualidade, "qualidade", 1, 5, inteiro=True)
    itens_in = o.get("itens") or []
    if not isinstance(itens_in, list) or len(itens_in) > 40:
        raise ValueError("itens: no máximo 40 alimentos por refeição")
    itens = []
    for it in itens_in:
        if not isinstance(it, dict):
            raise ValueError("item inválido")
        nome = _texto(it.get("nome"), "nome do alimento", 80)
        if not nome:
            raise ValueError("item sem nome")
        item = {"nome": nome, "gramas": _numero(it.get("gramas"), "gramas", 0.1, 5000)}
        for k in ("kcal", "prot", "carb", "gord"):
            item[k] = _numero(it.get(k, 0), k, 0, 20000)
        ref = it.get("alimento")
        if ref is not None:
            if not (isinstance(ref, str) and re.fullmatch(r"[a-z0-9-]{1,40}", ref)):
                raise ValueError("referência de alimento inválida")
            item["alimento"] = ref
        itens.append(item)
    descricao = _texto(o.get("descricao"), "descrição", 300)
    if not descricao and not itens:
        raise ValueError("diga o que comeu (ou detalhe os alimentos)")
    return {"id": _id(o), "dia": dia, "hora": hora, "tipo": tipo, "descricao": descricao,
            "porcao": porcao, "qualidade": qualidade, "itens": itens}


def validar_agua(o):
    if not isinstance(o, dict):
        raise ValueError("água deve ser um objeto")
    dia, hora = _dia_hora(o)
    return {"id": _id(o), "dia": dia, "hora": hora, "ml": _numero(o.get("ml"), "ml", 10, 3000, inteiro=True)}


def _dia_do_peso(o):
    try:
        if not (isinstance(o, dict) and isinstance(o.get("dia"), str) and _RE_DIA.match(o["dia"])):
            raise ValueError
        d = date.fromisoformat(o["dia"])
    except ValueError:
        raise ValueError("dia inválido (AAAA-MM-DD)") from None
    if d.year < 1920 or d > date.today() + timedelta(days=1):      # um dia de folga: quem viaja pode estar adiante
        raise ValueError("o peso precisa ser de hoje ou de um dia que já passou")
    return o["dia"]


def validar_peso(o):
    dia = _dia_do_peso(o)
    if "kg" not in o:
        raise ValueError("peso deve ser número")
    return {"dia": dia, "kg": None if o["kg"] is None else _numero(o["kg"], "peso (kg)", *_LIMITES_METAS["pesoKg"])}


def validar_alimento(o):
    if not isinstance(o, dict):
        raise ValueError("alimento deve ser um objeto")
    nome = _texto(o.get("nome"), "nome", 80)
    if not nome:
        raise ValueError("alimento sem nome")
    a = {"id": _id(o), "nome": nome}
    for k in ("kcal", "prot", "carb", "gord"):
        a[k] = _numero(o.get(k, 0), f"{k} por 100 g", 0, 1000)
    porcoes = []
    for p in (o.get("porcoes") or [])[:6]:
        if not isinstance(p, dict):
            raise ValueError("porção inválida")
        rot = _texto(p.get("rotulo"), "nome da porção", 40)
        if rot:
            porcoes.append({"rotulo": rot, "gramas": _numero(p.get("gramas"), "gramas da porção", 1, 2000)})
    a["porcoes"] = porcoes
    return a


def validar_metas(o):
    if not isinstance(o, dict):
        raise ValueError("metas deve ser um objeto")
    m = dict(METAS_PADRAO)
    for k, v in o.items():
        if k not in METAS_PADRAO:
            continue                            # campo desconhecido: ignorado
        if k == "aguaModo":
            if v not in ("peso", "fixa"):
                raise ValueError("aguaModo deve ser 'peso' ou 'fixa'")
            m[k] = v
        elif v is None and k in ("pesoKg", "kcalMeta"):
            m[k] = None
        else:
            lo, hi = _LIMITES_METAS[k]
            m[k] = _numero(v, k, lo, hi, inteiro=k != "pesoKg")
    return m


# Metas dos anéis digitadas pelo dono (1.3.5): uma lista de {desde, moverMeta, exercicioMeta,
# emPeMeta}, uma por data — valem do `desde` em diante (a interface decide entre elas e a do relógio).
LIMITES_ANEIS = {"moverMeta": (10, 5000), "exercicioMeta": (1, 300), "emPeMeta": (1, 24)}
MAX_METAS_ANEIS = 200


def validar_meta_aneis(o):
    if not isinstance(o, dict):
        raise ValueError("metas dos anéis deve ser um objeto")
    desde = o.get("desde")
    if not (isinstance(desde, str) and _RE_DIA.match(desde)):
        raise ValueError("desde inválido (AAAA-MM-DD)")
    try:
        datetime.strptime(desde, "%Y-%m-%d")
    except ValueError:
        raise ValueError("desde inválido (AAAA-MM-DD)") from None
    m = {"desde": desde}
    nomes = {"moverMeta": "meta de Mover (kcal)", "exercicioMeta": "meta de Exercício (min)",
             "emPeMeta": "meta de Em pé (h)"}
    for k, (lo, hi) in LIMITES_ANEIS.items():
        m[k] = _numero(o.get(k), nomes[k], lo, hi, inteiro=True)
    return m


def _ler_metas_aneis(con):
    linha = con.execute("SELECT valor FROM ajustes WHERE chave = 'metasAneis'").fetchone()
    lista = []
    if linha:
        try:
            bruto = json.loads(linha["valor"])
        except ValueError:
            bruto = []
        for o in bruto if isinstance(bruto, list) else []:
            try:
                lista.append(validar_meta_aneis(o))
            except ValueError:
                continue
    return sorted(lista, key=lambda m: m["desde"])


def validar_perfil(o):
    """O mínimo que a idade biológica e as zonas de FC pedem. `sexo` escolhe a TABELA de
    referência dos estudos (eles só publicam duas)."""
    if not isinstance(o, dict):
        raise ValueError("perfil deve ser um objeto")
    n = o.get("nascimento")
    try:
        if not (isinstance(n, str) and _RE_DIA.match(n)):
            raise ValueError
        nasc = datetime.strptime(n, "%Y-%m-%d")
    except ValueError:
        raise ValueError("data de nascimento inválida (AAAA-MM-DD)") from None
    anos = (datetime.now() - nasc).days / 365.2425
    if anos < 18 or anos > 110:
        raise ValueError("a conta vale para adultos: confira a data de nascimento (18 a 110 anos)")
    if o.get("sexo") not in ("M", "F"):
        raise ValueError("escolha a tabela de referência (M ou F)")
    alt = o.get("alturaCm")
    return {"nascimento": n, "sexo": o["sexo"],
            "alturaCm": None if alt is None else _numero(alt, "altura (cm)", 100, 250, inteiro=True)}


def _ler_perfil(con):
    linha = con.execute("SELECT valor FROM ajustes WHERE chave = 'perfil'").fetchone()
    try:
        return validar_perfil(json.loads(linha["valor"])) if linha else None
    except ValueError:
        return None


# ------------------------------------------------------------ leitura ------

def ler(pessoa):
    """O diário inteiro (anos de lançamentos cabem com folga)."""
    con = _conectar(pessoa)
    try:
        refeicoes = []
        for r in con.execute("SELECT * FROM refeicoes ORDER BY dia, hora, criado_em"):
            d = dict(r)
            d["itens"] = json.loads(d["itens"] or "[]")
            refeicoes.append(d)
        agua = [dict(r) for r in con.execute("SELECT id, dia, hora, ml FROM agua ORDER BY dia, hora, criado_em")]
        alimentos = []
        for r in con.execute("SELECT id, nome, kcal, prot, carb, gord, porcoes FROM alimentos ORDER BY nome"):
            d = dict(r)
            d["porcoes"] = json.loads(d["porcoes"] or "[]")
            alimentos.append(d)
        metas = dict(METAS_PADRAO)
        linha = con.execute("SELECT valor FROM ajustes WHERE chave = 'metas'").fetchone()
        if linha:
            try:
                metas = validar_metas(json.loads(linha["valor"]))
            except ValueError:
                pass
        pesos = [dict(r) for r in con.execute("SELECT dia, kg FROM pesos ORDER BY dia")]
        return {"refeicoes": refeicoes, "agua": agua, "pesos": pesos, "alimentos": alimentos, "metas": metas,
                "metasAneis": _ler_metas_aneis(con), "perfil": _ler_perfil(con)}
    finally:
        con.close()


# ------------------------------------------------------------ gravação -----

ACOES = ("refeicao", "apagar-refeicao", "agua", "apagar-agua", "peso", "apagar-peso", "alimento", "apagar-alimento", "metas",
         "metas-aneis", "apagar-metas-aneis", "perfil")


def agir(pessoa, acao, dados):
    """Uma gravação da tela. Devolve o diário inteiro depois dela."""
    if acao not in ACOES:
        raise ValueError("ação desconhecida")
    with pessoa.trava:
        con = _conectar(pessoa)
        try:
            agora = _agora()
            if acao == "refeicao":
                r = validar_refeicao(dados)
                con.execute(
                    "INSERT INTO refeicoes (id, dia, hora, tipo, descricao, porcao, qualidade, itens,"
                    " criado_em, atualizado_em) VALUES (?,?,?,?,?,?,?,?,?,?)"
                    " ON CONFLICT(id) DO UPDATE SET dia=excluded.dia, hora=excluded.hora,"
                    " tipo=excluded.tipo, descricao=excluded.descricao, porcao=excluded.porcao,"
                    " qualidade=excluded.qualidade, itens=excluded.itens, atualizado_em=excluded.atualizado_em",
                    (r["id"], r["dia"], r["hora"], r["tipo"], r["descricao"], r["porcao"], r["qualidade"],
                     json.dumps(r["itens"], ensure_ascii=False), agora, agora))
            elif acao == "agua":
                a = validar_agua(dados)
                con.execute("INSERT OR REPLACE INTO agua (id, dia, hora, ml, criado_em) VALUES (?,?,?,?,?)",
                            (a["id"], a["dia"], a["hora"], a["ml"], agora))
            elif acao == "peso":
                p = validar_peso(dados)
                con.execute("INSERT OR REPLACE INTO pesos (dia, kg, criado_em) VALUES (?,?,?)", (p["dia"], p["kg"], agora))
            elif acao == "apagar-peso":
                con.execute("DELETE FROM pesos WHERE dia = ?", (_dia_do_peso(dados),))
            elif acao == "alimento":
                a = validar_alimento(dados)
                con.execute("INSERT OR REPLACE INTO alimentos (id, nome, kcal, prot, carb, gord, porcoes,"
                            " criado_em) VALUES (?,?,?,?,?,?,?,?)",
                            (a["id"], a["nome"], a["kcal"], a["prot"], a["carb"], a["gord"],
                             json.dumps(a["porcoes"], ensure_ascii=False), agora))
            elif acao == "metas":
                con.execute("INSERT OR REPLACE INTO ajustes (chave, valor) VALUES ('metas', ?)",
                            (json.dumps(validar_metas(dados)),))
            elif acao == "perfil":
                con.execute("INSERT OR REPLACE INTO ajustes (chave, valor) VALUES ('perfil', ?)",
                            (json.dumps(validar_perfil(dados)),))
            elif acao in ("metas-aneis", "apagar-metas-aneis"):
                lista = _ler_metas_aneis(con)
                if acao == "metas-aneis":
                    m = validar_meta_aneis(dados)
                    lista = [x for x in lista if x["desde"] != m["desde"]] + [m]   # uma por data
                    if len(lista) > MAX_METAS_ANEIS:
                        raise ValueError("metas dos anéis demais")
                else:
                    desde = (dados or {}).get("desde") if isinstance(dados, dict) else None
                    if not (isinstance(desde, str) and _RE_DIA.match(desde)):
                        raise ValueError("desde inválido (AAAA-MM-DD)")
                    lista = [x for x in lista if x["desde"] != desde]
                con.execute("INSERT OR REPLACE INTO ajustes (chave, valor) VALUES ('metasAneis', ?)",
                            (json.dumps(sorted(lista, key=lambda x: x["desde"])),))
            else:
                tabela = {"apagar-refeicao": "refeicoes", "apagar-agua": "agua",
                          "apagar-alimento": "alimentos"}[acao]
                i = (dados or {}).get("id") if isinstance(dados, dict) else None
                if not (isinstance(i, str) and _RE_ID.match(i)):
                    raise ValueError("id inválido")
                con.execute(f"DELETE FROM {tabela} WHERE id = ?", (i,))   # tabela de lista fechada
            _subir_marca(con)           # na mesma transação: gravação recusada não mexe na marca
            con.commit()
        finally:
            con.close()
    return ler(pessoa)
