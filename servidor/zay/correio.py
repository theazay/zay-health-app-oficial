"""O envio dos e-mails. O que eles dizem, e a cara deles, está em cartas.py.

O código de entrada é código, e não link, porque link é aberto sozinho por antivírus de e-mail, e o código funciona
igual no site e no aplicativo do PC."""
import smtplib
import ssl
from email.message import EmailMessage

from . import cartas


class ErroCorreio(Exception):
    pass


def _enviar(config, para, carta):
    assunto, texto, html = carta
    if config.local:
        print(f"[desenvolvimento] e-mail para {para}: {assunto}\n{texto}", flush=True)
        return
    m = EmailMessage()
    m["From"], m["To"], m["Subject"] = config.smtp_de, para, assunto
    m["Auto-Submitted"] = "auto-generated"
    m.set_content(texto)
    m.add_alternative(html, subtype="html")
    m.get_payload()[1].add_related(cartas.BANNER.read_bytes(), "image", "png", cid="<banner>", disposition="inline", filename="zay.png")
    ctx = ssl.create_default_context()
    try:
        if config.smtp_porta == 465:
            s = smtplib.SMTP_SSL(config.smtp_host, config.smtp_porta, timeout=15, context=ctx)
        else:
            s = smtplib.SMTP(config.smtp_host, config.smtp_porta, timeout=15)
        with s:
            if config.smtp_porta != 465:
                s.starttls(context=ctx)
            if config.smtp_usuario:
                s.login(config.smtp_usuario, config.segredos.get("smtp") or "")
            s.send_message(m)
    except (OSError, smtplib.SMTPException) as e:
        raise ErroCorreio(type(e).__name__) from None


def mandar_codigo(config, para, codigo):
    _enviar(config, para, cartas.codigo(codigo))


def mandar_convite(config, para, quem, tailscale=""):
    _enviar(config, para, cartas.convite(config.endereco, para, quem, tailscale))
