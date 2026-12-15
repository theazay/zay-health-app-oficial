"""Entrar com Google e com Apple: OpenID Connect, authorization code + PKCE + state + nonce.

O servidor nunca vê a senha de ninguém. Do provedor só se usa: o id estável da conta (`sub`), o e-mail e
se ele foi verificado. Nenhum token do Google/Apple é guardado: serviu para provar quem é, acabou.
"""
import base64
import hashlib
import secrets
import threading
import time
from urllib.parse import urlencode

import httpx
import jwt

from .contas import normalizar_email


class ErroLogin(Exception):
    """A pessoa vê uma mensagem genérica; o motivo fica no log do servidor."""


def desafio_de(verificador):
    return base64.urlsafe_b64encode(hashlib.sha256(verificador.encode()).digest()).rstrip(b"=").decode()


class Provedor:
    nome = autorizar = trocar = jwks = ""
    emissores = ()
    escopos = "openid email"
    extras = {}

    def __init__(self, config, http=None):
        self.config = config
        self.http = http or httpx.Client(timeout=10, follow_redirects=False)
        self._chaves, self._quando, self._trava = {}, 0.0, threading.Lock()

    # cada provedor diz
    def cliente(self):
        raise NotImplementedError

    def segredo(self):
        raise NotImplementedError

    def dono_do_email(self, email, claims):
        raise NotImplementedError

    @property
    def volta(self):
        return f"{self.config.endereco}/entrar/{self.nome}/volta"

    def comecar(self):
        """(nonce, verificador): ficam no servidor, ligados ao navegador pelo cookie do fluxo."""
        return secrets.token_urlsafe(24), secrets.token_urlsafe(48)

    def url(self, state, nonce, verificador):
        return self.autorizar + "?" + urlencode({
            "response_type": "code", "client_id": self.cliente(), "redirect_uri": self.volta, "scope": self.escopos,
            "state": state, "nonce": nonce, "code_challenge": desafio_de(verificador), "code_challenge_method": "S256",
            **self.extras})

    def concluir(self, codigo, nonce, verificador):
        """Código → quem é: {sub, email ou None, dono}. ErroLogin se qualquer coisa não bater."""
        try:
            r = self.http.post(self.trocar, data={
                "grant_type": "authorization_code", "code": codigo, "redirect_uri": self.volta,
                "client_id": self.cliente(), "client_secret": self.segredo(), "code_verifier": verificador})
            if r.status_code != 200:
                raise ErroLogin(f"{self.nome}: a troca do código deu {r.status_code}")
            token = r.json().get("id_token")
        except (httpx.HTTPError, ValueError) as e:
            raise ErroLogin(f"{self.nome}: sem resposta ({type(e).__name__})") from None
        c = self._conferir(token)
        if not secrets.compare_digest(str(c.get("nonce") or ""), nonce):
            raise ErroLogin(f"{self.nome}: nonce não bate")
        email = None
        if c.get("email_verified") in (True, "true"):    # a Apple às vezes manda texto
            try:
                email = normalizar_email(c.get("email"))
            except ValueError:
                pass
        return {"sub": str(c["sub"]), "email": email, "dono": bool(email) and self.dono_do_email(email, c)}

    def _conferir(self, token):
        try:
            kid = jwt.get_unverified_header(token).get("kid")
            c = jwt.decode(token, self._chave(kid), algorithms=["RS256"], audience=self.cliente(), leeway=60,
                           options={"require": ["exp", "iat", "aud", "iss", "sub"]})
        except (jwt.PyJWTError, TypeError, AttributeError) as e:
            raise ErroLogin(f"{self.nome}: id_token recusado ({type(e).__name__})") from None
        if c["iss"] not in self.emissores:
            raise ErroLogin(f"{self.nome}: emissor errado")
        return c

    def _chave(self, kid):
        """As chaves públicas do provedor, guardadas 1 h. Uma desconhecida busca de novo, no máximo 1/min."""
        with self._trava:
            idade = time.monotonic() - self._quando if self._chaves else 1e9
            if idade > 3600 or (kid not in self._chaves and idade > 60):
                try:
                    r = self.http.get(self.jwks)
                    r.raise_for_status()
                    novas = {k.key_id: k for k in jwt.PyJWKSet.from_dict(r.json()).keys}
                    self._chaves, self._quando = novas, time.monotonic()
                except (httpx.HTTPError, ValueError, jwt.PyJWTError) as e:
                    if not self._chaves:
                        raise ErroLogin(f"{self.nome}: sem as chaves públicas ({type(e).__name__})") from None
            if kid not in self._chaves:
                raise ErroLogin(f"{self.nome}: chave desconhecida")
            return self._chaves[kid].key


class Google(Provedor):
    nome = "google"
    autorizar = "https://accounts.google.com/o/oauth2/v2/auth"
    trocar = "https://oauth2.googleapis.com/token"
    jwks = "https://www.googleapis.com/oauth2/v3/certs"
    emissores = ("https://accounts.google.com", "accounts.google.com")
    extras = {"prompt": "select_account"}

    def cliente(self):
        return self.config.google_id

    def segredo(self):
        return self.config.segredos["google"]

    def dono_do_email(self, email, claims):
        # o Google só é a autoridade do e-mail no @gmail.com e nos domínios do Workspace (`hd`); conta
        # Google feita com e-mail de terceiro pode ser de quem JÁ NÃO tem mais aquele e-mail
        return email.endswith("@gmail.com") or bool(claims.get("hd"))


class Apple(Provedor):
    nome = "apple"
    autorizar = "https://appleid.apple.com/auth/authorize"
    trocar = "https://appleid.apple.com/auth/token"
    jwks = "https://appleid.apple.com/auth/keys"
    emissores = ("https://appleid.apple.com",)
    extras = {"response_mode": "form_post"}              # pedindo o e-mail, a Apple exige POST na volta

    def cliente(self):
        return self.config.apple_id

    def segredo(self):
        """Na Apple o "segredo" é um JWT curto assinado com a chave .p8 da conta de desenvolvedor."""
        t = int(time.time())
        return jwt.encode({"iss": self.config.apple_time, "iat": t, "exp": t + 300, "aud": "https://appleid.apple.com",
                           "sub": self.config.apple_id}, self.config.segredos["apple"], algorithm="ES256",
                          headers={"kid": self.config.apple_chave_id})

    def dono_do_email(self, email, claims):
        return email.endswith(("@privaterelay.appleid.com", "@icloud.com", "@me.com", "@mac.com"))


def provedores(config, http=None):
    return {p.nome: p(config, http) for p, ligado in ((Google, config.google()), (Apple, config.apple())) if ligado}
