# -*- coding: utf-8 -*-
"""
Zay Health — o APLICATIVO (1.2, 15/11/2026: "eu não quero versão de navegador, eu quero
realmente um aplicativo").

Uma janela própria (WebView2, pelo pywebview) com a interface, o receptor do iPhone rodando
dentro do mesmo processo e um ícone na bandeja do Windows. Fechar a janela só a esconde:
o app continua na bandeja RECEBENDO do iPhone — sair de verdade é bandeja → Encerrar.
Instância única (mutex "ZayHealth", o mesmo que o instalador usa): abrir de novo só traz a
janela para a frente. Empacotado pelo PyInstaller como "Zay Health.exe" (empacotamento/).

  python launcher.py            abre o app (janela + bandeja)
  python launcher.py --bandeja  sobe escondido na bandeja (é o que o "Iniciar com o Windows" usa)

O receptor (servidor.py) continua só biblioteca padrão e roda sozinho como antes; a janela e
a bandeja são a casca do app, como nos irmãos (Track, Timesheet, Finance): pywebview, pystray
e Pillow — sem elas o app cai para o navegador e para a bandeja ausente, nunca para de receber.
Dados: os de sempre, em %LOCALAPPDATA%\\ZayHealth (ZAY_HEALTH_CASA desvia); logs em logs\\.
"""
import ctypes
import logging
import os
import sys
import threading
import time
import urllib.request
import webbrowser
from logging.handlers import RotatingFileHandler
from pathlib import Path

APP_NOME = "Zay Health"
MUTEX_NOME = "ZayHealth"
CONGELADO = getattr(sys, "frozen", False)
PASTA_EXE = Path(sys.executable).parent if CONGELADO else Path(__file__).resolve().parent
COR_FUNDO_JANELA = "#04060a"                    # o vazio do tema: abrir não pisca branco
FUNDO_MARCA = (7, 10, 16, 255)                  # #070a10, o mesmo do favicon
COR_MARCA = (185, 156, 255, 255)                # #b99cff, a luz do Monarca (tema padrão)

if not CONGELADO:
    sys.path.insert(0, str(PASTA_EXE))
import inicio  # noqa: E402
import servidor  # noqa: E402

log = logging.getLogger("zay-health")
_SEM_PROXY = urllib.request.build_opener(urllib.request.ProxyHandler({}))


# ------------------------------------------------------------------ logs -----

