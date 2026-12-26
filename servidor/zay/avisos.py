"""Avisos: a notificação do aparelho (Web Push), para o app aberto pela Tela de Início do iPhone e para o navegador que aceitar.

ESTE ARQUIVO É IGUAL EM TODOS OS APPS ZAY (CONTRATO-IPHONE.md, parte 3). Copie sem alterar. O que é de um app mora em
`avisos_app.py` (os tipos de aviso, os textos, a tela que o toque abre e de onde saem os fatos) e entra aqui pelo `Ambiente`
(banco, contas, sessões). Como adotar: o PRONTO.md que acompanha este arquivo e o docs/iphone.md do app.

O que o motor garante, seja qual for o app:
- NADA SAI ATÉ A PESSOA LIGAR. Sem aparelho ligado por ela, o motor nem pergunta ao app o que há para avisar.
- SÓ SERVIÇO DE PUSH CONHECIDO: https, sem seguir redirecionamento, e só os hosts de `conferir_endereco`. O endereço é
  conferido ao ligar o aparelho e de novo a cada envio: o que está guardado no banco não é ordem.
- O AVISO VAI CIFRADO para o aparelho (RFC 8291, aes128gcm) e assinado pelo servidor (VAPID, RFC 8292). A Apple, o Google, a
  Mozilla e a Microsoft carregam o pacote e não leem o texto. A chave do servidor nasce na primeira vez, fica onde o app guarda
  os outros segredos (`Ambiente.segredo`) e nunca volta para a tela: só a metade pública.
- TELA BLOQUEADA É PÚBLICA: o texto padrão é o genérico do app. O detalhe só vai se a pessoa ligou "Mostrar detalhes", e só no
  app que tem essa opção (`DETALHES = False`: nunca). Texto padrão com cara de valor em dinheiro é trocado pelo genérico.
- UM FATO, UM AVISO: o que já saiu fica anotado no banco da pessoa e não se repete depois de reiniciar. Vários ao mesmo tempo
  viram um aviso só. No horário de silêncio nada sai: o que ainda for verdade sai junto quando ele acaba.
- LIGAR NÃO DESPEJA: ligar o primeiro aparelho, ou religar um tipo, não manda o que já existia antes.
- O APARELHO VALE ENQUANTO VALE A SESSÃO QUE O LIGOU: sair, encerrar a sessão por outro aparelho, suspender a conta ou a sessão
  vencer desliga os avisos dele. Resposta 404 ou 410 do serviço apaga o aparelho. Até MAX_APARELHOS por pessoa.
- ASSINATURA MORTA NÃO VOLTA: a que o serviço respondeu com 404 ou 410 fica lembrada (só um resumo do endereço e da chave dela,
  em `avisos_mortas`), e `ligar` a recusa. Sem isso o app, ao abrir, religava a mesma assinatura morta, o aviso seguinte a
  apagava de novo, e a pessoa via "ligado" sem receber nada. A tela lê `mortas` no estado, desfaz a morta no navegador e assina
  outra. Assinatura nova, mesmo com o endereço antigo, tem outra chave: nunca é recusada por isto.
- DESLIGADO PELA LISTA FICA DESLIGADO: o aparelho que a pessoa desligou de outro (pelo id, na lista) fica lembrado em
  `avisos_desligadas` (só o id que a lista já mostra) e vai no estado, em `desligadas`. O navegador dele continua com a
  assinatura; ao abrir, a tela a desfaz e não religa sozinha. Sem isso o desligar durava só até aquele aparelho abrir o app.
  "Ligar avisos" nele, pelo toque, liga de novo e apaga a lembrança. Sessão que acabou NÃO entra aqui: a mesma conta entrando
  de novo no mesmo navegador religa sem perguntar, de propósito.
- Aparelho, preferências e histórico moram no banco da pessoa (o que `Ambiente.banco` abrir). O registro do servidor leva só o
  tipo do erro, o código da resposta e o motivo que o serviço deu, se for uma palavra só ("BadJwtToken"): nunca endereço, texto
  ou chave.
- SEM `Topic` E COM `Urgency: high`. Em 25/12/2026 o teste voltou da Apple com 400 num iPhone, sem o motivo registrado (o motor
  jogava a resposta fora). O pedido levava dois cabeçalhos suspeitos, e os dois saíram, sem prova de qual era:
  `Topic: teste`: é opcional, e a Apple recusa com BadWebPushTopic o que "não segue a especificação", sem dizer mais. O `tag`,
  no aparelho, já troca um aviso por outro onde o navegador deixa (no iPhone, por enquanto, eles se somam).
  `Urgency: normal`: há relato público (rastreador do WebKit, defeito 247128, de 2022) de 400 BadUrgency da Apple justamente com
  "normal", que passava com "high". "high" é também o que a Apple pede para tentar entregar na hora; sem ele o aviso pode esperar.
  Se voltar a recusar, o motivo agora fica no registro e a tela do teste diz que foi recusa.
- O envio roda em threads do motor, fora de qualquer pedido e fora da trava da pessoa: serviço de push lento ou fora do ar não
  atrasa nem derruba o app. O relógio e a rede são injetáveis: teste não espera nem sai do computador.
"""
import base64
import hashlib
import json
import queue
import re
import secrets
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Callable

import httpx
import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import Request
from starlette.concurrency import run_in_threadpool

try:
    from zoneinfo import ZoneInfo
except ImportError:                                      # pragma: no cover
    ZoneInfo = None

