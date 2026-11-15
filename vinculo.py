# -*- coding: utf-8 -*-
"""
Zay Health — vincular o iPhone sem digitar token nem ajustar dez opções.

O Health Auto Export aceita links `com.HealthExport://automation?...` que
CRIAM uma automação REST já configurada (documentação oficial: Help Center →
Automations → Deep Link). O PC não consegue abrir um link no iPhone, então:

  1. o painel (só neste PC) mostra um código de 6 dígitos, válido por 10 min;
  2. no Safari do iPhone, abre-se http://<este-pc>:8810/parear e digita o código;
  3. a página devolve um botão por automação; tocar abre o app e cria a automação.

O código protege o token: sem ele, um aparelho qualquer da rede não vê nada.
5 erros invalidam o código (força bruta de 6 dígitos fica inviável).

Escolhas de configuração (docs/formato-hae.md, seção 15):
- intervalo de datas "padrão" (ontem + hoje): reenvia a sobreposição e o banco
  deduplica — "desde a última sincronização" perde amostras gravadas atrasadas
  (a FC de repouso chega ~11 h depois) e corta a noite de sono;
- métricas resumidas POR HORA: "por dia" joga VFC/respiração da madrugada para a
  noite anterior, e "por minuto" já perdeu somas em dias com VO₂ máx;
- uma automação por tipo de dado (o app exige).
"""
import html
import re
import secrets
import time
from urllib.parse import quote

ESQUEMA = "com.HealthExport://automation"
VALIDADE_CODIGO_S = 600
MAX_ERROS_CODIGO = 5
_RE_HOST = re.compile(r"^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,62})(?:\.[A-Za-z0-9-]{1,63})*"
                      r"|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?$")

