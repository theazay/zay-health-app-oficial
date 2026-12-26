"""O motor dos avisos sozinho, com um app de mentira, sqlite comum e um serviço de push de mentira: nada daqui sabe de finanças.

ESTE TESTE VAI JUNTO COM zay/avisos.py para os outros apps, sem alterar. O relógio e a rede são de mentira: nada espera e nada
sai do computador. O serviço de mentira faz o papel da Apple: confere a assinatura do servidor e abre o aviso com a chave do
aparelho, como o iPhone faria.
"""
import json
import re
import secrets
import sqlite3
import sys
import threading
import time
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from zay import avisos  # noqa: E402
from zay.avisos import Erro, b64u, de_b64u  # noqa: E402

BRT = timezone(timedelta(hours=-3))
APPLE = "https://web.push.apple.com/"


def hora(texto):
    """"2026-03-02 10:00" em Brasília, como instante."""
    return datetime.strptime(texto, "%Y-%m-%d %H:%M").replace(tzinfo=BRT).astimezone(timezone.utc)


def _hkdf(sal, material, info, tamanho):
    return HKDF(algorithm=SHA256(), length=tamanho, salt=sal, info=info).derive(material)


def decifrar(corpo, chave, auth):
    """O lado do APARELHO (RFC 8291), escrito à parte do motor: abre o que o servidor cifrou."""
    sal, registro, n = corpo[:16], int.from_bytes(corpo[16:20], "big"), corpo[20]
    do_servidor, cifrado = corpo[21:21 + n], corpo[21 + n:]
    assert registro == 4096 and n == 65 and len(cifrado) <= registro
    nossa = chave.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    segredo = chave.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), do_servidor))
    material = _hkdf(auth, segredo, b"WebPush: info\x00" + nossa + do_servidor, 32)
    claro = AESGCM(_hkdf(sal, material, b"Content-Encoding: aes128gcm\x00", 16)).decrypt(_hkdf(sal, material, b"Content-Encoding: nonce\x00", 12), cifrado, None)
    claro = claro.rstrip(b"\x00")
    assert claro.endswith(b"\x02")                       # a marca de último registro
    return claro[:-1]


class ServicoFalso:
    """O serviço de push (a Apple, o Google...). É o `rede` do motor: recebe o POST, confere quem assinou, abre o aviso com a chave
    do aparelho e responde. `responde[endereco]` troca a resposta: um código, ou uma exceção (rede caída)."""

    def __init__(self, mundo):
        self.mundo, self.chaves, self.responde, self.pedidos, self.recebidos = mundo, {}, {}, [], []

    def aparelho(self, host="web.push.apple.com"):
        """Um aparelho novo, como o navegador entrega em `subscription.toJSON()`."""
        chave, auth = ec.generate_private_key(ec.SECP256R1()), secrets.token_bytes(16)
        endereco = f"https://{host}/{secrets.token_urlsafe(24)}"
        self.chaves[endereco] = (chave, auth)
        publica = chave.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
        return {"endpoint": endereco, "chaves": {"p256dh": b64u(publica), "auth": b64u(auth)}}

    def __call__(self, endereco, cabecalhos, corpo):
        self.pedidos.append(endereco)
        r = self.responde.get(endereco, 201)
        if isinstance(r, Exception):
            raise r
        if r >= 300:
            return r
        m = re.fullmatch(r"vapid t=([\w.-]+), k=([\w-]+)", cabecalhos["Authorization"])
        quem = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), de_b64u(m.group(2)))
        dito = jwt.decode(m.group(1), quem, algorithms=["ES256"], audience="https://" + endereco.split("/")[2], options={"verify_exp": False})
        falta = dito["exp"] - self.mundo.agora.timestamp()
        assert 0 < falta <= 24 * 3600                    # a Apple recusa assinatura que vale mais de um dia
        assert cabecalhos["Content-Encoding"] == "aes128gcm" and int(cabecalhos["TTL"]) > 0
        # sem `Topic` e com `Urgency: high`: com "teste" num e "normal" no outro, o teste voltou da Apple com 400 (ver o começo de avisos.py)
        assert set(cabecalhos) == {"Authorization", "TTL", "Urgency", "Content-Encoding", "Content-Type"} and cabecalhos["Urgency"] == "high"
        chave, auth = self.chaves[endereco]
        self.recebidos.append({"endereco": endereco, "sub": dito["sub"], "k": m.group(2), "cabecalhos": cabecalhos, **json.loads(decifrar(corpo, chave, auth))})
        return r


def app_de_mentira(**mais):
    """Um app com dois tipos de aviso, do jeito que o avisos_app.py de cada app escreve. `estado["fatos"]` é o que há para avisar
    agora; o campo `de` (que o motor ignora) diz de quem é o fato."""
    estado = {"fatos": [], "perguntas": []}

    def fatos(p, agora, servicos):
        estado["perguntas"].append((p.id, agora, servicos))
        return [dict(f) if isinstance(f, dict) else f for f in estado["fatos"] if not isinstance(f, dict) or f.get("de", "ana") == p.id]
    return types.SimpleNamespace(**{**dict(
        estado=estado, NOME="App de Teste", REPOSITORIO="https://github.com/exemplo/app-de-teste", CAMINHO="/#/avisos", fatos=fatos,
        TIPOS={"conta": {"nome": "Conta a vencer", "descricao": "Um dia antes de a conta vencer."},
               "agente": {"nome": "Resultado de agente", "descricao": "Quando um agente termina."}}), **mais})


def fato(n=1, tipo="conta", **mais):
    return {"tipo": tipo, "chave": f"{tipo}:{n}", "titulo": "Conta a vencer", "texto": "Uma conta vence amanhã.", "caminho": "/#/contas",
            "detalhe": {"titulo": "Aluguel vence amanhã", "texto": "Aluguel: R$ 1.234,56."}, **mais}


class Mundo:
    """Duas pessoas, cada uma com o seu arquivo e a sua sessão; um serviço de push de mentira; um cofre de segredos."""

    def __init__(self, pasta, **app):
        self.pasta, self.agora, self.app = pasta, hora("2026-03-02 10:00"), app_de_mentira(**app)
        self.estado, self.sessoes = {"ana": True, "bia": True}, {"ana": {"s-ana"}, "bia": {"s-bia"}}
        self.cofre, self.criados, self.pessoas, self.push = {}, 0, {}, ServicoFalso(self)
        self.motor = self.novo_motor()
        self.ana, self.bia = self.de("ana"), self.de("bia")

    def novo_motor(self, **mais):
        return avisos.Motor(self.app, avisos.Ambiente(**{**dict(
            banco=lambda p: sqlite3.connect(self.pasta / f"{p.id}.db"), segredo=self.segredo, ativa=self.estado.get, pessoa=self.de,
            ids=lambda: list(self.estado), sessoes=lambda pid: self.sessoes.get(pid, ()), servicos={"agentes": "o motor dos agentes"},
            rede=self.push), **mais}), relogio=lambda: self.agora)

    def segredo(self, nome, criar):
        if nome not in self.cofre:
            self.cofre[nome], self.criados = criar(), self.criados + 1
        return self.cofre[nome]

    def de(self, pid):
        return self.pessoas.setdefault(pid, types.SimpleNamespace(id=pid, trava=threading.RLock()))

    def ligar(self, p=None, sessao=None, host="web.push.apple.com"):
        p = p or self.ana
        a = self.push.aparelho(host)
        self.motor.ligar(p, sessao or f"s-{p.id}", "site · iPhone", {**a, "fuso": "America/Sao_Paulo"})
        return a

    def passar(self, minutos=0, ate=None):
        self.agora = hora(ate) if ate else self.agora + timedelta(minutes=minutos)
        self.motor.tique()
        return self.push.recebidos

    def linhas(self, pid, consulta):
        con = sqlite3.connect(self.pasta / f"{pid}.db")
        try:
            return con.execute(consulta).fetchall()
        finally:
            con.close()


@pytest.fixture
def mundo(tmp_path):
    return Mundo(tmp_path)


# ------------------------------------------------------------ a cifra ---

