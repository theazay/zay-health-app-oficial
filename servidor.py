# -*- coding: utf-8 -*-
"""
Zay Health — receptor local do Health Auto Export + a interface (build em dist/)

O Apple Watch não tem API na nuvem: os dados vivem no HealthKit do iPhone. O
app "Health Auto Export" (plano Premium) lê o HealthKit e faz POST de um JSON
para este servidor, na rede de casa. Aqui o envio é:

  1. autenticado por token (cabeçalho X-Zay-Token ou Authorization: Bearer);
  2. gravado BRUTO e comprimido em <casa>/dados/recebidos/ (a verdade — o banco
     é derivado) e respondido com 200 logo em seguida: o iOS dá ~30 s para a
     execução inteira e o app desiste da parte que demora mais de 60 s;
  3. traduzido para o SQLite <casa>/dados/saude.db por uma fila, na ordem de chegada.

<casa> fica FORA da pasta do projeto — por padrão %LOCALAPPDATA%\\ZayHealth —
porque o projeto mora no OneDrive e dado de saúde não sobe para nuvem. Para
mudar: variável de ambiente ZAY_HEALTH_CASA.

Sem dependências externas: só a biblioteca padrão do Python (3.8+).

Segurança (dados de saúde nunca saem desta máquina):
- Painel e API de leitura respondem SÓ a 127.0.0.1 E só com Host localhost/127.0.0.1
  (barra DNS rebinding); o painel sai com CSP estrita.
- Pela rede (só com "receptor_na_rede": true) atendem apenas o POST /hae (com
  token) e o pareamento /parear (com código de 6 dígitos do painel); endereço
  de fora da rede de casa é derrubado antes de ganhar thread.
- Encerrar o servidor é POST com o token (link de site nenhum derruba o receptor).

Uso:
  python servidor.py               sobe o receptor e abre o app
  python servidor.py --silencioso  sobe sem abrir o navegador
  python servidor.py reprocessar   reconstrói o saude.db a partir dos brutos
"""
import gzip
import hashlib
import hmac
import ipaddress
import json
import math
import os
import queue
import re
import secrets
import socket
import sqlite3
import sys
import threading
import time
import urllib.request
import webbrowser
import zlib
from collections import deque
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import backups
import banco_saude
import diario
import firewall
import ingestao
import ia
import inicio
import marcas
import painel
import retrato
import trava
import vinculo

VERSAO_APP = "1.5.0"
APP_ID = "zay-health"
# o aplicativo (launcher.py) pendura aqui: True quando o receptor mora no app (janela + bandeja),
# e a função que traz a janela para a frente (GET /api/janela — a 2ª instância chama)
APLICATIVO = False
MOSTRAR_JANELA = None
# o app está encerrando (bandeja/API): /api/vivo avisa a página antes de a porta sumir (padrão da família)
_ENCERRANDO = [False]


def marcar_encerrando():
    _ENCERRANDO[0] = True

ROTAS_RECEPTOR = ("/hae", "/api/receber/hae")
ROTA_PAREAR = "/parear"
ROTAS_IA_POST = ("/api/ia/ligar", "/api/ia/selecao", "/api/ia/modelo", "/api/ia/chave",
                 "/api/ia/explicar", "/api/ia/diario")
LIMITE_IA = 64 * 1024                  # o resumo do dia cabe com folga
# a interface (React, build em dist/): servida só a este PC, como o painel
ROTAS_APP_POST = ("/api/marcas", "/api/inicio", "/api/diario", "/api/tema", "/api/sistema/abrir")
LIMITE_APP = 512 * 1024                # marcas do alerta: milhares de dias cabem
# a API externa OPCIONAL (api_externa.py — só água, só números; hoje quem usa é o zay-hub):
# os nomes das rotas ficam aqui porque o módulo NÃO é importado com a flag desligada
ROTAS_EXTERNAS_GET = ("/api/agua",)
ROTAS_EXTERNAS_POST = ("/api/agua", "/api/agua/remover")
LIMITE_EXTERNA = 4 * 1024              # um copo d'água cabe em uma linha
PASTA_APP = Path(__file__).resolve().parent / "dist"
_RE_ARQUIVO_APP = re.compile(r"^/assets/[A-Za-z0-9._-]+$")
_TIPOS_APP = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
              ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml",
              ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json"}
_CSP_APP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "font-src 'self' data:; img-src 'self' data:; connect-src 'self'; "
            "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")

CONFIG_PADRAO = {
    "porta": 8810,
    "receptor_na_rede": True,
    "token": None,
    "limite_mb": 256,
    "agrupamento": "",
    # onde fica o banco (padrão da família: a chave "sqlite" do config). null = o padrão, em
    # <casa>\dados\saude.db; um caminho = lá (ex.: "D:/Databases/zay-health/saude.db"); o
    # diario.db mora ao lado. Mudou o caminho? No próximo início o banco atual é copiado para lá.
    "sqlite": None,
    # a API externa (api_externa.py): nasce DESLIGADA, como nos irmãos. true = o Zay Hub, nesta
    # mesma máquina, lê e anota a ÁGUA do diário (e manda o aviso de água para o Discord — a
    # segunda exceção à regra nº 1, decisão do dono em 30/11/2026). Lida no início: mexeu, reinicie.
    "api_externa": False,
    # (1.5) o endereço por onde se chega a este receptor de FORA da máquina, quando há um porteiro
    # com HTTPS na frente (o mini PC, pela Tailscale). Ex.: "https://zay.nome.ts.net:8810". É ele
    # que vai nos links do iPhone. null = só os endereços deste PC.
    "endereco_publico": None,
    # (1.5) o aplicativo deste PC vira só a JANELA de um Zay Health que mora em outro computador
    # (o mini PC): nada de receptor nem banco aqui. O mesmo formato do de cima. null = tudo aqui.
    "servidor_remoto": None,
}

# sem 0/o/1/l/i: o token pode ser digitado à mão no iPhone
_ALFABETO_TOKEN = "abcdefghjkmnpqrstuvwxyz23456789"
_REDE_TAILSCALE = ipaddress.ip_network("100.64.0.0/10")
MAX_FALHAS_POR_MINUTO = 10
MAX_CONEXOES = 32                      # teto de threads: conexão parada não esgota o processo
MAX_POR_APARELHO = 6                   # um aparelho da rede não ocupa todas as vagas
DESCARTE_MAXIMO = 1024 * 1024          # corpo pequeno recusado é lido antes de responder
DRENO_MAXIMO = 64 * 1024 * 1024        # depois de responder um erro, descarta até isto...
DRENO_SEGUNDOS = 5                     # ...ou até este tempo, o que vier primeiro
_CABECALHOS_SECRETOS = {"authorization", "x-zay-token", "cookie", "proxy-authorization"}
_HOSTS_LOCAIS = {"localhost", "127.0.0.1", "[::1]"}
_RE_PUBLICO = re.compile(r"^https?://[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::\d{1,5})?$")
_RE_CHUNK = re.compile(rb"^([0-9A-Fa-f]{1,8})(?:;[^\r\n]*)?\r?\n$")
_CSP_SEM_SCRIPT = ("default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; "
                   "form-action 'self'; frame-ancestors 'none'")


# ------------------------------------------------------------------ casa -----

def pasta_casa():
    """Onde moram config, brutos e banco. Nunca dentro do projeto (OneDrive)."""
    env = os.environ.get("ZAY_HEALTH_CASA")
    if env:
        return Path(env).expanduser()
    base = os.environ.get("LOCALAPPDATA")
    if base:
        return Path(base) / "ZayHealth"
    return Path.home() / ".local" / "share" / "zay-health"


def em_pasta_de_nuvem(caminho):
    """True se o caminho está dentro de uma pasta sincronizada do OneDrive."""
    try:
        alvo = Path(caminho).resolve()
    except OSError:
        return False
    for var in ("OneDrive", "OneDriveConsumer", "OneDriveCommercial"):
        raiz = os.environ.get(var)
        if not raiz:
            continue
        try:
            alvo.relative_to(Path(raiz).resolve())
            return True
        except (ValueError, OSError):
            continue
    return False


# ------------------------------------------------------------------ config ---

def gerar_token():
    t = "".join(secrets.choice(_ALFABETO_TOKEN) for _ in range(12))
    return f"{t[:4]}-{t[4:8]}-{t[8:]}"


def _normalizar_token(t):
    return "".join(str(t or "").split()).replace("-", "").lower()


def _validar_config(cfg):
    """Coage tipos e para com mensagem clara em pt-BR. Nada de bool('false')."""
    erros = []
    porta = cfg.get("porta")
    if isinstance(porta, str) and porta.strip().isdigit():
        porta = int(porta.strip())
    if isinstance(porta, bool) or not isinstance(porta, int) or not 1 <= porta <= 65535:
        erros.append('"porta" deve ser um número inteiro entre 1 e 65535')
    else:
        cfg["porta"] = porta

    rede = cfg.get("receptor_na_rede")
    if isinstance(rede, str) and rede.strip().lower() in ("true", "false"):
        rede = rede.strip().lower() == "true"
    if not isinstance(rede, bool):
        erros.append('"receptor_na_rede" deve ser true ou false (sem aspas)')
    else:
        cfg["receptor_na_rede"] = rede

    limite = cfg.get("limite_mb")
    try:
        limite = None if isinstance(limite, bool) else float(str(limite).replace(",", "."))
    except (TypeError, ValueError):
        limite = None
    if limite is None or not math.isfinite(limite) or not 0 < limite <= 4096:
        erros.append('"limite_mb" deve ser um número maior que 0 e até 4096')
    else:
        cfg["limite_mb"] = limite

    token = cfg.get("token")
    if not isinstance(token, str) or not re.fullmatch(r"[!-+\--~]{8,}", token.strip()):
        erros.append('"token" deve ter pelo menos 8 caracteres ASCII visíveis, sem espaço '
                     'nem vírgula (apague a chave para gerar outro)')

    agr = cfg.get("agrupamento")
    if agr is None:
        cfg["agrupamento"] = ""
    elif not isinstance(agr, str):
        erros.append('"agrupamento" deve ser texto')

    sq = cfg.get("sqlite")
    if sq is not None and not (isinstance(sq, str) and sq.strip().lower().endswith(".db")):
        erros.append('"sqlite" deve ser null (o padrão) ou o caminho do arquivo do banco, '
                     'terminando em .db (ex.: "D:/Databases/zay-health/saude.db")')

    externa = cfg.get("api_externa", False)
    if isinstance(externa, str) and externa.strip().lower() in ("true", "false"):
        externa = externa.strip().lower() == "true"
    if not isinstance(externa, bool):
        erros.append('"api_externa" deve ser true ou false (sem aspas)')
    else:
        cfg["api_externa"] = externa

    for chave in ("endereco_publico", "servidor_remoto"):
        v = cfg.get(chave)
        if v in (None, ""):
            cfg[chave] = None
            continue
        v = v.strip().rstrip("/").lower() if isinstance(v, str) else ""
        if not _RE_PUBLICO.match(v):
            erros.append(f'"{chave}" deve ser null ou um endereço completo, sem caminho '
                         '(ex.: "https://zay.nome.ts.net:8810")')
        else:
            cfg[chave] = v

    if erros:
        raise SystemExit("health-config.json com problema:\n  - " + "\n  - ".join(erros))
    return cfg


