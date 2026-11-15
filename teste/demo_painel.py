# -*- coding: utf-8 -*-
"""
Painel de demonstração: sobe o receptor SÓ em 127.0.0.1:8811, numa pasta
temporária, já alimentado com as amostras de teste/amostras/*.json. Serve para
mexer no painel sem dados reais e sem expor nada na rede.

  python teste/demo_painel.py
"""
import shutil
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import servidor  # noqa: E402

PORTA = 8811


def main():
    pasta = Path(tempfile.mkdtemp(prefix="zay-health-demo-"))
    # receptor_na_rede só muda o que o painel MOSTRA; o bind é sempre local aqui
    ctx = servidor.Contexto(pasta, {"token": "demo-demo-demo", "receptor_na_rede": True,
                                    "porta": PORTA, "limite_mb": 256})
    for arq in sorted((RAIZ / "teste" / "amostras").glob("*.json")):
        codigo, _ = servidor.ingerir(ctx, arq.read_bytes(), "192.168.0.50",
                                     {"content-type": "application/json",
                                      "automation-name": f"demo {arq.stem}",
                                      "user-agent": "demo"})
        print(f"{arq.name}: {codigo}")
    ctx.aguardar()
    ctx.registrar_recusa("192.168.0.77", 401, "token ausente ou errado (cabeçalho X-Zay-Token)")
    srv = servidor.ServidorHTTP(("127.0.0.1", PORTA), servidor.Servidor, ctx)
    print(f"Painel de demonstração em http://127.0.0.1:{PORTA}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
        shutil.rmtree(pasta, ignore_errors=True)


if __name__ == "__main__":
    main()
