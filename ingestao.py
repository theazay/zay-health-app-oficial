# -*- coding: utf-8 -*-
"""
Zay Health — tradução do JSON do Health Auto Export para linhas do banco.

Lógica pura: recebe o payload já decodificado e devolve listas de dicts. Não
toca disco nem banco (testável sem servidor). Formato de referência:
docs/formato-hae.md (pesquisa de 14/11/2026, export version 2).

Princípios:
- NADA SE PERDE. O que o parser reconhece vira coluna; o resto vai para `extra`
  (JSON) ou vira evento genérico — e o bruto inteiro fica em dados/recebidos/.
  Um campo novo do app nunca derruba o recebimento: no máximo gera um aviso.
- Decide pelo FORMATO do ponto (as chaves que ele tem), nunca por lista fixa de
  nomes de métrica: os nomes reais divergem até do enum oficial do app.
- Textos do app (nome do treino, classificação do ECG...) podem vir traduzidos:
  são guardados como vieram, sem mapear para enum na entrada.
"""
import hashlib
import json
import math
import re
from datetime import datetime, timezone

# Seções de data{} que não são métricas nem treinos. Cada item vira um evento,
# com chave natural própria (reenvio não duplica mesmo sem "id").
CHAVES_EVENTO = {
    "ecg": ("start", "source"),
    "heartRateNotifications": ("heartNotification", "start"),
    "stateOfMind": ("id",),
    "medications": ("displayText", "start", "scheduledDate"),
    "symptoms": ("name", "start", "end"),
    "cycleTracking": ("name", "start", "end"),
}

# sleep_analysis resumido (Summarize Data ligado): campo do app → coluna nossa
SONO_AGREGADO = {
    "totalSleep": "total", "asleep": "dormindo", "core": "core", "deep": "profundo",
    "rem": "rem", "awake": "acordado", "inBed": "na_cama",
    "sleepStart": "inicio_sono", "sleepEnd": "fim_sono",
    "inBedStart": "inicio_cama", "inBedEnd": "fim_cama",
}
_SONO_HORARIOS = ("inicio_sono", "fim_sono", "inicio_cama", "fim_cama")
_MARCAS_SONO_AGREGADO = ("totalSleep", "sleepStart", "inBedStart", "sleepSource",
                         "core", "deep", "rem", "asleep", "inBed")

# Agrupamentos em que o "dia" é calendário local: a chave é o relógio de parede,
# não o instante UTC (trocar de fuso numa viagem não duplica o dia)
AGRUPAMENTOS_CALENDARIO = {"days", "day", "weeks", "week", "months", "month",
                           "years", "year"}

_FORMATOS = (
    "%Y-%m-%d %H:%M:%S %z",       # padrão do app: 2026-11-14 21:57:00 -0300
    "%Y-%m-%d %H:%M:%S.%f %z",
    "%Y-%m-%d %I:%M:%S %p %z",    # iPhone em 12 horas: 2024-09-21 7:57:00 am +1000
    "%Y-%m-%d %H:%M %z",
    "%Y-%m-%d %H:%M:%S%z",
    "%Y-%m-%d %H:%M:%S.%f%z",
    "%Y-%m-%dT%H:%M:%S%z",
    "%Y-%m-%dT%H:%M:%S.%f%z",
    "%Y%m%dT%H%M%S%z",
)

# Agrupamentos de RESUMO: o balde junta várias fontes e o app muda a lista de
# fontes ao longo do dia ("" → "Watch" → "Watch|iPhone"). Neles a fonte não
# entra na chave — senão o mesmo balde vira duas linhas e a soma dobra.
AGRUPAMENTOS_RESUMO = {"minutes", "minute", "hours", "hour"} | {
    "days", "day", "weeks", "week", "months", "month", "years", "year"}
_QUALIFICADORES = ("mealTime", "reason", "foodType", "value")


# ------------------------------------------------------------------ datas ----

