# -*- coding: utf-8 -*-
"""
Servidor de TESTE (padrão da família — o servidor_sandbox do Track): sobe o receptor numa CÓPIA
descartável da base, na porta 8820, FECHADO para a rede (o iPhone nunca manda para cá), para olhar
a interface sem tocar nos dados reais nem no app aberto (que fica na 8810).

  python teste/servidor_sandbox.py        → depois:  npx vite --mode sandbox   (http://localhost:5184)

A cópia vai para uma pasta temporária e some ao encerrar (Ctrl+C). Copia o saude.db pela API de
backup do SQLite (consistente com o app gravando), o diario.db e as marcas; nada de brutos.
"""
import shutil
import sqlite3
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import servidor  # noqa: E402

PORTA = 8820


def _copiar(origem, destino):
    a = sqlite3.connect(f"file:{origem.as_posix()}?mode=ro", uri=True)
    b = sqlite3.connect(str(destino))
    try:
        a.backup(b)
    finally:
        b.close()
        a.close()


def main():
    real = servidor.pasta_casa()
    cfg_real = servidor.carregar_config(servidor.arquivo_config(real)) if servidor.arquivo_config(real).exists() else {}
    banco = servidor.banco_da_casa(real, cfg_real) if cfg_real else real / "dados" / "saude.db"
    casa = Path(tempfile.mkdtemp(prefix="zay-health-sandbox-"))
    (casa / "dados").mkdir()
    if banco.exists():
        _copiar(banco, casa / "dados" / "saude.db")
    if (banco.parent / "diario.db").exists():
        _copiar(banco.parent / "diario.db", casa / "dados" / "diario.db")
    for nome in ("marcas.json", "interface.json"):
        if (real / "dados" / nome).exists():
            shutil.copy2(real / "dados" / nome, casa / "dados" / nome)
    config = servidor.carregar_config(servidor.arquivo_config(casa))
    config.update({"porta": PORTA, "receptor_na_rede": False, "sqlite": None})
    r = servidor.subir_receptor(casa, config)
    print(f"sandbox no ar: http://localhost:{PORTA}  (cópia descartável; a rede não alcança)", flush=True)
    try:
        r["servidor"].serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        r["trava"].soltar()
        shutil.rmtree(casa, ignore_errors=True)


if __name__ == "__main__":
    main()
