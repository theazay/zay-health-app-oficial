# -*- coding: utf-8 -*-
"""
Zay Health — painel do receptor (HTML gerado no servidor, sem build).

Fase de prova: a pergunta que este painel responde é "os dados do relógio
estão chegando, e quais?". A interface de verdade do app vem depois.

Regras: TODO texto que veio do iPhone passa por _e() (o payload é dado de
terceiro: nome de treino, fonte, data ilegível...). O único <script> leva o
nonce da CSP. Nenhum caminho de pasta da máquina aparece na tela.
"""
import math
from datetime import datetime
from html import escape

# nome da métrica no Health Auto Export → rótulo em pt-BR (o que não estiver
# aqui aparece com o nome original — nada some por falta de tradução)
ROTULOS = {
    "heart_rate": "Frequência cardíaca",
    "resting_heart_rate": "FC em repouso",
    "walking_heart_rate_average": "FC média caminhando",
    "heart_rate_variability": "Variabilidade da FC (VFC)",
    "cardio_recovery": "Recuperação cardíaca",
    "vo2_max": "VO₂ máx",
    "blood_oxygen_saturation": "Oxigênio no sangue",
    "respiratory_rate": "Frequência respiratória",
    "apple_sleeping_wrist_temperature": "Temperatura do pulso (sono)",
    "breathing_disturbances": "Distúrbios respiratórios",
    "active_energy": "Energia ativa",
    "basal_energy_burned": "Energia em repouso",
    "apple_exercise_time": "Minutos de exercício",
    "apple_move_time": "Minutos de movimento",
    "apple_stand_time": "Tempo em pé",
    "apple_stand_hour": "Horas em pé",
    "step_count": "Passos",
    "walking_running_distance": "Distância caminhada/corrida",
    "flights_climbed": "Andares subidos",
    "physical_effort": "Esforço físico",
    "time_in_daylight": "Tempo à luz do dia",
    "environmental_audio_exposure": "Ruído ambiente",
    "headphone_audio_exposure": "Volume nos fones",
    "walking_speed": "Velocidade caminhando",
    "walking_step_length": "Comprimento do passo",
    "walking_asymmetry_percentage": "Assimetria da marcha",
    "walking_double_support_percentage": "Apoio duplo",
    "running_power": "Potência de corrida",
    "running_speed": "Velocidade de corrida",
    "running_stride_length": "Passada de corrida",
    "running_vertical_oscillation": "Oscilação vertical",
    "running_ground_contact_time": "Contato com o solo",
    "underwater_depth": "Profundidade (mergulho)",
    "underwater_temperature": "Temperatura da água",
    "water_temperature": "Temperatura da água",
    "weight_body_mass": "Peso",
    "body_mass_index": "IMC",
    "blood_pressure": "Pressão arterial",
    "atrial_fibrillation_burden": "Carga de fibrilação atrial",
    "six_minute_walking_test_distance": "Teste de 6 minutos",
    "stair_speed_up": "Velocidade subindo escada",
    "stair_speed_down": "Velocidade descendo escada",
    "mindful_minutes": "Minutos de atenção plena",
}

SECOES = {
    "stateOfMind": "Estado de espírito",
    "medications": "Medicamentos",
    "symptoms": "Sintomas",
    "cycleTracking": "Ciclo menstrual",
    "ecg": "ECG",
    "heartRateNotifications": "Alertas de frequência cardíaca",
}

# os seis temas da família (os mesmos de src/interface/tema.css): (luz, vácuo, breu)
TEMAS = {
    "monarca": ("#b99cff", "#06050c", "#0a0813"), "prata": ("#d6e4ee", "#04060a", "#070a10"),
    "despertar": ("#5cd6ff", "#03070b", "#060b11"), "ambar": ("#ffbe5c", "#080705", "#0d0b08"),
    "carmesim": ("#ff6b83", "#090506", "#0f0809"), "chama": ("#ff8a47", "#090605", "#0f0a08"),
}