# (titulo, descricao, recomendada, parâmetros na ordem que o app exige:
#  datatype antes das opções do tipo, format antes de aggregatedata)
AUTOMACOES = [
    ("Métricas de saúde",
     "Frequência cardíaca, VFC, passos, energia, VO₂ máx, oxigênio, temperatura, "
     "resumo do sono — tudo resumido por hora, a cada 1 h.", True,
     [("datatype", "healthMetrics"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"), ("batchrequests", "true"),
      ("aggregatedata", "true"), ("interval", "hours"), ("aggregatesleep", "true"),
      ("syncinterval", "hours"), ("syncquantity", "1")]),
    ("Treinos",
     "Cada treino com FC, energia, distância e a rota de GPS, a cada 2 h.", True,
     [("datatype", "workouts"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"), ("batchrequests", "true"),
      ("includeroutes", "true"), ("includeworkoutmetadata", "true"),
      ("workoutsmetadatainterval", "minutes"),
      ("syncinterval", "hours"), ("syncquantity", "2")]),
    ("Fases do sono (detalhe)",
     "Cada trecho da noite (core, profundo, REM, acordado). Automação separada "
     "porque o app só manda os trechos do Apple Watch assim.", False,
     [("datatype", "healthMetrics"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("metrics", "Sleep Analysis"), ("aggregatedata", "false"), ("interval", "none"),
      ("aggregatesleep", "false"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
    ("ECG",
     "Cada eletrocardiograma feito no relógio (com a curva completa).", False,
     [("datatype", "ecg"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
    ("Alertas de frequência cardíaca",
     "Avisos de FC alta, baixa e ritmo irregular.", False,
     [("datatype", "heartRateNotification"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
    ("Estado de espírito",
     "Registros de humor do app Saúde (iOS 18 ou mais novo).", False,
     [("datatype", "stateOfMind"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
    ("Medicamentos",
     "Doses registradas no app Saúde (iOS 26 ou mais novo).", False,
     [("datatype", "medications"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
]


def link_automacao(url_receptor, token, titulo, parametros):
    pares = [("url", url_receptor), ("name", f"Zay Health - {titulo}")]
    pares += [p for p in parametros if p[0] in ("datatype", "format", "exportversion",
                                                "period", "requesttimeout")]
    pares.append(("headers", f"X-Zay-Token,{token}"))
    pares += [p for p in parametros if p[0] not in ("datatype", "format", "exportversion",
                                                    "period", "requesttimeout")]
    pares += [("notifyonupdate", "false"), ("notifywhenrun", "false"), ("enabled", "true")]
    # vírgula fica crua em headers/metrics, como nos exemplos oficiais
    return ESQUEMA + "?" + "&".join(
        f"{k}={quote(v, safe=',' if k in ('headers', 'metrics') else '')}" for k, v in pares)


def host_permitido(host, permitidos):
    """O Host com que o Safari chegou aqui só vale se for um endereço DESTE PC
    (nome .local ou IP das placas de rede, com a porta). Qualquer outro → None:
    o link nunca pode mandar o token e os dados para um servidor de fora."""
    if not host:
        return None
    h = host.strip().lower()
    return h if _RE_HOST.match(h) and h in permitidos else None


# --------------------------------------------------------------- código ------

class Pareamento:
    """Código de 6 dígitos para vincular o iPhone.

    - vale 10 min; vencido sem uso, o painel mostra outro sozinho;
    - 5 erros QUEIMAM o código e o pareamento fica TRAVADO até o dono pedir um
      novo no painel (botão) — recarregar o painel não gera código, senão a
      trava não seguraria força bruta;
    - depois de um acerto ele vale só mais 2 min (dá para voltar e abrir pelo
      outro endereço) e some;
    - teto de 20 erros por hora, somando todos os códigos."""

    VALIDADE_APOS_USO_S = 120
    MAX_ERROS_HORA = 20

    def __init__(self):
        self._codigo = None
        self._expira = 0.0
        self._erros = 0
        self.travado = False
        self._erros_hora = []

    def _novo(self, agora):
        self._codigo = f"{secrets.randbelow(10 ** 6):06d}"
        self._expira = agora + VALIDADE_CODIGO_S
        self._erros = 0
        self.travado = False

    def atual(self):
        """(codigo, segundos_restantes); (None, 0) quando travado."""
        agora = time.monotonic()
        if self.travado:
            return None, 0
        if self._codigo is None or agora >= self._expira:
            self._novo(agora)
        return self._codigo, int(self._expira - agora)

    def renovar(self):
        """Pedido explícito do dono no painel: destrava e gera outro."""
        agora = time.monotonic()
        self._erros_hora = [t for t in self._erros_hora if agora - t < 3600]
        if len(self._erros_hora) >= self.MAX_ERROS_HORA:
            return False
        self._novo(agora)
        return True

    def conferir(self, tentativa):
        """True/False. Só conta como tentativa um texto de exatamente 6 dígitos
        ASCII (lixo não queima o código de ninguém)."""
        agora = time.monotonic()
        digitos = "".join(c for c in str(tentativa or "") if c in "0123456789")
        if len(digitos) != 6:
            return False
        if self.travado or self._codigo is None or agora >= self._expira:
            return False
        if secrets.compare_digest(digitos.encode(), self._codigo.encode()):
            self._expira = min(self._expira, agora + self.VALIDADE_APOS_USO_S)
            return True
        self._erros += 1
        self._erros_hora = [t for t in self._erros_hora if agora - t < 3600] + [agora]
        if self._erros >= MAX_ERROS_CODIGO or len(self._erros_hora) >= self.MAX_ERROS_HORA:
            self._codigo = None
            self.travado = True
        return False


# ---------------------------------------------------------------- páginas ----

_CSS = """
:root{color-scheme:light dark;--fundo:#0f1214;--cartao:#171b1f;--linha:#262c33;
--texto:#e7ebee;--suave:#97a3ad;--acento:#3ddc97;--erro:#ff6b6b}
@media (prefers-color-scheme: light){:root{--fundo:#f4f6f7;--cartao:#fff;--linha:#dfe3e6;
--texto:#14181b;--suave:#5b6670;--acento:#0f9d63;--erro:#c0392b}}
*{box-sizing:border-box}
body{margin:0;background:var(--fundo);color:var(--texto);
font:17px/1.45 -apple-system,system-ui,"Segoe UI",sans-serif}
main{max-width:560px;margin:0 auto;padding:28px 16px 48px}
h1{font-size:22px;margin:0 0 4px}p{color:var(--suave);margin:6px 0 18px}
.cartao{background:var(--cartao);border:1px solid var(--linha);border-radius:14px;padding:16px;margin:12px 0}
input{width:100%;font:600 28px/1.2 ui-monospace,Menlo,monospace;letter-spacing:6px;text-align:center;
padding:14px;border-radius:12px;border:1px solid var(--linha);background:var(--fundo);color:var(--texto)}
button,.botao{display:block;width:100%;margin-top:12px;padding:14px;border:0;border-radius:12px;
background:var(--acento);color:#04140c;font-family:inherit;font-size:17px;font-weight:600;
line-height:1.2;text-align:center;text-decoration:none}
.botao.sec{background:transparent;color:var(--acento);border:1px solid var(--acento)}
.erro{color:var(--erro)}small{color:var(--suave)}
h2{font-size:15px;text-transform:uppercase;letter-spacing:.6px;color:var(--suave);margin:26px 0 6px}
ol{padding-left:20px;color:var(--suave)}li{margin:6px 0}
"""


def _pagina(titulo, corpo):
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(titulo)}</title><style>{_CSS}</style></head>
<body><main>{corpo}</main></body></html>"""


def pagina_codigo(erro=None):
    aviso = f'<p class="erro">{html.escape(erro)}</p>' if erro else ""
    return _pagina("Zay Health · vincular", f"""
<h1>Vincular o iPhone</h1>
<p>Digite o código de 6 dígitos que aparece no painel do Zay Health, no PC.</p>
{aviso}
<form method="post" action="/parear" class="cartao">
<input name="codigo" inputmode="numeric" pattern="[0-9 ]*" maxlength="7" autocomplete="one-time-code"
 autofocus required aria-label="Código de 6 dígitos">
<button type="submit">Continuar</button>
</form>""")


def _eh_ip(host):
    nome = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
    return bool(re.fullmatch(r"[\d.]+|\[[0-9A-Fa-f:.]+\]", nome))


def pagina_links(url_receptor, token, host_usado="", url_por_nome=None):
    principais, opcionais = [], []
    aviso_ip = ""
    if url_por_nome and _eh_ip(host_usado):
        aviso_ip = (f'<p class="cartao"><b>Você abriu pelo IP.</b> Se o app acusar erro de '
                    f'conexão (o iOS barra http para IP em alguns apps), volte e abra pelo nome: '
                    f'<b>{html.escape(url_por_nome)}</b> — os links passam a usar o nome.</p>')
    for titulo, descricao, recomendada, params in AUTOMACOES:
        link = link_automacao(url_receptor, token, titulo, params)
        bloco = (f'<div class="cartao"><b>{html.escape(titulo)}</b><br>'
                 f'<small>{html.escape(descricao)}</small>'
                 f'<a class="botao{"" if recomendada else " sec"}" href="{html.escape(link)}">'
                 f'Criar no Health Auto Export</a></div>')
        (principais if recomendada else opcionais).append(bloco)
    return _pagina("Zay Health · automações", f"""
<h1>Criar as automações</h1>
<p>Toque em cada botão: o iOS pergunta se pode abrir o Health Auto Export e a
automação aparece pronta, já com o endereço deste PC e o token.</p>
{aviso_ip}
<h2>Recomendadas</h2>
{''.join(principais)}
<h2>Opcionais</h2>
{''.join(opcionais)}
<h2>Depois de criar</h2>
<ol>
<li>Abra cada automação no app e confira: tipo <b>REST API</b>, formato <b>JSON</b>,
intervalo de datas <b>Default</b>.</li>
<li>Faça o primeiro envio: <b>Export Existing Data → Manual Upload</b>, de ontem até hoje.</li>
<li>Se o iOS pedir acesso à <b>Rede Local</b> para o Health Auto Export, permita.</li>
<li>Volte ao painel no PC: o envio aparece em segundos.</li>
</ol>
<small>Endereço usado: {html.escape(url_receptor)}</small>""")
