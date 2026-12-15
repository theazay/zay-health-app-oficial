# -*- coding: utf-8 -*-
"""
Modo CLIENTE (1.5): o Zay Health mora em outro computador (o mini PC) e o aplicativo deste PC é só
a janela dele. Liga com "servidor_remoto": "https://zay.nome.ts.net:8810" no config; null = desliga.

Em vez de a janela abrir o endereço de fora, um repasse escuta em 127.0.0.1, na porta de sempre, e
entrega cada pedido ao servidor. Assim a janela, a bandeja e o Zay Hub (que lê a água em
localhost:8810) continuam iguais, sem saber onde os dados moram.

- Escuta SÓ em 127.0.0.1 e só aceita Host local: quem chega aqui fala com o servidor como o dono
  (a Tailscale identifica este PC), então a rede de casa não pode usar este caminho.
- Não abre banco nem diário neste PC: um lugar só grava.
- O que é DESTE computador responde aqui mesmo: trazer a janela, encerrar, iniciar com o Windows.

Só biblioteca padrão.
"""
import http.client
import json
import ssl
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import inicio
import servidor

ESPERA = 60
_SO_DA_CONEXAO = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te",
                  "trailer", "trailers", "transfer-encoding", "upgrade", "proxy-connection"}
_FORA_DO_AR = """<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta http-equiv="refresh" content="5">
<title>Zay Health</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#06050c;
color:#e9eff4;font:16px/1.6 'Segoe UI',sans-serif"><main style="max-width:460px;padding:24px">
<h1 style="font-size:22px">O servidor não respondeu</h1><p>Seus dados estão no mini PC, e este computador não
chegou até ele. Confira se a Tailscale está ligada aqui e se o mini PC está no ar.</p>
<p style="color:#7f8e9d">Tentando de novo a cada 5 segundos.</p></main></body></html>"""


class Remoto:
    """O que a bandeja pergunta ao `ctx`: aqui vem do servidor, ou diz que ele não respondeu."""

    def __init__(self, casa, config):
        self.config = config
        self.casa = Path(casa)
        self.pasta_dados = self.casa / "dados"
        self.arq_config = servidor.arquivo_config(casa)
        self.arq_banco = f"no servidor ({config['servidor_remoto']})"
        self.id_casa = "remoto"
        self.alvo = urlsplit(config["servidor_remoto"])

    def conexao(self, espera=ESPERA):
        host, porta = self.alvo.hostname, self.alvo.port
        if self.alvo.scheme == "https":
            return http.client.HTTPSConnection(host, porta or 443, timeout=espera,
                                               context=ssl.create_default_context())
        return http.client.HTTPConnection(host, porta or 80, timeout=espera)

    def saude(self):
        c = self.conexao(8)
        try:
            c.request("GET", "/api/saude", headers={"X-Zay-Painel": "1"})
            r = c.getresponse()
            if r.status != 200:
                raise RuntimeError(f"o servidor respondeu {r.status}")
            return json.loads(r.read().decode("utf-8"))
        finally:
            c.close()

    def estado_firewall(self, forcar=False):
        return {"verificado": False, "libera": None, "motivo": "os dados moram no servidor", "comando": None}


