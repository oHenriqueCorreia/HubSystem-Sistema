"""Capas dos produtos (R$ 2,99 e R$ 10) e, opcionalmente, banners de checkout e imagens dos extras, para usar na plataforma de pagamento que a pessoa escolher.
Uso: pecas.py saida"""
import math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from visual import bodoni, inter, folha3d, colar, pagina, KIT, CART, CAL, PLAC, ATIV, VERM, VERM_E, VERDE, VERDE_E, OURO, OURO_C, BRANCO

V = Path(__file__).resolve().parent; FOT = V / "fotos"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else V / "pecas"; OUT.mkdir(parents=True, exist_ok=True)
AZUL, AZUL_E = (40, 80, 150), (16, 36, 84)
GRAD = ((255, 244, 206), (230, 160, 46))

def cobrir(im, w, h):
    e = max(w / im.width, h / im.height); im = im.resize((round(im.width * e), round(im.height * e)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))

def fundo(w, h, foto, cor, cor_e, desfoque=14, luz=(.72, .55)):
    """foto real desfocada + tom da cor do produto + luz central + vinheta"""
    b = cobrir(Image.open(FOT / foto).convert("RGB"), w, h).filter(ImageFilter.GaussianBlur(desfoque))
    b = ImageEnhance.Brightness(ImageEnhance.Color(b).enhance(1.2)).enhance(.55)
    a = np.asarray(b, np.float32)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((x - w * luz[0]) / (w * .75)) ** 2 + ((y - h * luz[1]) / (h * .8)) ** 2)
    g = np.clip(1 - r, 0, 1)[..., None]
    tom = np.array(cor_e, np.float32) * (1 - g) + np.array(cor, np.float32) * g
    a = a * .45 + tom * .75
    vin = np.clip(1 - .55 * np.clip(r - .45, 0, 1), 0, 1)[..., None]
    return Image.fromarray(np.clip(a * vin, 0, 255).astype(np.uint8)).convert("RGBA")

def brilhos(b, n, seed, area=None):
    rnd = np.random.default_rng(seed); w, h = b.size; l = Image.new("RGBA", b.size, (0, 0, 0, 0)); d = ImageDraw.Draw(l)
    x0, y0, x1, y1 = area or (0, 0, w, h)
    for _ in range(n):
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1); r = rnd.uniform(1.5, 4.5) * w / 1080
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 240, 200, int(rnd.uniform(110, 230))))
    g = l.filter(ImageFilter.GaussianBlur(w / 400)); b.alpha_composite(g); b.alpha_composite(l)

def texto_grad(s, f, grad=GRAD, sombra=True):
    bx = f.getbbox(s); w, h = bx[2] - bx[0] + 40, bx[3] - bx[1] + 40
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).text((20 - bx[0], 20 - bx[1]), s, font=f, fill=255)
    if grad:
        yy = np.linspace(0, 1, h)[:, None, None]; g = np.array(grad[0]) * (1 - yy) + np.array(grad[1]) * yy
        fill = Image.fromarray(np.repeat(g, w, 1).astype(np.uint8))
    else: fill = Image.new("RGB", (w, h), BRANCO)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); c.paste(fill, (0, 0), m)
    if sombra:
        s_ = Image.new("RGBA", (w, h), (0, 0, 0, 0)); s_.paste((30, 0, 0, 255), (0, int(h * .04)), m.point(lambda v: int(v * .8)))
        s_ = s_.filter(ImageFilter.GaussianBlur(max(2, h / 30))); s_.alpha_composite(c); c = s_
    return c

