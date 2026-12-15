"""Servidor de desenvolvimento em http://localhost:8850, com dados descartáveis numa pasta temporária.

  cd web && npm run build        (a tela servida é o build; para editar com recarga: npm run dev, e
  python ferramentas/dev.py       python ferramentas/dev.py 5186)

O código de entrada por e-mail aparece AQUI no terminal. --limpar começa do zero.
"""
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "servidor"))

from zay.__main__ import main  # noqa: E402
from zay.cofre import Chaveiro  # noqa: E402


def preparar(porta_da_tela):
    pasta = Path(tempfile.gettempdir()) / "zay-health-cloud-dev"
    if "--limpar" in sys.argv:
        shutil.rmtree(pasta, ignore_errors=True)
    pasta.mkdir(exist_ok=True)
    (pasta / "config.json").write_text(json.dumps({
        "endereco": f"http://localhost:{porta_da_tela}", "porta": 8850, "dados": str(pasta / "dados"),
        "site": str(RAIZ / "web" / "dist"), "google_id": "id-de-mentira", "dono": "dono@exemplo.com"}), encoding="utf-8")
    (pasta / "segredos").mkdir(exist_ok=True)
    (pasta / "segredos" / "segredos.json").write_text('{"google": "segredo-de-mentira"}', encoding="utf-8")
    os.environ["ZAY_CONFIG"] = str(pasta)
    if not (pasta / "segredos" / "chaves.json").exists():
        Chaveiro.criar(pasta / "segredos" / "chaves.json")


if __name__ == "__main__":
    preparar(next((a for a in sys.argv[1:] if a.isdigit()), "8850"))
    print("no ar: http://localhost:8850", flush=True)
    sys.exit(main(["servir"]))
