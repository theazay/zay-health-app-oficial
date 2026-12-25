"""Gera o ícone do aplicativo (app/icone.ico) e o da Tela de Início do iPhone (web/src/icone-iphone.png) a partir do
desenho da marca em web/src/favicon.svg, o mesmo arquivo que o navegador mostra na aba.
Rodar de novo só se a marca mudar:  python ferramentas/gerar_icone.py  (Pillow)."""
import math
import re
from pathlib import Path
from xml.etree import ElementTree

from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
DESENHO = RAIZ / "web/src/favicon.svg"
CAIXA, FOLGA = 96, 8      # o desenho mora em 96x96; FOLGA é o aumento para suavizar a borda


def trechos(caminho):
    """Os trechos de um caminho (M, H, V, L e C absolutos: o bastante para a marca), cada um em pontos bem próximos."""
    saida, x, y = [], 0.0, 0.0
    for letra, resto in re.findall(r"([MHVLC])([^MHVLC]*)", caminho):
        n = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", resto)]
        if letra == "C":
            x1, y1, x2, y2, x3, y3 = n
            for i in range(1, 33):
                t, u = i / 32, 1 - i / 32
                saida[-1].append((u**3 * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
                                  u**3 * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3))
            x, y = x3, y3
            continue
        x, y = (n[0], y) if letra == "H" else (x, n[0]) if letra == "V" else n
        if letra == "M":
            saida.append([])
        saida[-1].append((x, y))
    return saida


def riscar(d, pontos, cor, largura, redonda):
    """Um traço com junta redonda; a ponta é redonda ou reta, como está no SVG."""
    meio = largura / 2
    for (ax, ay), (bx, by) in zip(pontos, pontos[1:]):
        comp = math.hypot(bx - ax, by - ay) or 1
        nx, ny = (ay - by) / comp * meio, (bx - ax) / comp * meio
        d.polygon([(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)], fill=cor)
    for x, y in pontos if redonda else pontos[1:-1]:
        d.ellipse((x - meio, y - meio, x + meio, y + meio), fill=cor)


def desenhar(lado, moldura):
    """`moldura` falsa: quadrado cheio e sem transparência, que é o que o iOS pede (ele mesmo arredonda)."""
    grande = lado * FOLGA
    k = grande / CAIXA
    img = Image.new("RGBA", (grande, grande), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for peca in ElementTree.fromstring(DESENHO.read_text(encoding="utf-8")):
        tipo, a = peca.tag.rsplit("}", 1)[-1], peca.attrib
        if tipo == "rect":
            d.rounded_rectangle((0, 0, grande - 1, grande - 1), float(a["rx"]) * k if moldura else 0, fill=a["fill"])
        elif tipo == "circle":
            x, y, r = (float(a[c]) * k for c in ("cx", "cy", "r"))
            d.ellipse((x - r, y - r, x + r, y + r), fill=a["fill"])
        elif tipo == "path":
            for trecho in trechos(a["d"]):
                riscar(d, [(x * k, y * k) for x, y in trecho], a["stroke"], float(a["stroke-width"]) * k,
                       a["stroke-linecap"] == "round")
    return img.resize((lado, lado), Image.LANCZOS)


if __name__ == "__main__":
    desenhar(180, False).convert("RGB").save(RAIZ / "web/src/icone-iphone.png", optimize=True)
    desenhar(256, True).save(RAIZ / "app/icone.ico", sizes=[(t, t) for t in (16, 24, 32, 48, 64, 128, 256)])
    print("prontos: web/src/icone-iphone.png e app/icone.ico")