CONTRATO = 1
FUSO_PADRAO = "America/Sao_Paulo"
MAX_APARELHOS = 10
MAX_MORTAS = 40                                          # assinaturas mortas lembradas por pessoa; a mais antiga sai
MAX_DESLIGADAS = 40                                      # aparelhos desligados pela lista lembrados por pessoa; idem
SILENCIO = ("22:00", "08:00")                            # o padrão: o que cair aqui sai junto quando acaba
CADA = 300                                               # de quanto em quanto tempo o motor pergunta ao app, por pessoa com aparelho ligado
TIQUE = 30.0
TRABALHADORES = 2
TTL, TTL_TESTE = 12 * 3600, 120                          # quanto o serviço guarda para um aparelho desligado: lembrete velho não serve
PRAZO, PRAZO_TOTAL = 8.0, 20.0                           # por envio, e por rodada de envios de uma pessoa
VALE_ASSINATURA = 12 * 3600                              # a Apple recusa mais que 24 h
GUARDAR, ESQUECER = 100, 120 * 86400                     # avisos no histórico; por quanto tempo um fato que sumiu continua "já avisado"
MAX_FATOS, MAX_TITULO, MAX_TEXTO, MAX_ENDERECO, REGISTRO = 40, 80, 240, 2000, 4096
# Os serviços de push que existem: Safari (iPhone e Mac), Chrome e os que usam o FCM, Firefox, Edge. Nenhum outro host recebe pedido.
SERVICOS = ("fcm.googleapis.com", "updates.push.services.mozilla.com")
SERVICOS_COM_SUBDOMINIO = ("push.apple.com", "notify.windows.com")
_RE_ENDERECO = re.compile(r"https://([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)(?::443)?/[A-Za-z0-9._~%:/?=&+-]*")
_RE_CAMINHO = re.compile(r"/(?!/)[A-Za-z0-9_./#?=&%-]{0,200}")
_RE_B64U = re.compile(r"[A-Za-z0-9_-]{1,400}={0,2}")
_RE_HORA = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
_RE_ID = re.compile(r"^[0-9a-f]{16}$")
_RE_TIPO = re.compile(r"^[a-z][a-z0-9_]{0,29}$")
_RE_FUSO = re.compile(r"^[A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2}$")
_RE_CONTROLE = re.compile(r"[\x00-\x1f\x7f]")
_RE_MOTIVO = re.compile(r"[A-Za-z]{3,40}")               # "BadJwtToken": uma palavra. Qualquer outra coisa não vai para o registro
_RE_VALOR = re.compile(r"R\$|\d,\d{2}(?!\d)")              # "R$ 10" ou "1.234,56": dinheiro não vai na tela bloqueada

SCHEMA = """
CREATE TABLE IF NOT EXISTS avisos_aparelhos (id TEXT PRIMARY KEY, endereco TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  sessao TEXT NOT NULL, nome TEXT NOT NULL, criado TEXT NOT NULL, ultimo TEXT, falhas INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS avisos_enviados (chave TEXT PRIMARY KEY, tipo TEXT NOT NULL, quando TEXT NOT NULL, como TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS avisos_historico (n INTEGER PRIMARY KEY AUTOINCREMENT, quando TEXT NOT NULL, tipos TEXT NOT NULL,
  titulo TEXT NOT NULL, texto TEXT NOT NULL, caminho TEXT NOT NULL, visto INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS avisos_cfg (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS avisos_mortas (marca TEXT PRIMARY KEY, quando TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS avisos_desligadas (id TEXT PRIMARY KEY, quando TEXT NOT NULL);
"""
_COLUNAS = "id, endereco, p256dh, auth, sessao, nome, criado, ultimo, falhas"


class Erro(Exception):
    """Vai para a tela: código HTTP, frase e, se houver, campos a mais."""

    def __init__(self, codigo, texto, **mais):
        super().__init__(texto)
        self.codigo, self.texto, self.mais = codigo, texto, mais


class Falha(Exception):
    """O pedido ao serviço de push nem teve resposta. Sem texto: o da biblioteca levaria o endereço do aparelho."""


@dataclass
class Ambiente:
    """O que o motor precisa do app. Cada app guarda conta, sessão e segredo de um jeito: ele diz como, aqui.

    banco(p)                  uma conexão sqlite ABERTA no banco cifrado da pessoa. O motor cria as tabelas `avisos_*`, usa só
                              elas, e fecha a conexão.
    segredo(nome, criar)      os bytes guardados com esse nome onde o app guarda os outros segredos (o banco de contas, que é
                              cifrado e entra no backup). Não existe: chama `criar()`, guarda o que ela devolver e devolve.
    ativa(pessoa_id)          True (pode avisar), False (suspensa ou sem cadastro) ou None (não existe mais).
    pessoa(pessoa_id)         a Pessoa do app (precisa ter `.id`). No app de conta única, um objeto só.
    ids()                     os ids de todas as contas, para a agenda.
    sessoes(pessoa_id)        os ids das sessões VIVAS da pessoa. Aparelho ligado por sessão que não está aqui deixa de receber.
    servicos                  o que `avisos_app.fatos` precisa e só existe depois de o app subir (o motor dos agentes, o Hub...).
    trava(p)                  a trava de gravação da pessoa (padrão: `p.trava`).
    despachar(p, trabalho)    roda `trabalho()` fora da agenda. Padrão: os trabalhadores do motor. O app que exige a pessoa no
                              contexto (Track) passa o seu.
    rede(endereco, cabecalhos, corpo)
                              o POST ao serviço de push: devolve o código da resposta (um int, ou uma `Resposta`, que também leva o
                              motivo da recusa), sem seguir redirecionamento. Padrão: `Rede()`.
                              Só os testes trocam.
    """
    banco: Callable
    segredo: Callable
    ativa: Callable
    pessoa: Callable
    ids: Callable
    sessoes: Callable
    servicos: dict = field(default_factory=dict)
    trava: Callable = lambda p: p.trava
    despachar: Callable | None = None
    rede: Callable | None = None


# ------------------------------------------------------------ o relógio ---

def _agora():
    return datetime.now(timezone.utc)


def _iso(d):
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fuso_de(nome):
    """O fuso da pessoa. Nome desconhecido, ou máquina sem a base de fusos (Windows sem tzdata): Brasília, fixo."""
    if ZoneInfo is not None and isinstance(nome, str) and _RE_FUSO.match(nome):
        try:
            return ZoneInfo(nome)
        except Exception:  # noqa: BLE001 — nome que não existe ou base ausente
            pass
    return timezone(timedelta(hours=-3), "BRT")


def _fuso_valido(nome):
    if not isinstance(nome, str) or not _RE_FUSO.match(nome) or len(nome) > 60:
        return False
    if ZoneInfo is None:
        return True
    try:
        ZoneInfo(nome)
        return True
    except Exception:  # noqa: BLE001
        try:
            ZoneInfo(FUSO_PADRAO)
        except Exception:  # noqa: BLE001 — a máquina não tem a base: aceita o que tem cara de fuso
            return True
        return False


def fim_do_silencio(silencio, local):
    """Se `local` (a hora da pessoa) cai no horário de silêncio, quando ele acaba; senão None. O silêncio pode virar a noite."""
    if not silencio.get("ligado") or silencio["de"] == silencio["ate"]:
        return None
    (h1, m1), (h2, m2) = (tuple(int(x) for x in silencio[k].split(":")) for k in ("de", "ate"))
    de, ate, agora = h1 * 60 + m1, h2 * 60 + m2, local.hour * 60 + local.minute
    dentro = de <= agora < ate if de < ate else agora >= de or agora < ate
    if not dentro:
        return None
    fim = local.replace(hour=h2, minute=m2, second=0, microsecond=0)
    return fim if fim > local else fim + timedelta(days=1)


# ------------------------------------------------------------ o endereço ---

