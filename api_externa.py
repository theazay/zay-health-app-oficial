# -*- coding: utf-8 -*-
"""
Zay Health — API externa OPCIONAL (desligada por padrão)
========================================================

Irmã do `api_externa.py` do Zay finanças e do Zay Timesheet, mesma filosofia:
existe só para quem quiser falar com o app de fora da janela dele — hoje o bot
do Discord do zay-hub, que avisa a hora de beber água e anota o copo pelo
celular.

DESLIGADA POR PADRÃO
--------------------
O `servidor.py` só importa este arquivo quando o `health-config.json` traz:

    { "api_externa": true }

Sem essa linha, o módulo nunca é carregado e as rotas devolvem o 404 de sempre.

É A SEGUNDA EXCEÇÃO À REGRA Nº 1, E É ESTREITA
----------------------------------------------
"Dados de saúde não saem desta máquina." A primeira exceção é a IA opcional;
esta é a segunda, decidida pelo dono em 30/11/2026: o Hub manda para o Discord
o AVISO DE ÁGUA. Por isso esta API só fala de ÁGUA, e só em números:

    quanto foi bebido no dia, a meta, quanto falta, os lançamentos (hora e ml)

Nada de peso, sono, frequência, treino ou refeição sai por aqui — nem o peso
que entra na conta da meta, nem os minutos de exercício: a resposta leva só o
resultado (`metaMl`, e `extraMl` quando o treino somou). Rota nova que devolva
outra coisa NÃO cabe neste arquivo sem o dono decidir de novo.

Continua valendo a regra nº 6: só 127.0.0.1 com Host local. Quem liga a flag
não abre nada para a rede — o Hub roda nesta mesma máquina.

Contrato
--------
GET  /api/agua[?dia=2026-11-30]
    → 200 {"ok":true, "dia", "bebidoMl", "metaMl", "faltaMl", "baseMl",
           "extraMl", "modo", "ultimo" ("14:10" ou null),
           "lancamentos":[{"id","hora","ml"}]}

POST /api/agua            {"ml": 250}          opcionais: dia, hora
    → 200 {"ok":true, "lancamento":{"id","dia","hora","ml"}, "resumo":{...}}

POST /api/agua/remover    {"id": "..."}
    → 200 {"ok":true, "removido":{...}, "resumo":{...}}
    Só por `id`, nunca por valor: desfazer é cirúrgico.

Os POST exigem o cabeçalho `X-Zay-Hub: 1` — o mesmo papel do `X-Zay-Painel`
das rotas da tela: página de site nenhum consegue pôr cabeçalho próprio sem
preflight, então um link malicioso aberto no navegador não anota água.

A META É PORT FIEL DO MOTOR
---------------------------
`meta_agua` e `peso_ate` repetem `metaAgua` e `pesoAte` de src/motor/diario.js
número a número (os casos de teste/diario.test.js estão em
teste/test_api_externa.py). Mudou a semântica de um, atualize o outro — senão o
Discord e a tela do app passam a discordar sobre a mesma garrafa.

O RITMO não é portado de propósito: "quanto já devia ter bebido a esta hora"
depende da janela do dia, que o motor tira das noites de sono. Quem decide a
hora de avisar é o Hub, pelo horário que o dono configurou lá.

Só biblioteca padrão.
"""
import json
import math
import secrets
import threading
from datetime import date, datetime

import diario

ROTAS_GET = ("/api/agua",)
ROTAS_POST = ("/api/agua", "/api/agua/remover")
CABECALHO = "X-Zay-Hub"

# Ler, gravar e resumir na mesma tacada: o resumo que volta junto do
# lançamento tem que ser o de DEPOIS dele, não o de uma corrida.
_TRAVA = threading.Lock()


# ------------------------------- utilidades -------------------------------