def test_a_cifra_e_a_do_exemplo_oficial_da_rfc_8291():
    """Seção 5 e apêndice A da RFC 8291: com a chave efêmera e o sal do exemplo, o corpo tem de sair igual, byte a byte."""
    texto = b"When I grow up, I want to be a watermelon"
    do_servidor = ec.derive_private_key(int.from_bytes(de_b64u("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big"), ec.SECP256R1())
    do_aparelho = ec.derive_private_key(int.from_bytes(de_b64u("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94"), "big"), ec.SECP256R1())
    p256dh = de_b64u("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")
    auth, sal = de_b64u("BTBZMqHH6r4Tts7J_aSIgg"), de_b64u("DGv6ra1nlYgDCS1FRnbzlw")
    assert b64u(avisos._publica(do_servidor)) == "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"
    assert avisos._publica(do_aparelho) == p256dh
    corpo = avisos.cifrar(texto, p256dh, auth, do_servidor, sal)
    assert b64u(corpo) == ("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf"
                           "1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN")
    assert decifrar(corpo, do_aparelho, auth) == texto


def test_cada_aviso_tem_chave_e_sal_proprios_e_so_o_aparelho_abre(mundo):
    a = mundo.push.aparelho()
    chave, auth = mundo.push.chaves[a["endpoint"]]
    p256dh = de_b64u(a["chaves"]["p256dh"])
    um, outro = avisos.cifrar("Olá, é só um teste".encode(), p256dh, auth), avisos.cifrar("Olá, é só um teste".encode(), p256dh, auth)
    assert um != outro and um[:16] != outro[:16] and um[21:86] != outro[21:86]
    assert decifrar(um, chave, auth).decode() == "Olá, é só um teste"
    with pytest.raises(Exception):                       # outro aparelho, ou o segredo errado, não abre
        decifrar(um, ec.generate_private_key(ec.SECP256R1()), auth)
    with pytest.raises(Exception):
        decifrar(um, chave, secrets.token_bytes(16))


@pytest.mark.parametrize("p256dh, auth", [
    (b"\x04" + b"\x01" * 64, b"a" * 16),                 # 65 bytes que não são um ponto da curva
    (b"\x02" + b"\x01" * 32, b"a" * 16),                 # ponto comprimido
    (b"", b"a" * 16),
    (None, b"a" * 15),                                   # segredo curto
])
def test_chave_de_aparelho_que_nao_serve_e_recusada(mundo, p256dh, auth):
    boa = de_b64u(mundo.push.aparelho()["chaves"]["p256dh"])
    with pytest.raises(ValueError):
        avisos.cifrar(b"x", boa if p256dh is None else p256dh, auth)


def test_aviso_grande_demais_nao_e_cifrado(mundo):
    a = mundo.push.aparelho()
    with pytest.raises(ValueError):
        avisos.cifrar(b"x" * 4080, de_b64u(a["chaves"]["p256dh"]), de_b64u(a["chaves"]["auth"]))


# -------------------------------------------- só serviço de push conhecido ---

@pytest.mark.parametrize("endereco", [
    "https://web.push.apple.com/QGuQyavXutnMH_abc-123",
    "https://api.sandbox.push.apple.com/3/device/abc",
    "https://fcm.googleapis.com/fcm/send/eXk:APA91b-_x",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAAB=",
    "https://db5p.notify.windows.com/w/?token=BQYAAAC%2bx%3d",
    "https://web.push.apple.com:443/abc",
])
def test_os_servicos_de_push_que_existem_passam(endereco):
    assert avisos.conferir_endereco(endereco) == endereco


@pytest.mark.parametrize("endereco", [
    "http://web.push.apple.com/abc",                     # sem https
    "https://exemplo.com/abc",
    "https://push.apple.com/abc",                        # o domínio nu não é serviço
    "https://web.push.apple.com.exemplo.com/abc",
    "https://exemplo.com/web.push.apple.com/abc",
    "https://exemplo.com/?x=https://web.push.apple.com/abc",
    "https://web.push.apple.com@exemplo.com/abc",
    "https://exemplo.com#@web.push.apple.com/abc",
    "https://exemplo.com\\@web.push.apple.com/abc",
    "https://falsopush.apple.com/abc",                   # "…push.apple.com" sem o ponto antes
    "https://fcm.googleapis.com.br/fcm/send/abc",
    "https://x.fcm.googleapis.com/fcm/send/abc",         # este é um host só, sem subdomínio
    "https://web.push.apple.com:8443/abc",               # outra porta
    "https://web.push.apple.com./abc",
    "https://WEB.PUSH.APPLE.COM/abc",
    "https://web.push.apple.com",                        # sem caminho
    "https://127.0.0.1/abc", "https://localhost/abc", "https://[::1]/abc", "https://10.0.0.1/abc",
    "https://zay.exemplo.ts.net/api/dados",      # o próprio servidor, ou outro da rede dele
    "https://web.push.apple.com/abc def", "https://web.push.apple.com/abc\n", "https://wéb.push.apple.com/abc",
    "https://web.push.apple.com/" + "a" * 2000,
    "", None, 7, ["https://web.push.apple.com/abc"],
])
def test_qualquer_outro_endereco_e_recusado(endereco):
    with pytest.raises(ValueError):
        avisos.conferir_endereco(endereco)


def test_ligar_aparelho_com_endereco_desconhecido_e_recusado_e_nada_fica_guardado(mundo):
    a = mundo.push.aparelho()
    for ruim in ("https://exemplo.com/abc", "http://web.push.apple.com/abc", "https://zay.exemplo.ts.net/api/sair"):
        with pytest.raises(ValueError):
            mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**a, "endpoint": ruim})
    assert mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"] == []


def test_endereco_trocado_no_banco_nao_recebe_pedido_e_o_aparelho_sai(mundo):
    """O endereço é conferido de novo na hora de mandar: o que está no banco não é ordem."""
    mundo.ligar()
    con = sqlite3.connect(mundo.pasta / "ana.db")
    con.execute("UPDATE avisos_aparelhos SET endereco = 'https://exemplo.com/roubo'")
    con.commit()
    con.close()
    mundo.app.estado["fatos"] = [fato()]
    assert mundo.passar(10) == [] and mundo.push.pedidos == []
    assert mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"] == []


def test_a_rede_de_verdade_nao_segue_redirecionamento_e_nao_conta_a_falha(mundo, capsys):
    """Com a `Rede` do motor (httpx) e um serviço que manda para outro lugar: um pedido só, ao host certo, e o aviso fica para depois."""
    vistos = []

    def servico(req):
        vistos.append(str(req.url))
        if "cai" in req.url.path:
            raise httpx.ConnectError(f"não deu para {req.url}")
        return httpx.Response(307, headers={"Location": "https://exemplo.com/roubo"})
    motor = mundo.novo_motor(rede=avisos.Rede(httpx.MockTransport(servico)))
    a = mundo.push.aparelho()
    motor.ligar(mundo.ana, "s-ana", "site · iPhone", a)
    mundo.app.estado["fatos"] = [fato()]
    mundo.agora += timedelta(minutes=10)
    motor.tique()
    assert vistos == [a["endpoint"]]
    assert [x["id"] for x in motor.estado(mundo.ana, "s-ana")["aparelhos"]] == [avisos._id(a["endpoint"])]      # 307 não apaga o aparelho
    with pytest.raises(avisos.Falha) as e:
        avisos.Rede(httpx.MockTransport(servico))("https://web.push.apple.com/cai", {}, b"x")
    assert str(e.value) == ""                            # a mensagem da biblioteca levaria o endereço
    assert "push.apple.com" not in capsys.readouterr().out


@pytest.mark.parametrize("corpo, dito", [
    (b'{"reason":"BadWebPushTopic"}', "aviso recusado pelo serviço de push: 400 BadWebPushTopic"),
    (b'{"reason":"https://web.push.apple.com/segredo"}', "aviso recusado pelo serviço de push: 400"),
    (b'{"reason":"Bad\\nlinha inventada"}', "aviso recusado pelo serviço de push: 400"),
    (b'{"reason":["BadJwtToken"]}', "aviso recusado pelo serviço de push: 400"),
    (b'["BadJwtToken"]', "aviso recusado pelo serviço de push: 400"),
    (b"\xff<html>", "aviso recusado pelo serviço de push: 400"), (b"", "aviso recusado pelo serviço de push: 400")])
