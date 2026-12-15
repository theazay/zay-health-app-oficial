"""O e-mail com o código de entrada. Código em vez de link: link é aberto sozinho por antivírus de e-mail,
e o código funciona igual no site e no aplicativo do PC."""
import smtplib
import ssl
from email.message import EmailMessage


class ErroCorreio(Exception):
    pass


def mandar_codigo(config, para, codigo):
    if config.local:
        print(f"[desenvolvimento] código para {para}: {codigo}", flush=True)
        return
    m = EmailMessage()
    m["From"], m["To"], m["Subject"] = config.smtp_de, para, f"{codigo} é o seu código do Zay Health"
    m["Auto-Submitted"] = "auto-generated"
    m.set_content(f"Seu código para entrar no Zay Health: {codigo}\n\n"
                  "Vale por 10 minutos e só no aparelho em que você pediu. Ninguém vai pedir este código a você.\n\n"
                  "Não foi você? Ignore este e-mail: sem o código ninguém entra.\n")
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