class Repasse(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = ESPERA

    def log_message(self, formato, *args):
        pass

    def _json(self, codigo, obj):
        self._responder(codigo, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _responder(self, codigo, corpo, tipo):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        if self.close_connection:
            self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(corpo)

    def _corpo(self):
        if self.headers.get("Transfer-Encoding"):
            raise ValueError("envio em partes não passa pelo repasse")
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 <= n <= 8 * 1024 * 1024:         # as telas mandam pouco; o iPhone não usa este caminho
            raise ValueError("corpo grande demais")
        return self.rfile.read(n) if n else b""

    def _daqui(self, rota, corpo):
        """As rotas que são deste computador. True = respondida."""
        ctx = self.server.ctx
        if self.command == "GET" and rota == "/api/janela":
            ok = False
            if callable(servidor.MOSTRAR_JANELA):
                try:
                    ok = bool(servidor.MOSTRAR_JANELA())
                except Exception:  # noqa: BLE001
                    ok = False
            self._json(200, {"ok": ok})
        elif self.command == "GET" and rota == "/api/info":
            self._json(200, {"app": servidor.APP_ID, "versao": servidor.VERSAO_APP, "casa": ctx.id_casa,
                             "aplicativo": True, "cliente": True, "porta": self.server.server_address[1]})
        elif self.command == "GET" and rota == "/api/vivo" and servidor._ENCERRANDO[0]:
            self._json(200, {"vivo": True, "encerrando": True, "versao": servidor.VERSAO_APP})
        elif rota == "/api/inicio" and self.command == "GET":
            self._json(200, inicio.estado())
        elif rota == "/api/inicio" and self.command == "POST":
            if self.headers.get("X-Zay-Painel") != "1":
                self._json(403, {"erro": "só a tela deste computador grava isto"})
                return True
            try:
                self._json(200, inicio.definir(json.loads(corpo.decode("utf-8") or "{}").get("ligado")))
            except (ValueError, RuntimeError, OSError, AttributeError) as e:
                self._json(409, {"erro": str(e)})
        elif rota == "/api/encerrar" and self.command == "POST":
            # o servidor não se encerra daqui: isto fecha o aplicativo DESTE PC (token do config daqui)
            enviado = servidor._normalizar_token(self.headers.get("X-Zay-Token"))
            if not enviado or enviado != servidor._normalizar_token(ctx.config.get("token")):
                self._json(401, {"erro": "token ausente ou errado"})
                return True
            servidor.marcar_encerrando()
            self.close_connection = True
            self._json(200, {"ok": True, "msg": "encerrando"})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
        else:
            return False
        return True

    def _atender(self):
        rota = urlsplit(self.path).path
        if not (servidor.cliente_local(self.client_address[0]) and servidor.host_local(self.headers.get("Host"))):
            self.close_connection = True
            self._json(403, {"erro": "só este computador usa este endereço"})
            return
        try:
            corpo = self._corpo()
        except (ValueError, OSError) as e:
            self.close_connection = True
            self._json(400, {"erro": str(e)})
            return
        if self._daqui(rota, corpo):
            return
        ctx = self.server.ctx
        cab = {k: v for k, v in self.headers.items()
               if k.lower() not in _SO_DA_CONEXAO and k.lower() not in ("host", "origin", "referer", "content-length")}
        # a tela é deste PC (o Host foi conferido); Origin de OUTRO site já teria parado aqui
        origem = (self.headers.get("Origin") or "").lower()
        if origem and not servidor.host_local(urlsplit(origem).netloc):
            self._json(403, {"erro": "origem não permitida"})
            return
        if origem:
            cab["Origin"] = ctx.config["servidor_remoto"]
        c = ctx.conexao()
        comecou = False
        try:
            c.request(self.command, self.path, body=corpo if self.command != "GET" else None, headers=cab)
            r = c.getresponse()
            dados = b"" if self.command == "HEAD" else r.read()
            comecou = True
            self.send_response(r.status)
            for k, v in r.getheaders():
                if k.lower() not in _SO_DA_CONEXAO and k.lower() not in ("content-length", "server", "date"):
                    self.send_header(k, v)
            self.send_header("Content-Length", str(len(dados)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(dados)
        except (OSError, http.client.HTTPException) as e:
            if comecou:                            # a janela fechou no meio: nada a fazer
                self.close_connection = True
            elif rota == "/api/vivo":
                # o APP está vivo; quem sumiu foi o servidor. A tela avisa e segue tentando
                self._json(200, {"vivo": True, "encerrando": False, "servidorFora": True, "versao": servidor.VERSAO_APP})
            elif rota in ("/", "/index.html"):
                self._responder(502, _FORA_DO_AR.encode("utf-8"), "text/html; charset=utf-8")
            else:
                self._json(502, {"erro": f"o servidor não respondeu ({type(e).__name__})"})
        finally:
            c.close()

    do_GET = do_POST = do_HEAD = _atender


class ServidorRepasse(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, porta, ctx):
        self.ctx = ctx
        super().__init__(("127.0.0.1", porta), Repasse)

    def handle_error(self, request, client_address):
        pass                                       # janela que fecha no meio é rotina


class _SemTrava:
    def soltar(self):
        pass


def subir(casa, config):
    """O mesmo formato de `servidor.subir_receptor`, para o launcher não precisar saber a diferença."""
    ctx = Remoto(casa, config)
    porta = config["porta"]
    erro = None
    for _ in range(10):                            # reiniciando: o anterior ainda solta a porta
        try:
            srv = ServidorRepasse(porta, ctx)
            break
        except OSError as e:
            erro = e
            time.sleep(0.5)
    else:
        raise RuntimeError(f"A porta {porta} está ocupada neste PC ({type(erro).__name__}). Feche o outro "
                           "Zay Health ou troque \"porta\" no health-config.json.")
    return {"servidor": srv, "ctx": ctx, "trava": _SemTrava(), "porta": srv.server_address[1], "na_rede": False,
            "url": f"http://localhost:{porta}", "retomados": 0}
