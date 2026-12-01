# -*- coding: utf-8 -*-
"""
Zay Health — a IA do app (explicar o alerta do corpo)
=====================================================
Um uso só, opcional e DESLIGADO por padrão: o botão "Explicar com IA" do
alerta manda o RESUMO do dia (os 5 sinais contra o normal + a chance dos 7
dias anteriores, já arredondados pela conta local) e recebe de volta um texto
curto em pt-BR. Pedido do dono em 15/11/2026: "a possibilidade de integrar o
app com IA assim como os outros".

Regras da família (Timesheet docs/IA.md, Track ia.py) + as do Health:
- a IA NUNCA mexe em número: devolve texto; a chance e o nível são os da conta
  local (src/motor/alerta.js), e nada do que ela diz entra no banco;
- desligada por padrão e degrada para nada: sem chave ou sem ligar, o alerta
  funciona igual e a tela só diz "IA desligada";
- EXCEÇÃO à regra nº 1 ("dados de saúde não saem desta máquina"), só com o
  dono ligando a chave em Sistema: com a IA ligada, o resumo vai ao provedor
  escolhido. Com o Ollama, nada sai do computador;
- o servidor valida o resumo campo a campo (só números e os nomes de sinal
  conhecidos) e monta o prompt ele mesmo — o navegador não escreve prompt;
- a chave mora no Gerenciador de Credenciais do Windows ("Zay Health/<VAR>"),
  nunca no disco em texto, nunca no log, nunca na resposta (só a máscara).

Python puro (urllib/ctypes), como o resto do receptor. Dois formatos de
transporte bastam: o nativo da Anthropic e o chat/completions dos outros.
"""
import ctypes
import json
import math
import os
import re
import socket
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

VERSAO_ANTHROPIC = "2023-06-01"
USER_AGENT = "ZayHealth/1.3.5 (app pessoal)"
TIMEOUT = 60
MAX_TOKENS = 1024
MAX_TOKENS_OPENAI = 4096        # modelos que raciocinam gastam o teto pensando
MAX_TEXTO = 2400                # a resposta que volta para a tela (caracteres)

# provedor -> (formato, base_url, variável da chave, modelo padrão)
PERFIS = {
    "anthropic": ("anthropic", "https://api.anthropic.com", "ANTHROPIC_API_KEY", "claude-sonnet-5-5"),
    "deepseek": ("openai", "https://api.deepseek.com", "DEEPSEEK_API_KEY", "deepseek-v4-pro"),
    "openai": ("openai", "https://api.openai.com/v1", "OPENAI_API_KEY", "gpt-4o-mini"),
    "gemini": ("openai", "https://generativelanguage.googleapis.com/v1beta/openai",
               "GEMINI_API_KEY", "gemini-2.0-flash-lite"),
    "openrouter": ("openai", "https://openrouter.ai/api/v1", "OPENROUTER_API_KEY", None),
    "ollama": ("openai", "http://localhost:11434/v1", "OLLAMA_API_KEY", None),
}
ROTULOS = {
    "anthropic": "Anthropic (Claude)", "deepseek": "DeepSeek", "openai": "OpenAI",
    "gemini": "Google Gemini", "openrouter": "OpenRouter", "ollama": "Ollama (local)",
}
MODELOS_SUGERIDOS = {
    "anthropic": ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
    "deepseek": ["deepseek-v4-pro", "deepseek-v4-flash"],
    "openai": ["gpt-4o-mini", "gpt-4o"],
    "gemini": ["gemini-2.0-flash-lite", "gemini-2.0-flash"],
}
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

_ESTADO = {"casa": None}


# ------------------------------------------------------------ preferências ---

def configurar(casa):
    """Onde moram ia.json (escolhas da tela) e a reserva de chaves fora do Windows."""
    _ESTADO["casa"] = Path(casa)


def _arq_pref():
    if not _ESTADO["casa"]:
        raise RuntimeError("ia.configurar(casa) não foi chamado")
    return _ESTADO["casa"] / "ia.json"


