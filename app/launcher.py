"""Zay Health Cloud, o aplicativo do PC: uma janela própria (WebView2) para o servidor da pessoa.

Não guarda dado de saúde: no disco ficam só o endereço do servidor (app.json) e o perfil do WebView2, com o
cookie da sessão cifrado pelo Windows. A tela é a mesma do site, entregue pelo servidor, então app e site
andam sempre na mesma versão. Convive com o Zay Health local: outro nome, outra pasta, outro mutex.

  python app/launcher.py                    ZAY_HEALTH_CLOUD_CASA desvia a pasta (testes)
"""
import ctypes
import json
import logging
import os
import re
import sys
import urllib.error
import urllib.request
from logging.handlers import RotatingFileHandler
from pathlib import Path

if not getattr(sys, "frozen", False):
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from certificados import contexto  # noqa: E402
from entrar import Login  # noqa: E402
from moldura import Moldura, barra_escura  # noqa: E402

VERSAO = "0.9.0"
APP_NOME = "Zay Health Cloud"
MUTEX_NOME = "ZayHealthCloud"
COR_FUNDO = "#06050c"
RECURSOS = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 "
      f"Safari/537.36 ZayHealthApp/{VERSAO}")
_RE_ENDERECO = re.compile(r"^(https://[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?|http://localhost:\d{1,5})$")
log = logging.getLogger("zay-health-cloud")


def casa():
    p = Path(os.environ.get("ZAY_HEALTH_CLOUD_CASA") or Path(os.environ["LOCALAPPDATA"]) / "ZayHealthCloud")
    p.mkdir(parents=True, exist_ok=True)
    return p


def normalizar(endereco):
    """O que a pessoa digitou → https://nome.rede.ts.net, ou None. http só para o próprio computador."""
    e = str(endereco or "").strip().lower()
    e = e if "://" in e else "https://" + e
    e = re.sub(r"^(\w+://[^/]+).*$", r"\1", e)
    return e if _RE_ENDERECO.match(e) else None


def responde(endereco):
    """É mesmo um Zay Health com conta que está lá?"""
    try:
        req = urllib.request.Request(endereco + "/api/sessao", headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=8, context=contexto()) as r:   # noqa: S310 — só https ou localhost (normalizar)
            d = json.loads(r.read(65536))
            return isinstance(d, dict) and "logins" in d
    except (OSError, ValueError, urllib.error.URLError) as e:
        log.info("servidor não respondeu: %s", type(e).__name__)
        return False


class Ajustes:
    """O endereço do servidor: o que a pessoa escolheu ou, na falta, o que veio dentro do instalador."""

    def __init__(self, pasta):
        self._arq = pasta / "app.json"

    def endereco(self):
        for arq in (self._arq, RECURSOS / "servidor.json"):
            try:
                e = normalizar(json.loads(arq.read_text(encoding="utf-8-sig")).get("endereco"))
            except (OSError, ValueError, AttributeError):
                continue
            if e:
                return e
        return None

    def gravar(self, endereco):
        self._arq.write_text(json.dumps({"endereco": endereco}), encoding="utf-8")


class Api:
    """O que a página pode pedir. Atributo com _ fica fora do alcance do JS (regra do pywebview)."""

    def __init__(self, app):
        self._app = app

    # ---- login ----
    def entrar(self, provedor):
        return self._app.entrar(provedor)

    def cancelar_entrada(self):
        self._app.login.cancelar()

    # ---- a tela local (primeira abertura, ou servidor fora do ar) ----
    def servidor(self):
        return self._app.ajustes.endereco() or ""

    def conectar(self, endereco):
        return self._app.conectar(endereco)

    # ---- janela (moldura própria) ----
    def janela_moldura(self):
        return {"ativa": self._app.moldura.ativa, "maximizada": self._app.maximizada()}

    def janela_minimizar(self):
        self._app.janela.minimize()

    def janela_maximizar(self):
        if self._app.maximizada():
            self._app.janela.restore()
        else:
            self._app.janela.maximize()
        return self._app.maximizada()

    def janela_fechar(self):
        self._app.janela.destroy()

    def janela_redimensionar(self, borda):
        return self._app.na_interface(lambda: self._app.moldura.redimensionar(borda))

    def janela_arrastar(self):
        r = self._app.na_interface(self._app.moldura.arrastar)
        return {"acao": r, "maximizada": self.janela_maximizar() if r == "alternar" else self._app.maximizada()}

    def janela_cor(self, hexcor):
        return self._app.moldura.cor_borda(hexcor)