def conferir_endereco(v):
    """O endereço que o navegador deu para este aparelho. Só https, só na porta de sempre e só num serviço de push que existe:
    sem isto, quem cadastra um endereço faria o servidor bater em qualquer lugar da rede dele."""
    m = _RE_ENDERECO.fullmatch(v) if isinstance(v, str) and len(v) <= MAX_ENDERECO else None
    host = m.group(1) if m else ""
    if host not in SERVICOS and not any(host.endswith("." + s) for s in SERVICOS_COM_SUBDOMINIO):
        raise ValueError("este endereço não é de um serviço de notificação conhecido")
    return v


def conferir_caminho(v):
    """A tela que o toque abre: só caminho do próprio app ("/#/extrato"). Endereço inteiro, "//outro.site" e barra invertida não passam."""
    if not isinstance(v, str) or not _RE_CAMINHO.fullmatch(v):
        raise ValueError("o aviso só abre caminho do próprio app")
    return v


def _id(endereco):
    """O aparelho na tela e nas rotas: um resumo do endereço. A tela calcula o mesmo para saber qual é "este aparelho"."""
    return hashlib.sha256(endereco.encode()).hexdigest()[:16]


def _marca(endereco, p256dh):
    """A assinatura, e não só o endereço: um resumo do endereço e da chave pública dela (base64url, sem enchimento). É o que o
    motor guarda da que o serviço deu como morta: não dá para chegar ao aparelho por ele. A tela calcula o mesmo."""
    return hashlib.sha256(f"{endereco}\n{p256dh}".encode()).hexdigest()[:16]


# ---------------------------------------------------------------- a cifra ---

def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def de_b64u(v):
    if not isinstance(v, str) or not _RE_B64U.fullmatch(v):
        raise ValueError("base64 inválido")
    v = v.rstrip("=")
    return base64.urlsafe_b64decode(v + "=" * (-len(v) % 4))


def _ponto(b):
    """A chave pública do aparelho: um ponto da curva P-256, 65 bytes sem compressão. Fora da curva, ValueError."""
    if len(b) != 65 or b[0] != 4:
        raise ValueError("chave pública fora do formato")
    return ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), b)


def _publica(chave):
    return chave.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def _hkdf(sal, material, info, tamanho):
    return HKDF(algorithm=SHA256(), length=tamanho, salt=sal, info=info).derive(material)


def cifrar(texto, p256dh, auth, efemera=None, sal=None):
    """O corpo do pedido ao serviço de push: RFC 8291 sobre aes128gcm (RFC 8188), num registro só.

    `p256dh` e `auth` são do aparelho (bytes). A chave efêmera e o sal são sorteados a cada aviso; só o teste os passa, para
    conferir com o exemplo oficial da RFC."""
    aparelho = _ponto(p256dh)
    if len(auth) != 16:
        raise ValueError("segredo do aparelho fora do formato")
    if len(texto) > REGISTRO - 17:                       # o registro leva mais 1 byte de fim e 16 da marca
        raise ValueError("aviso grande demais")
    efemera, sal = efemera or ec.generate_private_key(ec.SECP256R1()), sal or secrets.token_bytes(16)
    nossa = _publica(efemera)
    material = _hkdf(auth, efemera.exchange(ec.ECDH(), aparelho), b"WebPush: info\x00" + p256dh + nossa, 32)
    chave, nonce = _hkdf(sal, material, b"Content-Encoding: aes128gcm\x00", 16), _hkdf(sal, material, b"Content-Encoding: nonce\x00", 12)
    return sal + REGISTRO.to_bytes(4, "big") + bytes([len(nossa)]) + nossa + AESGCM(chave).encrypt(nonce, texto + b"\x02", None)


def novo_segredo():
    """Os 32 bytes da chave do servidor (um número válido na P-256), sorteados uma vez."""
    return ec.generate_private_key(ec.SECP256R1()).private_numbers().private_value.to_bytes(32, "big")


class Vapid:
    """Quem assina os pedidos ao serviço de push (RFC 8292). O serviço só aceita aviso para um aparelho de quem tem a chave com
    que ele foi ligado: roubar o endereço do aparelho não basta para mandar aviso a ele."""

    def __init__(self, segredo, sub):
        self._chave = ec.derive_private_key(int.from_bytes(segredo, "big"), ec.SECP256R1())
        self.publica, self._sub = b64u(_publica(self._chave)), sub
        self._prontas, self._trava = {}, threading.Lock()

    def __repr__(self):
        return "<Vapid>"                                 # a chave nunca aparece em log nem em erro

    def cabecalho(self, endereco, agora):
        """Authorization para este serviço. A assinatura vale 12 horas e é reaproveitada enquanto faltar mais de uma."""
        servico = "https://" + endereco.split("/", 3)[2]
        with self._trava:
            vence, pronta = self._prontas.get(servico, (None, ""))
            if vence is None or vence - agora < timedelta(hours=1):
                vence = agora + timedelta(seconds=VALE_ASSINATURA)
                pronta = jwt.encode({"aud": servico, "exp": int(vence.timestamp()), "sub": self._sub}, self._chave, algorithm="ES256")
                self._prontas[servico] = (vence, pronta)
        return f"vapid t={pronta}, k={self.publica}"


class Resposta(int):
    """O código que o serviço de push respondeu e, na recusa, o motivo que ele deu ("" se não deu ou se não é uma palavra só)."""
    motivo = ""

    @classmethod
    def de(cls, r):
        eu = cls(r.status_code)
        if not 200 <= eu < 300:
            try:
                dito = json.loads(r.content[:2000])
            except ValueError:
                dito = None
            motivo = dito.get("reason") if isinstance(dito, dict) else None      # a Apple: {"reason": "BadWebPushTopic"}
            eu.motivo = motivo if isinstance(motivo, str) and _RE_MOTIVO.fullmatch(motivo) else ""
        return eu


class Rede:
    """A única saída deste arquivo para a internet. Nunca segue redirecionamento, não usa proxy nem .netrc do sistema e tem
    prazo. Toda falha de rede vira `Falha`, sem a mensagem da biblioteca."""

    def __init__(self, transporte=None, prazo=PRAZO):
        self._c = httpx.Client(transport=transporte, follow_redirects=False, trust_env=False, timeout=prazo)

    def __call__(self, endereco, cabecalhos, corpo):
        try:
            return Resposta.de(self._c.post(endereco, headers=cabecalhos, content=corpo))
        except (httpx.HTTPError, httpx.InvalidURL, OSError):
            raise Falha() from None


# ------------------------------------------------------------ conferir ---

def _frase(v, maximo):
    if not isinstance(v, str):
        raise ValueError("texto fora do formato")
    t = " ".join(_RE_CONTROLE.sub(" ", v).split())
    if not t:
        raise ValueError("texto vazio")
    return t if len(t) <= maximo else t[:maximo - 1].rstrip() + "…"