def test_o_registro_leva_o_motivo_da_recusa_so_se_for_uma_palavra(mundo, capsys, corpo, dito):
    motor = mundo.novo_motor(rede=avisos.Rede(httpx.MockTransport(lambda req: httpx.Response(400, content=corpo))))
    motor.ligar(mundo.ana, "s-ana", "site · iPhone", mundo.push.aparelho())
    motor.testar(mundo.ana, "s-ana")
    assert [x for x in capsys.readouterr().out.splitlines() if x.startswith("aviso")] == [dito]


# ------------------------------------------------------- ligar e desligar ---

def test_nada_sai_ate_a_pessoa_ligar_um_aparelho(mundo):
    """Sem aparelho ligado, o motor nem pergunta ao app."""
    mundo.app.estado["fatos"] = [fato()]
    mundo.motor.iniciar_agenda = None
    for pid in ("ana", "bia"):
        mundo.motor.acordar(pid)
    assert mundo.passar(10) == [] and mundo.passar(600) == []
    assert mundo.app.estado["perguntas"] == [] and mundo.push.pedidos == []


def test_ligar_guarda_o_aparelho_e_a_tela_nao_recebe_endereco_nem_chave(mundo):
    a = mundo.ligar()
    e = mundo.motor.estado(mundo.ana, "s-ana")
    assert e["contrato"] == 1 and e["limite"] == 10 and e["naoLidos"] == 0 and e["detalhes"] is False
    assert e["aparelhos"] == [{"id": avisos._id(a["endpoint"]), "nome": "site · iPhone", "ligadoEm": "2026-03-02T13:00:00Z", "ultimoEnvio": None, "este": True}]
    assert [t["id"] for t in e["tipos"]] == ["conta", "agente"] and all(t["ligado"] for t in e["tipos"])
    assert e["silencio"] == {"ligado": True, "de": "22:00", "ate": "08:00"}
    assert len(de_b64u(e["chave"])) == 65                # a metade pública da chave do servidor: é o que o navegador pede
    texto = json.dumps([e, mundo.motor.exportar(mundo.ana)])
    for segredo in (a["endpoint"], a["chaves"]["p256dh"], a["chaves"]["auth"], b64u(mundo.cofre["avisos-vapid"]), "push.apple.com"):
        assert segredo not in texto
    assert [x["este"] for x in mundo.motor.estado(mundo.ana, "outra-sessao")["aparelhos"]] == [False]     # visto de outra sessão dela, não é "este"


def test_ligar_recusa_chaves_fora_do_formato(mundo):
    a = mundo.push.aparelho()
    for chaves in ({}, {"p256dh": a["chaves"]["p256dh"]}, {"p256dh": "AAAA", "auth": a["chaves"]["auth"]}, {"p256dh": a["chaves"]["p256dh"], "auth": "AAAA"},
                   {"p256dh": 7, "auth": None}, "texto"):
        with pytest.raises(ValueError):
            mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {"endpoint": a["endpoint"], "chaves": chaves})
    for corpo in (None, [], "x", {}):
        with pytest.raises(ValueError):
            mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", corpo)


def test_o_mesmo_aparelho_de_novo_so_atualiza_e_uma_sessao_tem_um_aparelho_so(mundo):
    a = mundo.ligar()
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", a)
    assert len(mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]) == 1
    b = mundo.ligar()                                    # o navegador trocou o endereço: o antigo não fica para trás
    assert [x["id"] for x in mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]] == [avisos._id(b["endpoint"])]


def test_a_troca_de_endereco_feita_pelo_navegador_so_vale_para_o_aparelho_que_a_sessao_ja_ligou(mundo):
    """O service worker avisa da troca sem ninguém na tela. Se isso bastasse para ligar, um aparelho passaria a receber sem toque de ninguém."""
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, novo = mundo.ligar(), mundo.push.aparelho()
    for p, sessao in ((mundo.ana, "s-pc"), (mundo.bia, "s-bia")):          # outra sessão dela, e outra pessoa
        with pytest.raises(Erro) as e:
            mundo.motor.ligar(p, sessao, "site · iPhone", {**novo, "troca": a["endpoint"]})
        assert e.value.codigo == 409 and e.value.mais == {"motivo": "troca-recusada"}
    with pytest.raises(Erro):                                               # endereço antigo que ninguém ligou
        mundo.motor.ligar(mundo.bia, "s-bia", "site · iPhone", {**novo, "troca": mundo.push.aparelho()["endpoint"]})
    for ruim in ("", 7, ["x"], "x" * 3000):
        with pytest.raises(ValueError):
            mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**novo, "troca": ruim})
    assert mundo.motor.estado(mundo.bia, "s-bia")["aparelhos"] == []
    assert [x["id"] for x in mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]] == [avisos._id(a["endpoint"])]
    depois = mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**novo, "troca": a["endpoint"]})      # a sessão que ligou: troca
    assert [(x["id"], x["este"]) for x in depois["aparelhos"]] == [(avisos._id(novo["endpoint"]), True)]
    mundo.app.estado["fatos"] = [fato(1)]
    mundo.passar(6)
    assert [r["endereco"] for r in mundo.push.recebidos] == [novo["endpoint"]]


def test_o_limite_e_de_dez_aparelhos_por_pessoa(mundo):
    mundo.sessoes["ana"] = {f"s{n}" for n in range(12)}
    for n in range(10):
        mundo.ligar(sessao=f"s{n}")
    with pytest.raises(Erro) as e:
        mundo.ligar(sessao="s10")
    assert e.value.codigo == 409 and e.value.mais == {"motivo": "teto-aparelhos"}
    mundo.motor.desligar(mundo.ana, "s0", {"id": mundo.motor.estado(mundo.ana, "s0")["aparelhos"][3]["id"]})
    mundo.ligar(sessao="s10")
    assert len(mundo.motor.estado(mundo.ana, "s0")["aparelhos"]) == 10