def preparar_logs(casa):
    """launcher.log (o app) e receptor.log (o que o servidor.py escreveria no console).
    Sem console (exe, pythonw) o print do receptor iria para o nada."""
    pasta = casa / "logs"
    pasta.mkdir(parents=True, exist_ok=True)
    h = RotatingFileHandler(pasta / "launcher.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
    h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    log.addHandler(h)
    log.setLevel(logging.INFO)
    if sys.stdout is None or not sys.stdout.isatty():
        alvo = pasta / "receptor.log"
        try:
            if alvo.exists() and alvo.stat().st_size > 2_000_000:
                alvo.replace(alvo.with_suffix(".log.1"))
        except OSError:
            pass
        arq = open(alvo, "a", encoding="utf-8", buffering=1)   # noqa: SIM115 — vive o processo inteiro
        sys.stdout = sys.stderr = arq
    return pasta


# ------------------------------------------------------------- caixas -------

def _mostrar_caixa(msg, flags):
    try:
        # MB_TOPMOST: nasce na frente (senão abre atrás e o clique parece não ter feito nada)
        ctypes.windll.user32.MessageBoxW(None, msg, APP_NOME, flags | 0x00040000)
    except Exception:  # noqa: BLE001 — sem interface gráfica: só o log
        pass


def caixa(msg, erro=False, na_bandeja=False):
    """Diálogo nativo. Da bandeja, numa thread própria: dentro do callback do menu do pystray
    a caixa aparecia SURDA (lição do Timesheet, 29/08/2026)."""
    (log.error if erro else log.info)(msg.replace("\n", " "))
    flags = 0x10 if erro else 0x40
    if na_bandeja:
        threading.Thread(target=_mostrar_caixa, args=(msg, flags), daemon=True).start()
    else:
        _mostrar_caixa(msg, flags)


# ------------------------------------------- resgate da cópia do Claude ------
# 15/11/2026: o app Claude (desktop) é um pacote da Microsoft Store. Todo programa lançado de
# dentro dele tem as gravações em %LOCALAPPDATA% DESVIADAS pelo Windows para
# %LOCALAPPDATA%\Packages\Claude_*\LocalCache\Local\ — e o receptor que rodava pelo Claude
# gravou ali, desde 14/11, os envios do iPhone, o import do histórico, o diário e as marcas.
# O app aberto pelo dono (fora do Claude) via a pasta verdadeira quase vazia: "tela sem dados".
# Aqui, rodando FORA do pacote, o app enxerga as duas e oferece trazer a cópia para o lugar certo.

def _envios(pasta_casa):
    """Quantos envios o saude.db desta casa registra (0 sem banco / ilegível)."""
    import sqlite3
    banco = Path(pasta_casa) / "dados" / "saude.db"
    if not banco.is_file():
        return 0
    try:
        con = sqlite3.connect(f"file:{urllib.request.pathname2url(str(banco))}?mode=ro", uri=True)
        try:
            return con.execute("SELECT COUNT(*) FROM recebimentos").fetchone()[0]
        finally:
            con.close()
    except Exception:  # noqa: BLE001
        return 0


def copias_presas_no_claude(casa):
    """As casas do Zay Health dentro do cache de pacotes do Claude (se houver)."""
    base = os.environ.get("LOCALAPPDATA")
    if not base:
        return []
    achadas = []
    for pacote in (Path(base) / "Packages").glob("Claude_*"):
        c = pacote / "LocalCache" / "Local" / casa.name
        try:
            if (c / "dados" / "saude.db").is_file() and c.resolve() != casa.resolve():
                achadas.append(c)
        except OSError:
            continue
    return achadas


def trazer_copia(origem, casa):
    """Casa atual → backup (renomeada); a cópia vem inteira; os brutos que só a casa atual tinha
    (envios que chegaram enquanto o app via a pasta vazia) voltam para recebidos\\ — o bruto é a
    verdade e o `reprocessar` os põe no banco; o iPhone também reenvia ontem+hoje. → backup"""
    import shutil
    from datetime import datetime
    backup = None
    if casa.exists():
        backup = casa.with_name(f"{casa.name}.antes-{datetime.now():%Y%m%d-%H%M%S}")
        casa.rename(backup)
    shutil.copytree(origem, casa, ignore=shutil.ignore_patterns("*.lock", "janela"))
    if backup is not None:
        velhos = backup / "dados" / "recebidos"
        novos = casa / "dados" / "recebidos"
        for arq in velhos.rglob("*") if velhos.is_dir() else []:
            alvo = novos / arq.relative_to(velhos)
            if arq.is_file() and not alvo.exists():
                alvo.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(arq, alvo)
    return backup


def oferecer_resgate(casa):
    if not os.name == "nt":
        return
    aqui = _envios(casa)
    melhores = sorted(((n, c) for c in copias_presas_no_claude(casa) if (n := _envios(c)) > aqui), reverse=True)
    if not melhores:
        return
    n, origem = melhores[0]
    log.info("copia presa no Claude: %s envios em %s (aqui %s)", n, origem, aqui)
    msg = (f"Encontrei os seus dados do {APP_NOME} numa cópia que o Windows guardou dentro do app "
           f"Claude ({n} envios do iPhone, com o histórico, o diário e as marcas).\n\n"
           f"Na pasta de dados do app há só {aqui} envio(s).\n\n"
           f"Trazer os dados para o lugar certo agora?\n\n"
           f"• A pasta atual vira um backup (ZayHealth.antes-…), nada é apagado.\n"
           f"• A cópia dentro do Claude continua lá, intacta.")
    try:
        resp = ctypes.windll.user32.MessageBoxW(None, msg, APP_NOME, 0x04 | 0x20 | 0x00040000)  # SIM/NÃO
    except Exception:  # noqa: BLE001
        return
    if resp != 6:                                             # IDYES
        log.info("resgate recusado pelo dono")
        return
    try:
        backup = trazer_copia(origem, casa)
        log.info("resgate feito: %s -> %s (backup: %s)", origem, casa, backup)
        caixa(f"Pronto: os dados voltaram para {casa}.\n\nBackup da pasta anterior: "
              f"{backup.name if backup else '(não havia)'}.")
    except Exception as e:  # noqa: BLE001
        log.exception("resgate falhou")
        caixa(f"Não consegui trazer os dados ({e}).\nNada foi apagado. Detalhes nos logs.", erro=True)


# ---------------------------------------------------- instância única --------

_MUTEX = None


def tomar_mutex():
    """Mutex nomeado: o SO o solta quando o processo morre. Quem vê "já existe" FECHA o
    handle na hora (guardá-lo mantinha a trava viva — lição do Track, 07/09/2026)."""
    global _MUTEX
    try:
        k32 = ctypes.windll.kernel32
    except AttributeError:
        return True
    h = k32.CreateMutexW(None, False, MUTEX_NOME)
    if k32.GetLastError() == 183:                       # ERROR_ALREADY_EXISTS
        k32.CloseHandle(h)
        return False
    _MUTEX = h
    return True


def pedir_janela(porta):
    """Pede à instância já aberta que mostre a janela. True se ela atendeu."""
    try:
        with _SEM_PROXY.open(f"http://127.0.0.1:{porta}/api/janela", timeout=3) as r:
            import json
            return bool(json.loads(r.read().decode("utf-8")).get("ok"))
    except Exception:  # noqa: BLE001
        return False


# ---------------------------------------------------------------- marca ------

def _bezier(p0, p1, p2, p3, passos=24):
    pts = []
    for i in range(passos + 1):
        t = i / passos
        u = 1 - t
        pts.append((u**3 * p0[0] + 3 * u**2 * t * p1[0] + 3 * u * t**2 * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u**2 * t * p1[1] + 3 * u * t**2 * p2[1] + t**3 * p3[1]))
    return pts


def desenhar_marca(tam=64):
    """A fita do Z da família (os caminhos de src/interface/marca.jsx), no par do favicon do
    Health: tela escura, luz violeta. Serve a bandeja e o .ico do instalador."""
    from PIL import Image, ImageDraw
    escala = 4
    n = tam * escala
    f = n / 96.0
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=int(20 * f), fill=FUNDO_MARCA)
    traco = max(2, int(7.5 * f))
    ida = [(18, 32), (72, 32)] + _bezier((72, 32), (80, 32), (82, 38), (76, 42)) + [(24, 72)]
    volta = [(24, 72)] + _bezier((24, 72), (18, 76), (15, 69), (20, 65)) + [(72, 35)]
    for caminho in (ida, volta):
        pts = [(x * f, y * f) for x, y in caminho]
        d.line(pts, fill=COR_MARCA, width=traco, joint="curve")
        for x, y in (pts[0], pts[-1]):
            r = traco / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=COR_MARCA)
    return img.resize((tam, tam), Image.LANCZOS)