def arquivo_config(casa):
    """O config mora em <casa>/config/ (padrão da família: a pasta que a bandeja abre); um
    health-config.json antigo na raiz da casa vale até o app realocá-lo (realocar_config)."""
    novo = Path(casa) / "config" / "health-config.json"
    velho = Path(casa) / "health-config.json"
    return novo if novo.exists() or not velho.exists() else velho


def realocar_config(casa):
    """Uma vez: o health-config.json da raiz vai para config/ (o launcher chama no início)."""
    novo = Path(casa) / "config" / "health-config.json"
    velho = Path(casa) / "health-config.json"
    if velho.exists() and not novo.exists():
        novo.parent.mkdir(parents=True, exist_ok=True)
        velho.replace(novo)
        return True
    return False


def _copiar_sqlite(origem, destino):
    """Cópia consistente (API de backup do SQLite) — vale com o WAL no meio."""
    tmp = destino.with_name(destino.name + ".copiando")
    a = sqlite3.connect(str(origem))
    b = sqlite3.connect(str(tmp))
    try:
        a.backup(b)
    finally:
        b.close()
        a.close()
    tmp.replace(destino)


def banco_da_casa(casa, config):
    """O arquivo do saude.db pela chave "sqlite" (padrão da família). Caminho novo e vazio com o
    banco antigo no padrão: copia o antigo (e o diario.db) para lá — o original fica onde estava.
    Recusa pasta do OneDrive (dado de saúde não sobe para a nuvem — regra nº 1)."""
    padrao = Path(casa) / "dados" / "saude.db"
    sq = config.get("sqlite")
    if not sq:
        return padrao
    alvo = Path(str(sq).strip()).expanduser()
    if not alvo.is_absolute():
        raise RuntimeError('"sqlite" precisa ser um caminho completo (ex.: "D:/Databases/zay-health/saude.db").')
    if em_pasta_de_nuvem(alvo):
        raise RuntimeError('"sqlite" aponta para dentro do OneDrive: dado de saúde não vai para a nuvem. '
                           'Escolha uma pasta local (ex.: "D:/Databases/zay-health/saude.db").')
    alvo.parent.mkdir(parents=True, exist_ok=True)
    if not alvo.exists() and padrao.exists() and alvo.resolve() != padrao.resolve():
        _copiar_sqlite(padrao, alvo)
        _log(f"banco copiado para o caminho do config (\"sqlite\"): {alvo.name}")
        d_velho, d_novo = padrao.with_name("diario.db"), alvo.with_name("diario.db")
        if d_velho.exists() and not d_novo.exists():
            _copiar_sqlite(d_velho, d_novo)
    return alvo


def carregar_config(arq):
    """Lê o config; na primeira vez cria com token novo. Config ilegível NÃO é
    sobrescrito (poderia apagar o token que o iPhone já usa)."""
    cfg = {}
    if arq.exists():
        try:
            cfg = json.loads(_ler_texto_config(arq))
        except Exception as e:  # noqa: BLE001
            raise SystemExit(f"health-config.json ilegível ({e}). Corrija ou apague o arquivo.")
        if not isinstance(cfg, dict):
            raise SystemExit("health-config.json precisa ser um objeto JSON { ... }.")
    mudou = False
    for k, v in CONFIG_PADRAO.items():
        if k not in cfg:
            cfg[k] = v
            mudou = True
    if not cfg.get("token"):
        cfg["token"] = gerar_token()
        mudou = True
    if mudou:
        arq.parent.mkdir(parents=True, exist_ok=True)
        texto = json.dumps(cfg, ensure_ascii=False, indent=2)
        if not arq.exists():
            # primeira partida: criação exclusiva — duas partidas juntas não geram dois tokens
            try:
                fd = os.open(str(arq), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    f.write(texto)
            except FileExistsError:
                pass
        else:
            tmp = arq.with_name(f"{arq.name}.{os.getpid()}.tmp")
            tmp.write_text(texto, encoding="utf-8")
            for tentativa in range(10):
                try:
                    tmp.replace(arq)
                    break
                except PermissionError:
                    time.sleep(0.1)
            else:
                try:
                    tmp.unlink()
                except OSError:
                    pass
        # vale o que ficou no disco
        for tentativa in range(10):
            try:
                cfg = json.loads(_ler_texto_config(arq))
                break
            except (PermissionError, ValueError):
                time.sleep(0.1)
        else:
            raise SystemExit("não consegui ler o health-config.json recém-criado")
    return _validar_config(cfg)


def _ler_texto_config(arq):
    """UTF-8 (com ou sem BOM do Bloco de Notas) ou UTF-16 (o '>' do PowerShell 5.1)."""
    bruto = arq.read_bytes()
    if bruto[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return bruto.decode("utf-16")
    return bruto.decode("utf-8-sig")


def _versao_tupla(v):
    try:
        return tuple(int(p) for p in str(v).split("."))
    except ValueError:
        return (0,)


# ---------------------------------------------------------------- rede -------

def _endereco(ip):
    try:
        a = ipaddress.ip_address(str(ip).split("%")[0])
    except ValueError:
        return None
    if a.version == 6 and a.ipv4_mapped:
        a = a.ipv4_mapped
    return a


def cliente_local(ip):
    a = _endereco(ip)
    return bool(a and a.is_loopback)


def host_local(host):
    """O cabeçalho Host aponta para este PC? (barra DNS rebinding)"""
    if not host:
        return False
    h = host.strip().lower()
    if h.startswith("["):
        nome = h[:h.find("]") + 1] if "]" in h else h
    elif h.count(":") == 1:
        nome = h.split(":", 1)[0]
    else:
        nome = h
    return nome in _HOSTS_LOCAIS


def origem_permitida(ip):
    """Casa (rede privada), o próprio PC ou Tailscale. Nunca a internet."""
    a = _endereco(ip)
    if a is None:
        return False
    if a.is_loopback or a.is_private or a.is_link_local:
        return True
    return a.version == 4 and a in _REDE_TAILSCALE


def ips_da_rede():
    """IPv4 privados deste PC; o primeiro é o da rota padrão (a que vai para a
    internet). UDP connect não envia nada: só pergunta ao Windows qual rota usaria."""
    principal = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 53))
        principal = s.getsockname()[0]
        s.close()
    except OSError:
        pass
    outros = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            outros.add(info[4][0])
    except OSError:
        pass
    if not principal:          # sem rota padrão: o que sobra é adaptador virtual/túnel
        return []
    lista = [principal] + sorted(ip for ip in outros if ip != principal)
    validos = []
    for ip in lista:
        a = _endereco(ip)
        if a and (a.is_private or a in _REDE_TAILSCALE) and not a.is_loopback:
            validos.append(ip)
    return validos


def nome_local():
    """'meupc.local' — o Windows responde mDNS pelo nome do PC. Para o iOS, nome
    .local é mais seguro que IP (a política ATS do iOS 17+ barra http para IP)
    e não muda quando o roteador troca o IP do PC."""
    nome = socket.gethostname().strip().lower()
    if re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", nome):
        return f"{nome}.local"
    return None


_NOME_TS = {"quando": 0.0, "nome": None}


def nome_tailscale():
    """'meupc.tailnet.ts.net', o nome deste PC na Tailscale (MagicDNS), ou None.
    É o endereço que NÃO muda com o roteador e vale também fora de casa. Vem da consulta reversa
    do IP 100.x deste PC, respondida pela própria Tailscale: nada é executado nem perguntado a
    ninguém de fora. Guardado por 5 min (a tela Receptor pergunta a cada 10 s)."""
    agora = time.monotonic()
    if _NOME_TS["quando"] and agora - _NOME_TS["quando"] < 300:
        return _NOME_TS["nome"]
    nome = None
    for ip in ips_da_rede():
        a = _endereco(ip)
        if a and a.version == 4 and a in _REDE_TAILSCALE:
            try:
                n = socket.gethostbyaddr(ip)[0].strip().rstrip(".").lower()
            except OSError:
                continue
            if re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net", n):
                nome = n
                break
    _NOME_TS.update(quando=agora, nome=nome)
    return nome


# --------------------------------------------------------------- contexto ----

class ErroHTTP(Exception):
    def __init__(self, codigo, msg):
        super().__init__(msg)
        self.codigo = codigo


