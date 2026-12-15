"""Os e-mails do Zay Health, todos no mesmo modelo: banner da marca, título, conteúdo e rodapé.

Cada carta devolve (assunto, texto, html). O texto puro diz a mesma coisa, para quem não vê imagens. O banner vai
dentro do e-mail: o servidor não fica na internet, então não há de onde o programa de e-mail buscar a imagem.
Tabelas e estilo em cada marca porque é só isso que os programas de e-mail entendem."""
from html import escape
from pathlib import Path

NOME, COR = "Zay Health", "#b99cff"
BAIXAR = "https://github.com/theazay/zay-health-app-oficial/releases/latest"
TAILSCALE = "https://tailscale.com/download"
BANNER = Path(__file__).resolve().parent / "cartas_img" / "banner.png"

FUNDO, CARTAO, CAIXA, FIO = "#05070b", "#0f0e17", "#181626", "#2a2740"
CLARO, TINTA, FRACO = "#ffffff", "#c3bfd6", "#8f8aa8"
LETRA = "font-family:'Segoe UI',-apple-system,Helvetica,Arial,sans-serif"


def _botao(nome, link, cheio=False):
    cor = f"background:{COR};color:#120c24" if cheio else f"background:{CARTAO};color:{COR}"
    return (f'<a href="{escape(link)}" style="display:inline-block;margin-top:12px;padding:11px 18px;border:1px solid {COR};'
            f'border-radius:6px;{cor};text-decoration:none;font-weight:700;font-size:14px">{escape(nome)}</a>')


def _caixa(titulo, valor):
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td bgcolor="{CAIXA}" style="background:{CAIXA};'
            f'border-left:3px solid {COR};padding:16px 18px"><span style="font-size:13px;color:{FRACO}">{escape(titulo)}</span><br>{valor}</td></tr></table>')


def _modelo(titulo, abre, miolo, fim, resumo):
    return (
        '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        f'<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>{escape(titulo)}</title></head>'
        f'<body bgcolor="{FUNDO}" style="margin:0;padding:0;background:{FUNDO}">'
        f'<div style="display:none;max-height:0;overflow:hidden">{escape(resumo)}</div>'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{FUNDO}" style="background:{FUNDO}">'
        '<tr><td align="center" style="padding:24px 10px">'
        f'<table role="presentation" width="600" cellpadding="0" cellspacing="0" bgcolor="{CARTAO}" style="width:100%;max-width:600px;'
        f'background:{CARTAO};border-radius:12px;overflow:hidden;{LETRA};font-size:15px;line-height:1.55;color:{TINTA}">'
        f'<tr><td bgcolor="#070a10" style="background:#070a10;font-size:26px;font-weight:700;color:{CLARO}"><img src="cid:banner" width="600" '
        f'alt="{NOME}" style="display:block;width:100%;height:auto;border:0"></td></tr>'
        f'<tr><td style="padding:30px 28px 32px"><h1 style="margin:0 0 10px;font-size:24px;line-height:1.25;color:{CLARO}">{escape(titulo)}</h1>'
        f'<p style="margin:0 0 24px">{escape(abre)}</p>{miolo}</td></tr>'
        f'<tr><td style="padding:18px 28px 24px;border-top:1px solid {FIO};font-size:13px;color:{FRACO}">{escape(fim)}</td></tr>'
        '</table></td></tr></table></body></html>')


def codigo(numero):
    abre = "Digite este código na tela em que você pediu."
    vale = "Vale por 10 minutos e só no aparelho em que você pediu. Ninguém vai pedir este código a você."
    fim = "Não foi você? Ignore este e-mail: sem o código nada acontece."
    caixa = _caixa("Seu código", f'<span style="font-family:Consolas,Menlo,monospace;font-size:36px;line-height:1.3;font-weight:700;letter-spacing:8px;color:{CLARO}">{escape(numero)}</span>')
    return (f"{numero} é o seu código do {NOME}", f"Seu código do {NOME}: {numero}\n\n{vale}\n\n{fim}\n",
            _modelo("Confirme que é você", abre, f'{caixa}<p style="margin:18px 0 0">{escape(vale)}</p>', fim, vale))


def convite(endereco, para, quem, tailscale=""):
    """`tailscale` é o link de compartilhamento, se quem convidou o colou."""
    curto = endereco.split("://", 1)[1]
    quem = quem or "Quem cuida do servidor"
    passos = [
        ("Entre na rede", f"O {NOME} não fica aberto na internet: ele é alcançado por um aplicativo gratuito, a Tailscale. "
                          "Instale no celular e no computador e crie a sua conta.", ("Baixar a Tailscale", TAILSCALE)),
        ("Aceite o acesso ao servidor", "Abra o link abaixo e aceite. Ele é só seu: não repasse.", ("Aceitar o acesso", tailscale))
        if tailscale else
        ("Aceite o acesso ao servidor", f"{quem} vai mandar a você um link de compartilhamento da Tailscale. Abra e aceite.", None),
        ("No iPhone", "Com a Tailscale ligada, abra o endereço no Safari. Para virar um ícone, toque em Compartilhar e em "
                      "Adicionar à Tela de Início.", (f"Abrir o {NOME}", endereco)),
        ("No computador com Windows", "Baixe o instalador (o arquivo que termina em .exe) e abra. Quando ele perguntar, digite o "
                                      "endereço do servidor que está no fim deste e-mail.", ("Baixar o aplicativo", BAIXAR)),
        ("Entre com este e-mail", "Use o Google ou peça um código, sempre com o e-mail que recebeu este convite. Depois, o próprio app "
                                  "mostra como ligar o Apple Watch, pelo Health Auto Export, um aplicativo pago do iPhone.", None),
    ]
    abre = f"{quem} convidou você para o {NOME}: os dados do seu Apple Watch em um lugar só, numa conta que é só sua."
    fim = "Não esperava este convite? Ignore este e-mail: nenhuma conta é criada sem você."
    texto = abre + "\n\n" + "\n\n".join(
        f"{n}. {t}\n{d}" + (f"\n{b[1]}" if b else "") for n, (t, d, b) in enumerate(passos, 1)
    ) + f"\n\nEndereço do servidor: {curto}\nSeu e-mail de entrada: {para}\n\n{fim}\n"
    linhas = "".join(
        f'<tr><td width="34" style="width:34px;padding:18px 0;border-top:1px solid {FIO};vertical-align:top;font-size:20px;line-height:1.2;'
        f'font-weight:700;color:{COR}">{n}</td><td style="padding:18px 0;border-top:1px solid {FIO}">'
        f'<b style="font-size:16px;color:{CLARO}">{escape(t)}</b><br>{escape(d)}' + (f"<br>{_botao(*b, cheio=n == 1)}" if b else "")
        + "</td></tr>" for n, (t, d, b) in enumerate(passos, 1))
    # link próprio, com cor: senão o programa de e-mail cria um azul por conta dele
    forte = f"color:{CLARO};text-decoration:none;font-weight:700;font-size:16px;word-break:break-all"
    dados = (_caixa("Endereço do servidor", f'<a href="{escape(endereco)}" style="{forte}">{escape(curto)}</a>') + '<div style="height:10px"></div>'
             + _caixa("Seu e-mail de entrada", f'<a href="mailto:{escape(para)}" style="{forte}">{escape(para)}</a>'))
    return (f"Convite para o {NOME}", texto,
            _modelo(f"Seu convite para o {NOME}", abre,
                    f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{linhas}</table>{dados}', fim,
                    "Cinco passos para entrar: rede, acesso, iPhone, computador e conta."))
