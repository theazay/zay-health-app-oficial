"""Em quem o programa confia para abrir https: nas raízes do Windows, e só nelas.

O Python junta às raízes os certificados intermediários que o Windows guardou. Um "ISRG Root X2" de passagem, vencido em
setembro de 2025, ficou nessa pilha em muitos computadores e é escolhido no lugar do novo que o servidor manda: o site abre
no navegador e aqui dá "certificate has expired". Quem manda os intermediários é o servidor; daqui só a raiz interessa.
Nada é afrouxado: nome, validade e assinatura continuam conferidos.
"""
import ssl


def contexto():
    if not hasattr(ssl, "enum_certificates"):            # fora do Windows
        return ssl.create_default_context()
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)        # já exige certificado e confere o nome
    for der, formato, serve in ssl.enum_certificates("ROOT"):
        if formato == "x509_asn" and (serve is True or ssl.Purpose.SERVER_AUTH.oid in serve):
            try:
                ctx.load_verify_locations(cadata=der)
            except ssl.SSLError:                         # raiz torta no Windows da pessoa: segue com as outras
                continue
    return ctx
