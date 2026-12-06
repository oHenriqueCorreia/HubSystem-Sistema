"""Capa ilustrativa do Pack de Lembrancinhas de Natal (1080x1350)."""
import random, sys
from pathlib import Path
RAIZ = Path(__file__).resolve().parent
sys.path.insert(0, str(RAIZ))
from estilo import *  # noqa
FONTES = RAIZ.parent / "fontes"
CREME, OUROC, VERM, VERDE = (250, 242, 228), (240, 200, 120), (200, 32, 48), (22, 120, 64)

def serif(t, p=600, it=True):
    f = ImageFont.truetype(str(FONTES / ("BodoniI.ttf" if it else "Bodoni.ttf")), t); f.set_variation_by_axes([p, 6]); return f

CW, CH = 1080, 1350
r = random.Random(12)
y, x = np.mgrid[0:CH, 0:CW].astype(np.float32)
d = np.sqrt(((x - CW / 2) / 820) ** 2 + ((y - CH * .4) / 900) ** 2)
g = np.clip(1 - d, 0, 1)[..., None]
img = Image.fromarray((np.array((92, 8, 20), np.float32) * (1 - g) + np.array((196, 30, 46), np.float32) * g).astype(np.uint8)).convert("RGBA")
# neve e luzinhas
cam = Image.new("RGBA", (CW, CH), (0, 0, 0, 0)); dc = ImageDraw.Draw(cam)
for _ in range(90):
    px, py, pr = r.uniform(0, CW), r.uniform(0, CH), r.uniform(2, 7)
    dc.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 255, 255, r.randint(60, 170)))
for _ in range(26):
    px, py, pr = r.uniform(0, CW), r.uniform(0, 720), r.uniform(18, 50)
    dc.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 214, 140, r.randint(20, 60)))
img.alpha_composite(cam.filter(ImageFilter.GaussianBlur(2)))
# cartões de lembrancinhas (ilustrativos)
itens = [("🎁", -7, 210, 250), ("🎄", 5, 540, 215), ("⭐", -4, 870, 250), ("🍪", 6, 250, 540), ("🎅", -5, 540, 520), ("⛄", 7, 830, 540)]
for em, ang, cx, cy in itens:
    t = 240
    card = Image.new("RGBA", (t + 80, t + 100), (0, 0, 0, 0))
    s = Image.new("RGBA", card.size, (0, 0, 0, 0))
    ImageDraw.Draw(s).rounded_rectangle([40, 52, 40 + t, 52 + t], 34, fill=(40, 0, 6, 120))
    card.alpha_composite(s.filter(ImageFilter.GaussianBlur(14)))
    dk = ImageDraw.Draw(card)
    dk.rounded_rectangle([40, 40, 40 + t, 40 + t], 34, fill=CREME + (255,))
    dk.rounded_rectangle([52, 52, 28 + t, 28 + t], 26, outline=(214, 170, 96, 255), width=3)
    e = emoji(em, 150)
    card.alpha_composite(e, (40 + (t - e.width) // 2, 40 + (t - e.height) // 2))
    card = card.rotate(ang, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(card, (round(cx - card.width / 2), round(cy - card.height / 2)))
# fita dourada e laço
fita = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
ImageDraw.Draw(fita).rectangle([0, 760, CW, 800], fill=(214, 170, 96, 255))
img.alpha_composite(fita)
laco = emoji("🎀", 170)
img.alpha_composite(laco, ((CW - laco.width) // 2, 780 - laco.height // 2))
# base escura para o título
y2 = np.clip((np.arange(CH, dtype=np.float32) - 820) / 220, 0, 1) * .55
base = Image.new("RGBA", (CW, CH), (60, 2, 12, 0))
base.putalpha(Image.fromarray(np.repeat((y2[:, None] * 255).astype(np.uint8), CW, 1)))
img.alpha_composite(base)
dd = ImageDraw.Draw(img)
dd.text((CW / 2, 925), "PACK DE", font=fonte(46, 800), fill=OUROC + (255,), anchor="mm")
dd.text((CW / 2, 1035), "Lembrancinhas", font=serif(128, 700), fill=CREME + (255,), anchor="mm")
dd.text((CW / 2, 1170), "de Natal", font=serif(118, 700), fill=OUROC + (255,), anchor="mm")
dd.text((CW / 2, 1290), "Imagens ilustrativas", font=fonte(24, 600), fill=(255, 220, 220, 170), anchor="mm")
img.convert("RGB").save(sys.argv[1], quality=92)
print("ok")