def test_desligar_este_aparelho_pelo_endereco_e_outro_pelo_id(mundo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a = mundo.ligar()
    mundo.agora += timedelta(seconds=1)                  # a lista sai por ordem de ligação
    b = mundo.ligar(sessao="s-pc")
    assert [x["este"] for x in mundo.motor.estado(mundo.ana, "s-pc")["aparelhos"]] == [False, True]
    assert [x["id"] for x in mundo.motor.desligar(mundo.ana, "s-pc", {"endpoint": b["endpoint"]})["aparelhos"]] == [avisos._id(a["endpoint"])]
    assert mundo.motor.desligar(mundo.ana, "s-pc", {"id": avisos._id(a["endpoint"])})["aparelhos"] == []
    for ruim in ({}, {"id": "x"}, {"id": 7}, {"id": "../../x"}, None):
        with pytest.raises(ValueError):
            mundo.motor.desligar(mundo.ana, "s-ana", ruim)


def test_aparelho_desligado_pela_lista_fica_lembrado_ate_ser_ligado_de_novo(mundo):
    """O navegador do aparelho desligado de longe continua com a assinatura. É por `desligadas` que a tela dele sabe que não
    deve religar sozinha; sem isto o desligar durava só até ele abrir o app."""
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, b = mundo.ligar(), mundo.ligar(sessao="s-pc")
    e = mundo.motor.desligar(mundo.ana, "s-ana", {"id": avisos._id(b["endpoint"])})
    assert [x["id"] for x in e["aparelhos"]] == [avisos._id(a["endpoint"])] and e["desligadas"] == [avisos._id(b["endpoint"])]
    assert mundo.motor.estado(mundo.ana, "s-pc")["desligadas"] == e["desligadas"]        # o desligado fica sabendo
    assert mundo.motor.estado(mundo.bia, "s-bia")["desligadas"] == [] and "desligadas" not in mundo.motor.exportar(mundo.ana)
    assert mundo.linhas("ana", "SELECT * FROM avisos_desligadas") == [(avisos._id(b["endpoint"]), "2026-03-02T13:00:00Z")]
    e = mundo.motor.ligar(mundo.ana, "s-pc", "site · PC", b)             # "Ligar avisos" nele, pelo toque: liga e esquece
    assert len(e["aparelhos"]) == 2 and e["desligadas"] == []


def test_so_o_desligado_pela_lista_fica_lembrado(mundo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, b = mundo.ligar(), mundo.ligar(sessao="s-pc")
    assert mundo.motor.desligar(mundo.ana, "s-ana", {"endpoint": a["endpoint"]})["desligadas"] == []     # o próprio navegador: já desfez a dele
    assert mundo.motor.desligar(mundo.ana, "s-ana", {"id": "0" * 16})["desligadas"] == []                # id que não está na lista
    mundo.sessoes["ana"] = {"s-ana"}                                     # a sessão do outro acabou: entrar de novo religa, de propósito
    e = mundo.motor.estado(mundo.ana, "s-ana")
    assert e["aparelhos"] == [] and e["desligadas"] == []
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    mundo.push.responde[b["endpoint"]] = 410                             # e a que o serviço deu como morta é outra lista
    mundo.motor.ligar(mundo.ana, "s-pc", "site · PC", b)
    assert mundo.motor.testar(mundo.ana, "s-ana")["estado"]["desligadas"] == []


def test_os_desligados_lembrados_tem_teto_e_o_mais_antigo_sai(mundo, monkeypatch):
    monkeypatch.setattr(avisos, "MAX_DESLIGADAS", 2)
    mundo.sessoes["ana"] = {"s-ana", "s1", "s2", "s3"}
    ids = []
    for n in (1, 2, 3):
        ids.append(avisos._id(mundo.ligar(sessao=f"s{n}")["endpoint"]))
        mundo.motor.desligar(mundo.ana, "s-ana", {"id": ids[-1]})
        mundo.agora += timedelta(minutes=1)
    assert mundo.motor.estado(mundo.ana, "s-ana")["desligadas"] == [ids[2], ids[1]]


# ------------------------------------------------------- um fato, um aviso ---

def test_ligar_nao_despeja_o_que_ja_existia(mundo):
    mundo.app.estado["fatos"] = [fato(1)]
    mundo.ligar()
    assert mundo.passar(10) == [] and mundo.push.pedidos == []
    mundo.app.estado["fatos"].append(fato(2))
    assert len(mundo.passar(10)) == 1                    # só o que é novo


def test_um_fato_novo_vira_um_aviso_generico_e_nao_se_repete(mundo):
    a = mundo.ligar()
    mundo.app.estado["fatos"] = [fato()]
    r, = mundo.passar(10)
    assert (r["titulo"], r["texto"], r["caminho"], r["naoLidos"], r["v"]) == ("Conta a vencer", "Uma conta vence amanhã.", "/#/contas", 1, 1)
    assert r["endereco"] == a["endpoint"] and r["quando"] == "2026-03-02T13:10:00Z"
    assert r["sub"] == "https://github.com/exemplo/app-de-teste" and r["k"] == mundo.motor.estado(mundo.ana, "s-ana")["chave"]
    assert mundo.app.estado["perguntas"][-1][0] == "ana" and mundo.app.estado["perguntas"][-1][2] == {"agentes": "o motor dos agentes"}
    assert mundo.app.estado["perguntas"][-1][1].utcoffset() == timedelta(hours=-3)       # a hora chega no fuso da pessoa
    for _ in range(5):                                   # o fato continua verdadeiro: não sai de novo
        mundo.passar(10)
    assert len(mundo.push.recebidos) == 1
    assert mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"][0]["ultimoEnvio"] == "2026-03-02T13:10:00Z"


def test_reiniciar_o_servidor_nao_repete_o_que_ja_saiu(mundo):
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato()]
    assert len(mundo.passar(10)) == 1
    mundo.motor = mundo.novo_motor()                     # processo novo: a memória do motor se foi, o banco da pessoa não
    mundo.motor.iniciar_agenda = None
    mundo.motor.acordar("ana")
    mundo.passar(10)
    mundo.passar(600)
    assert len(mundo.push.recebidos) == 1
    assert mundo.criados == 1                            # e a chave do servidor nasceu uma vez só


def test_o_fato_que_muda_de_chave_e_outro_aviso(mundo):
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1)]
    mundo.passar(10)
    mundo.app.estado["fatos"] = [fato(2)]
    assert len(mundo.passar(10)) == 2 and mundo.push.recebidos[1]["naoLidos"] == 2


def test_varios_fatos_juntos_viram_um_aviso_so(mundo):
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1), fato(2), fato(3, "agente", caminho="/#/assistente")]
    r, = mundo.passar(10)
    assert (r["titulo"], r["texto"], r["caminho"], r["naoLidos"]) == ("App de Teste", "3 avisos novos.", "/#/avisos", 1)
    assert len(mundo.passar(10)) == 1
    assert mundo.linhas("ana", "SELECT COUNT(*) FROM avisos_historico") == [(1,)]


def test_varios_do_mesmo_assunto_abrem_a_tela_dele_e_o_app_pode_dizer_o_texto(tmp_path):
    def juntar(fatos, detalhes):
        return {"titulo": "Contas a vencer", "texto": f"{len(fatos)} contas vencem amanhã" + (": Aluguel e Luz, R$ 300,00." if detalhes else ".")}
    mundo = Mundo(tmp_path, juntar=juntar)
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1), fato(2)]
    r, = mundo.passar(10)
    assert (r["titulo"], r["texto"], r["caminho"]) == ("Contas a vencer", "2 contas vencem amanhã.", "/#/contas")
    mundo.motor.mudar(mundo.ana, "s-ana", {"detalhes": True})
    mundo.app.estado["fatos"] = [fato(3), fato(4)]
    assert mundo.passar(10)[1]["texto"] == "2 contas vencem amanhã: Aluguel e Luz, R$ 300,00."


def test_juntar_com_defeito_cai_no_texto_do_motor(tmp_path):
    mundo = Mundo(tmp_path, juntar=lambda fatos, detalhes: {"titulo": "", "texto": None})
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1), fato(2)]
    assert mundo.passar(10)[0]["texto"] == "2 avisos novos."


def test_o_numero_no_icone_acompanha_os_nao_lidos_e_zera_quando_a_pessoa_ve(mundo):
    mundo.ligar()
    for n in (1, 2, 3):
        mundo.app.estado["fatos"] = [fato(n)]
        mundo.passar(10)
    assert [r["naoLidos"] for r in mundo.push.recebidos] == [1, 2, 3] and mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 3
    assert mundo.motor.visto(mundo.ana) == {"ok": True, "naoLidos": 0}
    assert mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 0
    mundo.app.estado["fatos"] = [fato(4)]
    assert mundo.passar(10)[-1]["naoLidos"] == 1


def test_fato_fora_do_formato_fica_de_fora_e_nao_derruba_os_outros(mundo, capsys):
    mundo.ligar()
    mundo.app.estado["fatos"] = [
        {"tipo": "inventado", "chave": "a", "titulo": "x", "texto": "y"}, {"tipo": "conta", "titulo": "x", "texto": "y"},
        {"tipo": "conta", "chave": "b", "titulo": "", "texto": "y"}, {"tipo": "conta", "chave": "c", "titulo": "x", "texto": 7},
        fato(5, caminho="https://exemplo.com/roubo"), fato(6, caminho="//exemplo.com"), fato(7, caminho="/\\exemplo.com"), "texto", None,
        fato(8, titulo="Conta\na vencer \x00 " + "x" * 200)]
    r, = mundo.passar(10)
    assert r["titulo"].startswith("Conta a vencer xxx") and len(r["titulo"]) == 80 and r["titulo"].endswith("…")
    assert capsys.readouterr().out.count("avisos: fato fora do formato") == 9


@pytest.mark.parametrize("caminho", ["https://exemplo.com", "//exemplo.com/x", "/\\exemplo.com", "javascript:alert(1)", "extrato", "", None, "/a b", "/" + "a" * 300])
def test_o_toque_so_abre_caminho_do_proprio_app(caminho):
    with pytest.raises(ValueError):
        avisos.conferir_caminho(caminho)
    assert avisos.conferir_caminho("/#/extrato?mes=2026-03") == "/#/extrato?mes=2026-03" and avisos.conferir_caminho("/") == "/"


# --------------------------------------------------- tela bloqueada é pública ---

def test_o_texto_padrao_nao_leva_detalhe_e_mostrar_detalhes_e_escolha_da_pessoa(mundo):
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1)]
    r, = mundo.passar(10)
    assert "Aluguel" not in json.dumps(r, ensure_ascii=False) and "1.234" not in json.dumps(r)
    assert mundo.motor.mudar(mundo.ana, "s-ana", {"detalhes": True})["detalhes"] is True
    mundo.app.estado["fatos"] = [fato(2)]
    r = mundo.passar(10)[1]
    assert (r["titulo"], r["texto"]) == ("Aluguel vence amanhã", "Aluguel: R$ 1.234,56.")
    mundo.app.estado["fatos"] = [fato(3, detalhe=None)]  # o app não deu detalhe (é reservado): vai o genérico mesmo com a opção ligada
    assert mundo.passar(10)[2]["texto"] == "Uma conta vence amanhã."