def pilula(s, tam, cor, tcor=BRANCO, pad=None):
    f = inter(tam, 800); px, py = pad or (tam, tam * .45); w, h = int(f.getlength(s) + 2 * px), int(tam + 2 * py); sd = max(4, tam // 6)
    c = Image.new("RGBA", (w + 4, h + sd + 2), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.rounded_rectangle([0, sd, w, h + sd], h / 2, fill=tuple(int(v * .6) for v in cor) + (255,))
    d.rounded_rectangle([0, 0, w, h], h / 2, fill=cor + (255,)); d.text((w / 2, h / 2), s, font=f, fill=tcor + (255,), anchor="mm")
    return c

def selo(linhas, r, cor=OURO, tcor=VERM_E):
    s = Image.new("RGBA", (2 * r + 20, 2 * r + 20), (0, 0, 0, 0)); d = ImageDraw.Draw(s); c = r + 10
    pts = [(c + (r if k % 2 == 0 else r * .92) * math.cos(math.radians(k * 7.5)), c + (r if k % 2 == 0 else r * .92) * math.sin(math.radians(k * 7.5))) for k in range(48)]
    d.polygon(pts, fill=cor + (255,)); d.ellipse([c - r * .8, c - r * .8, c + r * .8, c + r * .8], outline=OURO_C + (255,), width=max(2, r // 30))
    n = len(linhas)
    for i, (t, k) in enumerate(linhas):
        d.text((c, c + (i - (n - 1) / 2) * r * .42), t, font=inter(int(r * k), 900), fill=tcor + (255,), anchor="mm")
    sh = Image.new("RGBA", s.size, (0, 0, 0, 0)); sh.paste((0, 0, 0, 140), (6, 12), s.getchannel("A")); sh = sh.filter(ImageFilter.GaussianBlur(10))
    sh.alpha_composite(s); return sh

def leque(b, pgs, cx, cy, alt, passo, ang_passo=6, giro_passo=.3, sobe=.03):
    n = len(pgs); ordem = sorted(range(n), key=lambda k: -abs(k - (n - 1) / 2))
    for k in ordem:
        off = k - (n - 1) / 2
        f = folha3d(pgs[k], alt, giro=max(-.9, min(.9, off * giro_passo)), ang=-off * ang_passo)
        colar(b, f, cx + off * passo, cy + abs(off) * alt * sobe)

def centro(b, im, cx, y): colar(b, im, cx, y + im.height / 2)

# ---------------- capas 1080x1080 ----------------
def capa_produto(nome, foto, cor, cor_e, fita, titulo, sub, pgs, selo_l, chips):
    T = 1080; b = fundo(T, T, foto, cor, cor_e, luz=(.5, .62)); brilhos(b, 70, len(nome))
    centro(b, pilula(fita, 26, VERDE if cor != VERDE else VERM), T / 2, 52)
    y = 120
    for l in titulo:
        f = bodoni(104)
        while f.getlength(l) > T * .88: f = bodoni(f.size - 4)
        t = texto_grad(l, f); centro(b, t, T / 2, y); y += t.height - 30
    centro(b, texto_grad(sub, inter(30, 800), grad=None), T / 2, y + 6)
    leque(b, [pagina(n, k) for n, k in pgs], T / 2, y + 330 if len(pgs) <= 5 else y + 320, 460 if len(pgs) <= 5 else 400, 158 if len(pgs) <= 5 else 132)
    if selo_l: colar(b, selo(selo_l, 118), 890, 520, ang=-10)
    if chips:
        ps = [pilula(c, 24, VERDE if cor != VERDE else VERM, pad=(20, 10)) for c in chips]
        linhas = [ps] if sum(p.width + 12 for p in ps) < T * .92 else [ps[:3], ps[3:]]
        yl = 1010 if len(linhas) == 1 else 965
        for lp in linhas:
            tw = sum(p.width for p in lp) + 12 * (len(lp) - 1); x = (T - tw) / 2
            for p in lp: colar(b, p, x + p.width / 2, yl); x += p.width + 12
            yl += 66
    b.convert("RGB").save(OUT / f"{nome}.jpg", quality=93); print(nome)

# ---------------- banners 1200x400 (desenhados em 2x) ----------------
def banner(nome, foto, cor, cor_e, linha1, titulo, chips, preco, pgs, chip_cor):
    W, H = 2400, 800; b = fundo(W, H, foto, cor, cor_e, desfoque=18, luz=(.75, .5)); brilhos(b, 90, len(nome))
    d = ImageDraw.Draw(b); d.rectangle([0, H - 16, W, H], fill=OURO + (255,))
    leque(b, [pagina(n, k) for n, k in pgs], 1960, 420, 600, 230, ang_passo=7)
    x0 = 100
    t1 = texto_grad(linha1, inter(42, 800), grad=((255, 236, 190), (240, 196, 110)), sombra=False); b.alpha_composite(t1, (x0 - 20, 70))
    f = bodoni(124)
    while f.getlength(titulo) > 1180: f = bodoni(f.size - 4)
    t = texto_grad(titulo, f); b.alpha_composite(t, (x0 - 20, 128))
    x = x0
    for c in chips:
        p = pilula(c, 34, chip_cor, pad=(30, 14)); b.alpha_composite(p, (x, 330)); x += p.width + 16
    d.text((x0, 560), "por apenas", font=inter(42, 600), fill=(255, 230, 220, 255), anchor="lm")
    pr = texto_grad(preco, inter(140, 900), grad=((255, 248, 214), (236, 170, 50))); b.alpha_composite(pr, (x0 + 230, 468))
    d.text((x0, 700), "Pagamento único · Acesso imediato após a confirmação", font=inter(34, 700), fill=OURO_C + (255,), anchor="lm")
    b.convert("RGB").resize((1200, 400), Image.LANCZOS).save(OUT / f"{nome}.jpg", quality=93); print(nome)

# ---------------- fotos dos order bumps 1080x1080 ----------------
def bump(nome, foto, cor, cor_e, titulo, sub, pgs, etiqueta):
    T = 1080; b = fundo(T, T, foto, cor, cor_e, luz=(.5, .6)); brilhos(b, 60, len(nome))
    centro(b, pilula("+ ADICIONE AO SEU KIT", 26, OURO, VERM_E), T / 2, 48)
    y = 116
    for l in titulo:
        f = bodoni(100)
        while f.getlength(l) > T * .88: f = bodoni(f.size - 4)
        t = texto_grad(l, f); centro(b, t, T / 2, y); y += t.height - 28
    centro(b, texto_grad(sub, inter(30, 800), grad=None), T / 2, y + 6)
    leque(b, [pagina(n, k) for n, k in pgs], T / 2, y + 345, 500, 250)
    colar(b, pilula(etiqueta, 30, VERM if cor != VERM else VERDE, pad=(30, 14)), T / 2, 1012)
    b.convert("RGB").save(OUT / f"{nome}.jpg", quality=93); print(nome)

if __name__ == "__main__":
    capa_produto("Capa_Produto_Kit_Brincadeiras_2,99", "luzes_00.jpg", VERM, VERM_E, "🎄 PDF PRONTO PARA IMPRIMIR".replace("🎄 ", ""),
                 ["Kit Brincadeiras", "de Natal em Família"], "6 JOGOS PARA A CEIA DA FAMÍLIA", [(KIT, 3), (KIT, 10), (KIT, 15), (KIT, 22), (KIT, 26)],
                 None, ["Bingo", "Quiz", "Mímica", "Quem Sou Eu?", "Amigo Secreto", "Verdade ou Desafio"])
    capa_produto("Capa_Produto_Kit_Natal_Completo_10", "luzes_03.jpg", VERDE, VERDE_E, "KIT COMPLETO",
                 ["Kit Natal", "Completo"], "AS 6 BRINCADEIRAS + 4 KITS EXTRAS", [(CART, 2), (CAL, 1), (KIT, 3), (KIT, 10), (PLAC, 2), (ATIV, 2)],
                 None, ["6 Brincadeiras", "Cartinha", "Calendário", "Plaquinhas", "Atividades"])
    banner("Banner_Checkout_Kit_Brincadeiras_2,99", "luzes_00.jpg", VERM, VERM_E, "KIT", "Brincadeiras de Natal",
           ["Bingo", "Quiz", "Mímica", "+ 3 jogos"], "R$ 2,99", [(KIT, 10), (KIT, 26), (KIT, 3)], VERDE)
    banner("Banner_Checkout_Kit_Natal_Completo_10", "luzes_03.jpg", VERDE, VERDE_E, "KIT NATAL COMPLETO", "6 Brincadeiras + 4 Kits",
           ["Cartinha", "Calendário", "Plaquinhas", "Atividades"], "R$ 10,00", [(CART, 2), (KIT, 3), (PLAC, 2)], VERM)
    bump("Bump_1_Cartinha_do_Papai_Noel", "luzes_05.jpg", VERM, VERM_E, ["Cartinha do", "Papai Noel"], "CARTINHA, RESPOSTA, CERTIFICADO E ENVELOPE",
         [(CART, 2), (CART, 4), (CART, 3)], "A MAGIA DO NATAL PARA AS CRIANÇAS")
    bump("Bump_2_Calendario_Contagem_Regressiva", "arvore_00.jpg", VERDE, VERDE_E, ["Contagem Regressiva", "para o Natal"], "CALENDÁRIO + 24 ATIVIDADES EM FAMÍLIA",
         [(CAL, 2), (CAL, 1), (CAL, 3)], "UMA SURPRESA POR DIA ATÉ O NATAL")
    bump("Bump_3_Plaquinhas_para_Fotos", "luzes_08.jpg", AZUL, AZUL_E, ["Plaquinhas para", "Fotos de Natal"], "16 PLAQUINHAS DIVERTIDAS PARA A CEIA",
         [(PLAC, 2), (PLAC, 4), (PLAC, 5)], "FOTOS MUITO MAIS DIVERTIDAS")
