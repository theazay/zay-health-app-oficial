"""A versão instalada no iPhone (docs/iphone.md): o que o servidor entrega na raiz, com que cabeçalhos, e o que NÃO muda
por causa disso: o /hae segue recebendo os envios, a CSP só ganhou `worker-src`, e nada da raiz precisa de sessão nem a dá."""
import json
from pathlib import Path

from conftest import CAB
from zay import web

RAIZ = Path(__file__).resolve().parents[2]
PUBLICO = RAIZ / "web" / "publico"
SW = RAIZ / "web" / "src" / "sw.js"                       # a casca; o build (web/pwa.js) cola depois dela a parte dos avisos
SW_AVISOS = RAIZ / "web" / "src" / "avisos" / "sw-avisos.js"


def origem(nome):
    return SW if nome == "sw.js" else PUBLICO / nome


def por_no_site(mundo):
    for nome in web.NA_RAIZ:
        (mundo.config.site / nome).write_bytes(origem(nome).read_bytes())


def test_sw_e_manifesto_na_raiz_sem_cache_velho(mundo):
    por_no_site(mundo)
    n = mundo.navegador()
    r = n.get("/sw.js")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/javascript")
    assert r.headers["cache-control"] == "no-cache"          # o navegador confere a cada abertura: versão nova entra sozinha
    assert r.content == SW.read_bytes()
    r = n.get("/manifest.webmanifest")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/manifest+json")
    assert r.headers["cache-control"] == "no-cache"
    for nome in ("icone-192.png", "icone-512.png", "icone-512-mascara.png"):
        r = n.get("/" + nome)
        assert r.status_code == 200 and r.headers["content-type"] == "image/png" and r.content[:8] == b"\x89PNG\r\n\x1a\n", nome
    assert "set-cookie" not in n.get("/sw.js").headers
    # o resto continua como era: a página e a API nunca ficam guardadas
    assert n.get("/").headers["cache-control"] == "no-store" and n.get("/api/sessao").headers["cache-control"] == "no-store"


def test_a_raiz_so_entrega_os_nomes_combinados(mundo):
    por_no_site(mundo)
    (mundo.config.site / "segredo.txt").write_text("x", encoding="utf-8")
    (mundo.config.site / "outro.js").write_text("x", encoding="utf-8")
    n = mundo.navegador()
    for caminho in ("/segredo.txt", "/outro.js", "/index.html", "/SW.JS", "/..%2fchaves.json", "/assets/sw.js", "/sw.js/x"):
        r = n.get(caminho)
        assert r.status_code in (404, 405) and b"x" != r.content, caminho
    assert n.post("/sw.js", headers=CAB).status_code == 405


def test_site_sem_os_arquivos_responde_404_e_nao_cai(mundo):
    n = mundo.navegador()
    for nome in web.NA_RAIZ:
        assert n.get("/" + nome).status_code == 404, nome
    assert n.get("/").status_code == 200


def test_o_manifesto_e_o_do_contrato():
    m = json.loads((PUBLICO / "manifest.webmanifest").read_text(encoding="utf-8"))
    assert (m["id"], m["start_url"], m["scope"], m["display"], m["lang"]) == ("/", "/", "/", "standalone", "pt-BR")
    assert m["name"] == "Zay Health" and len(m["short_name"]) <= 12
    icones = {(i["sizes"], i["purpose"]): i["src"] for i in m["icons"]}
    assert set(icones) == {("192x192", "any"), ("512x512", "any"), ("512x512", "maskable")}
    assert all(src[1:] in web.NA_RAIZ and (PUBLICO / src[1:]).is_file() for src in icones.values())
    pagina = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")
    for trecho in ('rel="manifest" href="/manifest.webmanifest"', 'name="apple-mobile-web-app-status-bar-style" content="black-translucent"',
                   "viewport-fit=cover", 'name="theme-color" content="' + m["theme_color"] + '"'):
        assert trecho in pagina, trecho
    assert "user-scalable" not in pagina and "maximum-scale" not in pagina        # a pessoa pode ampliar a tela


def test_a_csp_so_ganhou_o_worker_src(mundo):
    esperado = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';"
                " connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    assert web.CSP == esperado
    por_no_site(mundo)
    n = mundo.navegador()
    for caminho in ("/", "/sw.js", "/api/sessao", "/hae"):
        assert n.get(caminho).headers["content-security-policy"] == esperado, caminho


def test_o_hae_continua_recebendo_os_envios(mundo):
    """As rotas da raiz não ficam na frente do /hae, e ele segue sem cookie, só com o token."""
    por_no_site(mundo)
    ana = mundo.por_email("ana@exemplo.com")
    token = mundo.token(ana)
    n = mundo.navegador()
    assert n.get("/hae").json()["ok"] is True
    r = mundo.enviar(token)
    assert r.status_code == 200 and r.json()["ok"] is True
    assert r.headers["cache-control"] == "no-store"
    assert mundo.enviar("zh_errado").status_code == 401
    assert mundo.enviar(token).json()["duplicado"] is True      # o primeiro envio foi mesmo guardado


def test_o_sw_do_repositorio_nao_guarda_api_nem_hae():
    """O teste que roda o sw.js é web/teste/sw.test.js. Aqui fica a trava de leitura: a lista do que ele guarda."""
    codigo = SW.read_text(encoding="utf-8")
    assert "RE_ASSET = /^\\/assets\\/[A-Za-z0-9._-]+\\.(?:js|css|woff2?|svg|png|ico)$/" in codigo
    assert "return url.pathname === CASCA || RE_ASSET.test(url.pathname)" in codigo
    assert "if (pedido.method !== 'GET') return" in codigo
    assert "importScripts" not in codigo
    # a parte dos avisos (igual em todos os apps Zay) só faz um pedido, e é uma gravação: avisar que o navegador trocou a assinatura
    avisos = SW_AVISOS.read_text(encoding="utf-8")
    assert avisos.count("fetch(") == 1 and "sw.fetch('/api/avisos/aparelho', { method: 'POST'" in avisos
    assert "caches" not in avisos and "importScripts" not in avisos and "addEventListener('fetch'" not in avisos
