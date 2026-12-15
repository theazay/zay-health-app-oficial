"""Os links que criam, com um toque no iPhone, as automações do Health Auto Export já configuradas
(`com.HealthExport://automation?...`, documentação oficial do app: Automations → Deep Link).

A pessoa abre o site no Safari do iPhone, já com a conta dela, e toca em Vincular: o token nasce ali,
aparece uma vez e só serve para ENVIAR (não lê nada).

Escolhas de configuração:
- intervalo de datas "padrão" (ontem + hoje): reenvia a sobreposição e o banco deduplica; "desde a última
  sincronização" perde amostras gravadas atrasadas e corta a noite de sono;
- métricas resumidas POR HORA: "por dia" joga a madrugada para a noite anterior;
- uma automação por tipo de dado (o app exige);
- intervalos curtos: o iOS só deixa ler o app Saúde com o iPhone DESBLOQUEADO e decide quando roda em segundo plano.
  Pedir a cada 5 min aproveita cada desbloqueio; pedir a cada hora perdia a vez e esperava a próxima. Envio repetido
  não ocupa espaço (mesmo sha), e a hora que veio pela metade é corrigida pelo envio seguinte.
"""
from urllib.parse import quote

ESQUEMA = "com.HealthExport://automation"

# (titulo, descricao, recomendada, parâmetros na ordem que o app exige:
#  datatype antes das opções do tipo, format antes de aggregatedata)
AUTOMACOES = [
    ("Métricas de saúde",
     "Frequência cardíaca, VFC, passos, energia, VO₂ máx, oxigênio, temperatura, "
     "resumo do sono, resumidos por hora. Tenta a cada 5 min.", True,
     [("datatype", "healthMetrics"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"), ("batchrequests", "true"),
      ("aggregatedata", "true"), ("interval", "hours"), ("aggregatesleep", "true"),
      ("syncinterval", "minutes"), ("syncquantity", "5")]),
    ("Treinos",
     "Cada treino com FC, energia, distância e a rota de GPS. Tenta a cada 15 min.", True,
     [("datatype", "workouts"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"), ("batchrequests", "true"),
      ("includeroutes", "true"), ("includeworkoutmetadata", "true"),
      ("workoutsmetadatainterval", "minutes"),
      ("syncinterval", "minutes"), ("syncquantity", "15")]),
    ("Fases do sono (detalhe)",
     "Cada trecho da noite (core, profundo, REM, acordado). Automação separada "
     "porque o app só manda os trechos do Apple Watch assim.", False,
     [("datatype", "healthMetrics"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("metrics", "Sleep Analysis"), ("aggregatedata", "false"), ("interval", "none"),
      ("aggregatesleep", "false"),
      ("syncinterval", "minutes"), ("syncquantity", "15")]),
    ("ECG",
     "Cada eletrocardiograma feito no relógio (com a curva completa).", False,
     [("datatype", "ecg"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "1")]),
    ("Alertas de frequência cardíaca",
     "Avisos de FC alta, baixa e ritmo irregular.", False,
     [("datatype", "heartRateNotification"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "1")]),
    ("Estado de espírito",
     "Registros de humor do app Saúde (iOS 18 ou mais novo).", False,
     [("datatype", "stateOfMind"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "1")]),
    ("Medicamentos",
     "Doses registradas no app Saúde (iOS 26 ou mais novo).", False,
     [("datatype", "medications"), ("format", "json"), ("exportversion", "v2"),
      ("period", "none"), ("requesttimeout", "120"),
      ("syncinterval", "hours"), ("syncquantity", "1")]),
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