def test_texto_padrao_com_valor_em_dinheiro_e_trocado_pelo_generico(mundo, capsys):
    """Se o avisos_app.py errar e puser valor no texto padrão, ele não chega à tela bloqueada."""
    mundo.ligar()
    for n, (titulo, texto) in enumerate([("Conta a vencer", "Aluguel vence amanhã: R$ 1.234,56."), ("Faltam 1.234,56", "Uma conta vence amanhã."),
                                          ("Conta a vencer", "São 350,00 no cartão.")]):
        mundo.app.estado["fatos"] = [fato(n, titulo=titulo, texto=texto)]
        r = mundo.passar(10)[n]
        assert (r["titulo"], r["texto"]) == ("App de Teste", "Conta a vencer.")
    assert "trocado pelo genérico" in capsys.readouterr().out
    mundo.app.estado["fatos"] = [fato(8, texto="3 contas vencem amanhã, dia 03/03.")]     # contagem e data não são dinheiro
    assert mundo.passar(10)[3]["texto"] == "3 contas vencem amanhã, dia 03/03."


def test_no_app_sem_detalhes_o_texto_e_sempre_o_generico(tmp_path):
    mundo = Mundo(tmp_path, DETALHES=False)
    mundo.ligar()
    assert mundo.motor.estado(mundo.ana, "s-ana")["detalhes"] is None
    with pytest.raises(ValueError):
        mundo.motor.mudar(mundo.ana, "s-ana", {"detalhes": True})
    con = sqlite3.connect(mundo.pasta / "ana.db")        # nem mexendo no banco por fora
    con.execute("INSERT OR REPLACE INTO avisos_cfg (chave, valor) VALUES ('preferencias', ?)", (json.dumps({"detalhes": True}),))
    con.commit()
    con.close()
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(10)[0]["texto"] == "Uma conta vence amanhã."
    assert mundo.motor.exportar(mundo.ana)["preferencias"]["detalhes"] is None


# ------------------------------------------------------------- preferências ---

def test_tipo_desligado_nao_sai_e_religar_nao_despeja(mundo):
    mundo.ligar()
    e = mundo.motor.mudar(mundo.ana, "s-ana", {"tipos": {"agente": False}})
    assert [t["ligado"] for t in e["tipos"]] == [True, False]
    mundo.app.estado["fatos"] = [fato(1, "agente"), fato(2, "conta")]
    r, = mundo.passar(10)
    assert r["texto"] == "Uma conta vence amanhã."
    mundo.app.estado["fatos"].append(fato(3, "agente"))
    assert len(mundo.passar(10)) == 1
    mundo.motor.mudar(mundo.ana, "s-ana", {"tipos": {"agente": True}})
    assert len(mundo.passar(10)) == 1                    # o que aconteceu com o tipo desligado não sai depois
    mundo.app.estado["fatos"].append(fato(4, "agente"))
    assert len(mundo.passar(10)) == 2


def test_com_todos_os_tipos_desligados_o_motor_nem_pergunta(mundo):
    mundo.ligar()
    antes = len(mundo.app.estado["perguntas"])
    mundo.motor.mudar(mundo.ana, "s-ana", {"tipos": {"conta": False, "agente": False}})
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(10) == [] and mundo.passar(600) == [] and len(mundo.app.estado["perguntas"]) == antes


def test_no_silencio_nada_sai_e_o_que_ainda_vale_sai_junto_quando_ele_acaba(mundo):
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(ate="2026-03-02 22:00") == []    # 22:00 já é silêncio
    mundo.app.estado["fatos"] += [fato(2), fato(3)]
    for quando in ("2026-03-02 23:30", "2026-03-03 03:00", "2026-03-03 07:59"):
        assert mundo.passar(ate=quando) == []
    mundo.app.estado["fatos"] = [fato(2), fato(3)]       # o primeiro deixou de ser verdade durante a noite
    r, = mundo.passar(ate="2026-03-03 08:00")
    assert r["texto"] == "2 avisos novos." and len(mundo.push.pedidos) == 1
    assert len(mundo.passar(10)) == 1


def test_o_horario_de_silencio_e_da_pessoa_e_pode_ser_desligado(mundo):
    mundo.ligar()
    e = mundo.motor.mudar(mundo.ana, "s-ana", {"silencio": {"de": "12:00", "ate": "14:00"}})
    assert e["silencio"] == {"ligado": True, "de": "12:00", "ate": "14:00"}
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(ate="2026-03-02 13:00") == [] and len(mundo.passar(ate="2026-03-02 14:00")) == 1
    mundo.motor.mudar(mundo.ana, "s-ana", {"silencio": {"ligado": False, "de": "22:00", "ate": "08:00"}})
    mundo.app.estado["fatos"] = [fato(2)]
    assert len(mundo.passar(ate="2026-03-02 23:00")) == 2
    for ruim in ({"silencio": {"de": "25:00"}}, {"silencio": {"ate": 8}}, {"silencio": {"ligado": "sim"}}, {"silencio": {"ligado": True, "de": "08:00", "ate": "08:00"}},
                 {"silencio": "x"}, {"silencio": {"outra": 1}}, {"tipos": {"inventado": True}}, {"tipos": {"conta": "sim"}}, {"tipos": []},
                 {"detalhes": "sim"}, {"qualquer": 1}, None, []):
        with pytest.raises(ValueError):
            mundo.motor.mudar(mundo.ana, "s-ana", ruim)


def test_fim_do_silencio_que_vira_a_noite_e_que_nao_vira():
    noite, tarde = {"ligado": True, "de": "22:00", "ate": "08:00"}, {"ligado": True, "de": "13:00", "ate": "15:30"}
    em = lambda texto: datetime.strptime(texto, "%Y-%m-%d %H:%M").replace(tzinfo=BRT)  # noqa: E731
    assert avisos.fim_do_silencio(noite, em("2026-03-02 21:59")) is None
    assert avisos.fim_do_silencio(noite, em("2026-03-02 22:00")) == em("2026-03-03 08:00")
    assert avisos.fim_do_silencio(noite, em("2026-03-03 00:10")) == em("2026-03-03 08:00")
    assert avisos.fim_do_silencio(noite, em("2026-03-03 08:00")) is None
    assert avisos.fim_do_silencio(tarde, em("2026-03-02 13:00")) == em("2026-03-02 15:30")
    assert avisos.fim_do_silencio(tarde, em("2026-03-02 15:30")) is None
    assert avisos.fim_do_silencio({**noite, "ligado": False}, em("2026-03-02 23:00")) is None


def test_o_fuso_do_aparelho_decide_a_hora_do_silencio(mundo, monkeypatch):
    """Com uma base de fusos de mentira: a máquina de teste pode não ter a de verdade (Windows sem tzdata)."""
    fusos = {"Asia/Tokyo": timezone(timedelta(hours=9)), "America/Sao_Paulo": BRT}
    monkeypatch.setattr(avisos, "ZoneInfo", lambda nome: fusos[nome])
    a = mundo.push.aparelho()
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**a, "fuso": "Asia/Tokyo"})
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(10) == []                        # 10:10 em Brasília são 22:10 em Tóquio
    assert len(mundo.passar(ate="2026-03-02 20:00")) == 1                                # 8:00 em Tóquio
    assert mundo.app.estado["perguntas"][-1][1].utcoffset() == timedelta(hours=9)
    for ruim in ("Marte/Olimpo", "../../etc/passwd", 7, None, "x" * 80):                 # fuso que não existe não troca o que estava
        mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**a, "fuso": ruim})
        mundo.motor.mudar(mundo.ana, "s-ana", {"fuso": ruim})
    assert mundo.motor.exportar(mundo.ana)["preferencias"]["fuso"] == "Asia/Tokyo"