def css_do_tema(tema, fontes=None):
    """As variáveis do painel na luz do tema escolhido no app (1.2: o painel segue o tema)."""
    luz, vacuo, breu = TEMAS.get(tema) or TEMAS["monarca"]
    faces = "".join(
        f"@font-face{{font-family:'{nome}';font-weight:{peso};font-display:swap;src:url('{url}') format('woff2')}}"
        for nome, peso, url in (fontes or ()))
    return (faces + f":root{{--fundo:{vacuo};--painel:color-mix(in srgb,{luz} 5%,{breu});"
            f"--linha:color-mix(in srgb,{luz} 16%,transparent);--texto:#e9eff4;--suave:#aab7c4;"
            f"--fraco:#7f8e9d;--acento:{luz};--alerta:#ffe7a8;--erro:#ff6b7d;--azul:{luz};"
            f"--fundo-2:color-mix(in srgb,{luz} 12%,{breu})}}")


CSS = """
*{box-sizing:border-box}
body{margin:0;background:var(--fundo);color:var(--texto);
font:14px/1.5 "Inter Tight","Segoe UI",system-ui,-apple-system,sans-serif}
.voltar{display:inline-flex;align-items:center;gap:6px;color:var(--acento);text-decoration:none;
font:600 12px/1 "Rajdhani","Segoe UI",sans-serif;letter-spacing:.14em;text-transform:uppercase;
padding:7px 12px 7px 9px;border:1px solid var(--linha);border-radius:8px}
.voltar:hover{border-color:var(--acento);background:var(--fundo-2)}
.marca{font:700 13px/1 "Rajdhani","Segoe UI",sans-serif;letter-spacing:.24em;color:var(--acento)}
.marca small{color:var(--fraco);letter-spacing:.12em;font-weight:600;margin-left:6px}
main{max-width:1080px;margin:0 auto;padding:28px 16px 64px}
header{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:22px}
h1{font:600 22px/1.1 "Rajdhani","Segoe UI",sans-serif;margin:0;letter-spacing:.03em}
h1 small{color:var(--fraco);font-weight:400;font-size:13px;margin-left:6px}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.8px;color:var(--suave);
margin:30px 0 10px;font-weight:600}
.estado{margin-left:auto;display:flex;align-items:center;gap:8px;padding:6px 12px;
border-radius:999px;background:var(--painel);border:1px solid var(--linha);font-size:13px}
.ponto{width:8px;height:8px;border-radius:50%;background:var(--fraco)}
.ponto.ok{background:var(--acento);box-shadow:0 0 0 4px color-mix(in srgb,var(--acento) 18%,transparent)}
.ponto.alerta{background:var(--alerta)}.ponto.erro{background:var(--erro)}
.cartao{background:var(--painel);border:1px solid var(--linha);border-radius:12px;padding:18px 20px}
.ligar{border-color:color-mix(in srgb,var(--acento) 35%,transparent)}
.passos{list-style:none;margin:14px 0 0;padding:0;counter-reset:p}
.passos>li{counter-increment:p;display:grid;grid-template-columns:28px 1fr;gap:12px;
padding:14px 0;border-top:1px solid var(--linha)}
.passos>li::before{content:counter(p);width:24px;height:24px;border-radius:50%;
background:var(--fundo-2);color:var(--acento);display:grid;place-items:center;font-size:12px;font-weight:700}
.passos p{margin:2px 0 8px;color:var(--suave)}
.linha-copia{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0}
.codigo{font:700 30px/1 ui-monospace,"Cascadia Mono",Consolas,monospace;letter-spacing:6px;
color:var(--acento)}
code{font:13px/1.4 ui-monospace,"Cascadia Mono",Consolas,monospace;color:var(--texto);
background:var(--fundo);border:1px solid var(--linha);border-radius:6px;padding:4px 8px;
overflow-wrap:anywhere}
button{background:transparent;color:var(--azul);border:1px solid var(--linha);border-radius:6px;
padding:4px 10px;font:inherit;font-size:12px;cursor:pointer}
button:hover{border-color:var(--azul)}
.ok-texto{color:var(--acento)}.erro-texto{color:var(--erro)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.kpi{background:var(--painel);border:1px solid var(--linha);border-radius:10px;padding:12px 14px}
.kpi b{display:block;font-size:22px;font-weight:650;font-variant-numeric:tabular-nums}
.kpi span{color:var(--suave);font-size:12px}
.tabela{overflow-x:auto;background:var(--painel);border:1px solid var(--linha);border-radius:12px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:9px 12px;border-top:1px solid var(--linha);vertical-align:top}
thead th{border-top:0;color:var(--suave);font-weight:600;font-size:12px;white-space:nowrap}
td.num{text-align:right;white-space:nowrap}
td small,.fraco{color:var(--fraco)}
.vazio{color:var(--fraco);padding:18px 20px}
.tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:999px;
border:1px solid var(--linha);color:var(--suave)}
.tag.ok{color:var(--acento);border-color:color-mix(in srgb,var(--acento) 35%,transparent)}.tag.erro{color:var(--erro);border-color:#5a2c2c}
.tag.pendente{color:var(--alerta);border-color:#5a4a2c}
details summary{cursor:pointer;color:var(--azul);font-size:12px}
details pre{white-space:pre-wrap;font-size:12px;color:var(--suave);margin:6px 0 0}
.manual{margin-top:12px}
.campo{display:grid;grid-template-columns:150px 1fr auto;gap:10px;align-items:center;
padding:8px 0;border-top:1px solid var(--linha)}
.campo span{color:var(--suave)}
@media (max-width:640px){.campo{grid-template-columns:1fr}.estado{margin-left:0}}
"""