class Contexto:
    """Estado do servidor. Os testes criam um com pasta temporária."""

    def __init__(self, pasta_dados, config, arq_banco=None, arq_config=None):
        self.pasta_dados = Path(pasta_dados)
        self.casa = self.pasta_dados.parent
        self.arq_config = Path(arq_config) if arq_config else None
        self.pasta_recebidos = self.pasta_dados / "recebidos"
        self.arq_banco = Path(arq_banco) if arq_banco else self.pasta_dados / "saude.db"
        self.pasta_bancos = self.arq_banco.parent          # o diario.db mora ao lado do saude.db
        self.no_ar_desde = time.time()
        # o Firewall do Windows deixa o iPhone chegar até ESTE programa? (só lê; ver firewall.py)
        self.firewall = firewall.Conferidor(int(config.get("porta") or 8810), sys.executable)
        self.config = config
        self.limite_bytes = int(float(config.get("limite_mb") or 256) * 1024 * 1024)
        self.id_casa = hashlib.sha256(
            str(self.pasta_dados.resolve()).lower().encode()).hexdigest()[:16]
        self.trava = threading.Lock()          # serializa a ENTRADA (bruto + registro + fila)
        self.trava_traducao = threading.Lock() # serializa a tradução (uma por vez, em ordem)
        self._trava_falhas = threading.Lock()
        self._falhas = {}                      # ip → [instantes de falha]
        self.recusas = deque(maxlen=20)        # diagnóstico no painel
        self.endereco_alcancado = None         # endereço deste PC que o iPhone de fato usou
        self.pareamento = vinculo.Pareamento()
        self._trava_par = threading.Lock()
        self.fila = queue.Queue()
        self._trabalhador = None
        self.pasta_recebidos.mkdir(parents=True, exist_ok=True)
        banco_saude.conectar(self.arq_banco).close()
        ia.configurar(self.pasta_dados)         # ia.json (escolhas da tela; nada de chave)
        self._trava_retrato = threading.Lock()
        self._retrato = (None, b"")             # (marca dos dados, JSON pronto)
        self._retrato_dias = {}                 # os dias do mesmo retrato (a meta de água os lê)
        # a API externa só é IMPORTADA com a flag ligada: desligada, o módulo nem carrega e
        # as rotas dela devolvem o 404 de sempre (padrão da família)
        self.api_externa = None
        if config.get("api_externa") is True:
            import api_externa
            self.api_externa = api_externa

    # ---------------------------------------------------- backups ------

    def backup_do_dia(self):
        """O backup automático de hoje (se ainda não houver). Nunca derruba nada."""
        try:
            novo = backups.fazer(self.casa, self.pasta_dados, self.pasta_bancos, self.arq_config)
            if novo:
                _log(f"backup automático: {novo.name}")
        except Exception as e:  # noqa: BLE001
            _log(f"backup automático falhou ({type(e).__name__}: {e})")

    def iniciar_backups(self):
        """No início e a cada hora confere se o de hoje já existe (o app pode ficar dias no ar)."""
        def laco():
            while True:
                self.backup_do_dia()
                time.sleep(3600)
        threading.Thread(target=laco, name="zay-backups", daemon=True).start()

    # ---------------------------------------------------- a interface ---

    def saude(self):
        """O estado para a bandeja (Status), o Sobre e a seção Dados e backups. Sem caminho de
        pasta nenhum (regra da família: a interface nunca mostra pastas da máquina)."""
        con = banco_saude.conectar(self.arq_banco)
        try:
            envios, ultimo = con.execute("SELECT COUNT(*), MAX(recebido_em) FROM recebimentos").fetchone()
        finally:
            con.close()
        bks = backups.listar(backups.pasta(self.casa))
        try:
            tamanho = self.arq_banco.stat().st_size
        except OSError:
            tamanho = 0
        return {
            "versao": VERSAO_APP, "aplicativo": bool(APLICATIVO), "modo": "sqlite",
            "bancoNoPadrao": self.arq_banco.resolve() == (self.pasta_dados / "saude.db").resolve(),
            "bancoArquivo": self.arq_banco.name, "bancoMb": round(tamanho / 1048576, 1),
            "envios": envios, "ultimoEnvio": ultimo, "noArDesde": int(self.no_ar_desde),
            "backups": {"quantos": len(bks), "ultimo": bks[0]["dia"] if bks else None},
            "ia": bool(ia.preferencias().get("ligada")),
            "firewall": self.estado_firewall(),
        }

    def estado_firewall(self, forcar=False):
        if not self.config.get("receptor_na_rede"):
            return {"verificado": False, "libera": None, "motivo": "receptor fechado para a rede", "comando": None}
        return self.firewall.estado(forcar=forcar, esperar=forcar)

    def receptor(self):
        """Tudo o que a tela Receptor mostra (o que antes só o painel HTML tinha)."""
        porta = self.config.get("porta") or 8810
        ips = ips_da_rede()
        nome = nome_local()
        codigo, restante = self.codigo_pareamento()
        url_ip = f"http://{ips[0]}:{porta}/parear" if ips else None
        url_nome = f"http://{nome}:{porta}/parear" if nome else None
        ts = nome_tailscale() if self.config.get("receptor_na_rede") else None
        publico = self.config.get("endereco_publico")
        # o endereço POR NOME, o preferido: HTTPS do porteiro; senão o nome da Tailscale
        url_dns = f"{publico}/parear" if publico else f"http://{ts}:{porta}/parear" if ts else None
        return {
            "urlParearDns": url_dns, "enderecoPublico": publico, "sistema": os.name,
            "naRede": bool(self.config.get("receptor_na_rede")), "porta": porta, "ips": ips,
            "urlParear": url_ip, "urlParearNome": url_nome,
            "urlEnvio": ((url_dns if publico else url_ip) or url_dns or url_nome or "").replace("/parear", "/hae") or None,
            "urlEnvioDns": (url_dns or "").replace("/parear", "/hae") or None,
            "token": self.config.get("token") or "",
            "codigo": codigo, "codigoRestante": restante,
            "alcancado": self.endereco_alcancado, "recusas": list(self.recusas),
            "regraFirewall": (f'New-NetFirewallRule -DisplayName "Zay Health - receptor ({porta})" '
                              f'-Direction Inbound -Action Allow -Protocol TCP -LocalPort {porta} '
                              f'-RemoteAddress LocalSubnet -Profile Any'),
        }

    def tema(self):
        """O tema escolhido no app (o painel do receptor pinta com ele). Padrão: Monarca."""
        try:
            t = json.loads((self.pasta_dados / "interface.json").read_text(encoding="utf-8")).get("tema")
        except (OSError, ValueError, AttributeError):
            t = None
        return t if t in painel.TEMAS else "monarca"

    def gravar_tema(self, tema):
        if tema not in painel.TEMAS:
            raise ValueError("tema desconhecido")
        _gravar_atomico(self.pasta_dados / "interface.json",
                        json.dumps({"tema": tema}).encode("utf-8"))
        return {"tema": tema}

    def marca_dados(self):
        """Muda quando chega envio novo, quando a fila termina de traduzir ou depois de
        uma importação. A tela pergunta isto a cada meio minuto (é barato).

        `diario` é a marca do DIÁRIO, à parte de propósito: ela muda a cada copo d'água e a cada
        refeição (da tela ou do Zay Hub), e não pode entrar em `marca` — essa é a chave do cache
        do retrato, que leva segundos para refazer e não tem nada a ver com o diário."""
        con = banco_saude.conectar(self.arq_banco)
        try:
            n, ultimo, pend, quando = con.execute(
                "SELECT COUNT(*), COALESCE(MAX(id), 0),"
                " COALESCE(SUM(status = 'pendente'), 0), MAX(recebido_em)"
                " FROM recebimentos").fetchone()
        finally:
            con.close()
        return {"marca": f"{n}.{ultimo}.{pend}", "ultimoEnvio": quando, "naFila": pend,
                "diario": diario.marca()}

    def retrato_json(self):
        """O retrato (retrato.montar) em JSON, refeito só quando a marca muda (~3 s)."""
        with self._trava_retrato:
            marca = self.marca_dados()["marca"]
            if self._retrato[0] != marca:
                obj = retrato.montar(self.arq_banco)
                obj["marca"] = marca
                corpo = json.dumps(_finitos(obj), ensure_ascii=False, allow_nan=False,
                                   separators=(",", ":")).encode("utf-8")
                self._retrato = (marca, corpo)
                self._retrato_dias = obj.get("dias") or {}
            return self._retrato[1]

    def dias_do_retrato(self):
        """Os dias do retrato ({iso: {pesoKg, exercicioMin, ...}}), do mesmo cache da tela — é o
        que a meta de água da API externa lê (peso e treino), sem montar o retrato de novo."""
        self.retrato_json()
        return self._retrato_dias

    # ---------------------------------------------------------- segurança ---

    def token_confere(self, recebido):
        esperado = _normalizar_token(self.config.get("token"))
        return bool(esperado) and hmac.compare_digest(
            _normalizar_token(recebido).encode(), esperado.encode())

    def bloqueado(self, ip):
        agora = time.monotonic()
        with self._trava_falhas:
            recentes = [t for t in self._falhas.get(ip, []) if agora - t < 60]
            if recentes:
                self._falhas[ip] = recentes
            else:
                self._falhas.pop(ip, None)
            return len(recentes) >= MAX_FALHAS_POR_MINUTO

    def registrar_falha(self, ip):
        agora = time.monotonic()
        with self._trava_falhas:
            if len(self._falhas) > 1000:       # não cresce sem limite
                self._falhas = {k: v for k, v in self._falhas.items()
                                if v and agora - v[-1] < 60}
            self._falhas.setdefault(ip, []).append(agora)

    def registrar_recusa(self, ip, codigo, motivo):
        self.recusas.appendleft({"quando": datetime.now().isoformat(timespec="seconds"),
                                 "origem": ip, "codigo": codigo, "motivo": motivo})

    def codigo_pareamento(self):
        with self._trava_par:
            return self.pareamento.atual()

    def conferir_codigo(self, tentativa):
        with self._trava_par:
            return self.pareamento.conferir(tentativa)

    # ------------------------------------------------------------- fila -----

    def iniciar_trabalhador(self):
        with self._trava_par:
            if self._trabalhador is None:
                self._trabalhador = threading.Thread(target=self._trabalhar,
                                                     name="zay-health-tradutor", daemon=True)
                self._trabalhador.start()

    def _trabalhar(self):
        while True:
            rid, payload, cabecalhos = self.fila.get()
            try:
                # trava PRÓPRIA: o receptor continua aceitando envios (e respondendo 200)
                # enquanto um lote grande é traduzido; o SQLite em WAL serializa o resto
                with self.trava_traducao:
                    con = banco_saude.conectar(self.arq_banco)
                    try:
                        codigo, r = traduzir(con, rid, payload, cabecalhos, self.config)
                    finally:
                        con.close()
                if codigo == 200:
                    _log(f"  envio #{rid} traduzido: {_resumo_contagens(r['contagens'])}")
                else:
                    _log(f"  envio #{rid} FALHOU na tradução: {r.get('erro')}")
            except Exception as e:  # noqa: BLE001 — a fila não pode morrer
                _log(f"  envio #{rid}: erro inesperado na fila ({type(e).__name__}: {e})")
            finally:
                self.fila.task_done()

    def aguardar(self):
        """Espera a fila esvaziar (testes e encerramento)."""
        self.fila.join()

    def retomar_pendentes(self):
        """Envio aceito que o processo não chegou a traduzir volta para a fila,
        lido do bruto no disco. Só chamar com a porta já assumida."""
        con = banco_saude.conectar(self.arq_banco)
        try:
            lista = banco_saude.pendentes(con)
            importacao_livre = trava.da_importacao(self.pasta_dados).livre()
            retomados = 0
            for p in lista:
                if p["arquivo"].endswith(".zip"):      # importação do export, não envio do app
                    if importacao_livre:               # ninguém importando: ficou pela metade
                        banco_saude.fechar_recebimento(
                            con, p["id"], "erro", "importação interrompida — rode "
                            "'python importador.py' de novo com o mesmo export.zip")
                    continue
                try:
                    corpo = gzip.decompress((self.pasta_dados / p["arquivo"]).read_bytes())
                    payload = ler_json(corpo)
                    cab = json.loads(p["cabecalhos"] or "{}")
                except (OSError, EOFError, zlib.error, ValueError) as e:
                    banco_saude.fechar_recebimento(con, p["id"], "erro",
                                                   f"bruto ilegível ao retomar: {e}")
                    continue
                self.iniciar_trabalhador()
                self.fila.put((p["id"], payload, cab))
                retomados += 1
            return retomados
        finally:
            con.close()