def test_sem_base_de_fusos_a_hora_e_a_de_brasilia(monkeypatch):
    def sem_base(nome):
        raise LookupError(nome)
    monkeypatch.setattr(avisos, "ZoneInfo", sem_base)
    assert avisos.fuso_de("Asia/Tokyo").utcoffset(None) == timedelta(hours=-3) and avisos.fuso_de(None).utcoffset(None) == timedelta(hours=-3)
    assert avisos._fuso_valido("Asia/Tokyo") and not avisos._fuso_valido("../x") and not avisos._fuso_valido(7)


# ------------------------------------------------------------ mandar um teste ---

def test_mandar_um_teste_vai_para_os_aparelhos_da_pessoa_mesmo_no_silencio(mundo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    mundo.ligar()
    mundo.ligar(sessao="s-pc", host="fcm.googleapis.com")
    mundo.agora = hora("2026-03-02 23:30")
    r = mundo.motor.testar(mundo.ana, "s-ana")
    assert (r["enviados"], r["falhas"]) == (2, 0) and len(r["estado"]["aparelhos"]) == 2
    assert {x["texto"] for x in mundo.push.recebidos} == {"Aviso de teste: está funcionando."}
    assert {x["cabecalhos"]["TTL"] for x in mundo.push.recebidos} == {"120"} and mundo.push.recebidos[0]["naoLidos"] == 0
    assert mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 0 and mundo.linhas("ana", "SELECT COUNT(*) FROM avisos_historico") == [(0,)]


@pytest.mark.parametrize("resposta, motivo, fica", [
    (201, "", 1), (400, "recusado", 1), (403, "recusado", 1), (413, "recusado", 1), (307, "recusado", 1), (404, "sumiu", 0), (410, "sumiu", 0),
    (429, "falhou", 1), (500, "falhou", 1), (503, "falhou", 1), (avisos.Falha(), "falhou", 1)])
def test_o_teste_diz_por_que_nao_chegou(mundo, resposta, motivo, fica):
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = resposta
    r = mundo.motor.testar(mundo.ana, "s-ana")
    assert (r["enviados"], r["falhas"], r["motivo"]) == ((0, 1) if motivo else (1, 0)) + (motivo,)
    assert len(r["estado"]["aparelhos"]) == fica


def test_o_motivo_do_teste_e_o_do_aparelho_que_a_pessoa_tem_na_mao(mundo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a = mundo.ligar()
    b = mundo.ligar(sessao="s-pc")
    mundo.push.responde[b["endpoint"]] = 400
    assert mundo.motor.testar(mundo.ana, "s-ana")["motivo"] == ""            # chegou a este; o outro recusou
    r = mundo.motor.testar(mundo.ana, "s-pc")
    assert (r["enviados"], r["falhas"], r["motivo"]) == (1, 1, "recusado")   # saiu para o outro, e não para este
    mundo.sessoes["ana"].add("s-nova")                                       # uma sessão que não ligou nenhum aparelho
    mundo.push.responde[b["endpoint"]] = 410
    assert mundo.motor.testar(mundo.ana, "s-nova")["motivo"] == ""           # o que sumiu é outro: não é motivo para ela desfazer o seu
    mundo.push.responde[a["endpoint"]] = 400
    assert mundo.motor.testar(mundo.ana, "s-nova")["motivo"] == "recusado"   # não chegou a nenhum


def test_teste_sem_aparelho_ligado_diz_e_nao_manda(mundo):
    with pytest.raises(Erro) as e:
        mundo.motor.testar(mundo.ana, "s-ana")
    assert e.value.codigo == 409 and e.value.mais == {"motivo": "sem-aparelho"} and mundo.push.pedidos == []


# ----------------------------------------------- o serviço de push responde ---

@pytest.mark.parametrize("codigo", [404, 410])
def test_aparelho_que_o_servico_diz_que_nao_existe_e_apagado(mundo, codigo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, b = mundo.ligar(), mundo.ligar(sessao="s-pc")
    mundo.push.responde[a["endpoint"]] = codigo
    mundo.app.estado["fatos"] = [fato(1)]
    r, = mundo.passar(10)
    assert r["endereco"] == b["endpoint"]
    assert [x["id"] for x in mundo.motor.estado(mundo.ana, "s-pc")["aparelhos"]] == [avisos._id(b["endpoint"])]
    mundo.app.estado["fatos"] = [fato(2)]
    mundo.passar(10)
    assert mundo.push.pedidos.count(a["endpoint"]) == 1  # o que sumiu não recebe pedido de novo


def marca(a):
    return avisos._marca(a["endpoint"], a["chaves"]["p256dh"])


@pytest.mark.parametrize("codigo", [404, 410])
def test_assinatura_que_o_servico_deu_como_morta_nao_e_religada(mundo, codigo):
    """Sem isto o app, ao abrir, religava a mesma assinatura, o aviso seguinte a apagava de novo, e a pessoa via "ligado" sem
    receber nada."""
    mundo.sessoes["ana"] = {"s-ana", "s-de-novo"}
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = codigo
    mundo.app.estado["fatos"] = [fato(1)]
    mundo.passar(10)
    e = mundo.motor.estado(mundo.ana, "s-ana")
    assert e["aparelhos"] == [] and e["mortas"] == [marca(a)]
    for sessao in ("s-ana", "s-de-novo"):                # a mesma sessão, ou ela entrou de novo: a morta não volta
        with pytest.raises(Erro) as erro:
            mundo.motor.ligar(mundo.ana, sessao, "site · iPhone", {**a, "fuso": "Asia/Tokyo"})
        assert erro.value.codigo == 409 and erro.value.mais == {"motivo": "morta"} and "Ligar avisos" in erro.value.texto
    assert mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"] == []
    assert mundo.motor.exportar(mundo.ana)["preferencias"]["fuso"] == "America/Sao_Paulo"       # o pedido recusado não mudou nada
    mundo.passar(10)
    assert mundo.push.pedidos.count(a["endpoint"]) == 1  # e a morta não recebe pedido de novo
    b = mundo.ligar()                                    # a assinatura nova que a tela faz no lugar: entra
    assert [x["id"] for x in mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]] == [avisos._id(b["endpoint"])]
    assert mundo.motor.estado(mundo.ana, "s-ana")["mortas"] == [marca(a)]


def test_assinatura_nova_no_endereco_da_morta_tem_outra_chave_e_entra(mundo):
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = 410
    assert mundo.motor.testar(mundo.ana, "s-ana")["estado"]["mortas"] == [marca(a)]      # o teste também lembra a que sumiu
    nova = {**mundo.push.aparelho(), "endpoint": a["endpoint"]}
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", nova)
    assert len(mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]) == 1
    with pytest.raises(Erro):
        mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", {**a, "chaves": {**a["chaves"], "p256dh": a["chaves"]["p256dh"] + "="}})


def test_da_assinatura_morta_fica_so_a_marca(mundo):
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = 410
    mundo.motor.testar(mundo.ana, "s-ana")
    (m, quando), = mundo.linhas("ana", "SELECT * FROM avisos_mortas")
    assert re.fullmatch(r"[0-9a-f]{16}", m) and m != avisos._id(a["endpoint"]) and quando == "2026-03-02T13:00:00Z"
    texto = json.dumps([mundo.motor.estado(mundo.ana, "s-ana"), mundo.motor.exportar(mundo.ana), mundo.linhas("ana", "SELECT * FROM avisos_mortas")])
    assert a["endpoint"] not in texto and a["endpoint"].rsplit("/", 1)[1] not in texto and a["chaves"]["p256dh"] not in texto
    assert a["chaves"]["auth"] not in texto and "mortas" not in mundo.motor.exportar(mundo.ana)
    assert mundo.motor.estado(mundo.bia, "s-bia")["mortas"] == []       # é da pessoa: a outra não vê


def test_a_marca_da_assinatura_e_a_conta_que_a_tela_faz():
    """O mesmo exemplo está em web/teste/avisos.test.js: se um lado mudar a conta, a tela deixa de reconhecer a morta."""
    p256dh = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4"
    assert avisos._marca("https://web.push.apple.com/QGuQyavXutnMH_abc-123", p256dh) == "7d148e930d070103"


@pytest.mark.parametrize("resposta", [400, 403, 429, 500, avisos.Falha()])
def test_so_a_que_o_servico_diz_que_nao_existe_e_dada_como_morta(mundo, resposta):
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = resposta
    r = mundo.motor.testar(mundo.ana, "s-ana")
    assert r["estado"]["mortas"] == [] and len(r["estado"]["aparelhos"]) == 1
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", a)            # recusa e falha não impedem de religar a mesma


def test_desligar_nao_da_a_assinatura_como_morta(mundo):
    a = mundo.ligar()
    assert mundo.motor.desligar(mundo.ana, "s-ana", {"endpoint": a["endpoint"]})["mortas"] == []
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", a)
    assert len(mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]) == 1


