"""Peças visuais 3D compartilhadas (folhas em perspectiva, capas dos produtos). Uso direto: visual.py pasta_capas"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

V = Path(__file__).resolve().parent
FONTES = V.parent / "natal" / "fontes"
PREV = V / "prev"
VERM, VERM_E, VERDE, VERDE_E = (190, 28, 46), (120, 12, 26), (22, 118, 66), (12, 72, 40)
OURO, OURO_C, CREME, BRANCO, TINTA = (214, 164, 72), (250, 222, 160), (252, 246, 234), (255, 255, 255), (34, 20, 16)

def bodoni(t, p=700):
    f = ImageFont.truetype(str(FONTES / "BodoniI.ttf"), t); f.set_variation_by_axes([p, 6]); return f
def inter(t, p=700):
    f = ImageFont.truetype(str(FONTES / "Inter.ttf"), t); f.set_variation_by_axes([14 if t < 40 else 32, p]); return f

def pagina(nome, n):
    return Image.open(PREV / f"{nome}_{n:02d}.jpg").convert("RGB")
KIT, CART, CAL, PLAC, ATIV = "Kit_Brincadeiras_de_Natal_em_Familia", "Kit_Cartinha_do_Papai_Noel", "Calendario_Contagem_Regressiva_de_Natal", "Plaquinhas_para_Fotos_de_Natal", "Atividades_de_Natal_para_Criancas"

def coefs(src, dst):
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    return np.linalg.solve(np.array(m, float), np.array(src, float).reshape(8))

def perspectiva(im, giro, encolhe=.12):
    w, h = im.size; k = abs(giro); dy = h * encolhe * k / 2; nw = w * (1 - .1 * k)
    dst = [(0, 0), (nw, dy), (nw, h - dy), (0, h)] if giro >= 0 else [(0, dy), (nw, 0), (nw, h), (0, h - dy)]
    return im.transform((int(nw) + 1, h), Image.PERSPECTIVE, tuple(coefs([(0, 0), (w, 0), (w, h), (0, h)], dst)), Image.BICUBIC)

def folha3d(im, altura, giro=0.0, ang=0.0, espessura=6, brilho=True):
    """papel com espessura, brilho suave e sombra, inclinado em 3D."""
    im = im.resize((round(im.width * altura / im.height), altura), Image.LANCZOS).convert("RGBA")
    w, h = im.size; e = espessura
    c = Image.new("RGBA", (w + e, h + e), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    for k in range(e, 0, -1): d.rectangle([k, k, w + k - 1, h + k - 1], fill=(222 - k * 4, 214 - k * 4, 200 - k * 4, 255))
    c.alpha_composite(im)
    if brilho:
        g = Image.new("L", (w + e, h + e), 0); ImageDraw.Draw(g).polygon([(0, 0), (w * .6, 0), (w * .15, h * .7), (0, h * .8)], fill=34)
        c.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", c.size, (255, 255, 255)).split(), g)))
    if giro: c = perspectiva(c, giro)
    if ang: c = c.rotate(ang, Image.BICUBIC, expand=True)
    m = 70; s = Image.new("RGBA", (c.width + 2 * m, c.height + 2 * m), (0, 0, 0, 0))
    sh = Image.new("RGBA", c.size, (0, 0, 0, 0)); sh.putalpha(c.getchannel("A").point(lambda v: int(v * .55)))
    s.alpha_composite(sh.filter(ImageFilter.GaussianBlur(1)), (m + 18, m + 30)); s = s.filter(ImageFilter.GaussianBlur(22))
    s.alpha_composite(c, (m, m)); return s

def colar(base, im, cx, cy, esc=1.0, ang=0.0, alfa=1.0):
    if alfa <= .01 or esc <= .01: return
    if esc != 1: im = im.resize((max(1, round(im.width * esc)), max(1, round(im.height * esc))), Image.BILINEAR)
    if ang: im = im.rotate(ang, Image.BICUBIC, expand=True)
    if alfa < 1: im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: int(v * alfa)))
    base.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

def bokeh(w, h, cor_a, cor_b, seed=1, n=40):
    rnd = np.random.default_rng(seed); y = np.linspace(0, 1, h)[:, None, None]
    g = np.array(cor_a, np.float32) * (1 - y) + np.array(cor_b, np.float32) * y
    b = Image.fromarray(np.repeat(g, w, 1).astype(np.uint8)).convert("RGBA")
    l = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(l)
    for _ in range(n):
        r = rnd.uniform(.01, .06) * w; x, yy = rnd.uniform(0, w), rnd.uniform(0, h); a = int(rnd.uniform(30, 90))
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=(255, 214, 140, a))
    b.alpha_composite(l.filter(ImageFilter.GaussianBlur(w * .006))); return b

def capa(titulo, sub, paginas, cor_a, cor_b, selo=None, tam=1080):
    b = bokeh(tam, tam, cor_a, cor_b, seed=len(titulo))
    d = ImageDraw.Draw(b)
    f = bodoni(int(tam * .085)); ls = []; atual = ""
    for w in titulo.split():
        t = (atual + " " + w).strip()
        if f.getlength(t) < tam * .86 or not atual: atual = t
        else: ls.append(atual); atual = w
    ls.append(atual); y = tam * .1
    for l in ls:
        d.text((tam / 2 + 3, y + 5), l, font=f, fill=(0, 0, 0, 120), anchor="mm"); d.text((tam / 2, y), l, font=f, fill=BRANCO, anchor="mm"); y += tam * .09
    d.text((tam / 2, y + tam * .005), sub, font=inter(int(tam * .032), 700), fill=OURO_C, anchor="mm")
    n = len(paginas); alt = int(tam * (.42 if n > 3 else .5))
    for k, pg in enumerate(paginas):
        off = k - (n - 1) / 2
        f3 = folha3d(pg, alt, giro=max(-.9, min(.9, off * .35)), ang=-off * 6)
        colar(b, f3, tam / 2 + off * tam * (.165 if n > 3 else .24), tam * .68 + abs(off) * tam * .03)
    if selo:
        s = Image.new("RGBA", (int(tam * .26), int(tam * .26)), (0, 0, 0, 0)); ds = ImageDraw.Draw(s)
        ds.ellipse([0, 0, s.width - 1, s.height - 1], fill=OURO); ds.ellipse([8, 8, s.width - 9, s.height - 9], outline=OURO_C, width=4)
        for i, l in enumerate(selo.split("\n")): ds.text((s.width / 2, s.height * (.38 + i * .26)), l, font=inter(int(tam * (.034 if i == 0 else .06)), 900), fill=VERM_E, anchor="mm")
        colar(b, s.rotate(-10, Image.BICUBIC, expand=True), tam * .85, tam * .42)
    return b.convert("RGB")

CAPAS = {
    "Capa_Kit_Brincadeiras_de_Natal": ("Kit Brincadeiras de Natal em Família", "6 JOGOS PRONTOS PARA IMPRIMIR", [(KIT, 3), (KIT, 10), (KIT, 1), (KIT, 15), (KIT, 26)], VERM, VERM_E, "SÓ\nR$ 2,99"),
    "Capa_Cartinha_do_Papai_Noel": ("Cartinha do Papai Noel", "CARTINHA, RESPOSTA, CERTIFICADO E ENVELOPE", [(CART, 2), (CART, 4), (CART, 3)], VERDE, VERDE_E, None),
    "Capa_Calendario_Contagem_Regressiva": ("Contagem Regressiva para o Natal", "24 ATIVIDADES EM FAMÍLIA", [(CAL, 2), (CAL, 1), (CAL, 3)], VERDE, VERDE_E, None),
    "Capa_Plaquinhas_para_Fotos": ("Plaquinhas para Fotos de Natal", "16 PLAQUINHAS DIVERTIDAS", [(PLAC, 2), (PLAC, 1), (PLAC, 5)], (40, 80, 150), (18, 40, 90), None),
    "Capa_Atividades_para_Criancas": ("Atividades de Natal para Crianças", "CAÇA-PALAVRAS E LABIRINTOS", [(ATIV, 2), (ATIV, 1), (ATIV, 4)], VERDE, VERDE_E, None),
    "Capa_Kit_Natal_Completo": ("Kit Natal Completo", "AS 6 BRINCADEIRAS + 4 KITS EXTRAS", [(CART, 1), (CAL, 1), (KIT, 1), (PLAC, 1), (ATIV, 1)], VERM, VERM_E, "TUDO\nR$ 10"),
}

if __name__ == "__main__":
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    for nome, (t, s, pgs, a, b, selo) in CAPAS.items():
        capa(t, s, [pagina(n, k) for n, k in pgs], a, b, selo).save(out / f"{nome}.jpg", quality=92); print(nome)