# ---------------------------------------------------------------- ingestão ---

def _agrupamento(cabecalhos, config):
    """Chave de deduplicação por granularidade: total diário e baldes por hora
    da mesma métrica não podem se sobrescrever. O app manda o cabeçalho
    automation-aggregation (days/hours/minutes/Default); sem ele, vale o config."""
    for nome in ("automation-aggregation", "x-automation-aggregation"):
        valor = str(cabecalhos.get(nome) or "").strip().lower()
        if valor:
            return _SINONIMOS_AGRUPAMENTO.get(valor, valor)
    return str(config.get("agrupamento") or "")


_SINONIMOS_AGRUPAMENTO = {"second": "seconds", "minute": "minutes", "hour": "hours",
                          "day": "days", "week": "weeks", "month": "months", "year": "years"}


def _float_finito(s):
    f = float(s)
    return f if math.isfinite(f) else None


def _constante_invalida(_):
    return None                      # NaN / Infinity viram null: nada de inf no banco


def ler_json(corpo):
    return json.loads(corpo.decode("utf-8-sig"), parse_float=_float_finito,
                      parse_constant=_constante_invalida)


def _gravar_atomico(arq, dados_bytes):
    tmp = arq.with_name(arq.name + ".tmp")
    with open(tmp, "wb") as f:
        f.write(dados_bytes)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(arq)


def _guardar_bruto(ctx, corpo, sha, agora, origem, cabecalhos):
    """Bruto comprimido + meta ao lado (cabeçalhos, origem, instante exato) —
    o reprocessamento refaz tudo só com o que está no disco."""
    pasta = ctx.pasta_recebidos / f"{agora:%Y-%m}"
    pasta.mkdir(parents=True, exist_ok=True)
    base = f"{agora:%Y-%m-%d_%H%M%S_%f}_{sha[:10]}"
    arq = pasta / f"{base}.json.gz"
    _gravar_atomico(arq, gzip.compress(corpo, compresslevel=3))
    meta = {"recebido_em": agora.isoformat(timespec="microseconds"), "origem": origem,
            "cabecalhos": cabecalhos, "sha256": sha, "bytes": len(corpo)}
    _gravar_atomico(pasta / f"{base}.meta.json",
                    json.dumps(meta, ensure_ascii=False, indent=1).encode("utf-8"))
    return arq.relative_to(ctx.pasta_dados).as_posix()


def traduzir(con, rid, payload, cabecalhos, config):
    """Payload já lido → linhas no banco, e fecha o recebimento. (codigo, resposta)"""
    try:
        lote = ingestao.normalizar(payload, _agrupamento(cabecalhos, config))
        for tentativa in range(4):
            try:
                banco_saude.gravar_lote(con, lote, rid)
                break
            except sqlite3.OperationalError:      # "database is locked": outro processo
                if tentativa == 3:
                    raise
                time.sleep(2 * (tentativa + 1))
    except Exception as e:  # noqa: BLE001 — o bruto já está salvo
        banco_saude.fechar_recebimento(con, rid, "erro", f"{type(e).__name__}: {e}")
        return 500, {"ok": False, "erro": "falha ao traduzir; o bruto foi guardado e "
                     "pode ser reprocessado", "recebimento": rid}
    cont = ingestao.contagens(lote)
    if lote["avisos"]:
        cont["exemplos_avisos"] = sorted(set(lote["avisos"]))[:5]
    banco_saude.fechar_recebimento(con, rid, "ok", None, cont)
    return 200, {"ok": True, "recebimento": rid, "contagens": cont}


def ingerir(ctx, corpo, origem, cabecalhos, agora=None):
    """Valida o JSON, grava o bruto, registra e põe na fila. (codigo_http, resposta).
    O 200 sai assim que o bruto está no disco — a tradução vem logo depois."""
    sha = hashlib.sha256(corpo).hexdigest()
    try:
        payload, erro_json = ler_json(corpo), None
    except (UnicodeDecodeError, ValueError, RecursionError) as e:
        payload, erro_json = None, e
    with ctx.trava:
        # o instante e a entrada na fila saem da MESMA seção crítica: a ordem da
        # fila é a ordem dos brutos no disco (o reprocessar refaz igual)
        agora = agora or datetime.now()
        con = banco_saude.conectar(ctx.arq_banco)
        try:
            anterior = banco_saude.recebimento_com_sha(con, sha)
            if anterior:
                return 200, {"ok": True, "duplicado": True, "recebimento": anterior}
            relativo = _guardar_bruto(ctx, corpo, sha, agora, origem, cabecalhos)
            rid = banco_saude.abrir_recebimento(con, agora.isoformat(timespec="seconds"),
                                                relativo, len(corpo), sha, origem, cabecalhos)
            if erro_json is not None:
                banco_saude.fechar_recebimento(con, rid, "erro", f"JSON inválido: {erro_json}")
                return 400, {"ok": False, "erro": "o corpo não é JSON válido — no app, "
                             "escolha o formato JSON", "recebimento": rid}
        finally:
            con.close()
        ctx.iniciar_trabalhador()
        ctx.fila.put((rid, payload, cabecalhos))
    return 200, {"ok": True, "recebimento": rid, "status": "recebido; traduzindo"}