def preferencias():
    """{ligada, provedor, modelo} — ia.json na casa; ausente = tudo desligado."""
    try:
        p = json.loads(_arq_pref().read_text(encoding="utf-8"))
        if not isinstance(p, dict):
            p = {}
    except (OSError, ValueError):
        p = {}
    return {"ligada": p.get("ligada") is True,
            "provedor": p.get("provedor") if p.get("provedor") in PERFIS else "",
            "modelo": str(p.get("modelo") or "")}


def _gravar_pref(**mudanca):
    p = preferencias()
    p.update(mudanca)
    arq = _arq_pref()
    arq.parent.mkdir(parents=True, exist_ok=True)
    tmp = arq.with_name(f"ia.json.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(p, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(arq)
    return p


# ------------------------------------------------------- cofre de chaves ---
# Gerenciador de Credenciais do Windows, credencial genérica "Zay Health/<VAR>"
# (o mesmo esquema do Finance: chaves_ia.py). Fora do Windows (testes), um JSON
# na casa — ZAY_CHAVES_SEM_WINDOWS=1 força a reserva também no Windows.
PREFIXO = "Zay Health/"


def _windows():
    return os.name == "nt" and not os.environ.get("ZAY_CHAVES_SEM_WINDOWS")


if os.name == "nt":
    from ctypes import wintypes

    class _CREDENTIALW(ctypes.Structure):
        _fields_ = [
            ("Flags", wintypes.DWORD), ("Type", wintypes.DWORD),
            ("TargetName", wintypes.LPWSTR), ("Comment", wintypes.LPWSTR),
            ("LastWritten", wintypes.FILETIME), ("CredentialBlobSize", wintypes.DWORD),
            ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)), ("Persist", wintypes.DWORD),
            ("AttributeCount", wintypes.DWORD), ("Attributes", ctypes.c_void_p),
            ("TargetAlias", wintypes.LPWSTR), ("UserName", wintypes.LPWSTR),
        ]

    def _advapi():
        return ctypes.WinDLL("advapi32", use_last_error=True)

    def _ler_windows(nome):
        ponteiro = ctypes.POINTER(_CREDENTIALW)()
        advapi = _advapi()
        if not advapi.CredReadW(PREFIXO + nome, 1, 0, ctypes.byref(ponteiro)):
            return ""
        try:
            cred = ponteiro.contents
            blob = ctypes.string_at(cred.CredentialBlob, cred.CredentialBlobSize) \
                if cred.CredentialBlobSize else b""
        finally:
            advapi.CredFree(ponteiro)
        try:
            texto = blob.decode("utf-16-le")
            if "\x00" not in texto:
                return texto.strip()
        except UnicodeDecodeError:
            pass
        return blob.decode("utf-8", errors="ignore").strip()

    def _gravar_windows(nome, valor):
        blob = valor.encode("utf-16-le")
        buf = (ctypes.c_byte * len(blob)).from_buffer_copy(blob)
        cred = _CREDENTIALW()
        cred.Type = 1                       # CRED_TYPE_GENERIC
        cred.TargetName = PREFIXO + nome
        cred.Comment = "chave de IA guardada pelo Zay Health"
        cred.CredentialBlobSize = len(blob)
        cred.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte))
        cred.Persist = 2                    # CRED_PERSIST_LOCAL_MACHINE
        cred.UserName = "zay"
        if not _advapi().CredWriteW(ctypes.byref(cred), 0):
            raise OSError(ctypes.get_last_error(), "CredWriteW falhou")

    def _apagar_windows(nome):
        if not _advapi().CredDeleteW(PREFIXO + nome, 1, 0):
            erro = ctypes.get_last_error()
            if erro != 1168:                # ERROR_NOT_FOUND: já não existia
                raise OSError(erro, "CredDeleteW falhou")


def _arq_reserva():
    return _arq_pref().with_name("chaves-ia.json")


