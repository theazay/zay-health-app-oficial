# -*- coding: utf-8 -*-
"""Gera o icone.ico do executável a partir da MARCA do app — quem desenha é o próprio
launcher (desenhar_marca), para o ícone da bandeja, o do exe e o favicon nunca divergirem.

    python empacotamento/gerar_icone.py

Saída: empacotamento/icone.ico (16 a 256 px). Gerado, não versionado (.gitignore).
"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from launcher import desenhar_marca  # noqa: E402


def main():
    tamanhos = [16, 24, 32, 48, 64, 128, 256]
    destino = Path(__file__).resolve().parent / "icone.ico"
    desenhar_marca(256).save(destino, format="ICO", sizes=[(t, t) for t in tamanhos])
    print(f"icone gerado: {destino}")


if __name__ == "__main__":
    main()