def _ler_meta(arq_gz):
    meta_arq = arq_gz.with_name(arq_gz.name[:-len(".json.gz")] + ".meta.json")
    try:
        return json.loads(meta_arq.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def reprocessar(ctx):
    """Reconstrói o banco a partir dos brutos, num arquivo novo; só no fim troca
    (o antigo vira saude.db.bak-<data>). Exige o servidor desligado: dois
    processos gravando o mesmo banco embaralhariam o "mais recente vence"."""
    porta = int(ctx.config.get("porta") or CONFIG_PADRAO["porta"])
    info = _info_porta(porta)
    if info and info.get("app") == APP_ID and info.get("casa") == ctx.id_casa:
        print("O servidor está rodando. Encerre-o antes de reprocessar.")
        return None

    novo = ctx.arq_banco.with_name(ctx.arq_banco.name + ".novo")
    for p in (novo, Path(str(novo) + "-wal"), Path(str(novo) + "-shm")):
        if p.exists():
            p.unlink()

    itens = []
    for arq in ctx.pasta_recebidos.rglob("*.json.gz"):
        meta = _ler_meta(arq)
        itens.append((str(meta.get("recebido_em") or arq.name), arq.name, arq, meta))
    itens.sort(key=lambda x: (x[0], x[1]))      # ordem de chegada → "mais recente vence"

    ok = erro = 0
    con = banco_saude.conectar(novo)
    try:
        for _, _, arq, meta in itens:
            relativo = arq.relative_to(ctx.pasta_dados).as_posix()
            recebido = str(meta.get("recebido_em") or "")[:19] or \
                datetime.fromtimestamp(arq.stat().st_mtime).isoformat(timespec="seconds")
            cab = meta.get("cabecalhos") or {}
            try:
                corpo = gzip.decompress(arq.read_bytes())
            except (OSError, EOFError, zlib.error) as e:
                rid = banco_saude.abrir_recebimento(con, recebido, relativo, 0, "", "reprocessado", cab)
                banco_saude.fechar_recebimento(con, rid, "erro", f"bruto ilegível: {e}")
                erro += 1
                print(f"  {arq.name}: bruto ilegível ({e})")
                continue
            sha = hashlib.sha256(corpo).hexdigest()
            if banco_saude.recebimento_com_sha(con, sha):
                continue
            rid = banco_saude.abrir_recebimento(con, recebido, relativo, len(corpo), sha,
                                                meta.get("origem") or "reprocessado", cab)
            try:
                payload = ler_json(corpo)
            except (UnicodeDecodeError, ValueError, RecursionError) as e:
                banco_saude.fechar_recebimento(con, rid, "erro", f"JSON inválido: {e}")
                erro += 1
                print(f"  {arq.name}: JSON inválido")
                continue
            codigo, r = traduzir(con, rid, payload, cab, ctx.config)
            if codigo == 200:
                ok += 1
            else:
                erro += 1
                print(f"  {arq.name}: {r.get('erro')}")
        con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    finally:
        con.close()

    # exports do app Saúde: depois dos envios do app (o treino do app vence o do export)
    import importador
    zips = sorted((ctx.pasta_dados / "importacoes").glob("*.zip"))
    for zipe in zips:
        try:
            _, totais = importador.registrar_e_importar(ctx.pasta_dados, novo, zipe,
                                                        origem="reprocessado")
            ok += 1
            print(f"  {zipe.name}: {totais.get('amostras', 0)} amostras do export")
        except Exception as e:  # noqa: BLE001
            erro += 1
            print(f"  {zipe.name}: falhou ({type(e).__name__}: {e})")

    if ctx.arq_banco.exists():
        try:
            velho = banco_saude.conectar(ctx.arq_banco)
            velho.execute("PRAGMA wal_checkpoint(TRUNCATE)")
            velho.close()
        except RuntimeError:
            pass                                 # schema antigo: só vira .bak
        destino = ctx.arq_banco.with_name(f"{ctx.arq_banco.name}.bak-{datetime.now():%Y%m%d-%H%M%S}")
        ctx.arq_banco.replace(destino)
        print(f"Banco anterior guardado como {destino.name}")
    for sufixo in ("-wal", "-shm"):
        for base in (ctx.arq_banco, novo):
            p = Path(str(base) + sufixo)
            if p.exists():
                p.unlink()
    novo.replace(ctx.arq_banco)
    print(f"Reprocessados: {ok} ok, {erro} com erro, de {len(itens)} brutos "
          f"e {len(zips)} export(s) do app Saúde.")
    return ok, erro


# ---------------------------------------------------------------- HTTP ------

class Servidor(BaseHTTPRequestHandler):
    server_version = f"ZayHealth/{VERSAO_APP}"
    protocol_version = "HTTP/1.1"
    timeout = 30         # por operação de socket: conexão parada não prende thread para sempre

    @property
    def ctx(self):
        return self.server.ctx

    def parse_request(self):
        self._faltam = None       # bytes do corpo ainda não lidos (None = não sei / nada lido)
        return super().parse_request()

    def _responder(self, codigo, corpo, tipo="application/json; charset=utf-8", extra=None,
                   cache="no-store", referrer="no-referrer"):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", referrer)
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corpo)

    def _json(self, codigo, obj, extra=None):
        corpo = json.dumps(_finitos(obj), ensure_ascii=False, allow_nan=False).encode("utf-8")
        self._responder(codigo, corpo, extra=extra)

    def _html(self, codigo, texto, csp=_CSP_SEM_SCRIPT, referrer="no-referrer"):
        self._responder(codigo, texto.encode("utf-8"), "text/html; charset=utf-8",
                        {"Content-Security-Policy": csp}, referrer=referrer)

    def _html_parear(self, codigo, texto):
        """As páginas do /parear (as do formulário do código). Com "no-referrer" o Safari manda
        `Origin: null` no POST do formulário e a trava de CSRF recusava até o código certo
        (19/11/2026); "same-origin" manda a origem só para este mesmo endereço — nada vaza."""
        self._html(codigo, texto, referrer="same-origin")

    def _ip(self):
        return self.client_address[0]

    def _rota(self):
        return urlparse(self.path).path

    # --------------------------------------------- checagens antes do corpo ---

    def _token_enviado(self):
        token = self.headers.get("X-Zay-Token")
        if token is None:
            auth = self.headers.get("Authorization") or ""
            if auth.lower().startswith("bearer "):
                token = auth[7:]
        return token

    def _pre_checar_post(self):
        """Tudo o que dá para decidir só com os cabeçalhos. None = pode ler o corpo."""
        rota = self._rota()
        ip = self._ip()
        if rota == "/api/encerrar":
            if not (cliente_local(ip) and host_local(self.headers.get("Host"))):
                return 403, {"erro": "só este computador encerra o servidor"}
            if not self.ctx.token_confere(self.headers.get("X-Zay-Token")):
                return 401, {"erro": "token ausente ou errado"}
            return None
        if rota == ROTA_PAREAR:
            if not origem_permitida(ip):
                return 403, {"erro": "origem fora da rede de casa"}
            return None
        if rota == "/api/parear/novo":
            if not (cliente_local(ip) and host_local(self.headers.get("Host"))
                    and self.headers.get("X-Zay-Painel") == "1"):
                return 403, {"erro": "só o painel deste computador gera código"}
            return None
        if rota in ROTAS_APP_POST:
            if not (cliente_local(ip) and host_local(self.headers.get("Host"))
                    and self.headers.get("X-Zay-Painel") == "1"):
                return 403, {"erro": "só a tela deste computador grava isto"}
            return None
        if rota in ROTAS_IA_POST:
            # a IA é do painel deste PC: Host local + cabeçalho que site nenhum põe sem preflight
            if not (cliente_local(ip) and host_local(self.headers.get("Host"))
                    and self.headers.get("X-Zay-Painel") == "1"):
                return 403, {"erro": "a IA só se configura e se usa neste computador"}
            return None
        if rota in ROTAS_EXTERNAS_POST:
            # desligada, a rota não existe: o mesmo 404 de qualquer endereço inventado
            if not self.ctx.api_externa:
                return 404, {"erro": "nao encontrado"}
            # só esta máquina, e com o cabeçalho que site nenhum põe sem preflight
            if not (cliente_local(ip) and host_local(self.headers.get("Host"))
                    and self.headers.get("X-Zay-Hub") == "1"):
                return 403, {"erro": "só o Zay Hub deste computador usa esta rota"}
            return None
        if rota not in ROTAS_RECEPTOR:
            return 404, {"erro": "nao encontrado"}
        if not origem_permitida(ip):
            return 403, {"erro": "origem fora da rede de casa"}
        token = self._token_enviado()
        if not self.ctx.token_confere(token):
            # só conta como tentativa quem MANDOU um token: um site no navegador não
            # consegue pôr cabeçalho próprio sem preflight, então não trava o iPhone
            if token:
                if self.ctx.bloqueado(ip):
                    return 429, {"erro": "muitas tentativas com token errado; aguarde 1 minuto"}
                self.ctx.registrar_falha(ip)
            return 401, {"erro": "token ausente ou errado (cabeçalho X-Zay-Token)"}
        tipo = (self.headers.get("Content-Type") or "").lower()
        if tipo and "json" not in tipo and "text/plain" not in tipo \
                and "octet-stream" not in tipo:
            return 415, {"erro": f"formato '{tipo}' não suportado — no app, escolha JSON"}
        cl = self.headers.get("Content-Length")
        if cl is not None:
            try:
                n = int(cl)
            except ValueError:
                return 400, {"erro": "Content-Length inválido"}
            if n < 0:
                return 400, {"erro": "Content-Length inválido"}
            if n > self.ctx.limite_bytes:
                return 413, {"erro": "envio maior que o limite_mb do config"}
        return None

    def handle_expect_100(self):
        """O iOS pode mandar 'Expect: 100-continue'. Só dizemos 'pode mandar' depois
        de conferir token, rota e tamanho — recusa sai antes do corpo existir."""
        if self.command == "POST":
            erro = self._pre_checar_post()
            if erro:
                # quem espera o 100 não manda corpo; quem não espera manda — o dreno
                # (limitado) evita o RST nos dois casos
                self._recusar(*erro)
                return False
        return super().handle_expect_100()

    # ------------------------------------------------------- corpo do POST ---

    def _ler_exato(self, n):
        partes, faltam = [], n
        self._faltam = n
        while faltam:
            bloco = self.rfile.read(min(1 << 20, faltam))
            if not bloco:
                raise ErroHTTP(400, "corpo incompleto")
            partes.append(bloco)
            faltam -= len(bloco)
            self._faltam = faltam
        return b"".join(partes)

    def _ler_corpo(self, limite):
        te = (self.headers.get("Transfer-Encoding") or "").lower()
        if "chunked" in te:
            self._faltam = None                         # chunked: resto desconhecido
            partes, total = [], 0
            while True:
                m = _RE_CHUNK.match(self.rfile.readline(1024))
                if not m:
                    raise ErroHTTP(400, "chunk inválido")
                tamanho = int(m.group(1), 16)
                if tamanho == 0:
                    for _ in range(64):                 # trailers até a linha vazia
                        if self.rfile.readline(8192) in (b"\r\n", b"\n", b""):
                            break
                    break
                if total + tamanho > limite:
                    raise ErroHTTP(413, "envio maior que o limite_mb do config")
                partes.append(self._ler_exato(tamanho))
                self._faltam = None
                total += tamanho
                if self.rfile.readline(3) not in (b"\r\n", b"\n"):
                    raise ErroHTTP(400, "chunk sem CRLF no fim")
            corpo = b"".join(partes)
        else:
            cl = self.headers.get("Content-Length")
            if cl is None:
                raise ErroHTTP(411, "Content-Length ausente")
            corpo = self._ler_exato(int(cl))           # já validado em _pre_checar_post
        self._faltam = 0

        if (self.headers.get("Content-Encoding") or "").lower() == "gzip":
            corpo = _descomprimir_gzip(corpo, limite)
        return corpo

    def _registrar_recusa(self, codigo, obj):
        if self._rota() in ROTAS_RECEPTOR:
            self.ctx.registrar_recusa(self._ip(), codigo, obj.get("erro", ""))
            _log(f"envio de {self._ip()} recusado [{codigo}]: {obj.get('erro', '')}")

    def _descartar_resto(self):
        """Lê e joga fora o corpo ainda não lido (até 1 MB): no Windows, fechar o
        socket com dados pendentes manda RST e o cliente vê "conexão redefinida"
        em vez do código HTTP."""
        faltam = self._faltam
        if faltam is None and "chunked" not in (self.headers.get("Transfer-Encoding") or "").lower():
            try:
                faltam = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                faltam = 0
        if faltam and faltam <= DESCARTE_MAXIMO:
            try:
                while faltam > 0:
                    bloco = self.rfile.read(min(1 << 16, faltam))
                    if not bloco:
                        break
                    faltam -= len(bloco)
            except OSError:
                pass
        self._faltam = 0

    def _recusar(self, codigo, obj):
        """Responde o erro PRIMEIRO e só depois joga fora o que o cliente ainda
        estiver mandando (até 5 s / 64 MB). Fechar com bytes pendentes faz o
        Windows mandar RST, e o cliente veria "conexão redefinida" no lugar do código."""
        self._registrar_recusa(codigo, obj)
        self.close_connection = True
        self._json(codigo, obj)
        self._drenar_depois()

    def _drenar_depois(self):
        faltam = self._faltam
        if faltam == 0:
            return
        if faltam is None and "chunked" not in (self.headers.get("Transfer-Encoding") or "").lower():
            try:
                faltam = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                faltam = 0
            if faltam <= 0:
                return
        orcamento = min(faltam, DRENO_MAXIMO) if faltam else DRENO_MAXIMO
        try:
            self.wfile.flush()
            self.connection.shutdown(socket.SHUT_WR)       # a resposta já foi; o resto é descarte
            self.connection.settimeout(1.0)
            fim = time.monotonic() + DRENO_SEGUNDOS
            while orcamento > 0 and time.monotonic() < fim:
                bloco = self.rfile.read1(min(1 << 16, orcamento))
                if not bloco:
                    break
                orcamento -= len(bloco)
        except (OSError, ValueError):
            pass
        self._faltam = 0

    # ---------------------------------------------------------------- rotas ---

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        # GET com corpo desalinharia a conexão keep-alive: responde e fecha
        if self.headers.get("Content-Length") not in (None, "0") or \
                self.headers.get("Transfer-Encoding"):
            self.close_connection = True
        rota = self._rota()
        ip = self._ip()

        if rota in ROTAS_RECEPTOR:
            # diagnóstico: abrir o endereço no Safari do iPhone mostra que a rede chega aqui
            self._responder(200, "Receptor do Zay Health no ar. O Health Auto Export "
                            "envia por POST para este mesmo endereço.\n".encode("utf-8"),
                            "text/plain; charset=utf-8")
            return

        if rota == ROTA_PAREAR:
            if self._host_deste_pc() is None:
                self.close_connection = True
                self._responder(403, b'{"erro":"abra pelo endereco deste PC"}')
                return
            self._html_parear(200, vinculo.pagina_codigo())
            return

        if not (cliente_local(ip) and host_local(self.headers.get("Host"))):
            self.close_connection = True
            self._responder(403, b'{"erro":"o painel so abre neste computador"}')
            return

        if rota in ("/", "/index.html") and (PASTA_APP / "index.html").is_file():
            self._responder(200, (PASTA_APP / "index.html").read_bytes(),
                            "text/html; charset=utf-8", {"Content-Security-Policy": _CSP_APP})
            return

        if _RE_ARQUIVO_APP.match(rota):
            arq = PASTA_APP / "assets" / rota[len("/assets/"):]
            tipo = _TIPOS_APP.get(arq.suffix.lower())
            if tipo and arq.is_file():
                # nome com hash do build: o conteúdo nunca muda sob o mesmo nome
                self._responder(200, arq.read_bytes(), tipo,
                                cache="private, max-age=31536000, immutable")
            else:
                self._responder(404, b'{"erro":"nao encontrado"}')
            return

        if rota == "/api/retrato":
            self._responder(200, self.ctx.retrato_json())
            return

        if rota == "/api/marca":
            self._json(200, self.ctx.marca_dados())
            return

        if rota == "/api/marcas":
            self._json(200, marcas.ler(self.ctx.pasta_dados))
            return

        if rota == "/api/inicio":
            self._json(200, inicio.estado())
            return

        if rota == "/api/diario":
            self._json(200, diario.ler(self.ctx.pasta_bancos))
            return

        if rota in ROTAS_EXTERNAS_GET and self.ctx.api_externa:
            # só com "api_externa": true — sem a flag cai no 404 lá do fim, como sempre
            self._externa("GET", rota, b"")
            return

        if rota == "/api/vivo":
            self._json(200, {"vivo": True, "encerrando": _ENCERRANDO[0], "versao": VERSAO_APP})
            return

        if rota == "/api/saude":
            self._json(200, self.ctx.saude())
            return

        if rota == "/api/receptor":
            self._json(200, self.ctx.receptor())
            return

        if rota == "/api/firewall":
            forcar = "novo=1" in (urlparse(self.path).query or "")
            self._json(200, self.ctx.estado_firewall(forcar=forcar))
            return

        if rota == "/api/janela":
            # o aplicativo já aberto traz a janela para a frente (2º clique no atalho)
            ok = False
            if callable(MOSTRAR_JANELA):
                try:
                    ok = bool(MOSTRAR_JANELA())
                except Exception:  # noqa: BLE001
                    ok = False
            self._json(200, {"ok": ok})
            return

        if rota in ("/", "/painel"):
            # o painel do receptor (diagnóstico, vincular o iPhone): em "/" só sem o build
            con = banco_saude.conectar(self.ctx.arq_banco)   # WAL: lê sem esperar gravação
            try:
                dados = banco_saude.resumo(con)
            finally:
                con.close()
            nonce = secrets.token_urlsafe(16)
            codigo, restante = self.ctx.codigo_pareamento()     # (None, 0) = travado
            com_app = (PASTA_APP / "index.html").is_file()
            html = painel.renderizar(
                dados, self.ctx.config, ips_da_rede(), VERSAO_APP, nonce=nonce,
                recusas=list(self.ctx.recusas), alcancado=self.ctx.endereco_alcancado,
                nome_local=nome_local(), codigo=codigo, codigo_restante=restante,
                tema=self.ctx.tema(), fontes=_fontes_do_app(), voltar="/#/sistema" if com_app else None)
            csp = ("default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; "
                   f"script-src 'nonce-{nonce}'; connect-src 'self'; img-src 'self' data:; "
                   "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
            self._html(200, html, csp)
            return

        if rota in ("/api/ia/perfis", "/api/ia/estado"):
            self._json(200, ia.listar_perfis())
            return

        if rota == "/api/info":
            self._json(200, {"app": APP_ID, "versao": VERSAO_APP, "casa": self.ctx.id_casa,
                             "aplicativo": bool(APLICATIVO),
                             "receptor_na_rede": bool(self.ctx.config.get("receptor_na_rede")),
                             "porta": self.server.server_address[1]})
            return

        if rota == "/api/resumo":
            con = banco_saude.conectar(self.ctx.arq_banco)
            try:
                self._json(200, banco_saude.resumo(con))
            finally:
                con.close()
            return

        if rota == "/favicon.ico":
            self._responder(204, b"")
            return
        self._responder(404, b'{"erro":"nao encontrado"}')

    def _enderecos_deste_pc(self):
        porta = self.server.server_address[1]
        nomes = {f"{ip}:{porta}" for ip in ips_da_rede()}
        nomes.add(f"{self.connection.getsockname()[0]}:{porta}")
        nome = nome_local()
        if nome:
            nomes.add(f"{nome}:{porta}")
        ts = nome_tailscale()
        if ts:                                   # o completo e o curto ("meupc")
            nomes.update((f"{ts}:{porta}", f"{ts.split('.')[0]}:{porta}"))
        publico = self.ctx.config.get("endereco_publico")
        if publico:
            nomes.add(publico.split("://", 1)[1])
        return nomes

    def _base_para_o_iphone(self, host):
        """'http://host' que vai nos links das automações. Com `endereco_publico` e o pedido vindo
        do porteiro (que fala por 127.0.0.1) ou já com aquele nome, vale o público: o host que
        chegou aqui, 127.0.0.1, não serviria para o iPhone. Nunca sai do que o cliente mandou."""
        publico = self.ctx.config.get("endereco_publico")
        if publico and (cliente_local(self._ip()) or publico.endswith("://" + host)):
            return publico
        return f"http://{host}"

    def _host_deste_pc(self):
        """O Host do pedido, se for um endereço deste PC; senão None."""
        return vinculo.host_permitido(self.headers.get("Host"), self._enderecos_deste_pc())

    def _anotar_alcance(self, ip):
        """Só depois de um envio autenticado ou de um pareamento certo."""
        if not cliente_local(ip):
            host = self._host_deste_pc()
            if host:
                self.ctx.endereco_alcancado = host

    def _post_ia(self, rota):
        """/api/ia/* (só local, X-Zay-Painel). A IA devolve TEXTO; nada dela vai ao banco."""
        try:
            corpo = json.loads(self._ler_corpo(LIMITE_IA).decode("utf-8") or "{}")
            if not isinstance(corpo, dict):
                raise ValueError("corpo deve ser um objeto JSON")
        except ErroHTTP as e:
            self._recusar(e.codigo, {"erro": str(e)})
            return
        except (ValueError, UnicodeDecodeError):
            self._json(400, {"erro": "corpo não é JSON"})
            return
        try:
            if rota == "/api/ia/ligar":
                self._json(200, ia.gravar_ligada(corpo.get("ligada")))
            elif rota == "/api/ia/selecao":
                self._json(200, ia.gravar_selecao(corpo.get("provedor")))
            elif rota == "/api/ia/modelo":
                self._json(200, ia.gravar_modelo(corpo.get("modelo")))
            elif rota == "/api/ia/chave":
                self._json(200, ia.guardar_chave(corpo.get("provedor"), corpo.get("chave")))
            elif rota == "/api/ia/diario":
                r = ia.explicar(corpo.get("resumo"), tipo="diario")
                _log(f"IA: comentário do diário pedido ({r['provedor']} · {r['modelo']})")
                self._json(200, r)
            else:
                r = ia.explicar(corpo.get("resumo"))
                _log(f"IA: explicação do dia pedida ({r['provedor']} · {r['modelo']})")
                self._json(200, r)
        except PermissionError as e:
            self._json(403, {"erro": str(e)})
        except ValueError as e:
            self._json(400, {"erro": str(e)})
        except RuntimeError as e:
            self._json(502, {"erro": str(e)})
        except OSError as e:
            self._json(500, {"erro": f"não consegui gravar ({type(e).__name__})"})

    def _post_app(self, rota):
        """/api/marcas, /api/inicio e /api/diario (só local, X-Zay-Painel)."""
        try:
            corpo = json.loads(self._ler_corpo(LIMITE_APP).decode("utf-8") or "{}")
            if not isinstance(corpo, dict):
                raise ValueError("corpo deve ser um objeto JSON")
        except ErroHTTP as e:
            self._recusar(e.codigo, {"erro": str(e)})
            return
        except (ValueError, UnicodeDecodeError):
            self._json(400, {"erro": "corpo não é JSON"})
            return
        try:
            if rota == "/api/marcas":
                self._json(200, marcas.gravar(self.ctx.pasta_dados, corpo))
            elif rota == "/api/tema":
                self._json(200, self.ctx.gravar_tema(corpo.get("tema")))
            elif rota == "/api/diario":
                self._json(200, diario.agir(self.ctx.pasta_bancos, corpo.get("acao"), corpo.get("dados")))
            elif rota == "/api/sistema/abrir":
                self._json(200, self._abrir_pasta(corpo.get("alvo")))
            else:
                r = inicio.definir(corpo.get("ligado"))
                _log("Iniciar com o Windows: " + ("ligado" if r["ligado"] else "desligado"))
                self._json(200, r)
        except ValueError as e:
            self._json(400, {"erro": str(e)})
        except RuntimeError as e:
            self._json(409, {"erro": str(e)})
        except OSError as e:
            self._json(500, {"erro": f"não consegui gravar ({type(e).__name__})"})

    def _externa(self, comando, rota, corpo):
        """Uma rota da API externa (api_externa.py — só água). Quem chama já conferiu a flag,
        o endereço local e, no POST, o cabeçalho X-Zay-Hub."""
        try:
            codigo, obj = self.ctx.api_externa.tratar(
                comando, rota, parse_qs(urlparse(self.path).query or ""), corpo,
                self.ctx.pasta_bancos, self.ctx.dias_do_retrato)
        except (OSError, sqlite3.Error) as e:
            codigo, obj = 500, {"erro": f"não consegui ler ou gravar o diário ({type(e).__name__})"}
        self._json(codigo, obj)

    def _post_externa(self, rota):
        try:
            corpo = self._ler_corpo(LIMITE_EXTERNA)
        except ErroHTTP as e:
            self._recusar(e.codigo, {"erro": str(e)})
            return
        self._externa("POST", rota, corpo)
        if rota == "/api/agua":
            _log("API externa: água anotada pelo Zay Hub")

    def _abrir_pasta(self, alvo):
        """Abre uma pasta do app no Explorer — só no aplicativo (padrão do Timesheet). O caminho
        nunca volta para a tela."""
        pastas = {"dados": self.ctx.pasta_dados, "backups": backups.pasta(self.ctx.casa),
                  "logs": self.ctx.casa / "logs", "config": self.ctx.casa / "config",
                  "banco": self.ctx.pasta_bancos}
        if alvo not in pastas:
            raise ValueError("pasta desconhecida")
        if not APLICATIVO or os.name != "nt":
            raise RuntimeError("abrir pastas só pelo aplicativo")
        pastas[alvo].mkdir(parents=True, exist_ok=True)
        os.startfile(str(pastas[alvo]))   # noqa: S606 — nunca explorer.exe <caminho>
        return {"ok": True}

    def do_POST(self):
        ip = self._ip()
        try:
            erro = self._pre_checar_post()
            if erro:
                self._recusar(*erro)
                return
            rota = self._rota()

            if rota == "/api/encerrar":
                marcar_encerrando()
                self._descartar_resto()
                self.close_connection = True
                self._json(200, {"ok": True, "msg": "encerrando"})
                threading.Thread(target=self.server.shutdown, daemon=True).start()
                return

            if rota == ROTA_PAREAR:
                self._post_parear(ip)
                return

            if rota == "/api/parear/novo":
                self._descartar_resto()
                with self.ctx._trava_par:
                    ok = self.ctx.pareamento.renovar()
                self._json(200 if ok else 429, {"ok": ok} if ok else
                           {"erro": "muitas tentativas erradas na última hora; espere"})
                return

            if rota in ROTAS_IA_POST:
                self._post_ia(rota)
                return

            if rota in ROTAS_APP_POST:
                self._post_app(rota)
                return

            if rota in ROTAS_EXTERNAS_POST:
                self._post_externa(rota)
                return

            try:
                corpo = self._ler_corpo(self.ctx.limite_bytes)
            except ErroHTTP as e:
                self._recusar(e.codigo, {"erro": str(e)})
                return

            self._anotar_alcance(ip)
            cabecalhos = {k.lower(): v for k, v in self.headers.items()
                          if k.lower() not in _CABECALHOS_SECRETOS}
            try:
                codigo, resposta = ingerir(self.ctx, corpo, ip, cabecalhos)
            except Exception as e:  # noqa: BLE001 — disco cheio, banco travado...
                codigo, resposta = 500, {"ok": False, "erro": f"{type(e).__name__}: {e}"}
            _log(_descrever(ip, len(corpo), codigo, resposta, cabecalhos))
            if codigo != 200:
                self.ctx.registrar_recusa(ip, codigo, resposta.get("erro", ""))
            self._json(codigo, resposta)
        except (ConnectionError, TimeoutError, socket.timeout) as e:
            self.close_connection = True
            _log(f"conexão de {ip} caiu no meio do envio ({type(e).__name__})")

    def _post_parear(self, ip):
        host = self._host_deste_pc()
        origem = self.headers.get("Origin")
        tipo = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        # CSRF: só o formulário da própria página, aberto por um endereço deste PC.
        # Origin "null" (Safari com a página aberta antes da 1.3.3, ainda com "no-referrer") só
        # passa se o próprio navegador disser que o pedido veio desta mesma origem
        mesma = (self.headers.get("Sec-Fetch-Site") or "").strip().lower() == "same-origin"
        if origem and origem.strip().lower() == "null" and mesma:
            origem = None
        if host is None or tipo != "application/x-www-form-urlencoded" or \
                (origem and origem.lower() not in (f"http://{host}", self.ctx.config.get("endereco_publico"))):
            self._descartar_resto()
            self.close_connection = True
            self._html_parear(403, vinculo.pagina_codigo("Abra a página pelo endereço que o painel mostra."))
            return
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = -1
        if not 0 < n <= 1024:
            self._descartar_resto()
            self.close_connection = True
            self._html_parear(400, vinculo.pagina_codigo("Pedido inválido. Tente de novo."))
            return
        try:
            corpo = self._ler_exato(n)
        except ErroHTTP:
            self.close_connection = True
            self._html_parear(400, vinculo.pagina_codigo("Pedido incompleto. Tente de novo."))
            return
        self._faltam = 0
        tentativa = (parse_qs(corpo.decode("utf-8", "replace")).get("codigo") or [""])[0]
        if not self.ctx.conferir_codigo(tentativa):
            travado = self.ctx.pareamento.travado
            motivo = ("código de pareamento queimado (5 erros) — gere outro no painel"
                      if travado else "código de pareamento errado ou vencido")
            _log(f"pareamento recusado de {ip}: {motivo}")
            self.ctx.registrar_recusa(ip, 403, motivo)
            self._html_parear(403, vinculo.pagina_codigo(
                "Código bloqueado depois de 5 erros. No painel do PC, clique em "
                "\"Gerar novo código\"." if travado else
                "Código errado ou vencido. Confira o painel no PC."))
            return
        _log(f"iPhone vinculado a partir de {ip} (endereço usado: {host})")
        self._anotar_alcance(ip)
        nome = nome_local()
        nome = nome_tailscale() or nome
        por_nome = f"http://{nome}:{self.server.server_address[1]}/parear" if nome else None
        base = self._base_para_o_iphone(host)
        host = base.split("://", 1)[1]
        self._html_parear(200, vinculo.pagina_links(f"{base}/hae",
                                             str(self.ctx.config.get("token")),
                                             host_usado=host, url_por_nome=por_nome))

    def log_message(self, formato, *args):  # console limpo: só o que importa
        pass


def _descomprimir_gzip(corpo, limite):
    """gzip com um ou VÁRIOS membros concatenados (válido pela RFC 1952), com teto
    acumulado de tamanho. Lixo depois do último membro (que não seja só zeros) é 400."""
    partes, total, resto = [], 0, corpo
    while True:
        d = zlib.decompressobj(16 + zlib.MAX_WBITS)
        try:
            saida = d.decompress(resto, limite + 1 - total)
            if d.unconsumed_tail or total + len(saida) > limite:
                raise ErroHTTP(413, "envio maior que o limite_mb do config")
            saida += d.flush()
        except zlib.error:
            raise ErroHTTP(400, "gzip inválido") from None
        total += len(saida)
        if total > limite:
            raise ErroHTTP(413, "envio maior que o limite_mb do config")
        if not d.eof:
            raise ErroHTTP(400, "gzip incompleto")
        partes.append(saida)
        resto = d.unused_data
        if not resto.strip(b"\x00"):
            return b"".join(partes)


def _finitos(obj):
    """NaN/Infinity viram null: JSON de resposta sempre válido."""
    if isinstance(obj, float):
        return obj if math.isfinite(obj) else None
    if isinstance(obj, dict):
        return {k: _finitos(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_finitos(v) for v in obj]
    return obj


def _log(msg):
    """Console é conveniência: leitor fechado, console sumido ou encoding ruim
    nunca derrubam um envio nem a fila."""
    linha = f"[{datetime.now():%H:%M:%S}] {msg}"
    try:
        print(linha, flush=True)
    except UnicodeEncodeError:
        try:
            print(linha.encode("ascii", "replace").decode("ascii"), flush=True)
        except (OSError, ValueError):
            pass
    except (OSError, ValueError):
        pass


def _resumo_contagens(c):
    return (f"{c.get('amostras', 0)} amostras de {c.get('metricas', 0)} métricas, "
            f"{c.get('noites_sono', 0)} noites, {c.get('segmentos_sono', 0)} trechos de sono, "
            f"{c.get('treinos', 0)} treinos, {c.get('eventos', 0)} eventos")


def _descrever(ip, tamanho, codigo, r, cabecalhos):
    kb = f"{tamanho / 1024:.0f} KB" if tamanho >= 1024 else f"{tamanho} B"
    nome = cabecalhos.get("automation-name")
    quem = f"'{nome}' de {ip}" if nome else f"de {ip}"
    if r.get("duplicado"):
        return f"envio {quem} ({kb}) idêntico a um anterior — ignorado"
    if codigo != 200:
        return f"envio {quem} ({kb}) FALHOU [{codigo}]: {r.get('erro')}"
    return f"envio #{r.get('recebimento')} {quem} ({kb}) recebido"


# No Windows, SO_REUSEADDR deixa VÁRIOS processos escutarem a mesma porta e a
# detecção de "já tem um servidor rodando" nunca dispara. Sem reuse + trava
# exclusiva, a segunda instância recebe OSError e sai como projetado.
class ServidorHTTP(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def __init__(self, endereco, handler, ctx):
        self.ctx = ctx
        self._trava_vagas = threading.Lock()
        self._ocupadas = 0
        self._por_ip = {}
        super().__init__(endereco, handler)

    def _ocupar(self, ip):
        """Vaga por aparelho e no total. Este PC (painel) tem vagas reservadas:
        uma rede barulhenta nunca tranca o painel nem o /api/info."""
        local = cliente_local(ip)
        with self._trava_vagas:
            n = self._por_ip.get(ip, 0)
            if not local and (n >= MAX_POR_APARELHO or self._ocupadas >= MAX_CONEXOES):
                return False
            if local and n >= MAX_POR_APARELHO * 2:
                return False
            self._por_ip[ip] = n + 1
            if not local:
                self._ocupadas += 1
            return True

    def _soltar(self, ip):
        with self._trava_vagas:
            n = self._por_ip.get(ip, 1) - 1
            if n <= 0:
                self._por_ip.pop(ip, None)
            else:
                self._por_ip[ip] = n
            if not cliente_local(ip):
                self._ocupadas = max(0, self._ocupadas - 1)

    def server_bind(self):
        if os.name == "nt":
            try:
                self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            except (OSError, AttributeError):
                pass
        super().server_bind()

    def handle_error(self, request, client_address):
        # iPhone que some no meio (Wi-Fi caiu, app suspenso) é rotina, não traceback
        erro = sys.exc_info()[1]
        if isinstance(erro, (ConnectionError, TimeoutError, socket.timeout)):
            return
        _log(f"erro inesperado atendendo {client_address[0]}: {type(erro).__name__}: {erro}")

    def verify_request(self, request, client_address):
        # internet nem ganha thread: cai aqui, antes de ler um byte
        return origem_permitida(client_address[0])

    def process_request(self, request, client_address):
        ip = client_address[0]
        if not self._ocupar(ip):
            try:                                  # sem vaga: avisa em vez de sumir
                request.settimeout(0.5)
                request.sendall(b"HTTP/1.1 503 Service Unavailable\r\nRetry-After: 5\r\n"
                                b"Content-Length: 0\r\nConnection: close\r\n\r\n")
            except OSError:
                pass
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self._soltar(ip)
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._soltar(client_address[0])


_SEM_PROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def _info_porta(porta):
    try:
        with _SEM_PROXY.open(f"http://127.0.0.1:{porta}/api/info", timeout=2) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:  # noqa: BLE001
        return None


def _assumir_porta(host, porta, ctx, mesma_versao=False):
    """Se uma versão MAIS ANTIGA deste app, da mesma casa, ocupa a porta, pede
    para ela encerrar. Cópia de outra pasta ou versão mais nova: não mexe.
    `mesma_versao=True` (o aplicativo): também assume um receptor avulso da MESMA versão."""
    info = _info_porta(porta)
    if not info or info.get("app") != APP_ID or info.get("casa") != ctx.id_casa:
        return None
    v_dela, v_minha = _versao_tupla(info.get("versao")), _versao_tupla(VERSAO_APP)
    if v_dela > v_minha or (v_dela == v_minha and not (mesma_versao and not info.get("aplicativo"))):
        return None
    print(f"Zay Health {info.get('versao', '?')} na porta {porta} — encerrando para "
          "assumir com esta versão...")
    req = urllib.request.Request(f"http://127.0.0.1:{porta}/api/encerrar", data=b"",
                                 headers={"X-Zay-Token": str(ctx.config.get("token") or "")},
                                 method="POST")
    try:
        _SEM_PROXY.open(req, timeout=3).close()
    except Exception:  # noqa: BLE001
        pass
    for _ in range(20):
        time.sleep(0.5)
        try:
            return ServidorHTTP((host, porta), Servidor, ctx)
        except OSError:
            continue
    return None


def _fontes_do_app():
    """As fontes do build (nome com hash) para o painel do receptor falar a mesma voz do app."""
    pasta = PASTA_APP / "assets"
    saida = []
    for nome, peso, prefixo in (("Rajdhani", 600, "rajdhani-latin-600-normal-"),
                                ("Inter Tight", 400, "inter-tight-latin-400-normal-")):
        achados = sorted(pasta.glob(prefixo + "*.woff2")) if pasta.is_dir() else []
        if achados:
            saida.append((nome, peso, "/assets/" + achados[0].name))
    return saida


class JaRodando(Exception):
    """Esta mesma casa já tem um receptor desta versão (ou mais nova) no ar."""

    def __init__(self, porta, versao):
        super().__init__(f"o Zay Health {versao} já está no ar na porta {porta}")
        self.porta, self.versao = porta, versao


def subir_receptor(casa, config, assumir_mesma_versao=False):
    """Abre o banco, toma a trava da casa e liga o servidor HTTP (ainda sem servir).
    É o que `python servidor.py` e o aplicativo (launcher.py) fazem para subir.
    `assumir_mesma_versao`: o aplicativo pede para um receptor avulso (python servidor.py)
    da mesma casa encerrar e assume a porta — a janela e a bandeja precisam ser donas dele.
    → {servidor, ctx, trava, porta, na_rede, url, retomados}; JaRodando / RuntimeError."""
    ctx = Contexto(casa / "dados", config, arq_banco=banco_da_casa(casa, config),
                   arq_config=arquivo_config(casa))  # RuntimeError: banco de outra versão / caminho ruim
    porta = config["porta"]
    na_rede = config["receptor_na_rede"] is True
    host = "0.0.0.0" if na_rede else "127.0.0.1"
    url = f"http://localhost:{porta}"
    trava_srv = trava.do_servidor(ctx.pasta_dados)
    servidor = None

    if trava_srv.tomar():
        try:
            servidor = ServidorHTTP((host, porta), Servidor, ctx)
        except OSError:
            servidor = _assumir_porta(host, porta, ctx, assumir_mesma_versao)
    else:
        servidor = _assumir_porta(host, porta, ctx, assumir_mesma_versao)
        if servidor is not None:
            for _ in range(20):                           # ela solta a trava ao sair
                if trava_srv.tomar():
                    break
                time.sleep(0.5)
            else:
                servidor.server_close()
                servidor = None
    if servidor is None:
        info = _info_porta(porta)
        if info and info.get("app") == APP_ID and info.get("casa") == ctx.id_casa:
            raise JaRodando(porta, info.get("versao"))
        if not trava_srv.tomar():
            raise RuntimeError("O Zay Health já está rodando com esta pasta de dados (em outra "
                               "porta). Encerre-o antes.")
        if info and info.get("app") == APP_ID:
            raise RuntimeError(f"Outra cópia do Zay Health (outra pasta de dados) ocupa a porta "
                               f"{porta}. Encerre-a ou troque \"porta\" no config.")
        raise RuntimeError(f"A porta {porta} está ocupada por outro programa. "
                           "Troque \"porta\" no health-config.json.")
    ctx.iniciar_backups()
    return {"servidor": servidor, "ctx": ctx, "trava": trava_srv, "porta": porta,
            "na_rede": na_rede, "url": url, "retomados": ctx.retomar_pendentes()}


USO = """uso:
  python servidor.py               sobe o receptor e abre o app
  python servidor.py --silencioso  sobe sem abrir o navegador
  python servidor.py reprocessar   reconstrói o banco a partir dos brutos (servidor desligado)"""


def _console_utf8():
    """Console de verdade fala Unicode; saída redirecionada (painel do editor,
    arquivo) vira UTF-8 — sem isso sai 'CÃ³digo'."""
    for fluxo in (sys.stdout, sys.stderr):
        try:
            if fluxo.isatty():
                fluxo.reconfigure(errors="replace")
            else:
                fluxo.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError, OSError):
            pass


def _erro(msg):
    print(msg, file=sys.stderr, flush=True)
    raise SystemExit(1)


def _nome_bak(arq):
    destino = arq.with_name(f"{arq.name}.bak-{datetime.now():%Y%m%d-%H%M%S-%f}")
    while destino.exists():
        destino = destino.with_name(destino.name + "x")
    return destino


def _main_reprocessar(casa, config):
    dados = casa / "dados"
    t_srv, t_imp = trava.do_servidor(dados), trava.da_importacao(dados)
    if not t_srv.tomar():
        _erro("O servidor está rodando. Encerre-o antes de reprocessar.")
    if not t_imp.tomar():
        t_srv.soltar()
        _erro("Uma importação do export.zip está rodando. Espere terminar.")
    try:
        try:
            ctx = Contexto(dados, config, arq_banco=banco_da_casa(casa, config))
        except RuntimeError as e:
            if "MAIS NOVA" in str(e):
                _erro(str(e))
            # schema antigo: guarda como .bak (com o WAL incorporado) e começa do zero
            antigo = banco_da_casa(casa, config)
            import sqlite3 as _sq
            con = _sq.connect(str(antigo))
            try:
                con.execute("PRAGMA wal_checkpoint(TRUNCATE)")
            finally:
                con.close()
            destino = _nome_bak(antigo)
            antigo.replace(destino)
            for sufixo in ("-wal", "-shm"):
                p = Path(str(antigo) + sufixo)
                if p.exists():
                    p.unlink()
            print(f"Banco de versão anterior guardado como {destino.name}")
            ctx = Contexto(dados, config, arq_banco=antigo)
        reprocessar(ctx)
    finally:
        t_imp.soltar()
        t_srv.soltar()


def main():
    args = sys.argv[1:]
    if any(a not in ("reprocessar", "--silencioso") for a in args):
        print(USO, file=sys.stderr)
        raise SystemExit(2)
    _console_utf8()
    silencioso = "--silencioso" in args
    casa = pasta_casa()
    config = carregar_config(arquivo_config(casa))
    if em_pasta_de_nuvem(casa):
        print("ATENÇÃO: a pasta de dados está dentro do OneDrive — os dados de saúde "
              "vão para a nuvem. Ajuste ZAY_HEALTH_CASA se não for isso que você quer.")

    if "reprocessar" in args:
        _main_reprocessar(casa, config)
        return

    try:
        r = subir_receptor(casa, config)
    except JaRodando as e:
        print(f"O Zay Health {e.versao} já está rodando na porta {e.porta}. "
              "(Mudanças no config só valem depois de encerrá-lo.)")
        if not silencioso:
            webbrowser.open(f"http://localhost:{e.porta}")
        return
    except RuntimeError as e:
        _erro(str(e))
    servidor, trava_srv, porta, na_rede, url, retomados = (
        r["servidor"], r["trava"], r["porta"], r["na_rede"], r["url"], r["retomados"])

    ips = ips_da_rede()
    nome = nome_local()
    print("=" * 68)
    print("  Zay Health — receptor do Health Auto Export")
    print(f"  App (só neste PC):      {url}")
    print(f"  Painel do receptor:     {url}/painel")
    if na_rede and ips:
        print(f"  Vincular o iPhone:      http://{ips[0]}:{porta}/parear"
              + (f"   (ou http://{nome}:{porta}/parear)" if nome else ""))
        print("  Código de 6 dígitos:    no painel")
    elif na_rede:
        print("  Sem rede local detectada — o iPhone não vai alcançar este PC.")
    else:
        print("  Receptor fechado para a rede (receptor_na_rede = false).")
    print(f"  Dados e config em:      {casa}")
    print(f"  Python (p/ o Firewall): {sys.executable}")
    if retomados:
        print(f"  {retomados} envio(s) da última execução voltaram para a fila de tradução.")
    print("  Para encerrar:  feche esta janela (ou Ctrl+C)")
    print("=" * 68, flush=True)

    if not silencioso:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        trava_srv.soltar()


if __name__ == "__main__":
    main()
