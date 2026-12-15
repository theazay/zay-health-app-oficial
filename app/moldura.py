"""A janela sem a barra de título do Windows (porte do launcher.py do Zay Health local, onde está a história).
A legenda sai por WM_NCCALCSIZE; redimensionar, Snap, sombra e cantos continuam nativos. Qualquer falha
deixa a moldura do Windows, e a página só desenha os botões quando a troca deu certo."""
import ctypes
import time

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


class Moldura:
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


def barra_escura(hwnd):
    """Barra de título escura (DWMWA_USE_IMMERSIVE_DARK_MODE = 20): a janela do Windows
    combina com o app em vez de uma faixa branca em cima do vazio escuro."""
    try:
        um = ctypes.c_int(1)
        ctypes.windll.dwmapi.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(um), ctypes.sizeof(um))
    except Exception:  # noqa: BLE001
        pass
