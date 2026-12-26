"""A IA opcional: explica em texto o alerta do corpo e o dia do diário. Cada pessoa usa a PRÓPRIA chave.

- DESLIGADA por padrão. Ter chave não liga: ligar é uma escolha à parte, anotada no histórico da conta.
- A chave mora no diario.db da pessoa, que é cifrado com a chave só dela (cofre.py). Sai do servidor apenas no pedido ao
  provedor que ela escolheu; a tela recebe só os 4 últimos caracteres, e o "Baixar tudo" não a leva.
- Vai só um RESUMO em números, reconstruído aqui campo a campo: nada de nome, texto livre nem medida bruta. Nos botões de explicar, o
  navegador não escreve o pedido. A resposta é texto para ler; nada dela entra no banco.
- Os agentes (agentes.py) também saem por aqui, em `agente`. Dos DADOS do app vai só o resultado das consultas de
  agentes_app.py: só números, conferidos campo a campo lá, e um a um só para quem aceitou o termo que fala disso. Vai também o que a pessoa ESCREVE ao agente (a
  mensagem na conversa, com as últimas como contexto, a descrição de um rascunho e o pedido do agente): é texto dela, e o
  termo avisa. Vale a mesma escolha da pessoa, conferida na hora de cada pedido.
- Os endereços são fixos: provedor com endereço livre deixaria uma conta usar o servidor para bater em outras máquinas.
"""
import json
import math
import re

import httpx

from . import VERSAO
from .motor import diario

TIMEOUT = 60
MAX_TOKENS = 1024
MAX_TOKENS_OPENAI = 4096                  # modelos que raciocinam gastam o teto pensando
MAX_TEXTO = 2400
AJUSTE = "ia"