def conferir_fato(app, f):
    """Um fato do `avisos_app.fatos`, campo a campo:

    tipo      um dos TIPOS do app
    chave     a identidade do fato (texto). Muda quando o fato muda, e só então: o motor avisa uma vez por chave
    titulo, texto   o que aparece na tela bloqueada de quem não ligou "Mostrar detalhes": genérico, sem valor nem nome
    detalhe   opcional, {"titulo"?, "texto"}: o que aparece para quem ligou. O reservado do app não entra nem aqui
    caminho   opcional: a tela que o toque abre (padrão: o CAMINHO do app)
    dados     opcional: o que o `juntar` do app precisar para escrever "3 contas: A, B e C". Volta só para ele: não é guardado
              nem enviado
    """
    if not isinstance(f, dict) or f.get("tipo") not in app.TIPOS:
        raise ValueError("tipo de aviso desconhecido")
    if not isinstance(f.get("chave"), str) or not 0 < len(f["chave"]) <= 1000:
        raise ValueError("fato sem chave")
    d = f.get("detalhe")
    titulo = _frase(f.get("titulo"), MAX_TITULO)
    return {"tipo": f["tipo"], "chave": hashlib.sha256(f["chave"].encode()).hexdigest()[:32], "titulo": titulo, "texto": _frase(f.get("texto"), MAX_TEXTO),
            "caminho": conferir_caminho(f.get("caminho") or getattr(app, "CAMINHO", "/")),
            "detalhe": {"titulo": _frase(d.get("titulo") or titulo, MAX_TITULO), "texto": _frase(d.get("texto"), MAX_TEXTO)} if isinstance(d, dict) else None,
            "dados": f.get("dados")}


def conferir_app(app):
    """O avisos_app.py está inteiro? Roda na partida e no teste: erro aqui é do app, não da pessoa."""
    for nome in ("NOME", "REPOSITORIO", "TIPOS", "fatos"):
        if not hasattr(app, nome):
            raise TypeError(f"avisos_app: falta {nome}")
    # o `sub` da assinatura vai para a Apple e o Google: é o endereço público do projeto, nunca e-mail de pessoa nem o do servidor
    if not isinstance(app.REPOSITORIO, str) or not re.fullmatch(r"https://github\.com/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+", app.REPOSITORIO):
        raise TypeError("avisos_app: REPOSITORIO é o endereço https do repositório do app")
    if not app.TIPOS or not callable(app.fatos):
        raise TypeError("avisos_app: TIPOS não pode ser vazio e fatos é uma função")
    for tipo, d in app.TIPOS.items():
        if not _RE_TIPO.match(str(tipo)) or not d.get("nome") or not d.get("descricao") or _RE_VALOR.search(d["nome"]):
            raise TypeError(f"avisos_app: tipo {tipo} incompleto")
    if not isinstance(getattr(app, "DETALHES", True), bool):
        raise TypeError("avisos_app: DETALHES é True ou False")
    try:
        conferir_caminho(getattr(app, "CAMINHO", "/"))
    except ValueError:
        raise TypeError("avisos_app: CAMINHO é um caminho do próprio app") from None


# ------------------------------------------------------------ o motor ---