def _reserva():
    try:
        d = json.loads(_arq_reserva().read_text(encoding="utf-8"))
        return {k: str(v) for k, v in d.items() if v} if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def ler_chave(var):
    """Cofre do app > variável de ambiente. Nunca logar o retorno."""
    try:
        do_cofre = _ler_windows(var) if _windows() else _reserva().get(var, "")
    except Exception:  # noqa: BLE001 — cofre indisponível: segue pelo ambiente
        do_cofre = ""
    return (do_cofre or os.environ.get(var) or "").strip()


def guardar_chave(provedor, chave):
    """Grava (ou, com chave vazia, apaga) a chave do provedor no cofre."""
    if provedor not in PERFIS or provedor == "ollama":
        raise ValueError("provedor sem chave para guardar")
    var = PERFIS[provedor][2]
    chave = str(chave or "").strip()
    if chave and (not chave.isascii() or len(chave) > 400 or any(c.isspace() for c in chave)):
        raise ValueError("a chave tem caractere estranho (acento ou espaço?) — confira o que foi colado")
    if _windows():
        if chave:
            _gravar_windows(var, chave)
        else:
            _apagar_windows(var)
    else:
        r = _reserva()
        if chave:
            r[var] = chave
        else:
            r.pop(var, None)
        _arq_reserva().parent.mkdir(parents=True, exist_ok=True)
        _arq_reserva().write_text(json.dumps(r, indent=1), encoding="utf-8")
    return listar_perfis()


def mascara(valor):
    valor = str(valor or "")
    return ("••••" + valor[-4:]) if len(valor) > 4 else ("••••" if valor else "")


# ------------------------------------------------------------------ perfil ---

def perfil():
    """{provedor, formato, base_url, modelo, chave} ou None (sem provedor com chave).
    NÃO olha o "ligada": isso é decisão de `explicar`. Nunca exponha o retorno."""
    pref = preferencias()
    nome = pref["provedor"]
    if not nome:
        nome = next((n for n in PERFIS if n != "ollama" and ler_chave(PERFIS[n][2])), "")
    if not nome:
        return None
    formato, base, var, modelo_padrao = PERFIS[nome]
    chave = ler_chave(var) or ("ollama" if nome == "ollama" else "")
    modelo = pref["modelo"] or modelo_padrao
    if not chave or not base or not modelo:
        return None
    return {"provedor": nome, "formato": formato, "base_url": base.rstrip("/"),
            "modelo": modelo, "chave": chave}


def listar_perfis():
    """O catálogo para Sistema · IA: rótulos, modelo, host, o NOME da variável e a
    máscara da chave — nunca a chave, nunca a URL inteira."""
    pref = preferencias()
    ativo = perfil()
    nome_ativo = ativo["provedor"] if ativo else (pref["provedor"] or None)
    saida = []
    for nome, (formato, base, var, modelo_padrao) in PERFIS.items():
        chave = ler_chave(var)
        eh = nome == nome_ativo
        saida.append({
            "id": nome, "rotulo": ROTULOS[nome], "formato": formato,
            "modelo": (pref["modelo"] if eh and pref["modelo"] else modelo_padrao),
            "modeloPadrao": modelo_padrao, "modelos": MODELOS_SUGERIDOS.get(nome, []),
            "host": urlparse(base).hostname, "chaveEnv": var,
            "chaveOk": bool(chave) or nome == "ollama", "mascara": mascara(chave),
            "ativo": eh,
        })
    return {"perfis": saida, "ativo": nome_ativo, "ligada": pref["ligada"],
            "configurada": bool(ativo), "modelo": ativo["modelo"] if ativo else None,
            "provedorRotulo": ROTULOS.get(nome_ativo) if nome_ativo else None}


def gravar_ligada(ligada):
    if not isinstance(ligada, bool):
        raise ValueError("ligada deve ser true ou false")
    _gravar_pref(ligada=ligada)
    return listar_perfis()


def gravar_selecao(nome):
    nome = str(nome or "").strip().lower()
    if nome not in PERFIS:
        raise ValueError(f"provedor desconhecido: {nome}")
    _gravar_pref(provedor=nome, modelo="")       # trocar de provedor volta ao modelo padrão dele
    return listar_perfis()