JS = """
document.querySelectorAll('button[data-copiar]').forEach(function(b){
  b.addEventListener('click',function(){
    navigator.clipboard.writeText(b.getAttribute('data-copiar')).then(function(){
      var t=b.textContent;b.textContent='copiado';setTimeout(function(){b.textContent=t},1200);
    });
  });
});
// atualiza sozinho enquanto ninguém está selecionando texto nem mexeu num <details>
// (só clique/tecla do dono contam — o 'toggle' do carregamento não)
setInterval(function(){
  if(!String(window.getSelection()) && !document.querySelector('[data-mexido]')){
    location.reload();
  }
},20000);
document.querySelectorAll('details > summary').forEach(function(s){
  ['click','keydown'].forEach(function(ev){
    s.addEventListener(ev,function(){s.parentNode.setAttribute('data-mexido','1');});
  });
});
var novo = document.querySelector('button[data-novo-codigo]');
if(novo){
  novo.addEventListener('click',function(){
    novo.disabled = true;
    fetch('/api/parear/novo',{method:'POST',headers:{'X-Zay-Painel':'1'}})
      .then(function(r){ if(r.ok){ location.reload(); } else { novo.textContent='espere um pouco'; } });
  });
}
"""


def _e(v):
    return escape("" if v is None else str(v))


def _num(v, casas=1):
    """Número formatado em pt-BR. Qualquer coisa estranha (inf, nan, texto,
    número absurdo) vira '—' — o painel nunca quebra por causa de um dado."""
    try:
        v = float(v)
    except (TypeError, ValueError, OverflowError):
        return "—"
    if not math.isfinite(v) or abs(v) >= 1e15:
        return "—"
    if abs(v - round(v)) < 1e-9 and abs(v) >= 10:
        texto = f"{v:,.0f}"
    else:
        texto = f"{v:,.{casas}f}"
    return texto.replace(",", "X").replace(".", ",").replace("X", ".")


