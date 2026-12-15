"""Login pelo navegador do sistema (RFC 8252 + PKCE). Só biblioteca padrão: o ferramentas/levar.py também usa.

O Google recusa login dentro de janela de aplicativo, e com razão: o programa poderia ler a senha. Então:
  1. o app sorteia um segredo (verificador), abre um ouvinte em 127.0.0.1 numa porta qualquer e manda o
     navegador ao servidor com o HASH do segredo;
  2. a pessoa entra no navegador de sempre; o servidor devolve um código de uso único ao ouvinte;
  3. a tela do app troca código + segredo por uma sessão. Quem só viu o código passar não tem o segredo.
"""
import base64
import hashlib
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

ESPERA = 300
_PAGINA = """<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Zay Health</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#06050c;color:#e9eff4;font:17px/1.5 system-ui}
p{max-width:24em;padding:24px;text-align:center}</style><p>%s</p></html>"""


class Login:
    """Um login por vez: começar outro (ou cancelar) encerra o que estava esperando."""

    def __init__(self, abrir=webbrowser.open):
        self._abrir, self._atual, self._trava = abrir, None, threading.Lock()

    def cancelar(self):
        with self._trava:
            if self._atual:
                self._atual.set()
            self._atual = None

    def entrar(self, endereco, provedor, espera=ESPERA):
        """{codigo, verificador} para a tela trocar por sessão, ou {erro}."""
        self.cancelar()
        parar = threading.Event()
        with self._trava:
            self._atual = parar
        verificador, estado, volta = secrets.token_urlsafe(48), secrets.token_urlsafe(24), {}

        class Ouvinte(BaseHTTPRequestHandler):
            timeout = 5

            def do_GET(self):
                u = urlsplit(self.path)
                q = {k: v[0] for k, v in parse_qs(u.query).items()}
                nosso = u.path == "/volta" and secrets.compare_digest(q.get("estado", "").encode(), estado.encode())
                if nosso:
                    volta.update({"erro": q["erro"]} if q.get("erro") else {"codigo": q.get("codigo", "")})
                texto = ("Este endereço é do aplicativo Zay Health." if not nosso else
                         "Não deu para entrar. Volte ao aplicativo: ele diz o motivo." if volta.get("erro") else
                         "Pronto, você entrou. Pode fechar esta aba e voltar ao aplicativo.")
                corpo = (_PAGINA % texto).encode()
                self.send_response(200 if nosso else 404)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(corpo)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Referrer-Policy", "no-referrer")
                self.end_headers()
                self.wfile.write(corpo)

            def log_message(self, *_):                   # o código de entrada não vai para log nenhum
                pass

        with HTTPServer(("127.0.0.1", 0), Ouvinte) as s:
            s.timeout = 0.5
            desafio = base64.urlsafe_b64encode(hashlib.sha256(verificador.encode()).digest()).rstrip(b"=").decode()
            q = urlencode({"porta": s.server_port, "desafio": desafio, "estado": estado})
            if not self._abrir(f"{endereco}/entrar/{provedor}?{q}"):
                return {"erro": "falhou"}
            fim = time.monotonic() + espera
            while not volta and not parar.is_set() and time.monotonic() < fim:
                s.handle_request()
        if volta.get("codigo"):
            return {"codigo": volta["codigo"], "verificador": verificador}
        return {"erro": volta.get("erro") or ("cancelado" if parar.is_set() else "expirou")}