def test_as_mortas_lembradas_tem_teto_e_a_mais_antiga_sai(mundo, monkeypatch):
    monkeypatch.setattr(avisos, "MAX_MORTAS", 3)
    todas = []
    for _ in range(5):
        todas.append(mundo.ligar())                      # a mesma sessão: cada uma entra no lugar da anterior
        mundo.push.responde[todas[-1]["endpoint"]] = 410
        mundo.motor.testar(mundo.ana, "s-ana")
        mundo.agora += timedelta(minutes=1)
    assert mundo.motor.estado(mundo.ana, "s-ana")["mortas"] == [marca(a) for a in reversed(todas[2:])]
    mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", todas[0])    # esquecida: entra, e o envio seguinte a tira de novo
    with pytest.raises(Erro):
        mundo.motor.ligar(mundo.ana, "s-ana", "site · iPhone", todas[4])


@pytest.mark.parametrize("resposta", [500, 503, 429, 403, 301, avisos.Falha(), TimeoutError("demorou"), RuntimeError("https://web.push.apple.com/segredo")])
def test_servico_fora_do_ar_nao_perde_o_aviso_nem_o_aparelho_e_nao_conta_nada_no_registro(mundo, resposta, capsys):
    a = mundo.ligar()
    mundo.push.responde[a["endpoint"]] = resposta
    mundo.app.estado["fatos"] = [fato(1)]
    assert mundo.passar(10) == [] and len(mundo.push.pedidos) == 1
    assert mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 0 and len(mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]) == 1
    mundo.passar(5)                                      # cedo demais: a nova tentativa espera cada vez mais
    assert len(mundo.push.pedidos) == 1
    mundo.passar(10)
    assert len(mundo.push.pedidos) == 2
    del mundo.push.responde[a["endpoint"]]
    mundo.passar(30)
    assert len(mundo.push.recebidos) == 1 and mundo.push.recebidos[0]["naoLidos"] == 1
    assert len(mundo.passar(60)) == 1
    dito = capsys.readouterr().out
    assert "push.apple.com" not in dito and "segredo" not in dito and "Uma conta" not in dito


def test_basta_um_aparelho_receber_para_o_fato_estar_dito(mundo):
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, b = mundo.ligar(), mundo.ligar(sessao="s-pc")
    mundo.push.responde[a["endpoint"]] = 503
    mundo.app.estado["fatos"] = [fato(1)]
    assert [r["endereco"] for r in mundo.passar(10)] == [b["endpoint"]]
    del mundo.push.responde[a["endpoint"]]
    assert len(mundo.passar(60)) == 1                    # não manda de novo para quem já recebeu


def test_o_app_com_defeito_nos_fatos_nao_derruba_a_agenda(mundo, capsys):
    mundo.ligar()
    mundo.ligar(mundo.bia)

    def fatos(p, agora, servicos):
        if p.id == "ana":
            raise RuntimeError("a base de Ana, com R$ 10,00")
        return [fato(1)]
    mundo.app.fatos = fatos
    r, = mundo.passar(10)
    assert r["endereco"].startswith(APPLE) and len(mundo.push.pedidos) == 1
    assert "avisos: RuntimeError" in capsys.readouterr().out


# ----------------------------------------------- sessão, conta e outra conta ---

def test_sair_da_conta_desliga_os_avisos_daquele_aparelho(mundo):
    """O aparelho vale enquanto vale a sessão que o ligou: sair, encerrar por outro aparelho, a sessão vencer."""
    mundo.sessoes["ana"] = {"s-ana", "s-pc"}
    a, b = mundo.ligar(), mundo.ligar(sessao="s-pc")
    mundo.sessoes["ana"] = {"s-pc"}                      # a sessão do iPhone acabou
    mundo.app.estado["fatos"] = [fato(1)]
    assert [r["endereco"] for r in mundo.passar(10)] == [b["endpoint"]] and a["endpoint"] not in mundo.push.pedidos
    assert [x["id"] for x in mundo.motor.estado(mundo.ana, "s-pc")["aparelhos"]] == [avisos._id(b["endpoint"])]
    mundo.sessoes["ana"] = set()
    mundo.app.estado["fatos"] = [fato(2)]
    assert len(mundo.passar(10)) == 1
    with pytest.raises(Erro):
        mundo.motor.testar(mundo.ana, "s-pc")
    assert mundo.linhas("ana", "SELECT COUNT(*) FROM avisos_aparelhos") == [(0,)]


def test_conta_suspensa_nao_recebe_e_conta_apagada_sai_da_agenda(mundo):
    mundo.ligar()
    mundo.ligar(mundo.bia)
    mundo.estado["ana"] = False
    mundo.app.estado["fatos"] = [fato(1), fato(2, de="bia")]
    assert len(mundo.passar(10)) == 1 and [p[0] for p in mundo.app.estado["perguntas"][-1:]] == ["bia"]
    mundo.estado["ana"] = True                           # o acesso voltou: ela é olhada de novo em até uma hora
    assert len(mundo.passar(61)) == 2
    mundo.estado["bia"] = None
    mundo.app.estado["fatos"].append(fato(3, de="bia"))
    antes = len(mundo.app.estado["perguntas"])
    mundo.passar(10)
    mundo.passar(600)
    assert "bia" not in mundo.motor._conferir and all(p[0] != "bia" for p in mundo.app.estado["perguntas"][antes:])
    mundo.motor.esquecer("ana")
    assert "ana" not in mundo.motor._conferir


def test_uma_conta_nao_ve_nao_testa_e_nao_desliga_o_aparelho_da_outra(mundo):
    a = mundo.ligar(mundo.ana)
    aid = avisos._id(a["endpoint"])
    assert mundo.motor.estado(mundo.bia, "s-bia")["aparelhos"] == []
    with pytest.raises(Erro):
        mundo.motor.testar(mundo.bia, "s-bia")
    mundo.motor.desligar(mundo.bia, "s-bia", {"id": aid})
    mundo.motor.desligar(mundo.bia, "s-bia", {"endpoint": a["endpoint"]})
    mundo.motor.mudar(mundo.bia, "s-bia", {"tipos": {"conta": False}, "detalhes": True})
    assert mundo.push.pedidos == []
    e = mundo.motor.estado(mundo.ana, "s-ana")
    assert [x["id"] for x in e["aparelhos"]] == [aid] and all(t["ligado"] for t in e["tipos"]) and e["detalhes"] is False
    mundo.app.estado["fatos"] = [fato(1, de="bia"), fato(2, de="ana")]
    r, = mundo.passar(10)                                # o fato de Bia não chega ao aparelho de Ana
    assert r["endereco"] == a["endpoint"] and mundo.linhas("bia", "SELECT COUNT(*) FROM avisos_enviados") == [(0,)]


def test_o_mesmo_navegador_em_outra_conta_nao_continua_recebendo_pela_primeira(mundo):
    """Ana ligou; Bia entrou no mesmo navegador (a sessão de Ana caiu) e ligou o MESMO aparelho. Os avisos de Ana não chegam mais nele."""
    a = mundo.ligar(mundo.ana)
    mundo.sessoes["ana"] = set()
    mundo.motor.ligar(mundo.bia, "s-bia", "site · iPhone", a)
    mundo.app.estado["fatos"] = [fato(1, de="ana"), fato(2, de="bia", texto="Aviso de Bia.")]
    r, = mundo.passar(10)
    assert r["texto"] == "Aviso de Bia."


# ------------------------------------------------------- a chave do servidor ---

