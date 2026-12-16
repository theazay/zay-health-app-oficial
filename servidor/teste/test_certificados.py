"""O programa do computador confia só nas raízes do Windows, sem deixar de conferir nada."""
import ssl
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "app"))
import certificados  # noqa: E402


def test_ignora_o_intermediario_vencido_e_continua_exigente(monkeypatch):
    raizes = ssl.create_default_context().get_ca_certs(binary_form=True)[:1]
    lojas = []

    def enum(loja):
        lojas.append(loja)
        return [(raizes[0], "x509_asn", True), (b"torto", "x509_asn", True), (b"x", "pkcs_7_asn", True), (b"x", "x509_asn", {"1.2.3"})]
    if raizes:
        monkeypatch.setattr(ssl, "enum_certificates", enum, raising=False)
    ctx = certificados.contexto()
    assert ctx.verify_mode == ssl.CERT_REQUIRED and ctx.check_hostname
    if raizes:
        assert lojas == ["ROOT"] and len(ctx.get_ca_certs()) == 1