def ler_data(valor):
    """(chave_utc, texto_original). Aceita o formato do app (24 h e 12 h), ISO
    8601 e epoch em segundos. Sem fuso → fica como veio (ingênuo). Ilegível →
    devolve o texto como chave, para a deduplicação continuar determinística."""
    if valor is None or valor == "" or isinstance(valor, bool):
        return None, None
    if isinstance(valor, (int, float)):
        if not math.isfinite(valor):
            return None, None
        seg = valor / 1000 if valor > 1e11 else valor      # tolera milissegundos
        try:
            d = datetime.fromtimestamp(seg, timezone.utc)
        except (OverflowError, OSError, ValueError):
            return str(valor), str(valor)
        # isoformat() "auto": frações de segundo ficam (ECG, batimento a batimento)
        return d.isoformat(), d.isoformat()
    if not isinstance(valor, str):
        return None, None
    texto = valor.strip()
    normal = _normal(texto)
    d = None
    for fmt in _FORMATOS:
        try:
            d = datetime.strptime(normal, fmt)
            break
        except ValueError:
            continue
    if d is None:
        try:
            d = datetime.fromisoformat(normal.replace("Z", "+00:00"))
        except ValueError:
            return texto, texto
    if d.tzinfo is None:
        return d.isoformat(), texto
    return d.astimezone(timezone.utc).isoformat(), texto


def _normal(texto):
    """Espaço estreito/duro viram espaço; fração com vírgula vira ponto."""
    s = texto.replace(" ", " ").replace(" ", " ").strip()
    return re.sub(r"(:\d\d),(\d+)", r"\1.\2", s)