class Motor:
    def __init__(self, app, ambiente, relogio=_agora):
        conferir_app(app)
        self.app, self.amb, self.relogio = app, ambiente, relogio
        self._vapid = None
        self._conferir = {}                              # pessoa_id -> quando perguntar de novo o que há para avisar (None: nada ligado)
        self._ocupadas, self._tentativas = set(), {}
        self._trava = threading.Lock()
        self._fila, self._parar, self._ligado = queue.Queue(), threading.Event(), False

    @property
    def detalhes(self):
        """O app tem a opção "Mostrar detalhes"? `DETALHES = False` no avisos_app.py (Health): o texto é sempre o genérico."""
        return getattr(self.app, "DETALHES", True) is True

    @property
    def vapid(self):
        with self._trava:
            if self._vapid is None:
                self._vapid = Vapid(bytes(self.amb.segredo("avisos-vapid", novo_segredo)), self.app.REPOSITORIO)
            return self._vapid

    @property
    def rede(self):
        with self._trava:
            if self.amb.rede is None:
                self.amb.rede = Rede()
            return self.amb.rede

    # ---- banco ----

    @contextmanager
    def _con(self, p, gravar=False):
        trava = self.amb.trava(p) if gravar else None
        if trava:
            trava.acquire()
        try:
            con = self.amb.banco(p)
            try:
                con.executescript(SCHEMA)
                yield con
                con.commit()
            finally:
                con.close()
        finally:
            if trava:
                trava.release()

    @staticmethod
    def _cfg(con, chave, padrao):
        r = con.execute("SELECT valor FROM avisos_cfg WHERE chave = ?", (chave,)).fetchone()
        return json.loads(r[0]) if r else padrao

    def _pref(self, con):
        """As preferências, com o padrão no lugar do que a pessoa nunca mexeu: todos os tipos ligados, silêncio das 22h às 8h,
        sem detalhes. Nada disto manda aviso sem um aparelho ligado por ela."""
        g = self._cfg(con, "preferencias", {})
        tipos, s = (g.get(k) if isinstance(g.get(k), dict) else {} for k in ("tipos", "silencio"))
        return {"tipos": {t: tipos.get(t, d.get("padrao", True)) is True for t, d in self.app.TIPOS.items()},
                "silencio": {"ligado": s.get("ligado", True) is True, **{k: s[k] if _RE_HORA.match(str(s.get(k))) else padrao
                                                                        for k, padrao in zip(("de", "ate"), SILENCIO, strict=True)}},
                "detalhes": self.detalhes and g.get("detalhes") is True,
                "fuso": g["fuso"] if _fuso_valido(g.get("fuso")) else FUSO_PADRAO}

    @staticmethod
    def _gravar_pref(con, pref):
        con.execute("INSERT OR REPLACE INTO avisos_cfg (chave, valor) VALUES ('preferencias', ?)", (json.dumps(pref, ensure_ascii=False),))

    def _vivas(self, pessoa_id):
        return {str(s) for s in self.amb.sessoes(pessoa_id)}

    @staticmethod
    def _tirar_sem_sessao(con, vivas):
        """A sessão que ligou o aparelho acabou (saiu, foi encerrada, venceu, a conta foi suspensa): ele não recebe mais."""
        for r in con.execute("SELECT id, sessao FROM avisos_aparelhos").fetchall():
            if r[1] not in vivas:
                con.execute("DELETE FROM avisos_aparelhos WHERE id = ?", (r[0],))

    @staticmethod
    def _aparelhos(con):
        return [tuple(r) for r in con.execute(f"SELECT {_COLUNAS} FROM avisos_aparelhos ORDER BY criado, id")]

    @staticmethod
    def _nao_lidos(con):
        return con.execute("SELECT COUNT(*) FROM avisos_historico WHERE visto = 0").fetchone()[0]

    # ---- o que a tela vê ----

    def estado(self, p, sessao):
        """Tudo o que a tela Avisos precisa de uma vez. Do aparelho vão só o resumo, o nome e as datas: endereço e chaves não voltam."""
        chave, vivas = self.vapid.publica, self._vivas(p.id)
        with self._con(p) as con:
            pref = self._pref(con)
            return {"contrato": CONTRATO, "chave": chave, "limite": MAX_APARELHOS, "naoLidos": self._nao_lidos(con),
                    "tipos": [{"id": t, "nome": d["nome"], "descricao": d["descricao"], "ligado": pref["tipos"][t]} for t, d in self.app.TIPOS.items()],
                    "silencio": pref["silencio"], "detalhes": pref["detalhes"] if self.detalhes else None,
                    "aparelhos": [{"id": a[0], "nome": a[5], "ligadoEm": a[6], "ultimoEnvio": a[7], "este": a[4] == sessao}
                                  for a in self._aparelhos(con) if a[4] in vivas],
                    "mortas": [r[0] for r in con.execute("SELECT marca FROM avisos_mortas ORDER BY quando DESC, marca")],
                    "desligadas": [r[0] for r in con.execute("SELECT id FROM avisos_desligadas ORDER BY quando DESC, id")]}

    def ligar(self, p, sessao, onde, d):
        """"Ligar avisos" neste aparelho: {"endpoint", "chaves": {"p256dh", "auth"}, "fuso"?}, como o navegador entregou. O aparelho
        fica preso à sessão que pediu. O mesmo aparelho de novo só atualiza; uma sessão tem um aparelho só. A assinatura que o
        serviço deu como morta é recusada (409, "morta"): a tela a desfaz e manda outra.

        Com "troca" (o endereço antigo), quem pede é o service worker, sem a pessoa na tela, porque o navegador trocou a
        assinatura sozinho: só vale para o aparelho que ESTA sessão já tinha ligado. Assim nada é ligado sem o toque de alguém."""
        antigo = d.get("troca") if isinstance(d, dict) else None
        if antigo is not None and (not isinstance(antigo, str) or not 0 < len(antigo) <= 2048):
            raise ValueError("o endereço antigo veio fora do formato")
        chaves = d.get("chaves") if isinstance(d, dict) and isinstance(d.get("chaves"), dict) else {}
        endereco = conferir_endereco(d.get("endpoint") if isinstance(d, dict) else None)
        try:
            p256dh, auth = de_b64u(chaves.get("p256dh")), de_b64u(chaves.get("auth"))
            cifrar(b"", p256dh, auth)                    # as chaves servem? melhor saber agora do que no primeiro aviso
        except ValueError:
            raise ValueError("as chaves do aparelho vieram fora do formato") from None
        aid, agora, vivas = _id(endereco), self.relogio(), self._vivas(p.id)
        with self._con(p, gravar=True) as con:
            if con.execute("SELECT 1 FROM avisos_mortas WHERE marca = ?", (_marca(endereco, b64u(p256dh)),)).fetchone():
                raise Erro(409, 'este aparelho deixou de receber os avisos: toque em "Ligar avisos" de novo', motivo="morta")
            pref = self._pref(con)
            if _fuso_valido(d.get("fuso")) and d["fuso"] != pref["fuso"]:
                self._gravar_pref(con, {**pref, "fuso": d["fuso"]})
            self._tirar_sem_sessao(con, vivas)
            if antigo is not None and not con.execute("SELECT 1 FROM avisos_aparelhos WHERE id = ? AND sessao = ?", (_id(antigo), sessao)).fetchone():
                raise Erro(409, "este aparelho não estava ligado nesta sessão", motivo="troca-recusada")
            con.execute("DELETE FROM avisos_aparelhos WHERE sessao = ? AND id <> ?", (sessao, aid))
            havia = con.execute("SELECT COUNT(*) FROM avisos_aparelhos").fetchone()[0]
            if con.execute("SELECT 1 FROM avisos_aparelhos WHERE id = ?", (aid,)).fetchone():
                con.execute("UPDATE avisos_aparelhos SET endereco = ?, p256dh = ?, auth = ?, sessao = ?, nome = ?, falhas = 0 WHERE id = ?",
                            (endereco, b64u(p256dh), b64u(auth), sessao, str(onde)[:80], aid))
            elif havia >= MAX_APARELHOS:
                raise Erro(409, f"o limite é de {MAX_APARELHOS} aparelhos: desligue um para ligar este", motivo="teto-aparelhos")
            else:
                con.execute("INSERT INTO avisos_aparelhos (id, endereco, p256dh, auth, sessao, nome, criado) VALUES (?, ?, ?, ?, ?, ?, ?)",
                            (aid, endereco, b64u(p256dh), b64u(auth), sessao, str(onde)[:80], _iso(agora)))
            con.execute("DELETE FROM avisos_desligadas WHERE id = ?", (aid,))       # ligado de novo: não está mais desligado pela lista
        if not havia:
            self._base(p, None)
        self.acordar(p.id)
        return self.estado(p, sessao)

    def desligar(self, p, sessao, d):
        """Este aparelho ({"endpoint"}) ou outro da lista ({"id"}). Só os da própria pessoa: o banco aberto é o dela.

        Pelo endereço, quem pede é o navegador do próprio aparelho, que já desfez a assinatura dele. Pelo id, é a lista, de outro
        aparelho: o navegador do desligado continua com a assinatura e a mandaria de volta ao abrir. Por isso o id fica lembrado."""
        aid = d.get("id") if isinstance(d, dict) else None
        pela_lista = aid is not None
        if aid is None and isinstance(d, dict) and isinstance(d.get("endpoint"), str):
            aid = _id(d["endpoint"])
        if not isinstance(aid, str) or not _RE_ID.match(aid):
            raise ValueError("aparelho fora do formato")
        with self._con(p, gravar=True) as con:
            tirou = con.execute("DELETE FROM avisos_aparelhos WHERE id = ?", (aid,)).rowcount
            if tirou and pela_lista:
                con.execute("INSERT OR REPLACE INTO avisos_desligadas (id, quando) VALUES (?, ?)", (aid, _iso(self.relogio())))
                con.execute("DELETE FROM avisos_desligadas WHERE id NOT IN (SELECT id FROM avisos_desligadas ORDER BY quando DESC, id LIMIT ?)",
                            (MAX_DESLIGADAS,))
        return self.estado(p, sessao)

    def mudar(self, p, sessao, d):
        """{tipos?: {id: bool}, silencio?: {ligado?, de?, ate?}, detalhes?: bool, fuso?}. Só o que vier muda."""
        if not isinstance(d, dict) or set(d) - {"tipos", "silencio", "detalhes", "fuso"}:
            raise ValueError("preferência desconhecida")
        religados = set()
        with self._con(p, gravar=True) as con:
            pref = self._pref(con)
            if "tipos" in d:
                t = d["tipos"]
                if not isinstance(t, dict) or set(t) - set(self.app.TIPOS) or any(not isinstance(v, bool) for v in t.values()):
                    raise ValueError("tipo de aviso desconhecido")
                religados = {k for k, v in t.items() if v and not pref["tipos"][k]}
                pref["tipos"].update(t)
            if "silencio" in d:
                s = d["silencio"]
                if not isinstance(s, dict) or set(s) - {"ligado", "de", "ate"} or not isinstance(s.get("ligado", True), bool) \
                        or any(not isinstance(s[k], str) or not _RE_HORA.match(s[k]) for k in ("de", "ate") if k in s):
                    raise ValueError("o horário de silêncio vai de 00:00 a 23:59")
                pref["silencio"].update(s)
                if pref["silencio"]["ligado"] and pref["silencio"]["de"] == pref["silencio"]["ate"]:
                    raise ValueError("o silêncio precisa começar e acabar em horas diferentes")
            if "detalhes" in d:
                if not self.detalhes:
                    raise ValueError("neste app o aviso nunca leva detalhes")
                if not isinstance(d["detalhes"], bool):
                    raise ValueError("detalhes deve ser true ou false")
                pref["detalhes"] = d["detalhes"]
            if "fuso" in d and _fuso_valido(d["fuso"]):
                pref["fuso"] = d["fuso"]
            self._gravar_pref(con, pref)
        if religados:
            self._base(p, religados)
        self.acordar(p.id)
        return self.estado(p, sessao)

    def visto(self, p):
        """A pessoa abriu o app: o número no ícone zera."""
        with self._con(p, gravar=True) as con:
            con.execute("UPDATE avisos_historico SET visto = 1 WHERE visto = 0")
        return {"ok": True, "naoLidos": 0}

    def testar(self, p, sessao):
        """"Mandar um teste": um aviso fixo, agora, para os aparelhos da própria pessoa. Não espera o silêncio (ela está olhando) e
        não conta como não lido. `motivo` diz à tela por que não chegou ao aparelho desta sessão, que é o que ela tem na mão ("" se
        chegou): "recusado", "sumiu" ou "falhou", como em `_mandar`."""
        agora, vivas = self.relogio(), self._vivas(p.id)
        with self._con(p, gravar=True) as con:
            self._tirar_sem_sessao(con, vivas)
            aparelhos, nao_lidos = self._aparelhos(con), self._nao_lidos(con)
        if not aparelhos:
            raise Erro(409, "nenhum aparelho está com os avisos ligados", motivo="sem-aparelho")
        feito = self._mandar(aparelhos, {"titulo": _frase(self.app.NOME, MAX_TITULO), "texto": "Aviso de teste: está funcionando.",
                                         "caminho": getattr(self.app, "CAMINHO", "/"), "tag": "teste", "naoLidos": nao_lidos}, agora, TTL_TESTE)
        with self._con(p, gravar=True) as con:
            self._anotar(con, feito, agora, aparelhos)
        deste = [como for (aid, como), a in zip(feito, aparelhos, strict=True) if a[4] == sessao]
        if not deste and all(como != "ok" for _, como in feito):         # sem aparelho nesta sessão, só interessa se não chegou a nenhum
            deste = [como for _, como in feito]
        motivo = next((como for como in deste if como != "ok"), "")
        return {"enviados": sum(r == "ok" for _, r in feito), "falhas": sum(r != "ok" for _, r in feito), "motivo": motivo,
                "estado": self.estado(p, sessao)}

    def exportar(self, p):
        """Para o "Baixar tudo": preferências, os aparelhos (nome e datas) e o que foi avisado. Endereço e chave de aparelho não
        vão, e a chave do servidor nem mora aqui."""
        with self._con(p) as con:
            pref = self._pref(con)
            return {"preferencias": {**pref, "detalhes": pref["detalhes"] if self.detalhes else None},
                    "aparelhos": [{"nome": a[5], "ligadoEm": a[6], "ultimoEnvio": a[7]} for a in self._aparelhos(con)],
                    "historico": [{"quando": r[0], "titulo": r[1], "texto": r[2], "caminho": r[3], "visto": bool(r[4])}
                                  for r in con.execute("SELECT quando, titulo, texto, caminho, visto FROM avisos_historico ORDER BY n")]}

    # ---- os fatos ----

    def _fatos(self, p, local):
        """O que o app tem a avisar agora, conferido. Fato fora do formato é erro do app: fica de fora e o registro diz."""
        limpos, vistos = [], set()
        for f in self.app.fatos(p, local, self.amb.servicos) or []:
            try:
                g = conferir_fato(self.app, f)
            except (ValueError, TypeError, AttributeError):
                print("avisos: fato fora do formato", flush=True)
                continue
            if g["chave"] not in vistos:
                vistos.add(g["chave"])
                limpos.append(g)
        return limpos[:MAX_FATOS]

    @staticmethod
    def _marcar(con, fatos, como, agora):
        con.executemany("INSERT OR IGNORE INTO avisos_enviados (chave, tipo, quando, como) VALUES (?, ?, ?, ?)",
                        [(f["chave"], f["tipo"], _iso(agora), como) for f in fatos])

    def _base(self, p, tipos):
        """LIGAR NÃO DESPEJA: o que já existia quando a pessoa ligou o primeiro aparelho (ou religou um tipo) fica marcado como
        sabido, sem aviso. Daqui em diante, só o que for novo."""
        agora = self.relogio()
        with self._con(p) as con:
            pref = self._pref(con)
        try:
            fatos = self._fatos(p, agora.astimezone(fuso_de(pref["fuso"])))
        except Exception as e:  # noqa: BLE001 — o registro leva só o tipo: a frase pode ter dado da pessoa
            print(f"avisos: {type(e).__name__}", flush=True)
            return
        with self._con(p, gravar=True) as con:
            self._marcar(con, [f for f in fatos if tipos is None or f["tipo"] in tipos], "calado", agora)

    def _generico(self, fatos):
        if len(fatos) == 1:
            return _frase(self.app.NOME, MAX_TITULO), _frase(self.app.TIPOS[fatos[0]["tipo"]]["nome"], MAX_TEXTO - 1) + "."
        return _frase(self.app.NOME, MAX_TITULO), f"{len(fatos)} avisos novos."

    def _juntar(self, fatos, detalhes):
        """VÁRIOS VIRAM UM: {"titulo", "texto", "caminho", "tag"} do aviso que sai. Um fato: o texto dele. Mais de um: o que o
        `juntar` do app disser, ou "N avisos novos". Sem "Mostrar detalhes", texto com cara de dinheiro é trocado pelo genérico."""
        com = bool(detalhes) and self.detalhes
        if len(fatos) == 1:
            dito = (fatos[0]["detalhe"] if com else None) or fatos[0]
            titulo, texto = dito["titulo"], dito["texto"]
        else:
            titulo, texto = self._generico(fatos)
            if callable(getattr(self.app, "juntar", None)):
                try:
                    dito = self.app.juntar([dict(f) for f in fatos], com)
                    titulo, texto = _frase(dito["titulo"], MAX_TITULO), _frase(dito["texto"], MAX_TEXTO)
                except (ValueError, TypeError, KeyError):
                    print("avisos: juntar fora do formato", flush=True)
        if not com and (_RE_VALOR.search(titulo) or _RE_VALOR.search(texto)):
            print("avisos: texto padrão com valor em dinheiro, trocado pelo genérico", flush=True)
            titulo, texto = self._generico(fatos)
        caminhos = {f["caminho"] for f in fatos}
        return {"titulo": titulo, "texto": texto, "caminho": caminhos.pop() if len(caminhos) == 1 else getattr(self.app, "CAMINHO", "/"),
                "tag": hashlib.sha256("|".join(sorted(f["chave"] for f in fatos)).encode()).hexdigest()[:16]}

    # ---- mandar ----

    def _mandar(self, aparelhos, carga, agora, ttl=TTL):
        """Um aviso para cada aparelho: [(id, "ok" | "sumiu" | "recusado" | "falhou")]. É a parte que depende da internet: roda sem
        trava e sem banco aberto. "sumiu": o serviço disse que o aparelho não existe mais (404, 410), ou o que está guardado não
        serve. "recusado": o serviço respondeu e não aceitou o pedido (o defeito é daqui). "falhou": ele não atendeu, ou pediu para
        esperar (429, 5xx)."""
        corpo = json.dumps({"v": CONTRATO, **carga, "quando": _iso(agora)}, ensure_ascii=False, separators=(",", ":")).encode()
        feito, limite = [], time.monotonic() + PRAZO_TOTAL
        for a in aparelhos:
            try:
                conferir_endereco(a[1])                  # de novo, na hora de sair
                cifrado = cifrar(corpo, de_b64u(a[2]), de_b64u(a[3]))
            except ValueError:
                feito.append((a[0], "sumiu"))
                continue
            if time.monotonic() > limite:                # os serviços estão lentos: o resto fica para a próxima
                feito.append((a[0], "falhou"))
                continue
            try:
                codigo = self.rede(a[1], {"Authorization": self.vapid.cabecalho(a[1], agora), "TTL": str(ttl), "Urgency": "high",
                                          "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream"}, cifrado)
            except Exception as e:  # noqa: BLE001 — sem a mensagem: ela pode levar o endereço do aparelho
                print(f"aviso não saiu: {type(e).__name__}", flush=True)
                codigo = 0
            if codigo and not 200 <= codigo < 300 and codigo not in (404, 410):
                print(f"aviso recusado pelo serviço de push: {int(codigo)} {getattr(codigo, 'motivo', '')}".rstrip(), flush=True)
            feito.append((a[0], "ok" if 200 <= codigo < 300 else "sumiu" if codigo in (404, 410)
                          else "recusado" if 300 <= codigo < 500 and codigo != 429 else "falhou"))
        return feito

    @staticmethod
    def _anotar(con, feito, agora, aparelhos):
        """O que deu cada envio, no banco. `aparelhos` são os que receberam o pedido: do que sumiu fica a marca da assinatura (e
        nada mais dele), para `ligar` não aceitar a mesma de volta."""
        marcas = {a[0]: _marca(a[1], a[2]) for a in aparelhos}
        for aid, como in feito:
            if como == "sumiu":
                con.execute("DELETE FROM avisos_aparelhos WHERE id = ?", (aid,))
                con.execute("INSERT OR REPLACE INTO avisos_mortas (marca, quando) VALUES (?, ?)", (marcas[aid], _iso(agora)))
                con.execute("DELETE FROM avisos_mortas WHERE marca NOT IN (SELECT marca FROM avisos_mortas ORDER BY quando DESC, marca LIMIT ?)",
                            (MAX_MORTAS,))
            elif como == "ok":
                con.execute("UPDATE avisos_aparelhos SET ultimo = ?, falhas = 0 WHERE id = ?", (_iso(agora), aid))
            else:
                con.execute("UPDATE avisos_aparelhos SET falhas = falhas + 1 WHERE id = ?", (aid,))

    def _olhar(self, pid, agora):
        """A vez de uma pessoa: o que o app tem a avisar que ainda não saiu, num aviso só. Devolve quando olhar de novo (None: ela
        não tem nada ligado, e só volta à agenda quando ligar)."""
        ativa = self.amb.ativa(pid)
        if ativa is None:                                # a conta não existe mais
            self.esquecer(pid)
            return None
        if ativa is not True:                            # suspensa ou sem cadastro: não recebe nada; espera
            return agora + timedelta(hours=1)
        p, vivas = self.amb.pessoa(pid), self._vivas(pid)
        with self._con(p, gravar=True) as con:
            self._tirar_sem_sessao(con, vivas)
            aparelhos, pref, nao_lidos = self._aparelhos(con), self._pref(con), self._nao_lidos(con)
            sabidos = {r[0] for r in con.execute("SELECT chave FROM avisos_enviados")}
        if not aparelhos or not any(pref["tipos"].values()):
            return None                                  # sem isto o motor nem pergunta ao app
        local = agora.astimezone(fuso_de(pref["fuso"]))
        fim = fim_do_silencio(pref["silencio"], local)
        if fim is not None:
            return fim.astimezone(timezone.utc)
        fatos = self._fatos(p, local)
        novos = [f for f in fatos if f["chave"] not in sabidos]
        mandar = [f for f in novos if pref["tipos"][f["tipo"]]]
        aviso, feito = None, []
        if mandar:
            aviso = self._juntar(mandar, pref["detalhes"])
            feito = self._mandar(aparelhos, {**aviso, "naoLidos": nao_lidos + 1}, agora)
        saiu = any(como == "ok" for _, como in feito)
        with self._con(p, gravar=True) as con:
            self._anotar(con, feito, agora, aparelhos)
            self._marcar(con, [f for f in novos if not pref["tipos"][f["tipo"]]], "calado", agora)      # tipo desligado: não sai nem depois
            if saiu:                                     # chegou a pelo menos um aparelho: está dito
                self._marcar(con, mandar, "enviado", agora)
                con.execute("INSERT INTO avisos_historico (quando, tipos, titulo, texto, caminho) VALUES (?, ?, ?, ?, ?)",
                            (_iso(agora), json.dumps(sorted({f["tipo"] for f in mandar})), aviso["titulo"], aviso["texto"], aviso["caminho"]))
                con.execute("DELETE FROM avisos_historico WHERE n <= (SELECT MAX(n) FROM avisos_historico) - ?", (GUARDAR,))
            agora_valem = {f["chave"] for f in fatos}
            velhos = [r[0] for r in con.execute("SELECT chave FROM avisos_enviados WHERE quando < ?", (_iso(agora - timedelta(seconds=ESQUECER)),))]
            con.executemany("DELETE FROM avisos_enviados WHERE chave = ?", [(k,) for k in velhos if k not in agora_valem])
        if mandar and not saiu and any(como in ("falhou", "recusado") for _, como in feito):     # nenhum aceitou: tenta de novo, cada vez mais devagar
            with self._trava:
                n = self._tentativas[pid] = self._tentativas.get(pid, 0) + 1
            return agora + timedelta(seconds=min(CADA * 2 ** n, 3600))
        with self._trava:
            self._tentativas.pop(pid, None)
        return agora + timedelta(seconds=getattr(self.app, "CADA", CADA))

    # ---- a agenda ----

    def acordar(self, pessoa_id):
        """Olhar esta pessoa na próxima passada da agenda: ela mexeu nos avisos, ou o app sabe que há novidade (um agente terminou)."""
        with self._trava:
            self._conferir[pessoa_id] = self.relogio()

    def esquecer(self, pessoa_id):
        """A conta foi apagada: a agenda não pergunta mais por ela (o banco some com a pasta)."""
        with self._trava:
            self._conferir.pop(pessoa_id, None)
            self._tentativas.pop(pessoa_id, None)

    def iniciar(self):
        """Liga a agenda dentro do processo que já existe: uma thread que marca as horas e poucos trabalhadores."""
        agora = self.relogio()
        with self._trava:
            for n, pid in enumerate(self.amb.ids()):         # aos poucos: abrir o banco de todos de uma vez pesa
                self._conferir.setdefault(pid, agora + timedelta(seconds=2 * n))
            if self._ligado:
                return
            self._ligado = True
        if self.amb.despachar is None:
            for i in range(TRABALHADORES):
                threading.Thread(target=self._trabalhador, name=f"avisos-{i}", daemon=True).start()
        threading.Thread(target=self._marcar_horas, name="avisos-agenda", daemon=True).start()

    def parar(self):
        self._parar.set()

    def _marcar_horas(self):
        while not self._parar.wait(TIQUE):
            try:
                self.tique()
            except Exception as e:  # noqa: BLE001
                print(f"agenda dos avisos: {type(e).__name__}", flush=True)

    def _trabalhador(self):
        while not self._parar.is_set():
            trabalho = self._fila.get()
            try:
                trabalho()
            except Exception as e:  # noqa: BLE001
                print(f"avisos: {type(e).__name__}", flush=True)

    def tique(self):
        """Uma passada da agenda: só as pessoas que têm algo ligado e chegou a hora. Chamada a cada TIQUE segundos, ou pelo teste."""
        agora = self.relogio()
        with self._trava:
            vencidas = [pid for pid, quando in self._conferir.items() if quando is not None and quando <= agora and pid not in self._ocupadas]
            self._ocupadas.update(vencidas)
        for pid in vencidas:
            trabalho = lambda pid=pid: self._vez_de(pid, agora)  # noqa: E731
            if self.amb.despachar is not None:
                self.amb.despachar(self.amb.pessoa(pid), trabalho)
            elif self._ligado:
                self._fila.put(trabalho)
            else:                                            # sem agenda ligada (teste): na hora
                trabalho()

    def _vez_de(self, pid, agora):
        try:
            seguinte = self._olhar(pid, agora)
        except Exception as e:  # noqa: BLE001 — o banco de uma pessoa não derruba a agenda das outras
            print(f"avisos: {type(e).__name__}", flush=True)
            seguinte = agora + timedelta(hours=1)
        with self._trava:
            self._ocupadas.discard(pid)
            # quem mexeu nos avisos no meio pediu outra olhada: fica a dela. Conta apagada no meio não volta para a agenda.
            if pid in self._conferir and (self._conferir[pid] is None or self._conferir[pid] <= agora):
                self._conferir[pid] = seguinte


