"""Um servidor inteiro numa pasta temporária, com um Google/Apple de mentira que assina id_tokens de verdade."""
import base64
import json
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from zay.cofre import Chaveiro  # noqa: E402
from zay.config import Config  # noqa: E402
from zay.web import TERMO, criar  # noqa: E402

AQUI = Path(__file__).resolve().parent
BASE = "https://zay-health.teste.ts.net"
CAB = {"Origin": BASE, "X-Zay-Painel": "1"}
P8 = ec.generate_private_key(ec.SECP256R1()).private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()


class ProvedorFalso:
    """Faz o papel do endpoint de token e das chaves públicas. `quem` é o que o id_token vai dizer."""

    def __init__(self):
        self.chave = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        self.assina = self.chave
        self.quem, self.muda, self.trocas = {}, {}, []

    def __call__(self, req):
        if req.method == "GET":
            n = jwt.algorithms.RSAAlgorithm.to_jwk(self.chave.public_key(), as_dict=True)
            return httpx.Response(200, json={"keys": [dict(n, kid="k", use="sig", alg="RS256")]})
        f = {k: v[0] for k, v in parse_qs(req.content.decode()).items()}
        self.trocas.append(f)
        google = "googleapis" in req.url.host
        t = int(time.time())
        c = {"iss": "https://accounts.google.com" if google else "https://appleid.apple.com", "aud": f["client_id"],
             "iat": t, "exp": t + 600, "nonce": self.nonce, **self.quem, **self.muda}
        return httpx.Response(200, json={"id_token": jwt.encode(c, self.assina, "RS256", headers={"kid": "k"})})


class Mundo:
    def __init__(self, pasta, **mais):
        self.pasta = pasta
        Chaveiro.criar(pasta / "chaves.json")
        (pasta / "site" / "assets").mkdir(parents=True)
        (pasta / "site" / "index.html").write_text("<!doctype html>site", encoding="utf-8")
        self.config = Config(**{**dict(
            endereco=BASE, dados=pasta / "dados", chaves=pasta / "chaves.json", site=pasta / "site", google_id="g-id",
            apple_id="a-id", apple_time="T", apple_chave_id="K", smtp_host="smtp", smtp_de="zay@exemplo.com",
            segredos={"google": "g-segredo", "apple": P8}), **mais})
        self.idp, self.correio, self.convites = ProvedorFalso(), {}, []
        self.app = criar(self.config, httpx.Client(transport=httpx.MockTransport(self.idp)),
                         lambda _, para, codigo: self.correio.__setitem__(para, codigo),
                         lambda _, *convite: self.convites.append(convite))
        self.contas, self.pessoas = self.app.state.contas, self.app.state.pessoas

    def navegador(self):
        return TestClient(self.app, base_url=BASE, follow_redirects=False, raise_server_exceptions=False)

    # ---- entrar ----
    def pedir_codigo(self, n, email):
        assert n.post("/api/entrar/email", json={"email": email}, headers=CAB).status_code == 200
        for _ in range(100):                             # o envio sai numa thread
            if email in self.correio:
                return self.correio.pop(email)
            time.sleep(0.01)
        return None

    def por_email(self, email, cadastrar=True):
        n = self.navegador()
        assert n.post("/api/entrar/codigo", json={"codigo": self.pedir_codigo(n, email)}, headers=CAB).status_code == 200
        if cadastrar and n.get("/api/sessao").json()["pessoa"]["estado"] == "nova":
            self.cadastrar(n)
        return n

    def cadastrar(self, n, **mais):
        r = n.post("/api/cadastro", headers=CAB, json={"nome": "Ana", "nascimento": "1990-05-10", "sexo": "F", "alturaCm": 170,
                                                       "termoLido": TERMO, **mais})
        assert r.status_code == 200, r.text

    def comecar(self, n, provedor="google", consulta=""):
        r = n.get(f"/entrar/{provedor}{consulta}")
        assert r.status_code == 303, r.text
        q = {k: v[0] for k, v in parse_qs(urlsplit(r.headers["location"]).query).items()}
        self.idp.nonce = q.get("nonce")
        return q

    def por_google(self, n, sub="g1", email="ana@gmail.com", consulta="", **claims):
        self.idp.quem = {"sub": sub, "email": email, "email_verified": True, **claims}
        q = self.comecar(n, consulta=consulta)
        return n.get("/entrar/google/volta", params={"code": "c", "state": q["state"]})

    def token(self, n):
        return n.post("/api/aparelhos/criar", json={"nome": "iPhone"}, headers=CAB).json()["token"]

    def enviar(self, token, corpo=None, **cab):
        r = self.navegador().post("/hae", content=corpo or (AQUI / "amostras" / "ilustrativo_basico.json").read_bytes(),
                                  headers={"X-Zay-Token": token, "Content-Type": "application/json", **cab})
        self.pessoas.fila.join()
        return r


@pytest.fixture
def mundo(tmp_path):
    return Mundo(tmp_path)


@pytest.fixture
def outro_mundo(tmp_path):
    return lambda **mais: Mundo(tmp_path / "outro", **mais) if (tmp_path / "outro").mkdir() is None else None


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def corpo_json(**m):
    return json.dumps(m).encode()