def gravar_modelo(modelo):
    modelo = str(modelo or "").strip()
    if modelo and not re.fullmatch(r"[A-Za-z0-9._:/-]{1,120}", modelo):
        raise ValueError("nome de modelo inválido")
    _gravar_pref(modelo=modelo)
    return listar_perfis()


# --------------------------------------------------------------- resumo -----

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


# ------------------------------------------------------------ transporte ---

def _post(url, corpo, cabecalhos):
    dados = json.dumps(corpo).encode("utf-8")
    cab = {"Content-Type": "application/json", "Accept": "application/json",
           "User-Agent": USER_AGENT, **cabecalhos}
    req = urllib.request.Request(url, data=dados, headers=cab, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise RuntimeError("a IA recusou a chave — confira em Sistema · IA")
        if e.code == 429:
            raise RuntimeError("a IA está com limite de uso estourado — tente daqui a pouco")
        raise RuntimeError(f"a IA respondeu HTTP {e.code}")
    except (TimeoutError, socket.timeout):
        raise RuntimeError(f"a IA demorou mais de {TIMEOUT} s")
    except urllib.error.URLError as e:
        if isinstance(e.reason, (TimeoutError, socket.timeout)):
            raise RuntimeError(f"a IA demorou mais de {TIMEOUT} s")
        raise RuntimeError(f"a IA não respondeu ({e.reason})")


def _completar(p, system, usuario):
    if p["formato"] == "anthropic":
        corpo = {"model": p["modelo"], "max_tokens": MAX_TOKENS, "system": system,
                 "messages": [{"role": "user", "content": usuario}]}
        resp = _post(p["base_url"] + "/v1/messages", corpo,
                     {"x-api-key": p["chave"], "anthropic-version": VERSAO_ANTHROPIC})
        if resp.get("stop_reason") == "refusal":
            raise RuntimeError("a IA recusou o pedido")
        return "".join(b.get("text", "") for b in resp.get("content") or [] if b.get("type") == "text")
    corpo = {"model": p["modelo"], "max_tokens": MAX_TOKENS_OPENAI, "temperature": 0.3,
             "messages": [{"role": "system", "content": system}, {"role": "user", "content": usuario}]}
    if p["provedor"] == "deepseek":
        corpo["thinking"] = {"type": "disabled"}
    resp = _post(p["base_url"] + "/chat/completions", corpo, {"Authorization": f"Bearer {p['chave']}"})
    escolhas = resp.get("choices") or []
    conteudo = ((escolhas[0].get("message") or {}).get("content")) if escolhas else None
    if isinstance(conteudo, list):
        conteudo = "".join(b.get("text", "") for b in conteudo if isinstance(b, dict))
    return conteudo or ""


def explicar(resumo, completar=None, tipo="alerta"):
    """O texto da IA sobre o resumo do dia (tipo 'alerta' ou 'diario'). Recusa se a IA não
    estiver LIGADA."""
    if not preferencias()["ligada"]:
        raise PermissionError("a IA está desligada — ligue em Sistema · IA")
    p = perfil()
    if not p:
        raise RuntimeError("IA sem provedor com chave — configure em Sistema · IA")
    if tipo == "diario":
        limpo, system = validar_resumo_diario(resumo), SYSTEM_DIARIO
    else:
        limpo, system = validar_resumo(resumo), SYSTEM
    usuario = "Resumo do dia (JSON):\n" + json.dumps(limpo, ensure_ascii=False)
    texto = (completar or _completar)(p, system, usuario)
    texto = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", str(texto or "")).strip()
    if not texto:
        raise RuntimeError("a IA devolveu resposta vazia")
    if len(texto) > MAX_TEXTO:
        texto = texto[:MAX_TEXTO].rsplit(" ", 1)[0] + "…"
    return {"texto": texto, "provedor": p["provedor"], "modelo": p["modelo"]}