# --------------------------------------------------------------- janela ------

def _pywebview():
    if os.name != "nt" or "--sem-janela" in sys.argv or os.environ.get("ZAY_HEALTH_SEM_JANELA"):
        return None
    try:
        import webview  # noqa: WPS433
        return webview
    except Exception as e:  # noqa: BLE001
        log.info("sem janela nativa (pywebview): %s", e)
        return None


def _barra_escura(hwnd):
    """Barra de título escura (DWMWA_USE_IMMERSIVE_DARK_MODE = 20): a janela do Windows
    combina com o app em vez de uma faixa branca em cima do vazio escuro."""
    try:
        um = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(um), ctypes.sizeof(um))
    except Exception:  # noqa: BLE001
        pass


# ---------------------------------------------------------------------------
# MOLDURA PRÓPRIA (porte do Zay Timesheet 10.2/10.3) — a barra de título do Windows sai e a do app vira a
# barra de título: mouse no vazio do topo pede `janela_arrastar`, que entrega
# o arrasto ao Windows como se fosse a legenda (HTCAPTION: Snap, sacudir,
# duplo clique), e minimizar/maximizar/fechar são desenhados no tema. As
# regiões `app-region` do WebView2 (IsNonClientRegionSupportEnabled) NÃO
# pegaram nesta janela hospedada no WinForms — medido no Timesheet em 10/11/2026.
# A janela continua SIZABLE de verdade: só a legenda some, por WM_NCCALCSIZE
# (a borda invisível de redimensionar à esquerda, à direita e embaixo segue
# nativa, com sombra, cantos e animação do Windows). O frameless do pywebview
# não serve: tira o WS_THICKFRAME, e com ele vão o redimensionar e o Snap.
# Qualquer falha aqui deixa a moldura do Windows como estava — e a página só
# desenha os botões quando `janela_moldura()` diz que a troca deu certo.
WM_NCCALCSIZE, WM_NCHITTEST, WM_NCLBUTTONDOWN = 0x0083, 0x0084, 0x00A1
HTCAPTION, HTTOP, HTTOPLEFT, HTTOPRIGHT = 2, 12, 13, 14
_BORDAS = {"topo": HTTOP, "topo-esq": HTTOPLEFT, "topo-dir": HTTOPRIGHT}


def _cor_colorref(hexcor):
    """'#rrggbb' → COLORREF (0x00BBGGRR) do DWM; None se não for uma cor."""
    h = str(hexcor or "").strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        return None
    try:
        r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    except ValueError:
        return None
    return r | (g << 8) | (b << 16)