# provedor -> (nome na tela, formato, endereço, modelo padrão, outros modelos)
PERFIS = {
    "anthropic": ("Anthropic (Claude)", "anthropic", "https://api.anthropic.com", "claude-sonnet-5-5", ["claude-opus-5-5", "claude-haiku-5-5"]),
    "openai": ("OpenAI", "openai", "https://api.openai.com/v1", "gpt-4o-mini", ["gpt-4o"]),
    "gemini": ("Google Gemini", "openai", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash-lite", ["gemini-2.0-flash"]),
    "deepseek": ("DeepSeek", "openai", "https://api.deepseek.com", "deepseek-v4-pro", ["deepseek-v4-flash"]),
    "openrouter": ("OpenRouter", "openai", "https://openrouter.ai/api/v1", "", []),
}


class ErroIA(Exception):
    """O texto vai para a tela: nunca leva chave nem a resposta crua do provedor."""


SINAIS_VALIDOS = {"FC em repouso", "HRV", "Temperatura do pulso", "Respiração dormindo",
                  "Oxigênio no sangue"}
NIVEIS_VALIDOS = {"calmo", "atencao", "alto", "semDados"}

SYSTEM = (
    "Você explica o \"alerta do corpo\" do Zay Health, um app pessoal que lê os dados de um "
    "Apple Watch. O app compara 5 sinais com o NORMAL da própria pessoa (mediana dos 28 dias "
    "anteriores) e calcula uma chance de o corpo estar combatendo algo (infecção começando, "
    "cansaço acumulado). Você recebe só um resumo em JSON: cada sinal com o valor do dia, o "
    "normal, quantos desvios ele está do normal e o lado que preocupa; a chance e o nível do "
    "dia; a chance dos 7 dias anteriores e as marcas da pessoa (\"mal\"/\"bem\").\n"
    "Escreva em português do Brasil, em até 6 frases curtas, sem markdown, sem listas:\n"
    "1) o que os sinais mostram juntos (cite os que mais saíram do normal, com os números);\n"
    "2) o que costuma explicar esse padrão (ex.: infecção começando, noite ruim, álcool, calor, "
    "treino forte) — como possibilidades, nunca como certeza;\n"
    "3) uma ou duas atitudes simples para hoje (descanso, água, observar sintomas).\n"
    "Regras: NÃO é diagnóstico e você não é médico — se a chance for alta ou houver oxigênio "
    "baixo (abaixo de 92%), diga para procurar atendimento se houver febre, falta de ar ou "
    "piora. Não invente números que não estão no resumo e não mude a chance calculada. Se os "
    "sinais estão no normal, diga isso em poucas palavras."
)

TIPOS_REFEICAO = {"cafe", "almoco", "lanche", "jantar", "ceia", "outro"}
PADROES_VALIDOS = {"jantar-tarde", "agua-baixa", "noite-pesada"}

SYSTEM_DIARIO = (
    "Você comenta o diário de alimentação e água do Zay Health, um app pessoal que também lê "
    "os dados de um Apple Watch. Você recebe só um resumo em JSON do dia: a água bebida e a "
    "meta (ml), quanto já deveria ter bebido até a hora do resumo, as refeições (tipo, hora, "
    "porção leve/normal/pesado, qualidade 1–5 que a própria pessoa deu e, se ela detalhou, as "
    "calorias), os totais do dia, a meta de calorias se houver, o sono da noite (horas e a "
    "hora de deitar de costume), o nível do \"alerta do corpo\" e os PADRÕES que o app achou "
    "no histórico dela (ex.: noites depois de jantar tarde têm HRV menor) com os números e "
    "quantos dias entraram na conta.\n"
    "Escreva em português do Brasil, em até 6 frases curtas, sem markdown, sem listas:\n"
    "1) como o dia está em relação às metas (água e, se houver, calorias), com os números;\n"
    "2) uma ou duas atitudes concretas para o resto do dia (ex.: quanto beber e até quando, "
    "jantar mais cedo ou mais leve) — usando os padrões dela quando houver;\n"
    "3) se o alerta do corpo estiver em atenção ou alto, reforce hidratação e refeições leves.\n"
    "Regras: você não é nutricionista nem médico e isto não é prescrição de dieta; padrões do "
    "histórico são correlação, não causa. Não invente números que não estão no resumo."
)


# ------------------------------------------------------------ escolhas ---

def _ler(p):
    a = diario.ler_ajuste(p, AJUSTE, {})
    return {"ligada": a.get("ligada") is True, "provedor": a.get("provedor") if a.get("provedor") in PERFIS else "",
            "modelos": a.get("modelos") or {}, "chaves": a.get("chaves") or {}}


def estado(p):
    """O que a tela pode saber: nunca a chave."""
    a = _ler(p)
    ativo = a["provedor"]
    modelo = a["modelos"].get(ativo) or (PERFIS[ativo][3] if ativo else "")
    return {"ligada": a["ligada"], "ativo": ativo or None, "modelo": modelo or None,
            "configurada": bool(ativo and modelo and a["chaves"].get(ativo)),
            "provedorRotulo": PERFIS[ativo][0] if ativo else None,
            "perfis": [{"id": k, "rotulo": r, "modeloPadrao": m, "modelo": a["modelos"].get(k) or m, "modelos": [x for x in [m, *outros] if x],
                        "final": a["chaves"][k][-4:] if a["chaves"].get(k) else None, "ativo": k == ativo}
                       for k, (r, _, _, m, outros) in PERFIS.items()]}


def mudar(p, acao, d):
    """ligar {ligada} | provedor {provedor} | modelo {provedor, modelo} | chave {provedor, chave} (vazia apaga)."""
    with p.trava:
        a = _ler(p)
        if acao == "ligar":
            if not isinstance(d.get("ligada"), bool):
                raise ValueError("ligada deve ser true ou false")
            a["ligada"] = d["ligada"]
        else:
            prov = d.get("provedor")
            if not isinstance(prov, str) or prov not in PERFIS:
                raise ValueError("provedor desconhecido")
            if acao == "provedor":
                a["provedor"] = prov
            elif acao == "modelo":
                m = str(d.get("modelo") or "").strip()
                if m and not re.fullmatch(r"[A-Za-z0-9._:/-]{1,120}", m):
                    raise ValueError("nome de modelo inválido")
                a["modelos"] = {**a["modelos"], prov: m}
            elif acao == "chave":
                c = str(d.get("chave") or "").strip()
                if c and not re.fullmatch(r"[!-~]{12,400}", c):
                    raise ValueError("isso não parece uma chave: confira se copiou inteira, sem espaço")
                a["chaves"] = {k: v for k, v in {**a["chaves"], prov: c}.items() if v}
                if c and not a["chaves"].get(a["provedor"]):
                    a["provedor"] = prov                     # a primeira chave já escolhe o provedor dela
            else:
                raise ValueError("ação desconhecida")
        diario.gravar_ajuste(p, AJUSTE, a)
    return estado(p)


# -------------------------------------------------------------- resumo ---

def _num(v, nome, minimo=-1e6, maximo=1e6):
    if v is None:
        return None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) \
            or not minimo <= v <= maximo:
        raise ValueError(f"resumo: {nome} fora do formato")
    return round(float(v), 2)