# ------------------------------------------------------------ as rotas ---

def montar_rotas(app, motor, *, quem, ler_json, recusa, limitar=None):
    """As rotas dos avisos, iguais em todos os apps (só GET e POST). O web.py do app entrega os seus porteiros:

    quem(request)       (a Pessoa da sessão, o id da sessão, o nome do aparelho como aparece em Segurança). Levanta a recusa do
                        app se não há sessão. O id da pessoa vem SÓ daqui: nenhuma rota recebe pessoa nem sessão no pedido
    ler_json(request)   corrotina que lê o corpo com o teto do app
    recusa              a exceção de resposta do app: recusa(codigo, frase, **campos)
    limitar(p, nome, teto, segundos)   o limitador de tentativas do app
    """
    async def responder(fazer):
        try:
            return await run_in_threadpool(fazer)
        except Erro as e:
            raise recusa(e.codigo, e.texto, **e.mais) from None
        except ValueError as e:
            raise recusa(400, str(e)) from None

    def gravacao(nome, fazer, teto, segundos):
        async def rota(request: Request):
            await run_in_threadpool(quem, request)           # a sessão antes do corpo
            d = await ler_json(request)

            def agir():
                p, sessao, onde = quem(request)
                if limitar:
                    limitar(p, nome, teto, segundos)
                return fazer(p, sessao, onde, d)
            return await responder(agir)
        return rota

    @app.get("/api/avisos")
    async def avisos_estado(request: Request):
        def ler():
            p, sessao, _ = quem(request)
            return motor.estado(p, sessao)
        return await responder(ler)

    app.post("/api/avisos/aparelho")(gravacao("avisos-aparelho", motor.ligar, 30, 3600))
    app.post("/api/avisos/aparelho/desligar")(gravacao("avisos-aparelho", lambda p, sessao, onde, d: motor.desligar(p, sessao, d), 30, 3600))
    app.post("/api/avisos/preferencias")(gravacao("avisos-preferencias", lambda p, sessao, onde, d: motor.mudar(p, sessao, d), 120, 3600))
    app.post("/api/avisos/teste")(gravacao("avisos-teste", lambda p, sessao, onde, d: motor.testar(p, sessao), 6, 60))
    app.post("/api/avisos/visto")(gravacao("avisos-visto", lambda p, sessao, onde, d: motor.visto(p), 600, 3600))