class _Moldura:
    """O subclass da janela (comctl32) que tira a legenda. Vive na thread da
    interface: instalar() só pode ser chamado por lá (form.Invoke)."""

    def __init__(self):
        self.hwnd = None
        self.ativa = False
        self._proc = None            # o callback precisa de referência viva

    def _borda(self, u32):
        """Espessura da borda de redimensionar no DPI da janela."""
        try:
            dpi = u32.GetDpiForWindow(self.hwnd) or 96
            return u32.GetSystemMetricsForDpi(33, dpi) + u32.GetSystemMetricsForDpi(92, dpi)
        except Exception:  # noqa: BLE001
            return u32.GetSystemMetrics(33) + u32.GetSystemMetrics(92)

    def instalar(self, hwnd):
        from ctypes import wintypes
        u32, cc = ctypes.windll.user32, ctypes.windll.comctl32
        LRESULT = ctypes.c_ssize_t
        SUBCLASSPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM,
                                          wintypes.LPARAM, ctypes.c_size_t, ctypes.c_size_t)
        cc.DefSubclassProc.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        cc.DefSubclassProc.restype = LRESULT
        cc.SetWindowSubclass.argtypes = [wintypes.HWND, SUBCLASSPROC, ctypes.c_size_t, ctypes.c_size_t]
        cc.SetWindowSubclass.restype = wintypes.BOOL
        u32.IsZoomed.argtypes = [wintypes.HWND]

        class NCCALCSIZE_PARAMS(ctypes.Structure):
            _fields_ = [("rgrc", wintypes.RECT * 3), ("lppos", ctypes.c_void_p)]

        self.hwnd = hwnd

        def proc(h, msg, wp, lp, _uid, _ref):
            if msg == WM_NCCALCSIZE and wp:
                # o padrão encolhe os quatro lados até o miolo; devolvemos o
                # topo (sem legenda). Maximizada, a janela passa da tela pela
                # espessura da borda — aí o topo desce essa espessura.
                p = NCCALCSIZE_PARAMS.from_address(lp)
                topo = p.rgrc[0].top
                cc.DefSubclassProc(h, msg, wp, lp)
                p.rgrc[0].top = topo + (self._borda(u32) if u32.IsZoomed(h) else 0)
                return 0
            return cc.DefSubclassProc(h, msg, wp, lp)

        self._proc = SUBCLASSPROC(proc)
        if not cc.SetWindowSubclass(hwnd, self._proc, 0x5A7, 0):
            raise OSError("SetWindowSubclass falhou")
        # modo escuro na borda e na sombra do Windows (Win10 20H1+/Win11)
        try:
            um = ctypes.c_int(1)
            ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(um), 4)
        except Exception:  # noqa: BLE001
            pass
        # SWP_NOMOVE|NOSIZE|NOZORDER|NOACTIVATE|FRAMECHANGED: recalcula o miolo
        u32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0004 | 0x0010 | 0x0020)
        self.ativa = True

    def cor_borda(self, hexcor):
        """Win11: a linha de 1px em volta da janela na cor do tema."""
        cor = _cor_colorref(hexcor)
        if cor is None or not self.hwnd:
            return False
        v = ctypes.c_uint(cor)
        return ctypes.windll.dwmapi.DwmSetWindowAttribute(self.hwnd, 34, ctypes.byref(v), 4) == 0

    def _rect(self):
        from ctypes import wintypes
        r = wintypes.RECT()
        ctypes.windll.user32.GetWindowRect(self.hwnd, ctypes.byref(r))
        return (r.left, r.top, r.right, r.bottom)

    def redimensionar(self, borda):
        """A faixa de cima é miolo (é a página): ela pede o redimensionar
        nativo como se o mouse tivesse descido na borda. Na thread da janela;
        volta quando o botão sobe (o laço modal do Windows roda dentro)."""
        ht = _BORDAS.get(borda)
        if not ht or not self.hwnd:
            return False
        u32 = ctypes.windll.user32
        u32.ReleaseCapture()
        u32.SendMessageW(self.hwnd, WM_NCLBUTTONDOWN, ht, 0)
        return True

    def arrastar(self):
        """Mouse desceu no vazio do topo: o arrasto é o da barra de título do
        Windows (HTCAPTION), com Snap e tudo. Se a janela não saiu do lugar e
        o clique anterior parado foi há menos de um duplo clique, é o duplo
        clique da barra: devolve 'alternar' e quem chamou maximiza/restaura."""
        if not self.hwnd:
            return None
        u32 = ctypes.windll.user32
        # o pedido vem da página com atraso: num clique rápido o botão JÁ
        # subiu, e entregar o arrasto ao Windows assim deixava a janela
        # grudada no mouse até o próximo clique. Botão solto = foi um clique.
        vk = 0x02 if u32.GetSystemMetrics(23) else 0x01   # SM_SWAPBUTTON
        if u32.GetAsyncKeyState(vk) & 0x8000:
            antes = self._rect()
            u32.ReleaseCapture()
            u32.SendMessageW(self.hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0)
            if self._rect() != antes:
                self._clique = 0.0
                return "moveu"
        agora = time.monotonic()
        limite = (u32.GetDoubleClickTime() or 500) / 1000.0
        if agora - getattr(self, "_clique", 0.0) <= limite:
            self._clique = 0.0
            return "alternar"
        self._clique = agora
        return "parado"


