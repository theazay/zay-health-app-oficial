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
  não ocupa espaço (mesmo sha), e a hora que veio pela metade é corrigida pelo envio seguinte;
- o reforço das medidas raras: "ontem + hoje" perde para sempre o que foi medido num vão de mais de dois dias sem envio.
  Passos e FC ganham medida nova no dia seguinte; o VO₂ máx e o peso podem levar semanas. Por isso há uma automação só com
  os dois, com os 7 dias anteriores (`previous7days`, o maior período que o link aceita), no mesmo resumo por hora das
  métricas: cai nas mesmas linhas do banco e não duplica. Os nomes em `metrics` são os da lista do app, letra por letra.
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
    ("VO₂ máx e peso (reforço)",
     "As duas medidas dos últimos 7 dias, a cada 6 horas. Recupera a que foi feita num dia em que o envio falhou.", True,
     [("datatype", "healthMetrics"), ("format", "json"), ("exportversion", "v2"),
      ("period", "previous7days"), ("requesttimeout", "120"), ("batchrequests", "true"),
      ("metrics", "VO2 Max,Weight & Body Mass"), ("aggregatedata", "true"), ("interval", "hours"),
      ("aggregatesleep", "true"),
      ("syncinterval", "hours"), ("syncquantity", "6")]),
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