def _quando(texto):
    """'2026-11-14 21:57:00 -0300' → '14/11/26 21:57'. Sempre devolve HTML seguro."""
    if not texto:
        return "—"
    s = str(texto).replace(" ", " ")
    for fmt in ("%Y-%m-%d %H:%M:%S %z", "%Y-%m-%d %I:%M:%S %p %z", "%Y-%m-%dT%H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f%z", "%Y-%m-%d %H:%M:%S"):
        try:
            return _e(datetime.strptime(s, fmt).strftime("%d/%m/%y %H:%M"))
        except ValueError:
            continue
    try:
        return _e(datetime.fromisoformat(s.replace("Z", "+00:00")).strftime("%d/%m/%y %H:%M"))
    except ValueError:
        pass
    if len(s) == 10:                                  # só a data (noite de sono)
        try:
            return _e(datetime.strptime(s, "%Y-%m-%d").strftime("%d/%m/%y"))
        except ValueError:
            pass
    return _e(s)


def _ha_quanto(iso):
    try:
        d = datetime.fromisoformat(iso)
    except (TypeError, ValueError):
        return ""
    seg = (datetime.now() - d).total_seconds()
    if seg < 90:
        return "agora há pouco"
    if seg < 3600:
        return f"há {int(seg // 60)} min"
    if seg < 86400:
        return f"há {int(seg // 3600)} h"
    return f"há {int(seg // 86400)} dias"


def _duracao(seg):
    try:
        m = int(round(float(seg) / 60))
    except (TypeError, ValueError, OverflowError):
        return "—"
    return f"{m // 60}h{m % 60:02d}" if m >= 60 else f"{m} min"


def _valor_metrica(m):
    if m["ultimo_valor"] is not None:
        return f"{_num(m['ultimo_valor'])} <small>{_e(m['unidade'] or '')}</small>"
    extra = m.get("ultimo_extra") or {}
    numeros = [f"{_e(k)} {_num(v)}" for k, v in extra.items()
               if isinstance(v, (int, float)) and not isinstance(v, bool)][:3]
    return " · ".join(numeros) or "—"


def _estado(dados):
    rec = dados["recebimentos"]
    if not rec:
        return "", "Aguardando o primeiro envio do iPhone"
    ultimo = rec[0]
    quando = _ha_quanto(ultimo["recebido_em"])
    if ultimo["status"] == "ok":
        return "ok", f"Último envio {quando}"
    if ultimo["status"] == "pendente":
        return "alerta", f"Traduzindo envio de {quando}"
    return "erro", f"Último envio {quando} falhou"


def _copiar(texto):
    return f'<button data-copiar="{_e(texto)}">copiar</button>'