class _ApiJanela:
    """O que a página pode pedir à janela (window.pywebview.api.janela_*).
    Atributos com _ ficam fora do alcance do JS (regra do pywebview)."""

    def __init__(self, app):
        self._app = app

    def janela_moldura(self):
        return {"ativa": self._app._moldura.ativa, "maximizada": self._app.maximizada()}

    def janela_minimizar(self):
        self._app.janela.minimize()

    def janela_maximizar(self):
        if self._app.maximizada():
            self._app.janela.restore()
        else:
            self._app.janela.maximize()
        return self._app.maximizada()

    def janela_fechar(self):
        # o mesmo X de sempre: esconde, o app segue na bandeja (e a bandeja avisa na 1ª vez)
        self._app._ao_fechar()

    def janela_redimensionar(self, borda):
        return self._app._na_interface(lambda: self._app._moldura.redimensionar(borda))

    def janela_arrastar(self):
        r = self._app._na_interface(self._app._moldura.arrastar)
        if r == "alternar":
            return {"acao": r, "maximizada": self.janela_maximizar()}
        return {"acao": r, "maximizada": self._app.maximizada()}

    def janela_cor(self, hexcor):
        return self._app._moldura.cor_borda(hexcor)


class JanelaApp:
    """A janela nativa. `rodar()` prende a thread principal (exigência do WebView2) até
    `destruir()`; `mostrar()` vem de qualquer thread (bandeja, /api/janela)."""

    def __init__(self, url, pasta_perfil):
        self.url = url
        self.pasta_perfil = pasta_perfil
        self.webview = _pywebview()
        self.janela = None
        self._encerrando = False
        self.ao_esconder = None           # a bandeja avisa na 1ª vez
        self._moldura = _Moldura()        # a legenda do Windows sai; o topo do app vira a barra

    # ---- moldura própria (porte do Track 4.0 / Timesheet 10.2) ----
    def _form(self):
        return getattr(self.janela, "native", None)

    def _na_interface(self, fn):
        """Roda `fn` na thread da janela (WinForms) e devolve o resultado."""
        form = self._form()
        if form is None:
            return None
        from System import Func, Object  # noqa: WPS433 — pythonnet, já carregado pelo pywebview
        caixa_r = {}

        def rodar():
            try:
                caixa_r["r"] = fn()
            except Exception as e:  # noqa: BLE001
                caixa_r["e"] = e
            return None
        form.Invoke(Func[Object](rodar))
        if "e" in caixa_r:
            raise caixa_r["e"]
        return caixa_r.get("r")

    def maximizada(self):
        h = self._moldura.hwnd
        return bool(h and ctypes.windll.user32.IsZoomed(h))

    def _antes_de_mostrar(self, window=None):
        """A janela existe e ainda não apareceu: troca a moldura AQUI (o pywebview chama este
        evento na thread da janela — nada de Invoke), para a abertura já nascer sem a barra branca."""
        h = self._hwnd()
        if h:
            _barra_escura(h)
        if self._moldura.ativa or os.environ.get("ZAY_HEALTH_MOLDURA_WINDOWS") or not h:
            return
        try:
            self._moldura.instalar(h)
            log.info("moldura propria ativa (antes de mostrar)")
        except Exception as e:  # noqa: BLE001
            log.info("moldura do Windows mantida: %s", e)

    def _ao_carregar(self):
        """Página no ar: se a troca antes de mostrar falhou, tenta de novo e avisa a página."""
        if not self._moldura.ativa and not os.environ.get("ZAY_HEALTH_MOLDURA_WINDOWS"):
            try:
                self._na_interface(lambda: self._moldura.instalar(self._hwnd()))
                log.info("moldura propria ativa")
            except Exception as e:  # noqa: BLE001
                log.info("moldura do Windows mantida: %s", e)
                return
        if self._moldura.ativa:
            try:
                self.janela.evaluate_js("window.dispatchEvent(new Event('zay-moldura'))")
            except Exception:  # noqa: BLE001
                pass

    @property
    def disponivel(self):
        return self.webview is not None

    def _hwnd(self):
        try:
            return int(self.janela.native.Handle.ToInt64())
        except Exception:  # noqa: BLE001
            return None

    def criar(self, mostrar=True):
        wv = self.webview
        try:
            wv.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True   # GitHub, /painel: no navegador
        except Exception:  # noqa: BLE001
            pass
        self.janela = wv.create_window(APP_NOME, self.url, width=1400, height=900, min_size=(1024, 680),
                                       hidden=not mostrar, text_select=True,
                                       background_color=COR_FUNDO_JANELA, js_api=_ApiJanela(self))
        self.janela.events.closing += self._ao_fechar
        self.janela.events.before_show += self._antes_de_mostrar
        self.janela.events.loaded += self._ao_carregar
        return self.janela

    def _ao_fechar(self):
        # o destroy() do Encerrar também dispara o closing: só o X esconde (lição do Finance 2.90.1)
        if self._encerrando:
            return True
        try:
            self.janela.hide()
        except Exception:  # noqa: BLE001
            pass
        if self.ao_esconder:
            try:
                self.ao_esconder()
            except Exception:  # noqa: BLE001
                pass
        return False

    def mostrar(self):
        if self.janela is None:
            return False
        try:
            self.janela.show()
            self.janela.restore()
            h = self._hwnd()
            if h:
                ctypes.windll.user32.SetForegroundWindow(h)
        except Exception as e:  # noqa: BLE001
            log.error("nao consegui mostrar a janela: %s", e)
            return False
        return True

    def destruir(self):
        if self.janela is None:
            return
        self._encerrando = True
        try:
            self.janela.destroy()
        except Exception:  # noqa: BLE001
            pass
        self.janela = None

    def rodar(self):
        """Bloqueia até a janela ser destruída (Encerrar)."""
        self.pasta_perfil.mkdir(parents=True, exist_ok=True)
        self.webview.start(private_mode=False, storage_path=str(self.pasta_perfil))


