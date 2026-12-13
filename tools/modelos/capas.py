"""Capas de exemplo (frente, verso e lombada) para testar os estojos. Arte original e fictícia, só cor e tipografia."""
import sys, os
from PIL import Image, ImageDraw, ImageFont

F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(s): return ImageFont.truetype(F, s)

def grad(w, h, a, b):
    im = Image.new('RGB', (w, h)); px = im.load()
    for y in range(h):
        t = y / (h - 1)
        c = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
        for x in range(w): px[x, y] = c
    return im

def frente(w, h, titulo, sub, a, b, faixa):
    im = grad(w, h, a, b); d = ImageDraw.Draw(im)
    for i in range(7):   # sol e ondas, só para ter o que ver girando
        r = int(w * (0.10 + i * 0.075)); cx, cy = int(w * 0.5), int(h * 0.42)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=tuple(min(255, c + 40) for c in b), width=max(2, w // 120))
    d.rectangle([0, 0, w, int(h * 0.075)], fill=faixa)
    d.text((w * 0.04, h * 0.018), sub.upper(), font=font(int(h * 0.032)), fill='white')
    d.text((w * 0.06, h * 0.74), titulo, font=font(int(h * 0.085)), fill='white')
    d.rectangle([w * 0.06, h * 0.87, w * 0.94, h * 0.874], fill='white')
    return im

def verso(w, h, titulo, a):
    im = Image.new('RGB', (w, h), (236, 234, 228)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, int(h * 0.07)], fill=a)
    d.text((w * 0.06, h * 0.1), titulo, font=font(int(h * 0.05)), fill=(30, 30, 34))
    for i in range(9):
        d.rectangle([w * 0.06, h * (0.19 + i * 0.03), w * (0.94 - (i % 3) * 0.12), h * (0.19 + i * 0.03 + 0.01)], fill=(150, 148, 142))
    for i in range(3):
        x = w * (0.06 + i * 0.31); d.rectangle([x, h * 0.50, x + w * 0.28, h * 0.66], fill=tuple(int(c * 0.8) for c in a))
    for i in range(48):
        d.rectangle([w * (0.62 + i * 0.006), h * 0.85, w * (0.62 + i * 0.006 + 0.003 + (i % 3) * 0.0015), h * 0.95], fill=(20, 20, 20))
    return im

def lombada(w, h, titulo, a, faixa):
    im = Image.new('RGB', (w, h), a); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, int(h * 0.07)], fill=faixa)
    t = Image.new('RGBA', (h, w), (0, 0, 0, 0)); td = ImageDraw.Draw(t)
    td.text((h * 0.1, w * 0.18), titulo, font=font(int(w * 0.5)), fill='white')
    im.paste(t.rotate(-90, expand=True), (0, 0), t.rotate(-90, expand=True))
    return im

JOGOS = {
    'ps2': ('Final Fantasy XI', 'PlayStation 2', (176, 205, 226), (36, 74, 128), (20, 40, 120)),
    'n64': ('Super Smash', 'Nintendo 64', (214, 60, 52), (80, 18, 30), (190, 30, 30)),
    'nes': ('Super Mario 3', 'Nintendo Entertainment System', (230, 190, 70), (150, 60, 30), (180, 30, 30)),
    'gcn': ('Wind Waker', 'Nintendo GameCube', (60, 150, 170), (20, 50, 90), (90, 70, 170)),
}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for k, (t, s, a, b, f) in JOGOS.items():
        frente(1024, 1400, t, s, a, b, f).save(f'{out}/{k}-frente.jpg', quality=90)
        verso(1024, 1400, t, f).save(f'{out}/{k}-verso.jpg', quality=90)
        lombada(256, 1400, t, b, f).save(f'{out}/{k}-lombada.jpg', quality=90)
    # carta
    frente(630, 880, 'Carta', 'Colecionável', (120, 60, 160), (30, 20, 70), (200, 150, 40)).save(f'{out}/carta-frente.jpg', quality=90)
    Image.new('RGB', (630, 880), (30, 50, 120)).save(f'{out}/carta-verso.jpg')