def _vincular(config, ips, porta, nome_local, codigo, restante, alcancado, aberto):
    if not config.get("receptor_na_rede"):
        return ('<div class="cartao ligar"><b>Receptor fechado para a rede.</b> '
                'Ligue <code>receptor_na_rede</code> no config para o iPhone alcançar este PC.</div>')
    if not ips:
        return ('<div class="cartao ligar"><b>Nenhuma rede local detectada.</b> '
                'Conecte o PC à mesma rede do iPhone.</div>')
    url_nome = f"http://{nome_local}:{porta}/parear" if nome_local else None
    url_ip = f"http://{ips[0]}:{porta}/parear"
    principal = url_ip                       # nesta casa o nome .local não chega ao iPhone
    alternativa = (f'<p>Se o IP mudar, tente pelo nome: <code>{_e(url_nome)}</code> '
                   f'{_copiar(url_nome)}</p>') if url_nome else ""
    regra = (f'New-NetFirewallRule -DisplayName "Zay Health - receptor ({porta})" -Direction Inbound '
             f'-Action Allow -Protocol TCP -LocalPort {porta} -RemoteAddress LocalSubnet -Profile Any')
    ja = (f'<p class="ok-texto">O iPhone já alcançou este PC por <b>{_e(alcancado)}</b>.</p>'
          if alcancado else "")
    minutos = max(1, restante // 60)
    if codigo:
        bloco_codigo = (f'<p>Vale por mais {minutos} min. Depois de 5 erros ele é bloqueado.</p>'
                        f'<div class="codigo">{_e(codigo[:3])} {_e(codigo[3:])}</div>')
    else:
        bloco_codigo = ('<p class="erro-texto">Código bloqueado depois de 5 tentativas erradas. '
                        'Se foi você, gere outro.</p>'
                        '<button data-novo-codigo>Gerar novo código</button>')
    token = config.get("token") or ""
    return f"""
<details class="cartao ligar" {"open" if aberto else ""}>
<summary><b>Vincular o iPhone</b></summary>
{ja}
<ol class="passos">
<li><div><b>Liberar a porta no Firewall do Windows</b> (uma vez só)
<p>A rede deste PC está como Pública e o Windows barra o iPhone. No PowerShell
<b>como administrador</b>, rode o comando abaixo: ele libera só a porta {porta} e só
para aparelhos da sua rede local. Se aparecer o aviso do Firewall, clique em
<b>Permitir acesso</b> (nunca em Cancelar).</p>
<div class="linha-copia"><code>{_e(regra)}</code>{_copiar(regra)}</div></div></li>
<li><div><b>No Safari do iPhone, abra</b>
<div class="linha-copia"><code>{_e(principal)}</code>{_copiar(principal)}</div>
{alternativa}</div></li>
<li><div><b>Digite o código</b>
{bloco_codigo}</div></li>
<li><div><b>Toque em "Criar" em cada automação</b>
<p>O Health Auto Export abre com a automação pronta (endereço, token e ajustes). Depois,
em cada uma: <b>Export Existing Data → Manual Upload</b> de ontem até hoje.</p></div></li>
</ol>
<details class="manual"><summary>Prefiro configurar à mão</summary>
<div class="campo"><span>URL</span><code>{_e((url_nome or url_ip).replace('/parear', '/hae'))}</code>
{_copiar((url_nome or url_ip).replace('/parear', '/hae'))}</div>
<div class="campo"><span>Cabeçalho</span><code>X-Zay-Token</code>{_copiar('X-Zay-Token')}</div>
<div class="campo"><span>Valor</span><code>{_e(token)}</code>{_copiar(token)}</div>
<div class="campo"><span>Ajustes</span><span>REST API · JSON · versão 2 · intervalo Default ·
métricas resumidas por hora</span><i></i></div>
</details>
</details>"""


def _bloco_recusas(recusas):
    if not recusas:
        return ""
    linhas = "".join(f"""<tr><td>{_quando(r['quando'])}</td><td>{_e(r['origem'])}</td>
<td><span class="tag erro">{_e(r['codigo'])}</span></td><td>{_e(r['motivo'])}</td></tr>"""
                     for r in recusas)
    return f"""<h2>Envios recusados (desde que o servidor abriu)</h2>
<div class="tabela"><table><thead><tr><th>Quando</th><th>De</th><th>Código</th><th>Motivo</th>
</tr></thead><tbody>{linhas}</tbody></table></div>"""


def renderizar(dados, config, ips, versao, nonce="", recusas=(), alcancado=None,
               nome_local=None, codigo="000000", codigo_restante=600, tema="monarca", fontes=None,
               voltar=None):
    """codigo=None → pareamento bloqueado (o cartão mostra o botão de gerar outro)."""
    porta = int(config.get("porta") or 8810)
    classe, texto_estado = _estado(dados)
    t = dados["totais"]
    algum_ok = any(r["status"] == "ok" for r in dados["recebimentos"])

    kpis = "".join(
        f'<div class="kpi"><b>{_num(v, 0)}</b><span>{rot}</span></div>'
        for rot, v in (("envios recebidos", t["recebimentos"]), ("métricas", t["metricas"]),
                       ("amostras", t["amostras"]), ("noites de sono", t["noites"]),
                       ("treinos", t["treinos"]), ("eventos", t["eventos"])))

    if dados["metricas"]:
        linhas = "".join(f"""<tr>
<td>{_e(ROTULOS.get(m['metrica'], m['metrica']))}<br><small>{_e(m['metrica'])}
{(' · ' + _e(m['agrupamento'])) if m['agrupamento'] else ''}</small></td>
<td class="num">{_valor_metrica(m)}</td>
<td class="num">{_num(m['amostras'], 0)}</td>
<td>{_quando(m['primeira_local'])} <span class="fraco">→</span> {_quando(m['ultima_local'])}</td>
<td><small>{_e(m['fontes'] or '—')}</small></td></tr>""" for m in dados["metricas"])
        bloco_metricas = f"""<div class="tabela"><table><thead><tr><th>Métrica</th>
<th class="num">Último valor</th><th class="num">Amostras</th><th>Período</th><th>Fonte</th>
</tr></thead><tbody>{linhas}</tbody></table></div>"""
    else:
        bloco_metricas = '<div class="cartao vazio">Nenhuma métrica recebida ainda.</div>'

    blocos_sono = ""
    if dados["noites"]:
        linhas = "".join(f"""<tr><td>{_quando(n['noite'])}</td>
<td class="num">{_num(n['total'])}</td><td class="num">{_num(n['profundo'])}</td>
<td class="num">{_num(n['core'])}</td><td class="num">{_num(n['rem'])}</td>
<td class="num">{_num(n['acordado'])}</td>
<td>{_quando(n['inicio_sono'])} <span class="fraco">→</span> {_quando(n['fim_sono'])}</td>
<td><small>{_e(n['unidade'] or '')}</small></td></tr>""" for n in dados["noites"])
        blocos_sono += f"""<div class="tabela"><table><thead><tr><th>Noite</th>
<th class="num">Total</th><th class="num">Profundo</th><th class="num">Core</th>
<th class="num">REM</th><th class="num">Acordado</th><th>Dormiu → acordou</th><th>Unid.</th>
</tr></thead><tbody>{linhas}</tbody></table></div>"""
    if dados["segmentos_sono"]:
        linhas = "".join(f"""<tr><td>{_e(s['estagio'])}</td>
<td class="num">{_num(s['segmentos'], 0)}</td><td class="num">{_num(s['horas'])}</td>
<td>{_quando(s['de'])} <span class="fraco">→</span> {_quando(s['ate'])}</td></tr>"""
                         for s in dados["segmentos_sono"])
        blocos_sono += f"""<div class="tabela" style="margin-top:10px"><table><thead><tr>
<th>Estágio (trechos)</th><th class="num">Trechos</th><th class="num">Horas</th>
<th>Período</th></tr></thead><tbody>{linhas}</tbody></table></div>"""
    if not blocos_sono:
        blocos_sono = '<div class="cartao vazio">Nenhum dado de sono recebido ainda.</div>'

    if dados["treinos"]:
        linhas = "".join(f"""<tr><td>{_e(w['nome'])}<br><small>{_e(w['local'] or '')}</small></td>
<td>{_quando(w['inicio_local'])}</td><td class="num">{_duracao(w['duracao_s'])}</td>
<td class="num">{_num(w['energia'], 0)} <small>{_e(w['energia_unid'] or '')}</small></td>
<td class="num">{_num(w['distancia'], 2)} <small>{_e(w['distancia_unid'] or '')}</small></td>
<td class="num">{_num(w['fc_media'], 0)} / {_num(w['fc_maxima'], 0)}</td>
<td class="num">{_num(w['pontos_rota'] or 0, 0)}</td></tr>""" for w in dados["treinos"])
        bloco_treinos = f"""<div class="tabela"><table><thead><tr><th>Treino</th><th>Início</th>
<th class="num">Duração</th><th class="num">Energia</th><th class="num">Distância</th>
<th class="num">FC méd/máx</th><th class="num">Pontos GPS</th></tr></thead>
<tbody>{linhas}</tbody></table></div>"""
    else:
        bloco_treinos = '<div class="cartao vazio">Nenhum treino recebido ainda.</div>'

    if dados["eventos"]:
        linhas = "".join(f"""<tr><td>{_e(SECOES.get(e['secao'], e['secao']))}</td>
<td class="num">{_num(e['itens'], 0)}</td><td>{_quando(e['ultimo'])}</td>
<td><small>{_e(e['ultimo_resumo'] or '')}</small></td></tr>""" for e in dados["eventos"])
        bloco_eventos = f"""<div class="tabela"><table><thead><tr><th>Seção</th>
<th class="num">Itens</th><th>Mais recente</th><th>Resumo</th></tr></thead>
<tbody>{linhas}</tbody></table></div>"""
    else:
        bloco_eventos = ('<div class="cartao vazio">Nada de ECG, alertas, estado de espírito '
                         'ou medicamentos ainda.</div>')

    if dados["recebimentos"]:
        def _linha_receb(r):
            c = r["contagens"] or {}
            status = r["status"] if r["status"] in ("ok", "erro", "pendente") else "erro"
            if r["erro"]:
                detalhe = _e(r["erro"])
            elif status == "pendente":
                detalhe = "na fila de tradução"
            else:
                detalhe = (f"{_num(c.get('amostras', 0), 0)} amostras · "
                           f"{_num(c.get('noites_sono', 0), 0)} noites · "
                           f"{_num(c.get('segmentos_sono', 0), 0)} trechos de sono · "
                           f"{_num(c.get('treinos', 0), 0)} treinos · "
                           f"{_num(c.get('eventos', 0), 0)} eventos")
            avisos = c.get("exemplos_avisos") or []
            cab = r["cabecalhos"] if isinstance(r["cabecalhos"], dict) else {}
            nome = cab.get("automation-name")
            texto_cab = "\n".join(f"{k}: {v}" for k, v in sorted(cab.items()))
            return f"""<tr><td>#{_e(r['id'])}{('<br><small>' + _e(nome) + '</small>') if nome else ''}</td>
<td>{_quando(r['recebido_em'])}<br><small>{_e(_ha_quanto(r['recebido_em']))}</small></td>
<td><span class="tag {status}">{_e(r['status'])}</span></td>
<td class="num">{_num((r['bytes'] or 0) / 1024, 0)} KB</td>
<td>{detalhe}{''.join(f'<br><small>aviso: {_e(a)}</small>' for a in avisos)}
<details><summary>cabeçalhos que o app mandou</summary><pre>{_e(texto_cab)}</pre></details></td></tr>"""
        linhas = "".join(_linha_receb(r) for r in dados["recebimentos"])
        bloco_receb = f"""<div class="tabela"><table><thead><tr><th>Envio</th><th>Quando</th>
<th>Status</th><th class="num">Tamanho</th><th>Conteúdo</th></tr></thead>
<tbody>{linhas}</tbody></table></div>"""
    else:
        bloco_receb = '<div class="cartao vazio">Nenhum envio ainda.</div>'

    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zay Health · receptor</title><style>{css_do_tema(tema, fontes)}{CSS}</style></head>
<body><main>
<header>{f'<a class="voltar" href="{_e(voltar)}">&larr; Voltar ao app</a>' if voltar else ''}
<h1>Painel do receptor<small>ZAY · status window · v{_e(versao)}</small></h1>
<div class="estado"><i class="ponto {classe}"></i>{_e(texto_estado)}</div></header>
{_vincular(config, ips, porta, nome_local, codigo, codigo_restante, alcancado, aberto=not algum_ok)}
{_bloco_recusas(recusas)}
<h2>Visão geral</h2><div class="kpis">{kpis}</div>
<h2>Métricas</h2>{bloco_metricas}
<h2>Sono</h2>{blocos_sono}
<h2>Treinos</h2>{bloco_treinos}
<h2>Eventos</h2>{bloco_eventos}
<h2>Envios</h2>{bloco_receb}
</main><script nonce="{_e(nonce)}">{JS}</script></body></html>"""