# --------------------------------------------------------------- bandeja -----

def abrir_pasta(p):
    try:
        os.startfile(str(p))   # noqa: S606 — nunca explorer.exe <caminho> (quebra no espaço)
    except OSError as e:
        log.error("nao abri %s: %s", p, e)


def _resumo_status(ctx):
    """As linhas da caixa "Status do servidor" (o mesmo jeito dos irmãos: caixa, não balão)."""
    try:
        s = ctx.saude()
    except Exception as e:  # noqa: BLE001
        return None, [f"O receptor não respondeu ({e})."]
    no_ar = int(time.time() - s["noArDesde"])
    h, m = no_ar // 3600, (no_ar % 3600) // 60
    linhas = [
        f"{APP_NOME} {s['versao']} — no ar há {h}h{m:02d}",
        f"Os dados moram no servidor: {ctx.config['servidor_remoto']}" if ctx.config.get("servidor_remoto") else
        f"Receptor do iPhone: {'aberto para a rede de casa' if ctx.config.get('receptor_na_rede') else 'fechado para a rede'}"
        f" (porta {ctx.config.get('porta')})",
        f"Envios recebidos: {s['envios']}" + (f" · último em {str(s['ultimoEnvio'])[:16].replace('T', ' ')}" if s["ultimoEnvio"] else ""),
        f"Base: banco SQLite {'no lugar padrão' if s['bancoNoPadrao'] else 'no caminho do config (\"sqlite\")'} · {s['bancoMb']} MB",
        f"Backups automáticos: {s['backups']['quantos']}" + (f" · último de {s['backups']['ultimo']}" if s["backups"]["ultimo"] else ""),
        f"IA: {'ligada' if s['ia'] else 'desligada'}",
        "Firewall do Windows: " + (
            "libera o iPhone" if (s.get("firewall") or {}).get("libera")
            else "BARRANDO o iPhone — abra 'Receptor do iPhone' para o comando que resolve"
            if (s.get("firewall") or {}).get("verificado") else "não conferido"),
    ]
    return s, linhas


def gravar_diagnostico(ctx, casa):
    """logs\\diagnostico.txt — o ÚNICO lugar com caminhos da máquina (padrão da família)."""
    _, linhas = _resumo_status(ctx)
    arq = casa / "logs" / "diagnostico.txt"
    log_txt = ""
    try:
        log_txt = "\n".join((casa / "logs" / "launcher.log").read_text(encoding="utf-8", errors="replace").splitlines()[-40:])
    except OSError:
        pass
    arq.write_text("\n".join([f"Diagnóstico do {APP_NOME} — {time.strftime('%d/%m/%Y %H:%M')}", ""] + linhas + [
        "", f"Programa: {sys.executable}", f"Dados: {ctx.pasta_dados}", f"Banco: {ctx.arq_banco}",
        f"Config: {ctx.arq_config}", f"Backups: {casa / 'backups'}", f"Logs: {casa / 'logs'}",
        f"Iniciar com o Windows: {'ligado' if inicio.estado().get('ligado') else 'desligado'}",
        "", "Últimas linhas do launcher.log:", log_txt, ""]), encoding="utf-8")
    return arq