def _relogio_local(texto):
    """'2026-11-13 00:00:00 -0300' → '2026-11-13 00:00:00' (sem o fuso)."""
    if not isinstance(texto, str):
        return None
    normal = _normal(texto)
    for fmt in _FORMATOS:
        try:
            return datetime.strptime(normal, fmt).strftime("%Y-%m-%d %H:%M:%S")
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(normal.replace("Z", "+00:00")).strftime("%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None


def _numero(v):
    """Número finito ou None. Aceita {"qty": x} e texto numérico."""
    if isinstance(v, dict):
        v = v.get("qty")
    if isinstance(v, bool) or v is None:
        return None
    try:
        if isinstance(v, (int, float)):
            f = float(v)
        else:
            texto = str(v).strip()
            if re.fullmatch(r"-?\d{1,3},\d{3}", texto):     # "1,234": milhar ou decimal? não chuta
                return None
            f = float(texto.replace(",", "."))
    except (ValueError, OverflowError):
        return None
    return f if math.isfinite(f) else None


def _unidade(v):
    return v.get("units") if isinstance(v, dict) else None


def _primeira(d, chaves):
    for k in chaves:
        if k in d and d[k] not in (None, ""):
            return k, d[k]
    return None, None


def _pegar_ci(d, nome):
    """Valor de uma chave sem diferenciar maiúsculas (Min/min/MIN)."""
    for k, v in d.items():
        if isinstance(k, str) and k.lower() == nome:
            return k, v
    return None, None


def _hash(obj):
    bruto = json.dumps(obj, ensure_ascii=False, sort_keys=True, default=str)
    return hashlib.sha1(bruto.encode("utf-8")).hexdigest()


def normalizar_fonte(v):
    """Chave estável para a fonte: apóstrofo curvo e espaço duro viram os comuns,
    e a lista 'A|B' é ordenada (o app manda em qualquer ordem). Objeto
    {name, identifier} (notificações de FC) vira o name."""
    if v is None:
        return ""
    if isinstance(v, dict):
        v = v.get("name") or v.get("identifier") or ""
    if isinstance(v, (list, tuple)):
        partes = [str(x) for x in v]
    else:
        partes = str(v).split("|")
    limpas = {" ".join(p.replace("’", "'").replace(" ", " ").split())
              for p in partes}
    return "|".join(sorted(p for p in limpas if p))


def _texto(v):
    if v is None:
        return None
    if isinstance(v, dict):
        return v.get("name") or json.dumps(v, ensure_ascii=False)[:80]
    return str(v)


# --------------------------------------------------------------- métricas ----

_CHAVES_INICIO = ("date", "startDate", "start")
_CHAVES_FIM = ("endDate", "end")


def _amostra(nome, unidade_metrica, ponto, agrupamento, avisos):
    k_ini, v_ini = _primeira(ponto, _CHAVES_INICIO)
    k_fim, v_fim = _primeira(ponto, _CHAVES_FIM)
    if k_ini is None:
        avisos.append(f"{nome}: ponto sem data ficou só no bruto")
        return None
    ini_utc, ini_local = ler_data(v_ini)
    fim_utc, fim_local = ler_data(v_fim)
    if ini_utc is None:
        avisos.append(f"{nome}: data ilegível, ponto ficou só no bruto")
        return None

    chave_tempo = ini_utc
    if agrupamento in AGRUPAMENTOS_CALENDARIO:
        chave_tempo = _relogio_local(ini_local) or ini_utc
    # o qualificador (refeição, motivo da insulina, alimento...) distingue amostras
    # reais do mesmo instante: entra na chave
    qualif = [f"{q}={ponto[q]}" for q in _QUALIFICADORES
              if isinstance(ponto.get(q), (str, int, float)) and ponto.get(q) != ""]
    if qualif:
        chave_tempo = f"{chave_tempo}|{'|'.join(qualif)}"

    resumo = agrupamento in AGRUPAMENTOS_RESUMO
    linha = {"metrica": nome, "agrupamento": agrupamento, "chave_tempo": chave_tempo,
             "inicio_utc": ini_utc, "inicio_local": ini_local,
             "fim_utc": fim_utc or "", "fim_local": fim_local,
             "unidade": _texto(ponto.get("units")) or _texto(unidade_metrica),
             "valor": None, "minimo": None, "media": None, "maximo": None,
             "fonte": "" if resumo else normalizar_fonte(ponto.get("source")),
             "fonte_original": _texto(ponto.get("source"))}
    # start/end repetem date/endDate em vários formatos: consumidas sem ir para extra
    consumidas = {"units", "source", "date", "startDate", "start", "endDate", "end"}

    if "qty" in ponto:
        linha["valor"] = _numero(ponto["qty"])
        if linha["valor"] is not None or ponto["qty"] is None:
            consumidas.add("qty")
        else:
            avisos.append(f"{nome}: qty ilegível guardado em extra")
    for nome_ci, coluna in (("min", "minimo"), ("avg", "media"), ("max", "maximo")):
        k, v = _pegar_ci(ponto, nome_ci)
        if k is not None:
            linha[coluna] = _numero(v)
            if linha[coluna] is not None or v is None:
                consumidas.add(k)
    if linha["valor"] is None and linha["media"] is not None:
        linha["valor"] = linha["media"]          # FC: o valor de leitura é a média

    extra = {k: v for k, v in ponto.items() if k not in consumidas}
    for k in ("date", "startDate", "start"):     # só guarda a repetição se ela diverge
        if k != k_ini and k in ponto and ponto[k] not in (None, "", v_ini):
            extra[k] = ponto[k]
    linha["extra"] = extra or None
    return linha


def _noite(unidade, ponto):
    """Sono resumido: uma linha por noite. A noite é o dia LOCAL do 'date' (o app
    manda meia-noite do dia em que você acordou; versões antigas mandavam outro
    horário ou só a data). Sem 'date', vale o dia local do fim do sono."""
    noite = None
    data = ponto.get("date")
    local_data = _relogio_local(data) if isinstance(data, str) else None
    if local_data and local_data.endswith("00:00:00"):
        noite = local_data[:10]                      # meia-noite do dia em que acordou
    elif isinstance(data, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", data.strip()):
        noite = data.strip()                         # versão antiga: só a data
    else:                                            # horário estranho: vale o fim do sono
        for campo in ("sleepEnd", "inBedEnd", "date"):
            local = _relogio_local(ponto.get(campo)) if isinstance(ponto.get(campo), str) else None
            if local:
                noite = local[:10]
                break
    if not noite or len(noite) != 10:
        return None
    linha = {"noite": noite, "data_original": _texto(ponto.get("date")),
             "fonte": normalizar_fonte(ponto.get("source") or ponto.get("sleepSource")),
             "unidade": _texto(ponto.get("units")) or _texto(unidade)}
    for campo, coluna in SONO_AGREGADO.items():
        v = ponto.get(campo)
        linha[coluna] = (ler_data(v)[1] if coluna in _SONO_HORARIOS else _numero(v))
    usadas = set(SONO_AGREGADO) | {"source", "units", "date"}
    linha["extra"] = {k: v for k, v in ponto.items() if k not in usadas} or None
    linha["tamanho"] = tamanho_noite(linha)
    return linha


def _horas_entre(a, b):
    ua, ub = ler_data(a)[0], ler_data(b)[0]
    try:
        return (datetime.fromisoformat(ub) - datetime.fromisoformat(ua)).total_seconds() / 3600
    except (TypeError, ValueError):
        return 0.0


def tamanho_noite(n):
    """Tamanho comparável de uma noite (régua do 'a menor não substitui a maior'):
    o maior entre estágios+acordado, total+acordado, tempo na cama e a JANELA da
    noite (do primeiro início ao último fim). No Ultra 2 inBed vem 0, por isso a
    janela conta — o reenvio cortado tem janela menor."""
    estagios = sum(n.get(c) or 0 for c in ("core", "profundo", "rem", "dormindo"))
    acordado = n.get("acordado") or 0
    inicios = [x for x in (n.get("inicio_cama"), n.get("inicio_sono")) if x]
    fins = [x for x in (n.get("fim_cama"), n.get("fim_sono")) if x]
    janela = 0.0
    if inicios and fins:
        janela = max(_horas_entre(i, f) for i in inicios for f in fins)
    return round(max(estagios + acordado, (n.get("total") or 0) + acordado,
                     n.get("na_cama") or 0, janela), 6)


def _segmento_sono(ponto, avisos):
    _, v_ini = _primeira(ponto, ("startDate", "start", "date"))
    _, v_fim = _primeira(ponto, ("endDate", "end"))
    ini_utc, ini_local = ler_data(v_ini)
    fim_utc, fim_local = ler_data(v_fim)
    if ini_utc is None or fim_utc is None:
        avisos.append("sleep_analysis: trecho sem início ou fim ficou só no bruto")
        return None
    usadas = {"startDate", "start", "date", "endDate", "end", "value", "qty", "source"}
    return {"inicio_utc": ini_utc, "fim_utc": fim_utc, "inicio_local": ini_local,
            "fim_local": fim_local, "estagio": str(ponto.get("value") or "desconhecido"),
            "fonte": normalizar_fonte(ponto.get("source")), "horas": _numero(ponto.get("qty")),
            "extra": {k: v for k, v in ponto.items() if k not in usadas} or None}


def _eh_sono_agregado(ponto):
    return any(k in ponto for k in _MARCAS_SONO_AGREGADO)


def _eh_segmento_sono(ponto):
    return "startDate" in ponto or isinstance(ponto.get("value"), str)


# ---------------------------------------------------------------- treinos ----

def _fc_trocada(t, fim_utc):
    """Bug do Ultra 2 (docs/formato-hae.md 5.7): em ~13% dos treinos o
    heartRateData traz a série de RECUPERAÇÃO (~2 min depois do fim, Min==Avg==Max)
    e o heartRateRecovery some. Assinatura: todas as amostras a partir do fim − 1 s."""
    serie = t.get("heartRateData")
    if not isinstance(serie, list) or not serie or t.get("heartRateRecovery") or not fim_utc:
        return False
    try:
        fim = datetime.fromisoformat(fim_utc)
        for p in serie:
            u = ler_data(p.get("date") if isinstance(p, dict) else None)[0]
            if u is None or (fim - datetime.fromisoformat(u)).total_seconds() > 1:
                return False
    except (TypeError, ValueError):
        return False
    return True


def _treino(t):
    ini_utc, ini_local = ler_data(t.get("start") or t.get("startDate"))
    fim_utc, _ = ler_data(t.get("end") or t.get("endDate"))
    tid = t.get("id")
    if not tid:   # v1 pode não ter id: nome + início + fim identificam o treino
        tid = "h:" + _hash([t.get("name"), t.get("start") or t.get("startDate"),
                            t.get("end") or t.get("endDate")])

    suspeita = _fc_trocada(t, fim_utc)
    if suspeita:   # corrige no bruto e marca; a FC resumida também vem errada
        t = dict(t, heartRateRecovery=t["heartRateData"], zay_fc_trocada=True)
        t.pop("heartRateData", None)

    energia = t.get("activeEnergyBurned")
    if not isinstance(energia, dict):
        serie = t.get("activeEnergy")
        numeros = [_numero(p) for p in serie if isinstance(p, dict)] if isinstance(serie, list) else []
        numeros = [n for n in numeros if n is not None]
        if numeros:                        # só a série veio: soma os qty
            energia = {"qty": sum(numeros),
                       "units": next((p.get("units") for p in serie if isinstance(p, dict)), None)}
        elif isinstance(serie, dict):
            energia = serie
        else:
            energia = None
    distancia = t.get("distance")

    fc_media = fc_max = None
    fc = t.get("heartRate")
    if isinstance(fc, dict):
        fc_media = _numero(fc.get("avg"))
        fc_max = _numero(fc.get("max"))
    if fc_media is None:
        fc_media = _numero(t.get("avgHeartRate"))
    if fc_max is None:
        fc_max = _numero(t.get("maxHeartRate"))
    if suspeita:
        fc_media = fc_max = None           # COALESCE no banco mantém a FC boa já gravada

    # tipo independente de idioma: o "name" vem traduzido no iOS 26+
    tipo_codigo = None
    atividades = t.get("activities")
    if isinstance(atividades, list) and atividades and isinstance(atividades[0], dict):
        tipo_codigo = atividades[0].get("activityTypeCode")
        if tipo_codigo is None:
            tipo_codigo = atividades[0].get("activityType")

    local = t.get("location")
    if not isinstance(local, str):
        local = None
    if local is None and isinstance(t.get("isIndoor"), bool):
        local = "Indoor" if t["isIndoor"] else "Outdoor"

    rota = t.get("route")
    return {"id": str(tid), "nome": _texto(t.get("name")), "inicio_utc": ini_utc,
            "fim_utc": fim_utc, "inicio_local": ini_local,
            "duracao_s": _numero(t.get("duration")),
            "local": local, "tipo_codigo": None if tipo_codigo is None else str(tipo_codigo),
            "energia": _numero(energia), "energia_unid": _unidade(energia),
            "distancia": _numero(distancia), "distancia_unid": _unidade(distancia),
            "fc_media": fc_media, "fc_maxima": fc_max,
            "pontos_rota": len(rota) if isinstance(rota, list) else 0,
            "bruto": t}


# ---------------------------------------------------------------- eventos ----

_CHAVES_RESUMO = ("heartNotification", "classification", "averageHeartRate",
                  "valenceClassification", "kind", "labels", "displayText", "nickname",
                  "status", "name", "value", "severity", "threshold")


def _evento(secao, item, avisos):
    if not isinstance(item, dict):
        item = {"valor": item}
    _, v_ini = _primeira(item, ("start", "startDate", "date", "scheduledDate", "timestamp"))
    ini_utc, ini_local = ler_data(v_ini)

    campos = CHAVES_EVENTO.get(secao)
    tempo_ok = ini_utc is not None and ini_utc != v_ini   # a data foi entendida
    if campos and item.get(campos[0]) not in (None, "") and (tempo_ok or campos == ("id",)):
        partes = []
        for c in campos:
            v = item.get(c)
            if c in ("start", "end", "scheduledDate"):
                v = ler_data(v)[0]
            elif c == "source":
                v = normalizar_fonte(v)
            partes.append("" if v is None else str(v))
        chave = "k:" + "|".join(partes)
    else:
        chave = item.get("id") or item.get("uuid") or ("h:" + _hash(item))

    resumo = []
    for k in _CHAVES_RESUMO:
        v = item.get(k)
        if v in (None, "", [], {}):
            continue
        if isinstance(v, list):
            v = ", ".join(str(x) for x in v[:4])
        elif isinstance(v, dict):
            v = v.get("qty", v.get("name", ""))
        resumo.append(f"{k}: {v}")
        if len(resumo) == 3:
            break
    return {"secao": secao, "chave": str(chave), "inicio_utc": ini_utc,
            "inicio_local": ini_local, "resumo": " · ".join(resumo) or None,
            "bruto": item}


# --------------------------------------------------------------- entrada -----

def normalizar(payload, agrupamento=""):
    """payload (dict do JSON do app) → lote para banco_saude.gravar_lote()."""
    lote = {"amostras": [], "sono_noites": [], "sono_segmentos": [], "treinos": [],
            "eventos": [], "avisos": []}
    avisos = lote["avisos"]
    if not isinstance(payload, dict):
        raise ValueError("o corpo não é um objeto JSON")
    dados = payload.get("data", payload)
    if not isinstance(dados, dict):
        raise ValueError('"data" não é um objeto JSON')
    agrupamento = str(agrupamento or "").strip().lower()

    metricas = dados.get("metrics") or []
    if not isinstance(metricas, list):
        avisos.append('"metrics" não é lista — ficou só no bruto')
        metricas = []
    for m in metricas:
        if not isinstance(m, dict):
            continue
        nome = str(m.get("name") or "sem_nome")
        unidade = m.get("units")
        pontos = m.get("data") or []
        if not isinstance(pontos, list):
            continue
        for ponto in pontos:
            if not isinstance(ponto, dict):
                continue
            if nome == "sleep_analysis":
                if _eh_sono_agregado(ponto):
                    n = _noite(unidade, ponto)
                    if n:
                        lote["sono_noites"].append(n)
                    else:
                        avisos.append("sleep_analysis resumido sem data ficou só no bruto")
                    continue
                if _eh_segmento_sono(ponto):
                    s = _segmento_sono(ponto, avisos)
                    if s:
                        lote["sono_segmentos"].append(s)
                    continue
            linha = _amostra(nome, unidade, ponto, agrupamento, avisos)
            if linha:
                lote["amostras"].append(linha)

    treinos = dados.get("workouts") or []
    for t in treinos if isinstance(treinos, list) else []:
        if isinstance(t, dict):
            lote["treinos"].append(_treino(t))

    for secao, itens in dados.items():
        if secao in ("metrics", "workouts"):
            continue
        if secao not in CHAVES_EVENTO:
            avisos.append(f"seção desconhecida '{secao}' guardada como evento genérico")
        if isinstance(itens, list):
            lote["eventos"].extend(_evento(secao, i, avisos) for i in itens)
        elif itens not in (None, {}, ""):
            lote["eventos"].append(_evento(secao, itens, avisos))

    # o mesmo ponto pode vir repetido dentro de um envio: o último vence
    lote["amostras"] = list({(a["metrica"], a["agrupamento"], a["chave_tempo"],
                              a["fim_utc"], a["fonte"]): a
                             for a in lote["amostras"]}.values())
    noites = {}
    for n in lote["sono_noites"]:        # repetida no envio: fica a maior
        k = (n["noite"], n["fonte"])
        if k not in noites or n["tamanho"] >= noites[k]["tamanho"]:
            noites[k] = n
    lote["sono_noites"] = list(noites.values())
    lote["sono_segmentos"] = list({(s["inicio_utc"], s["fim_utc"], s["estagio"],
                                    s["fonte"]): s
                                   for s in lote["sono_segmentos"]}.values())
    treinos_unicos = {}
    for t in lote["treinos"]:          # cópia repetida herda o que ela não trouxe
        anterior = treinos_unicos.get(t["id"])
        if anterior:
            t = mesclar_treino(t, anterior)
        treinos_unicos[t["id"]] = t
    lote["treinos"] = list(treinos_unicos.values())
    lote["eventos"] = list({(e["secao"], e["chave"]): e
                            for e in lote["eventos"]}.values())
    return lote


_COLUNAS_TREINO = ("nome", "tipo_codigo", "inicio_utc", "fim_utc", "inicio_local", "duracao_s",
                   "local", "energia", "energia_unid", "distancia", "distancia_unid",
                   "fc_media", "fc_maxima")


def mesclar_treino(novo, antigo_linha):
    """Reenvio com menos campos (rota desligada, métricas do treino desligadas —
    o contorno do iOS 27) não apaga o que já chegou: o bruto novo vence, mas herda
    as chaves que não trouxe; coluna vazia herda a antiga. Uma série de FC marcada
    como trocada (bug do Ultra 2) nunca substitui uma série boa."""
    antigo = antigo_linha["bruto"]
    if not isinstance(antigo, dict):
        return novo
    bruto = dict(novo["bruto"])
    for k, v in antigo.items():
        if k not in bruto:
            bruto[k] = v
    if novo["bruto"].get("zay_fc_trocada") and "heartRateData" in antigo:
        bruto["heartRateData"] = antigo["heartRateData"]
        bruto["heartRateRecovery"] = antigo.get("heartRateRecovery", bruto.get("heartRateRecovery"))
    saida = dict(novo, bruto=bruto)
    for c in _COLUNAS_TREINO:
        if saida.get(c) is None and antigo_linha.get(c) is not None:
            saida[c] = antigo_linha[c]
    rota = bruto.get("route")
    saida["pontos_rota"] = len(rota) if isinstance(rota, list) else 0
    return saida


def contagens(lote):
    return {"amostras": len(lote["amostras"]),
            "metricas": len({a["metrica"] for a in lote["amostras"]}),
            "noites_sono": len(lote["sono_noites"]),
            "segmentos_sono": len(lote["sono_segmentos"]),
            "treinos": len(lote["treinos"]),
            "eventos": len(lote["eventos"]),
            "avisos": len(lote["avisos"])}