def _finito(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _js_round(v):
    """Math.round do JS: half-up (o round() do Python é half-to-even)."""
    return math.floor(v + 0.5)


def _arred(v, passo):
    """`arred` do motor: Math.round(v / passo) * passo."""
    return int(_js_round(v / passo) * passo)


def _dia_valido(iso):
    try:
        return date.fromisoformat(str(iso)).isoformat() == str(iso)
    except ValueError:
        return False


# ------------------------------ meta de água ------------------------------

def peso_ate(dias, dia):
    """`pesoAte`: o último peso registrado até o dia (o `pesoKg` vem do app
    Saúde). → (kg, dia) ou None."""
    for d in sorted(dias or {}, reverse=True):
        if d > dia:
            continue
        p = (dias[d] or {}).get("pesoKg")
        if _finito(p):
            return p, d
    return None


def meta_agua(metas, dias, dia):
    """`metaAgua`: a meta de água do dia.

    Modo 'peso': ml/kg × peso + extra pelo exercício do dia (minutos do anel
    verde; a cada 30 min, `extraTreinoMl`). Modo 'fixa': o número do dono.
    → {metaMl, baseMl, extraMl, modo}. O peso e os minutos entram na conta e
    NÃO saem na resposta (ver o cabeçalho do arquivo)."""
    m = metas or {}
    if m.get("aguaModo") == "fixa":
        fixa = int(m.get("aguaFixaMl") or 3000)
        return {"metaMl": fixa, "baseMl": fixa, "extraMl": 0, "modo": "fixa"}
    if _finito(m.get("pesoKg")):
        kg = m["pesoKg"]
    else:
        achado = peso_ate(dias, dia)
        kg = achado[0] if achado else None
    ml_kg = m.get("aguaMlKg") or 35
    base = _arred(kg * ml_kg, 50) if kg is not None else 2500   # sem peso: 2,5 L de partida
    ex = ((dias or {}).get(dia) or {}).get("exercicioMin")
    ex = ex if _finito(ex) else 0
    extra_treino = m.get("extraTreinoMl")
    extra = _arred((ex / 30) * (500 if extra_treino is None else extra_treino), 50)
    return {"metaMl": base + extra, "baseMl": base, "extraMl": extra, "modo": "peso"}


# -------------------------------- o resumo --------------------------------

def resumo_do_dia(diario_lido, dias, dia):
    """O que o Hub mostra: bebido, meta e o que falta — e nada além de água."""
    lista = sorted((a for a in diario_lido.get("agua") or [] if a.get("dia") == dia),
                   key=lambda a: a.get("hora") or "")
    bebido = sum(int(a.get("ml") or 0) for a in lista)
    meta = meta_agua(diario_lido.get("metas"), dias, dia)
    return {
        "dia": dia,
        "bebidoMl": bebido,
        "metaMl": meta["metaMl"],
        "faltaMl": max(0, meta["metaMl"] - bebido),
        "baseMl": meta["baseMl"],
        "extraMl": meta["extraMl"],
        "modo": meta["modo"],
        "ultimo": lista[-1]["hora"] if lista else None,
        "lancamentos": [{"id": a.get("id"), "hora": a.get("hora"), "ml": a.get("ml")}
                        for a in lista],
    }


# --------------------------------- rotas ----------------------------------

def _corpo_json(corpo):
    try:
        p = json.loads((corpo or b"").decode("utf-8") or "{}")
    except (ValueError, UnicodeDecodeError):
        return None, (400, {"erro": "corpo não é JSON válido"})
    if not isinstance(p, dict):
        return None, (400, {"erro": "corpo deve ser um objeto JSON"})
    return p, None


def _agua(consulta, pasta_bancos, dias):
    iso = str((consulta.get("dia") or [""])[0]).strip() or date.today().isoformat()
    if not _dia_valido(iso):
        return 400, {"erro": "parâmetro 'dia' deve ser AAAA-MM-DD"}
    saida = {"ok": True}
    saida.update(resumo_do_dia(diario.ler(pasta_bancos), dias(), iso))
    return 200, saida


def _lancar(corpo, pasta_bancos, dias):
    p, erro = _corpo_json(corpo)
    if erro:
        return erro
    agora = datetime.now()
    iso = p.get("dia") if p.get("dia") not in (None, "") else agora.date().isoformat()
    if not _dia_valido(iso):
        return 400, {"erro": "campo 'dia' deve ser uma data AAAA-MM-DD"}
    hora = p.get("hora") if p.get("hora") not in (None, "") else agora.strftime("%H:%M")
    # O id nasce aqui: é ele que o Hub guarda para o Desfazer achar ESTE copo.
    novo = {"id": secrets.token_hex(8), "dia": iso, "hora": hora, "ml": p.get("ml")}
    with _TRAVA:
        try:
            lido = diario.agir(pasta_bancos, "agua", novo)     # valida campo a campo
        except ValueError as e:
            return 400, {"erro": str(e)}
        gravado = next((a for a in lido["agua"] if a["id"] == novo["id"]), None)
        resumo = resumo_do_dia(lido, dias(), iso)
    return 200, {"ok": True,
                 "lancamento": {"id": novo["id"], "dia": iso, "hora": hora,
                                "ml": (gravado or novo)["ml"]},
                 "resumo": resumo}


def _remover(corpo, pasta_bancos, dias):
    """Desfaz UM lançamento — o que o cliente acabou de fazer. Só por `id`."""
    p, erro = _corpo_json(corpo)
    if erro:
        return erro
    alvo_id = p.get("id")
    if not isinstance(alvo_id, str) or not alvo_id.strip():
        return 400, {"erro": "campo 'id' é obrigatório"}
    with _TRAVA:
        alvo = next((a for a in diario.ler(pasta_bancos)["agua"] if a["id"] == alvo_id), None)
        if alvo is None:
            return 404, {"erro": "não achei esse lançamento de água — ele já saiu, "
                                 "ou foi apagado no app"}
        try:
            lido = diario.agir(pasta_bancos, "apagar-agua", {"id": alvo_id})
        except ValueError as e:
            return 400, {"erro": str(e)}
        resumo = resumo_do_dia(lido, dias(), alvo["dia"])
    return 200, {"ok": True, "removido": alvo, "resumo": resumo}


def tratar(comando, rota, consulta, corpo, pasta_bancos, dias):
    """(codigo, objeto) — o servidor só chama isto com a api_externa ligada.

    `dias` é uma FUNÇÃO que devolve os dias do retrato (`{iso: {pesoKg,
    exercicioMin, ...}}`): só é chamada quando a conta da meta precisa, e o
    servidor a responde do cache que a tela já usa."""
    if comando == "GET" and rota == "/api/agua":
        return _agua(consulta, pasta_bancos, dias)
    if comando == "POST" and rota == "/api/agua":
        return _lancar(corpo, pasta_bancos, dias)
    if comando == "POST" and rota == "/api/agua/remover":
        return _remover(corpo, pasta_bancos, dias)
    return 404, {"erro": "nao encontrado"}