def montar_bandeja(url, janela, casa, ctx, ao_encerrar):
    """O menu é o MESMO dos irmãos (Track, Timesheet, Finance), item a item — quem usa mais de um
    app da família não reaprende a bandeja. Do Health só o "Receptor do iPhone", que abre a tela
    Receptor DENTRO do app."""
    import pystray

    def abrir(_i=None, _x=None):
        if not (janela.disponivel and janela.mostrar()):
            webbrowser.open(url)

    def abrir_receptor(_i=None, _x=None):
        if janela.disponivel and janela.janela is not None and janela.mostrar():
            try:
                janela.janela.evaluate_js("location.hash = '#/receptor'")
                return
            except Exception as e:  # noqa: BLE001
                log.error("tela do receptor na janela falhou: %s", e)
        webbrowser.open(url + "#/receptor")

    def status(_i=None, _x=None):
        _, linhas = _resumo_status(ctx)
        caixa("\n".join(linhas), na_bandeja=True)

    def diagnostico(_i=None, _x=None):
        try:
            abrir_pasta(gravar_diagnostico(ctx, casa))
        except OSError as e:
            log.error("diagnostico: %s", e)

    def reiniciar(_i=None, _x=None):
        """Relança o processo e encerra este; o novo espera a vaga do mutex (--reiniciando)."""
        alvo = ([sys.executable, "--reiniciando"] if CONGELADO
                else [str(inicio._pythonw()), str(PASTA_EXE / "launcher.py"), "--reiniciando"])
        try:
            import subprocess
            subprocess.Popen(alvo, close_fds=True, creationflags=0x00000008)  # DETACHED_PROCESS
        except OSError as e:
            caixa(f"Não consegui reiniciar o {APP_NOME}.\n{e}", erro=True, na_bandeja=True)
            return
        ao_encerrar("reinício")

    def alternar_inicio(_i=None, _x=None):
        try:
            novo = inicio.definir(not inicio.estado()["ligado"])["ligado"]
        except Exception as e:  # noqa: BLE001
            caixa(f"Não consegui mexer no início com o Windows.\n{e}", erro=True, na_bandeja=True)
            return
        caixa(f"O {APP_NOME} " + ("passa a abrir com o Windows — fica na bandeja, sem abrir a "
                                  "janela, e o iPhone sempre tem para onde mandar." if novo
                                  else "não abre mais com o Windows."), na_bandeja=True)

    menu = pystray.Menu(
        pystray.MenuItem(f"Abrir {APP_NOME}", abrir, default=True),
        pystray.MenuItem("Receptor do iPhone", abrir_receptor),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Status do servidor", status),
        pystray.MenuItem("Relatório de diagnóstico", diagnostico),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem(f"Reiniciar o {APP_NOME}", reiniciar),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Abrir pasta de dados", lambda i, x: abrir_pasta(ctx.pasta_dados)),
        pystray.MenuItem("Abrir backups", lambda i, x: abrir_pasta(_garantir(casa / "backups"))),
        pystray.MenuItem("Abrir logs", lambda i, x: abrir_pasta(casa / "logs")),
        pystray.MenuItem("Abrir configurações", lambda i, x: abrir_pasta(_garantir(casa / "config"))),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Iniciar com o Windows", alternar_inicio,
                         checked=lambda item: inicio.estado().get("ligado", False)),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Encerrar", lambda i, x: ao_encerrar("bandeja")),
    )
    return pystray.Icon("zay-health", desenhar_marca(64), f"{APP_NOME} — recebendo do iPhone", menu)


def _garantir(p):
    p.mkdir(parents=True, exist_ok=True)
    return p


# ------------------------------------------------------------------ main -----