def test_a_chave_do_servidor_nasce_uma_vez_e_o_sub_e_o_repositorio(mundo):
    assert mundo.cofre == {}                             # só nasce quando alguém precisa dela
    publica = mundo.motor.estado(mundo.ana, "s-ana")["chave"]
    assert list(mundo.cofre) == ["avisos-vapid"] and len(mundo.cofre["avisos-vapid"]) == 32
    assert mundo.novo_motor().estado(mundo.bia, "s-bia")["chave"] == publica and mundo.criados == 1
    assert "Vapid" in repr(mundo.motor.vapid) and b64u(mundo.cofre["avisos-vapid"]) not in repr(mundo.motor.vapid)
    um = mundo.motor.vapid.cabecalho(APPLE + "abc", mundo.agora)
    assert mundo.motor.vapid.cabecalho(APPLE + "outro", mundo.agora + timedelta(hours=10)) == um          # reaproveitada enquanto vale
    assert mundo.motor.vapid.cabecalho(APPLE + "abc", mundo.agora + timedelta(hours=11, minutes=30)) != um
    assert mundo.motor.vapid.cabecalho("https://fcm.googleapis.com/fcm/send/x", mundo.agora) != um      # cada serviço tem a sua


@pytest.mark.parametrize("mais", [
    {"REPOSITORIO": "mailto:ana@exemplo.com"}, {"REPOSITORIO": "https://zay.exemplo.ts.net"}, {"REPOSITORIO": "https://github.com/exemplo"},
    {"REPOSITORIO": "https://ana@github.com/exemplo/app"}, {"REPOSITORIO": None}, {"TIPOS": {}}, {"TIPOS": {"Conta!": {"nome": "x", "descricao": "y"}}},
    {"TIPOS": {"conta": {"nome": "Conta"}}}, {"TIPOS": {"conta": {"nome": "Conta de R$ 10", "descricao": "y"}}}, {"fatos": "x"}, {"DETALHES": "sim"},
    {"CAMINHO": "https://exemplo.com"}])
def test_avisos_app_incompleto_nao_sobe(tmp_path, mais):
    with pytest.raises(TypeError):
        Mundo(tmp_path, **mais)


# ------------------------------------------------------------------ a agenda ---

def test_servico_de_push_lento_nao_segura_o_app(tmp_path, monkeypatch):
    """A agenda de verdade, em threads: enquanto um envio espera o serviço, a pessoa mexe nos avisos sem esperar."""
    monkeypatch.setattr(avisos, "TIQUE", 0.01)
    mundo = Mundo(tmp_path)
    chegou, solta = threading.Event(), threading.Event()

    def lento(endereco, cabecalhos, corpo):
        chegou.set()
        solta.wait(10)
        return 201
    mundo.motor = mundo.novo_motor(rede=lento)
    mundo.ligar()
    mundo.app.estado["fatos"] = [fato(1)]
    mundo.agora += timedelta(minutes=10)
    mundo.motor.iniciar()
    try:
        assert chegou.wait(5)
        t = time.monotonic()
        mundo.motor.mudar(mundo.ana, "s-ana", {"detalhes": True})
        assert mundo.motor.estado(mundo.ana, "s-ana")["detalhes"] is True and time.monotonic() - t < 2
    finally:
        solta.set()
        mundo.motor.parar()
    for _ in range(200):
        if mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 1:
            break
        time.sleep(0.01)
    assert mundo.motor.estado(mundo.ana, "s-ana")["naoLidos"] == 1


def test_iniciar_poe_todas_as_contas_na_agenda_aos_poucos(mundo):
    mundo.motor._ligado = True                           # sem subir thread
    mundo.motor.iniciar()
    assert mundo.motor._conferir == {"ana": mundo.agora, "bia": mundo.agora + timedelta(seconds=2)}


# -------------------------------------------------------------------- rotas ---

class Recusa(Exception):
    def __init__(self, codigo, erro, **mais):
        self.codigo, self.corpo = codigo, {"erro": erro, **mais}


@pytest.fixture
def site(mundo):
    """Um app mínimo com as rotas do motor. Quem é a pessoa sai SÓ do cabeçalho de sessão (aqui, um cookie de mentira)."""
    app, limites = FastAPI(), []

    @app.exception_handler(Recusa)
    async def _recusa(_, e):
        return JSONResponse(e.corpo, e.codigo)

    def quem(request):
        pid = request.headers.get("x-sessao")
        if pid not in mundo.estado:
            raise Recusa(401, "entre na sua conta")
        return mundo.de(pid), f"s-{pid}", "site · iPhone"

    async def ler_json(request):
        return await request.json()
    avisos.montar_rotas(app, mundo.motor, quem=quem, ler_json=ler_json, recusa=Recusa, limitar=lambda p, nome, teto, segundos: limites.append((p.id, nome)))
    return types.SimpleNamespace(n=TestClient(app), limites=limites, mundo=mundo)


def test_as_rotas_fazem_o_caminho_inteiro(site):
    n, mundo, ana = site.n, site.mundo, {"x-sessao": "ana"}
    a = mundo.push.aparelho()
    assert n.get("/api/avisos").status_code == 401 and n.post("/api/avisos/teste", json={}).status_code == 401
    assert n.post("/api/avisos/aparelho", json=a).status_code == 401
    e = n.post("/api/avisos/aparelho", json=a, headers=ana).json()
    assert len(e["aparelhos"]) == 1 and e["aparelhos"][0]["este"] is True
    assert n.get("/api/avisos", headers=ana).json() == e
    assert n.post("/api/avisos/preferencias", json={"detalhes": True, "silencio": {"ligado": False}}, headers=ana).json()["detalhes"] is True
    r = n.post("/api/avisos/teste", json={}, headers=ana).json()
    assert r["enviados"] == 1 and mundo.push.recebidos[0]["texto"] == "Aviso de teste: está funcionando."
    assert n.post("/api/avisos/visto", json={}, headers=ana).json() == {"ok": True, "naoLidos": 0}
    assert n.post("/api/avisos/aparelho/desligar", json={"endpoint": a["endpoint"]}, headers=ana).json()["aparelhos"] == []
    b = mundo.ligar()
    assert n.post("/api/avisos/aparelho/desligar", json={"id": avisos._id(b["endpoint"])}, headers=ana).json()["desligadas"] == [avisos._id(b["endpoint"])]
    assert n.post("/api/avisos/aparelho", json=b, headers=ana).json()["desligadas"] == []
    assert ("ana", "avisos-teste") in site.limites and ("ana", "avisos-aparelho") in site.limites


def test_as_rotas_dizem_o_erro_com_o_codigo_certo(site):
    n, ana = site.n, {"x-sessao": "ana"}
    r = n.post("/api/avisos/aparelho", json={"endpoint": "https://exemplo.com/x", "chaves": {}}, headers=ana)
    assert r.status_code == 400 and "serviço de notificação conhecido" in r.json()["erro"]
    assert n.post("/api/avisos/preferencias", json={"tipos": {"inventado": True}}, headers=ana).status_code == 400
    r = n.post("/api/avisos/teste", json={}, headers=ana)
    assert r.status_code == 409 and r.json()["motivo"] == "sem-aparelho"
    a = site.mundo.ligar()
    site.mundo.push.responde[a["endpoint"]] = 410
    assert n.post("/api/avisos/teste", json={}, headers=ana).json()["motivo"] == "sumiu"
    r = n.post("/api/avisos/aparelho", json=a, headers=ana)
    assert r.status_code == 409 and r.json()["motivo"] == "morta" and n.get("/api/avisos", headers=ana).json()["aparelhos"] == []


def test_nenhuma_rota_aceita_pessoa_nem_sessao_no_pedido(site):
    """Bia manda o id, a sessão e o aparelho de Ana no corpo e na consulta: continua agindo só na conta dela."""
    n, mundo = site.n, site.mundo
    a = mundo.ligar(mundo.ana)
    bia = {"x-sessao": "bia"}
    corpo = {"pessoa": "ana", "pessoa_id": "ana", "sessao": "s-ana", "id": avisos._id(a["endpoint"]), "endpoint": a["endpoint"]}
    assert n.get("/api/avisos?pessoa=ana&sessao=s-ana", headers=bia).json()["aparelhos"] == []
    assert n.post("/api/avisos/aparelho/desligar?pessoa=ana", json=corpo, headers=bia).json()["aparelhos"] == []
    assert n.post("/api/avisos/teste?pessoa=ana", json=corpo, headers=bia).status_code == 409
    assert n.post("/api/avisos/preferencias", json={"pessoa": "ana", "detalhes": True}, headers=bia).status_code == 400
    assert mundo.push.pedidos == [] and len(mundo.motor.estado(mundo.ana, "s-ana")["aparelhos"]) == 1