def validar_resumo(r):
    """Reconstrói o resumo SÓ com os campos conhecidos (o resto é descartado). Texto
    livre não passa: nomes de sinal e níveis vêm de listas fechadas."""
    if not isinstance(r, dict):
        raise ValueError("resumo ausente")
    dia = r.get("dia")
    if not isinstance(dia, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", dia):
        raise ValueError("resumo: dia inválido")
    nivel = r.get("nivel")
    if nivel not in NIVEIS_VALIDOS:
        raise ValueError("resumo: nível inválido")
    sinais = []
    for s in (r.get("sinais") or [])[:5]:
        if not isinstance(s, dict) or s.get("sinal") not in SINAIS_VALIDOS:
            raise ValueError("resumo: sinal desconhecido")
        sinais.append({
            "sinal": s["sinal"],
            "unidade": {"FC em repouso": "bpm", "HRV": "ms", "Temperatura do pulso": "°C",
                        "Respiração dormindo": "rpm", "Oxigênio no sangue": "%"}[s["sinal"]],
            "hoje": _num(s.get("hoje"), "hoje"), "normal": _num(s.get("normal"), "normal"),
            "desvios": _num(s.get("desvios"), "desvios", -50, 50),
            "ladoQuePreocupa": "subir" if s.get("ladoQuePreocupa") == "subir" else "cair",
        })
    semana = []
    for d in (r.get("semanaAnterior") or [])[:7]:
        if not isinstance(d, dict) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(d.get("dia"))):
            raise ValueError("resumo: semana inválida")
        semana.append({"dia": d["dia"], "chance": _num(d.get("chance"), "chance", 0, 100),
                       "marca": d.get("marca") if d.get("marca") in ("mal", "bem") else None})
    return {"dia": dia, "chance": _num(r.get("chance"), "chance", 0, 100), "nivel": nivel,
            "sinais": sinais, "semanaAnterior": semana}


def _hora(v, nome):
    if v is None:
        return None
    if not (isinstance(v, str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v)):
        raise ValueError(f"resumo: {nome} inválida")
    return v