def main():
    na_bandeja = "--bandeja" in sys.argv
    casa = servidor.pasta_casa()
    dono = tomar_mutex()
    if dono and not na_bandeja:
        # antes dos logs: renomear a casa com launcher.log aberto lá dentro falha no Windows
        oferecer_resgate(casa)
    preparar_logs(casa)
    log.info("=== %s %s iniciando (%s%s) ===", APP_NOME, servidor.VERSAO_APP,
             "exe" if CONGELADO else "codigo-fonte", ", na bandeja" if na_bandeja else "")
    try:
        servidor.realocar_config(casa)          # padrão da família: o config mora em config\\
        config = servidor.carregar_config(servidor.arquivo_config(casa))
    except SystemExit as e:                   # config ilegível: o receptor recusa e diz por quê
        caixa(f"Não consegui ler a configuração do {APP_NOME}.\n\n{e}", erro=True)
        return 1
    porta = config["porta"]

    # -------- instância única: abrir de novo só traz a janela --------
    if not dono:
        espera = 40 if "--reiniciando" in sys.argv else 20   # reiniciar: o anterior ainda está saindo
        for _ in range(espera):
            if "--reiniciando" not in sys.argv and pedir_janela(porta):
                log.info("ja aberto: janela trazida para a frente")
                return 0
            if tomar_mutex():
                break
            time.sleep(0.5)
        else:
            if not na_bandeja:
                caixa(f"O {APP_NOME} já está abrindo. Aguarde alguns segundos e tente de novo.")
            return 0

    # -------- o receptor, dentro do app --------
    servidor.APLICATIVO = True
    try:
        if config.get("servidor_remoto"):
            # (1.5) os dados moram no mini PC: aqui só a janela. Nem banco nem receptor sobem neste
            # PC, senão haveria dois diários recebendo lançamentos, cada um com metade.
            import remoto
            r = remoto.subir(casa, config)
        else:
            r = servidor.subir_receptor(casa, config, assumir_mesma_versao=True)
    except servidor.JaRodando as e:
        # uma versão MAIS NOVA (ou outro app aberto por fora): só mostra a janela dela
        log.info("%s", e)
        if not pedir_janela(e.porta) and not na_bandeja:
            webbrowser.open(f"http://127.0.0.1:{e.porta}/")
        return 0
    except RuntimeError as e:
        caixa(f"O {APP_NOME} não conseguiu iniciar o receptor.\n\n{e}", erro=True)
        return 1
    srv, trava_srv, ctx = r["servidor"], r["trava"], r["ctx"]
    url = f"http://127.0.0.1:{r['porta']}/"
    th = threading.Thread(target=srv.serve_forever, name="zay-receptor", daemon=True)
    th.start()
    if config.get("servidor_remoto"):
        log.info("janela do servidor remoto em %s (nada e gravado neste PC)", url)
    else:
        log.info("receptor no ar em %s (rede: %s, %s envio(s) retomados)", url, r["na_rede"], r["retomados"])

    # -------- janela --------
    janela = JanelaApp(url, casa / "janela")
    if janela.disponivel:
        try:
            janela.criar(mostrar=not na_bandeja)
            servidor.MOSTRAR_JANELA = janela.mostrar
        except Exception as e:  # noqa: BLE001
            log.error("janela nativa falhou, caindo para o navegador: %s", e)
            janela.webview = None
    if not janela.disponivel and not na_bandeja:
        webbrowser.open(url)

    # -------- encerrar (bandeja, /api/encerrar, janela destruída) --------
    estado = {"encerrando": False, "icone": None, "avisou": False}
    trava_fim = threading.Lock()
    encerrado = threading.Event()

    def encerrar(origem):
        with trava_fim:
            if estado["encerrando"]:
                return
            estado["encerrando"] = True
        log.info("encerrando (%s)", origem)
        servidor.marcar_encerrando()      # a página fica sabendo (/api/vivo) antes de a porta sumir
        try:
            janela.destruir()
        except Exception as e:  # noqa: BLE001
            log.error("janela: %s", e)
        try:
            threading.Thread(target=srv.shutdown, daemon=True).start()
            th.join(timeout=5)
            srv.server_close()
            trava_srv.soltar()
        except Exception as e:  # noqa: BLE001
            log.error("receptor: %s", e)
        if estado["icone"] is not None:
            try:
                estado["icone"].stop()
            except Exception:  # noqa: BLE001
                pass
        encerrado.set()
        log.info("=== encerrado ===")
        # se a bandeja não devolver a thread principal (ícone fantasma), a saída é forçada
        threading.Timer(3.0, lambda: os._exit(0)).start()

    def vigia():
        """POST /api/encerrar (com o token) derruba o serve_forever: o app inteiro vai junto."""
        th.join()
        if not estado["encerrando"]:
            encerrar("receptor encerrado pela API")

    threading.Thread(target=vigia, name="zay-vigia", daemon=True).start()

    # -------- bandeja --------
    if "--sem-bandeja" not in sys.argv and not os.environ.get("ZAY_HEALTH_SEM_BANDEJA"):
        try:
            icone = montar_bandeja(url, janela, casa, ctx, encerrar)
            estado["icone"] = icone

            def avisar_bandeja():
                if not estado["avisou"]:
                    estado["avisou"] = True
                    icone.notify("A janela fechou, mas o Zay Health segue na bandeja recebendo do iPhone. "
                                 "Para sair de vez: clique com o botão direito no ícone → Encerrar.", APP_NOME)
            janela.ao_esconder = avisar_bandeja

            def conferir_firewall():
                """Ao abrir: o Firewall deixa o iPhone chegar? Se não, avisa UMA vez (15/11/2026 a regra
                ficou presa ao python.exe e nenhum envio entrou por horas, sem aviso nenhum)."""
                time.sleep(4)
                try:
                    f = ctx.estado_firewall(forcar=True)
                except Exception as e:  # noqa: BLE001
                    log.error("firewall: %s", e)
                    return
                log.info("firewall: %s (%s)", "libera" if f.get("libera") else "NAO libera", f.get("motivo"))
                if f.get("verificado") and not f.get("libera"):
                    icone.notify("O Firewall do Windows está barrando o iPhone: nenhum envio chega. "
                                 "Abra 'Receptor do iPhone' na bandeja para o comando que resolve.", APP_NOME)
            threading.Thread(target=conferir_firewall, name="zay-firewall-aviso", daemon=True).start()
        except Exception as e:  # noqa: BLE001 — sem bandeja o app ainda recebe
            log.error("bandeja indisponivel: %s", e)

    icone = estado["icone"]
    try:
        if janela.disponivel:
            if icone is not None:
                icone.run_detached()
            janela.rodar()                 # volta quando a janela é destruída
            if not estado["encerrando"]:
                encerrar("janela encerrada")
            encerrado.wait(10)
        elif icone is not None:
            icone.run()
            if not estado["encerrando"]:
                encerrar("bandeja fechada")
        else:
            encerrado.wait()
    except KeyboardInterrupt:
        encerrar("Ctrl+C")
    return 0


if __name__ == "__main__":
    sys.exit(main())
