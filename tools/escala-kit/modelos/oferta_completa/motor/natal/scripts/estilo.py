"""Peças visuais do estilo motion premium."""
import math
import random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PASTA = Path(__file__).resolve().parent.parent / "fontes"
W, H = 1080, 1920
FUNDO = (248, 247, 245)
TINTA = (18, 18, 20)
ROSA = (232, 70, 86)
ROSA_ESC = (172, 40, 58)
EMOJI = next((f for f in ("/System/Library/Fonts/Apple Color Emoji.ttc", "C:/Windows/Fonts/seguiemj.ttf", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf") if __import__("os").path.exists(f)), "C:/Windows/Fonts/seguiemj.ttf")

def fonte(tam, peso=700):
    f = ImageFont.truetype(str(PASTA / "Inter.ttf"), tam)
    f.set_variation_by_axes([32, peso])
    return f

def fundo_base(cor):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = np.sqrt(((x - W / 2) / 760) ** 2 + ((y - H * 0.5) / 1050) ** 2)
    g = np.clip(1 - d, 0, 1) ** 1.6 * 0.30
    base = np.array(FUNDO, np.float32)
    c = np.array(cor, np.float32)
    return (base[None, None] * (1 - g[..., None]) + c[None, None] * g[..., None]).astype(np.uint8)

class Ambiente:
    def __init__(self, seed=7):
        r = random.Random(seed)
        self.part = [(r.uniform(0, W), r.uniform(0, H), r.uniform(3, 8), r.uniform(12, 34), r.uniform(0, 6.28)) for _ in range(26)]

    def desenhar(self, img, t, cor, centro=(W / 2, H * 0.52)):
        cam = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(cam)
        for i in range(5):
            raio = 200 + i * 118
            d.ellipse([centro[0] - raio, centro[1] - raio, centro[0] + raio, centro[1] + raio], outline=cor + (34,), width=2)
            a = t * (0.42 - i * 0.05) * (1 if i % 2 else -1) + i * 1.3
            bx, by = centro[0] + raio * math.cos(a), centro[1] + raio * math.sin(a)
            d.ellipse([bx - 8, by - 8, bx + 8, by + 8], fill=cor + (150,))
        for x, y, r, v, f in self.part:
            py = (y - t * v) % H
            px = x + math.sin(t * 0.8 + f) * 14
            alfa = int(70 + 50 * math.sin(t * 1.3 + f))
            d.ellipse([px - r, py - r, px + r, py + r], fill=cor + (alfa,))
        img.alpha_composite(cam)

def emoji(ch, tam):
    f = ImageFont.truetype(EMOJI, 160)
    c = Image.new("RGBA", (220, 220), (0, 0, 0, 0))
    ImageDraw.Draw(c).text((110, 110), ch, font=f, embedded_color=True, anchor="mm")
    c = c.crop(c.getbbox())
    e = tam / max(c.size)
    return c.resize((round(c.width * e), round(c.height * e)), Image.LANCZOS)

def quadro_arredondado(foto, borda=12, raio=54):
    w, h = foto.size
    W2, H2 = w + borda * 2, h + borda * 2
    masc = Image.new("L", (W2, H2), 0)
    ImageDraw.Draw(masc).rounded_rectangle([0, 0, W2 - 1, H2 - 1], raio, fill=255)
    interna = Image.new("L", (w, h), 0)
    ImageDraw.Draw(interna).rounded_rectangle([0, 0, w - 1, h - 1], raio - borda, fill=255)
    q = Image.new("RGBA", (W2, H2), (255, 255, 255, 255))
    q.paste(foto.convert("RGB"), (borda, borda), interna)
    q.putalpha(masc)
    return q

def sombra(tam_quadro, raio=54, desf=34, alfa=70, folga=120):
    w, h = tam_quadro
    s = Image.new("RGBA", (w + folga * 2, h + folga * 2), (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle([folga, folga + 18, folga + w, folga + h + 18], raio, fill=(40, 30, 20, alfa))
    return s.filter(ImageFilter.GaussianBlur(desf)), folga

def pilula(texto, cor, cor_esc, tam=46, angulo=-4, marca=None):
    f = fonte(tam, 800)
    conteudo = (marca + " " if marca else "") + texto
    larg = round(f.getlength(conteudo)) + tam * 2
    alt = round(tam * 2.1)
    p = 40
    c = Image.new("RGBA", (larg + p * 2, alt + p * 2 + 10), (0, 0, 0, 0))
    s = Image.new("RGBA", c.size, (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle([p, p + 16, p + larg, p + alt + 16], alt // 2, fill=(30, 20, 10, 90))
    c.alpha_composite(s.filter(ImageFilter.GaussianBlur(12)))
    d = ImageDraw.Draw(c)
    d.rounded_rectangle([p, p + 10, p + larg, p + alt + 10], alt // 2, fill=cor_esc + (255,))
    d.rounded_rectangle([p, p, p + larg, p + alt], alt // 2, fill=cor + (255,))
    d.text((p + larg / 2, p + alt / 2), conteudo, font=f, fill=(255, 255, 255, 255), anchor="mm")
    return c.rotate(-angulo, resample=Image.BICUBIC, expand=True) if angulo else c

def botao(texto, cor, cor_esc, larg=860, alt=156, tam=56):
    p = 50
    c = Image.new("RGBA", (larg + p * 2, alt + p * 2 + 16), (0, 0, 0, 0))
    s = Image.new("RGBA", c.size, (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle([p, p + 24, p + larg, p + alt + 24], 44, fill=(30, 20, 10, 100))
    c.alpha_composite(s.filter(ImageFilter.GaussianBlur(16)))
    d = ImageDraw.Draw(c)
    d.rounded_rectangle([p, p + 16, p + larg, p + alt + 16], 44, fill=cor_esc + (255,))
    d.rounded_rectangle([p, p, p + larg, p + alt], 44, fill=cor + (255,))
    d.text((p + larg / 2, p + alt / 2), texto, font=fonte(tam, 800), fill=(255, 255, 255, 255), anchor="mm")
    return c

class Texto:
    def __init__(self, linhas, destaques=None, tam=72, y=150, passo=0.13):
        self.camadas = []
        destaques = destaques or {}
        f = fonte(tam, 700)
        esp = f.getlength(" ")
        alt = round(tam * 1.24)
        i = 0
        for n, linha in enumerate(linhas):
            palavras = linha.split()
            larg = sum(f.getlength(p) for p in palavras) + esp * (len(palavras) - 1)
            if larg > W - 70:
                raise ValueError(f"Linha larga demais ({larg:.0f}px): {linha}")
            x = (W - larg) / 2
            for p in palavras:
                chave = p.strip(".,!?…“”").lower()
                cor = destaques.get(chave, TINTA)
                m = 30
                c = Image.new("RGBA", (round(f.getlength(p)) + m * 2, alt + m * 2), (0, 0, 0, 0))
                ImageDraw.Draw(c).text((m, m), p, font=f, fill=tuple(cor) + (255,))
                self.camadas.append((c, round(x) - m, y + n * alt - m, i * passo, [c.filter(ImageFilter.GaussianBlur(r)) for r in (14, 8, 3)]))
                x += f.getlength(p) + esp
                i += 1

    def desenhar(self, img, t):
        for c, x, y, ini, borrados in self.camadas:
            e = t - ini
            if e <= 0:
                continue
            q = min(1, e / 0.24)
            q = 1 - (1 - q) ** 3
            cam = c if q > 0.9 else borrados[min(2, int(q * 3))]
            if q < 1:
                cam = cam.copy()
                cam.putalpha(cam.getchannel("A").point(lambda v: int(v * q)))
            img.alpha_composite(cam, (x, max(0, y + round((1 - q) * 22))))

def back(q, s=1.70158):
    q = min(max(q, 0), 1) - 1
    return q * q * ((s + 1) * q + s) + 1