class App:
    def __init__(self, webview, pasta):
        self.webview, self.pasta = webview, pasta
        self.ajustes, self.login, self.moldura = Ajustes(pasta), Login(), Moldura()
        self.janela = None

    def entrar(self, provedor):
        if provedor not in ("google", "apple"):
            return {"erro": "indisponivel"}
        r = self.login.entrar(self.ajustes.endereco(), provedor)
        self.trazer_para_frente()
        return r

    def conectar(self, endereco):
        """Da tela local: confere o servidor e abre. Devolve '' ou o motivo."""
        e = normalizar(endereco)
        if not e:
            return "Confira o endereço: ele é parecido com zay-health.nome-da-rede.ts.net"
        if not responde(e):
            return "Não encontrei o servidor. Confira se a Tailscale está ligada neste computador."
        self.ajustes.gravar(e)
        self.janela.load_url(e + "/")
        return ""

    # ---------------------------------------------------------------- janela ---
    def hwnd(self):
        try:
            return int(self.janela.native.Handle.ToInt64())
        except Exception:  # noqa: BLE001
            return None

    def maximizada(self):
        return bool(self.moldura.hwnd and ctypes.windll.user32.IsZoomed(self.moldura.hwnd))

    def na_interface(self, fn):
        """Roda `fn` na thread da janela (WinForms) e devolve o resultado."""
        from System import Func, Object
        r = {}

        def rodar():
            try:
                r["v"] = fn()
            except Exception as e:  # noqa: BLE001
                log.info("janela: %s", e)
        self.janela.native.Invoke(Func[Object](rodar))
        return r.get("v")

    def trazer_para_frente(self):
        h = self.hwnd()
        if h:
            ctypes.windll.user32.SetForegroundWindow(h)

    def _antes_de_mostrar(self, *_):
        h = self.hwnd()
        if not h:
            return
        barra_escura(h)
        try:
            self.moldura.instalar(h)
        except Exception as e:  # noqa: BLE001 — sem a troca, fica a barra do Windows
            log.info("moldura do Windows mantida: %s", e)

    def _ao_carregar(self, *_):
        if self.moldura.ativa:
            self.janela.evaluate_js("window.dispatchEvent(new Event('zay-moldura'))")

    def rodar(self):
        wv = self.webview
        wv.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True
        wv.settings["ALLOW_DOWNLOADS"] = True            # Conta → Baixar tudo
        e = self.ajustes.endereco()
        onde = {"url": e + "/"} if e and responde(e) else {"html": (RECURSOS / "sem-servidor.html").read_text(encoding="utf-8")}
        self.janela = wv.create_window(APP_NOME, width=1400, height=900, min_size=(420, 640), text_select=True,
                                       background_color=COR_FUNDO, js_api=Api(self), **onde)
        self.janela.events.before_show += self._antes_de_mostrar
        self.janela.events.loaded += self._ao_carregar
        wv.start(private_mode=False, storage_path=str(self.pasta / "janela"), user_agent=UA)
        self.login.cancelar()


def ja_aberto():
    """Instância única: a segunda abertura só traz a janela que já existe."""
    global _MUTEX
    k32, u32 = ctypes.windll.kernel32, ctypes.windll.user32
    _MUTEX = k32.CreateMutexW(None, False, MUTEX_NOME)
    if k32.GetLastError() != 183:                        # ERROR_ALREADY_EXISTS
        return False
    k32.CloseHandle(_MUTEX)
    h = u32.FindWindowW(None, APP_NOME)
    if h:
        if u32.IsIconic(h):
            u32.ShowWindow(h, 9)                         # SW_RESTORE
        u32.SetForegroundWindow(h)
    return True


def main():
    pasta = casa()
    h = RotatingFileHandler(pasta / "app.log", maxBytes=500_000, backupCount=1, encoding="utf-8")
    h.setFormatter(logging.Formatter("%(asctime)s %(message)s"))
    log.addHandler(h)
    log.setLevel(logging.INFO)
    if ja_aberto():
        return 0
    try:
        import webview
        App(webview, pasta).rodar()
    except Exception:  # noqa: BLE001
        log.exception("o app não abriu")
        ctypes.windll.user32.MessageBoxW(None, "O Zay Health Cloud não conseguiu abrir a janela.\n\nConfira se o "
                                         "\"WebView2 Runtime\" da Microsoft está instalado.", APP_NOME, 0x40010)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
