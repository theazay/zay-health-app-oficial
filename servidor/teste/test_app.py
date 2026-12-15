"""O aplicativo do PC contra o servidor: a volta do navegador, e o endereço que a pessoa digita."""
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest
from conftest import CAB

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / "app"))
from entrar import Login  # noqa: E402


def navegador_de(mundo, mexer=lambda u: u):
    """O navegador do sistema: segue o login no servidor e bate no endereço local que ele devolve."""
    def abrir(url):
        def seguir():
            n = mundo.navegador()
            u = urlsplit(url)
            r = mundo.por_google(n, consulta="?" + u.query)
            try:
                urllib.request.urlopen(mexer(r.headers["location"]), timeout=5).read()
            except urllib.error.HTTPError:
                pass
        threading.Thread(target=seguir, daemon=True).start()
        return True
    return abrir


def test_login_completo_pelo_navegador(mundo):
    r = Login(navegador_de(mundo)).entrar("https://x", "google", 10)
    assert set(r) == {"codigo", "verificador"}
    app = mundo.navegador()
    assert app.post("/api/entrar/app", json=r, headers={**CAB, "User-Agent": "x ZayHealthApp/0.1.0 (Windows)"}).status_code == 200
    mundo.cadastrar(app)
    assert app.get("/api/conta").json()["sessoes"][0]["onde"] == "aplicativo · Windows"


def test_quem_bate_na_porta_sem_o_estado_nao_entra(mundo):
    def forjar(u):
        return u.replace("estado=" + parse_qs(urlsplit(u).query)["estado"][0], "estado=chute")
    assert Login(navegador_de(mundo, forjar)).entrar("https://x", "google", 1.5) == {"erro": "expirou"}


def test_recusa_do_servidor_chega_ao_app(mundo):
    mundo.idp.muda = {"iss": "outro"}
    assert Login(navegador_de(mundo)).entrar("https://x", "google", 10) == {"erro": "falhou"}


def test_cancelar():
    login = Login(lambda _: True)
    threading.Timer(0.3, login.cancelar).start()
    assert login.entrar("https://x", "google", 10) == {"erro": "cancelado"}


@pytest.mark.skipif(sys.platform != "win32", reason="o aplicativo é do Windows")
def test_endereco_digitado():
    from launcher import normalizar
    for ok in ("zay-health.rede.ts.net", " HTTPS://zay-health.rede.ts.net/ ", "https://zay-health.rede.ts.net/#/conta?x=1"):
        assert normalizar(ok) == "https://zay-health.rede.ts.net"
    assert normalizar("http://localhost:8850") == "http://localhost:8850"
    for ruim in ("", None, "http://zay-health.rede.ts.net", "javascript:alert(1)", "file:///c:/x", "https://a@b.com", "https://x", "a b.com"):
        assert normalizar(ruim) is None, ruim


def test_a_versao_e_a_mesma_em_todo_lugar():
    import re

    from zay import VERSAO
    raiz = Path(__file__).resolve().parents[2]
    for arq, padrao in (("app/launcher.py", r'VERSAO = "(.+?)"'), ("app/instalador.iss", r'AppVersao "(.+?)"'),
                        ("app/versao-info.txt", r"'ProductVersion', '(.+?)\.0'"), ("web/package.json", r'"version": "(.+?)"'),
                        ("web/src/nucleo/versao.js", r"ZAY_HEALTH_VERSAO = '(.+?)'")):
        assert re.search(padrao, (raiz / arq).read_text(encoding="utf-8")).group(1) == VERSAO, arq