def validar_resumo_diario(r):
    """Como validar_resumo: só campos conhecidos, números e listas fechadas. O texto livre do
    diário (o que a pessoa comeu) NUNCA passa — nem que a tela mande."""
    if not isinstance(r, dict):
        raise ValueError("resumo ausente")
    dia = r.get("dia")
    if not isinstance(dia, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", dia):
        raise ValueError("resumo: dia inválido")
    ag = r.get("agua") if isinstance(r.get("agua"), dict) else {}
    agua = {"bebidoMl": _num(ag.get("bebidoMl"), "água bebida", 0, 20000),
            "metaMl": _num(ag.get("metaMl"), "meta de água", 0, 20000),
            "esperadoAteAgoraMl": _num(ag.get("esperadoAteAgoraMl", 0), "água esperada", 0, 20000)}
    refeicoes = []
    for m in (r.get("refeicoes") or [])[:12]:
        if not isinstance(m, dict) or m.get("tipo") not in TIPOS_REFEICAO:
            raise ValueError("resumo: refeição inválida")
        refeicoes.append({
            "tipo": m["tipo"], "hora": _hora(m.get("hora"), "hora"),
            "porcao": m.get("porcao") if m.get("porcao") in ("leve", "normal", "pesado") else None,
            "qualidade": _num(m["qualidade"], "qualidade", 1, 5) if m.get("qualidade") is not None else None,
            "kcal": _num(m["kcal"], "kcal", 0, 20000) if m.get("kcal") is not None else None,
        })
    tot = r.get("totais") if isinstance(r.get("totais"), dict) else None
    totais = None
    if tot:
        totais = {k: _num(tot.get(k, 0), k, 0, 50000) for k in ("kcal", "prot", "carb", "gord")}
    padroes = []
    for pd in (r.get("padroes") or [])[:5]:
        if not isinstance(pd, dict) or pd.get("chave") not in PADROES_VALIDOS:
            raise ValueError("resumo: padrão desconhecido")
        padroes.append({"chave": pd["chave"],
                        "medida": pd.get("medida") if pd.get("medida") in ("HRV", "sono", "FC em repouso") else None,
                        "comPadrao": _num(pd.get("comPadrao"), "comPadrao"),
                        "semPadrao": _num(pd.get("semPadrao"), "semPadrao"),
                        "diasCom": _num(pd.get("diasCom"), "diasCom", 0, 5000),
                        "diasSem": _num(pd.get("diasSem"), "diasSem", 0, 5000)})
    sono = r.get("sono") if isinstance(r.get("sono"), dict) else {}
    return {
        "dia": dia, "hora": _hora(r.get("hora"), "hora"), "agua": agua, "refeicoes": refeicoes,
        "totais": totais,
        "kcalMeta": _num(r["kcalMeta"], "kcalMeta", 0, 20000) if r.get("kcalMeta") is not None else None,
        "sono": {"horas": _num(sono["horas"], "horas de sono", 0, 24) if sono.get("horas") is not None else None,
                 "deitarDeCostume": _hora(sono.get("deitarDeCostume"), "hora de deitar")},
        "alerta": r.get("alerta") if r.get("alerta") in NIVEIS_VALIDOS else None,
        "padroes": padroes,
    }


# ------------------------------------------------------------ o pedido ---

def _post(http, url, corpo, cabecalhos):
    try:
        r = http.post(url, json=corpo, headers={"User-Agent": f"ZayHealth/{VERSAO}", **cabecalhos}, timeout=TIMEOUT)
    except httpx.TimeoutException:
        raise ErroIA(f"a IA demorou mais de {TIMEOUT} segundos; tente de novo") from None
    except httpx.HTTPError:
        raise ErroIA("o servidor não conseguiu falar com a IA") from None
    if r.status_code in (401, 403):
        raise ErroIA("a IA recusou a chave: confira em Ajustes > IA")
    if r.status_code == 404:
        raise ErroIA("a IA não conhece esse modelo: confira em Ajustes > IA")
    if r.status_code in (402, 429):
        raise ErroIA("a sua conta na IA está sem saldo ou no limite de uso")
    if r.status_code != 200:
        raise ErroIA(f"a IA respondeu com erro ({r.status_code})")
    try:
        j = r.json()
    except ValueError:
        j = None
    if not isinstance(j, dict):
        raise ErroIA("a IA respondeu algo que não entendi")
    return j


def _completar(http, provedor, modelo, chave, system, usuario):
    return _pedir(http, provedor, modelo, chave, system, usuario)[0]


def _inteiro(v):
    return v if isinstance(v, int) and not isinstance(v, bool) and 0 <= v < 10 ** 9 else 0


MAX_TOKENS_AGENTE = 2048                  # o recado do agente precisa chegar inteiro: cortado, é erro


def _pedir(http, provedor, modelo, chave, system, usuario, inteira=False):
    """→ (texto, tokens de entrada, tokens de saída), os dois últimos como o provedor informou (0 se não informou).
    Com `inteira`, resposta que o provedor cortou no teto vira erro em vez de texto pela metade."""
    _, formato, base, _, _ = PERFIS[provedor]
    if formato == "anthropic":
        r = _post(http, base + "/v1/messages", {"model": modelo, "max_tokens": MAX_TOKENS_AGENTE if inteira else MAX_TOKENS, "system": system,
                                                "messages": [{"role": "user", "content": usuario}]},
                  {"x-api-key": chave, "anthropic-version": "2023-06-01"})
        if r.get("stop_reason") == "refusal":
            raise ErroIA("a IA preferiu não responder")
        cortada = r.get("stop_reason") == "max_tokens"
        partes, uso = r.get("content"), r.get("usage") if isinstance(r.get("usage"), dict) else {}
        entrada, saida = _inteiro(uso.get("input_tokens")), _inteiro(uso.get("output_tokens"))
    else:
        corpo = {"model": modelo, "max_tokens": MAX_TOKENS_OPENAI, "temperature": 0.3,
                 "messages": [{"role": "system", "content": system}, {"role": "user", "content": usuario}]}
        if provedor == "deepseek":
            corpo["thinking"] = {"type": "disabled"}
        r = _post(http, base + "/chat/completions", corpo, {"Authorization": f"Bearer {chave}"})
        escolhas = r.get("choices") or [{}]
        cortada = escolhas[0].get("finish_reason") == "length"
        partes, uso = (escolhas[0].get("message") or {}).get("content"), r.get("usage") if isinstance(r.get("usage"), dict) else {}
        entrada, saida = _inteiro(uso.get("prompt_tokens")), _inteiro(uso.get("completion_tokens"))
    if isinstance(partes, list):
        partes = "".join(str(b.get("text") or "") for b in partes if isinstance(b, dict))
    texto = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", str(partes or "")).strip()
    if not texto:
        raise ErroIA("a IA devolveu uma resposta vazia")
    if inteira and (cortada or len(texto) > MAX_TEXTO):
        raise ErroIA("a resposta da IA veio cortada")
    return (texto if len(texto) <= MAX_TEXTO else texto[:MAX_TEXTO].rsplit(" ", 1)[0] + "…"), entrada, saida


def agente(http, p, system, usuario):
    """Um pedido do motor dos agentes. A escolha da pessoa é conferida AQUI, na hora: desligou, não sai mais nada."""
    if not _ler(p)["ligada"]:
        raise ErroIA("a IA está desligada: ligue em Ajustes > IA")
    texto, entrada, saida = _pedir(http, *_com_chave(p), system, usuario, inteira=True)
    # provedor que não conta os tokens: estimativa por tamanho, para o teto do mês não ficar de enfeite
    return {"texto": texto, "entrada": entrada or (len(system) + len(usuario)) // 3, "saida": saida or len(texto) // 3}


def _com_chave(p):
    a, e = _ler(p), estado(p)
    if not e["configurada"]:
        raise ErroIA("falta a chave: configure em Ajustes > IA")
    return e["ativo"], e["modelo"], a["chaves"][e["ativo"]]


def testar(http, p):
    """Confere chave e modelo com um pedido mínimo, sem dado nenhum da pessoa."""
    _completar(http, *_com_chave(p), "Responda só com a palavra ok.", "Teste de conexão.")
    return {"ok": True}


def explicar(http, p, tipo, resumo):
    if not _ler(p)["ligada"]:
        raise ErroIA("a IA está desligada: ligue em Ajustes > IA")
    provedor, modelo, chave = _com_chave(p)
    if tipo == "diario":
        limpo, system = validar_resumo_diario(resumo), SYSTEM_DIARIO
    else:
        limpo, system = validar_resumo(resumo), SYSTEM
    return {"texto": _completar(http, provedor, modelo, chave, system, "Resumo do dia (JSON):\n" + json.dumps(limpo, ensure_ascii=False)),
            "provedor": provedor, "modelo": modelo}
