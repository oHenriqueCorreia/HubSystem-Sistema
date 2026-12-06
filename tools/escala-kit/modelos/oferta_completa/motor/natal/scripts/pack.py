"""Gera os PDFs para imprimir do Pack de Lembrancinhas de Natal (Básico e Completo). Desenhos próprios, sem emojis.
Uso: pack.py pasta_saida pasta_previas"""
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONTES = Path(__file__).resolve().parent.parent / "fontes"
SAIDA = PREV = None

def pastas(saida, prev):
    global SAIDA, PREV
    SAIDA, PREV = Path(saida), Path(prev)
    SAIDA.mkdir(parents=True, exist_ok=True); PREV.mkdir(parents=True, exist_ok=True)
MM = 300 / 25.4
A4 = (round(210 * MM), round(297 * MM))
A4P = (A4[1], A4[0])
VERM, VERM_E = (186, 28, 44), (128, 14, 28)
VERDE, VERDE_E = (24, 118, 66), (14, 80, 44)
OURO, OURO_C = (201, 154, 74), (236, 205, 140)
CREME, BRANCO = (252, 246, 234), (255, 255, 255)
TINTA, CINZA = (64, 26, 26), (150, 140, 132)
MARROM = (122, 74, 40)

def mm(v): return round(v * MM)

def bodoni(t, p=700):
    f = ImageFont.truetype(str(FONTES / "BodoniI.ttf"), t); f.set_variation_by_axes([p, 6]); return f

def inter(t, p=600):
    f = ImageFont.truetype(str(FONTES / "Inter.ttf"), t); f.set_variation_by_axes([14 if t < 60 else 32, p]); return f

# ---------- desenhos ----------
def tela(s, k=4):
    return Image.new("RGBA", (s * k, s * k), (0, 0, 0, 0)), s * k

def fim(img, s):
    return img.resize((s, s), Image.LANCZOS)

def estrela_pts(cx, cy, r, ri=None, n=5, rot=-90):
    ri = ri or r * .45
    return [(cx + (r if i % 2 == 0 else ri) * math.cos(math.radians(rot + i * 180 / n)),
             cy + (r if i % 2 == 0 else ri) * math.sin(math.radians(rot + i * 180 / n))) for i in range(2 * n)]

def m_arvore(s, cor=VERDE):
    img, S = tela(s); d = ImageDraw.Draw(img)
    d.rectangle([S * .44, S * .78, S * .56, S * .94], fill=MARROM)
    for i, (y0, y1, w) in enumerate([(.62, .84, .40), (.42, .68, .32), (.22, .50, .24)]):
        d.polygon([(S * .5, S * y0), (S * (.5 - w), S * y1), (S * (.5 + w), S * y1)], fill=cor if i % 2 == 0 else tuple(min(255, v + 22) for v in cor))
    for x, y, c in [(.38, .78, VERM), (.6, .74, OURO), (.47, .58, OURO), (.58, .6, VERM), (.43, .4, VERM), (.55, .44, OURO)]:
        r = S * .028; d.ellipse([S * x - r, S * y - r, S * x + r, S * y + r], fill=c)
    d.polygon(estrela_pts(S * .5, S * .17, S * .1), fill=OURO)
    return fim(img, s)

def m_estrela(s):
    img, S = tela(s); d = ImageDraw.Draw(img)
    d.polygon(estrela_pts(S * .5, S * .53, S * .44, S * .19), fill=OURO)
    d.polygon(estrela_pts(S * .5, S * .53, S * .3, S * .13), fill=OURO_C)
    return fim(img, s)

def m_bola(s, cor=VERM):
    img, S = tela(s); d = ImageDraw.Draw(img)
    d.ellipse([S * .44, S * .04, S * .56, S * .16], outline=OURO, width=round(S * .025))
    d.rounded_rectangle([S * .4, S * .13, S * .6, S * .24], S * .02, fill=OURO)
    d.ellipse([S * .14, S * .2, S * .86, S * .92], fill=cor)
    d.rectangle([S * .14, S * .5, S * .86, S * .6], fill=OURO)
    m = Image.new("L", img.size, 0); ImageDraw.Draw(m).ellipse([S * .14, S * .2, S * .86, S * .92], fill=255)
    faixa = Image.new("RGBA", img.size, (0, 0, 0, 0)); df = ImageDraw.Draw(faixa)
    for k in range(7):
        x = S * (.18 + k * .1); df.polygon([(x, S * .5), (x + S * .05, S * .44), (x + S * .1, S * .5)], fill=OURO_C)
    faixa.putalpha(Image.composite(faixa.getchannel("A"), Image.new("L", img.size, 0), m))
    img.alpha_composite(faixa)
    d.ellipse([S * .26, S * .3, S * .38, S * .42], fill=(255, 255, 255, 120))
    return fim(img, s)

def m_floco(s, cor=VERDE):
    img, S = tela(s); d = ImageDraw.Draw(img)
    c, r, w = S * .5, S * .42, round(S * .04)
    for k in range(6):
        a = math.radians(k * 60)
        x1, y1 = c + r * math.cos(a), c + r * math.sin(a)
        d.line([(c, c), (x1, y1)], fill=cor, width=w)
        for f in (.45, .72):
            bx, by = c + r * f * math.cos(a), c + r * f * math.sin(a)
            for sg in (-1, 1):
                b = a + sg * math.radians(40)
                d.line([(bx, by), (bx + r * .22 * math.cos(b), by + r * .22 * math.sin(b))], fill=cor, width=w)
        d.ellipse([x1 - w, y1 - w, x1 + w, y1 + w], fill=cor)
    d.ellipse([c - S * .06, c - S * .06, c + S * .06, c + S * .06], fill=cor)
    return fim(img, s)

def m_presente(s, cor=VERM):
    img, S = tela(s); d = ImageDraw.Draw(img)
    d.rounded_rectangle([S * .14, S * .4, S * .86, S * .92], S * .03, fill=cor)
    d.rounded_rectangle([S * .1, S * .3, S * .9, S * .44], S * .03, fill=tuple(round(v * .7) for v in cor))
    d.rectangle([S * .45, S * .3, S * .55, S * .92], fill=OURO)
    d.ellipse([S * .22, S * .1, S * .5, S * .32], outline=OURO, width=round(S * .05))
    d.ellipse([S * .5, S * .1, S * .78, S * .32], outline=OURO, width=round(S * .05))
    d.ellipse([S * .44, S * .24, S * .56, S * .34], fill=OURO_C)
    return fim(img, s)

def m_bengala(s):
    img, S = tela(s); d = ImageDraw.Draw(img)
    pts = [(S * .62, S * .92)] + [(S * .62, S * (.92 - t * .62)) for t in (.33, .66, 1)]
    cx, cy, r = S * .46, S * .3, S * .16
    pts += [(cx + r * math.cos(math.radians(a)), cy - r * math.sin(math.radians(a))) for a in range(0, 200, 12)]
    w = round(S * .13)
    d.line(pts, fill=BRANCO, width=w, joint="curve")
    for p in pts[::1]:
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=BRANCO)
    lis = Image.new("RGBA", img.size, (0, 0, 0, 0)); dl = ImageDraw.Draw(lis)
    for k in range(-12, 16):
        y = S * k * .075
        dl.polygon([(0, y), (S, y - S * .5), (S, y - S * .5 + S * .035), (0, y + S * .035)], fill=VERM)
    lis.putalpha(Image.composite(lis.getchannel("A"), Image.new("L", img.size, 0), img.getchannel("A")))
    img.alpha_composite(lis)
    contorno = img.getchannel("A").filter(ImageFilter.MaxFilter(9))
    base = Image.new("RGBA", img.size, VERM_E + (0,)); base.putalpha(contorno)
    base.alpha_composite(img)
    return fim(base, s)

def m_sino(s, cor=OURO):
    img, S = tela(s); d = ImageDraw.Draw(img)
    d.ellipse([S * .44, S * .06, S * .56, S * .18], outline=cor, width=round(S * .03))
    d.pieslice([S * .22, S * .14, S * .78, S * .7], 180, 360, fill=cor)
    d.polygon([(S * .22, S * .42), (S * .78, S * .42), (S * .9, S * .78), (S * .1, S * .78)], fill=cor)
    d.rounded_rectangle([S * .06, S * .72, S * .94, S * .82], S * .04, fill=tuple(round(v * .8) for v in cor))
    d.ellipse([S * .42, S * .78, S * .58, S * .94], fill=VERM_E)
    d.ellipse([S * .32, S * .26, S * .4, S * .5], fill=(255, 255, 255, 110))
    d.polygon([(S * .5, S * .02), (S * .62, S * .1), (S * .5, S * .14)], fill=VERM)
    d.polygon([(S * .5, S * .02), (S * .38, S * .1), (S * .5, S * .14)], fill=VERM)
    return fim(img, s)

MOT = [m_arvore, m_presente, m_estrela, m_bola, m_bengala, m_floco, m_sino]
MOT_NOMES = ["arvore", "presente", "estrela", "bola", "bengala", "floco", "sino"]

ESCUROS = (VERM, VERM_E, VERDE, VERDE_E)

def motivo(i, s, fundo=None):
    k = i % len(MOT)
    if k == 0:
        return m_arvore(s, CREME if fundo in (VERDE, VERDE_E) else VERDE)
    if k == 1:
        return m_presente(s, VERDE if fundo in (VERM, VERM_E) else VERM)
    if k == 3:
        return m_bola(s, VERDE if fundo in (VERM, VERM_E) else VERM)
    if k == 5:
        return m_floco(s, BRANCO if fundo in ESCUROS else VERDE)
    return MOT[k](s)

# ---------- utilidades de página ----------
def pagina(paisagem=False):
    return Image.new("RGB", A4P if paisagem else A4, BRANCO)

def rodape(img, texto):
    d = ImageDraw.Draw(img)
    d.text((img.width / 2, img.height - mm(8)), texto, font=inter(mm(3), 500), fill=CINZA, anchor="mm")

def tracejado(d, p1, p2, cor=CINZA, w=4, tam=mm(2.2), vazio=mm(1.6)):
    (x1, y1), (x2, y2) = p1, p2
    L = math.hypot(x2 - x1, y2 - y1); ux, uy = (x2 - x1) / L, (y2 - y1) / L
    t = 0
    while t < L:
        e = min(t + tam, L)
        d.line([(x1 + ux * t, y1 + uy * t), (x1 + ux * e, y1 + uy * e)], fill=cor, width=w)
        t = e + vazio

def colar(img, m, cx, cy):
    img.paste(m, (round(cx - m.width / 2), round(cy - m.height / 2)), m)

def texto_c(d, xy, t, f, cor):
    d.text(xy, t, font=f, fill=cor, anchor="mm")

def flocos_fundo(img, box, cor, n=14, seed=1, tam=(18, 40)):
    import random
    r = random.Random(seed)
    x0, y0, x1, y1 = box
    for _ in range(n):
        s = mm(r.uniform(*tam) / 10)
        f = m_floco(s, cor)
        a = f.getchannel("A").point(lambda v: v * 45 // 255); f.putalpha(a)
        img.paste(f, (round(r.uniform(x0, x1 - s)), round(r.uniform(y0, y1 - s))), f)

# ---------- capa / instruções ----------
def capa(titulo, itens, dicas):
    img = pagina(); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, A4[0], mm(118)], fill=VERM)
    flocos_fundo(img, (0, 0, A4[0], mm(118)), BRANCO, n=22, seed=3)
    d.rectangle([0, mm(112), A4[0], mm(118)], fill=OURO)
    for i, cx in enumerate((mm(52), mm(105), mm(158))):
        colar(img, motivo([0, 1, 2][i], mm(38), VERM), cx, mm(40))
    texto_c(d, (A4[0] / 2, mm(72)), "PACK DE", inter(mm(5.2), 800), OURO_C)
    texto_c(d, (A4[0] / 2, mm(86)), "Lembrancinhas de Natal", bodoni(mm(13)), BRANCO)
    texto_c(d, (A4[0] / 2, mm(102)), titulo, inter(mm(5), 700), OURO_C)
    y = mm(128)
    d.text((mm(22), y), "O que tem neste pack", font=bodoni(mm(8)), fill=VERM_E); y += mm(14)
    for it in itens:
        d.ellipse([mm(23), y + mm(1.2), mm(27), y + mm(5.2)], fill=VERDE)
        d.text((mm(31), y), it, font=inter(mm(4.4), 600), fill=TINTA); y += mm(8)
    y += mm(6)
    d.text((mm(22), y), "Como imprimir e montar", font=bodoni(mm(8)), fill=VERM_E); y += mm(14)
    for k, it in enumerate(dicas, 1):
        d.text((mm(23), y), f"{k}.", font=inter(mm(4.2), 800), fill=VERDE)
        d.text((mm(31), y), it, font=inter(mm(4.2), 500), fill=TINTA); y += mm(7.6)
    y += mm(6)
    d.text((mm(22), y), "Legenda das linhas", font=inter(mm(4), 800), fill=TINTA); y += mm(10)
    d.line([(mm(22), y + mm(2.2)), (mm(42), y + mm(2.2))], fill=CINZA, width=5)
    d.text((mm(46), y), "linha contínua: recorte", font=inter(mm(3.8), 500), fill=TINTA)
    tracejado(d, (mm(110), y + mm(2.2)), (mm(130), y + mm(2.2)))
    d.text((mm(134), y), "linha tracejada: dobre", font=inter(mm(3.8), 500), fill=TINTA)
    rodape(img, "Uso pessoal e para presentear. Imprima quantas vezes quiser.")
    return img

DICAS = ["Imprima em tamanho real (100%), sem ajustar à página.",
         "Use papel 180 g a 240 g para tags, cartões e caixinhas.",
         "Toppers e rótulos também ficam ótimos em papel adesivo.",
         "Recorte nas linhas contínuas e dobre nas tracejadas.",
         "Use um furador para as tags e os enfeites de árvore."]

# ---------- peças do pack básico ----------
def tag(w, h, i, fundo):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    cor_fundo, cor_txt, cor_det = fundo
    c = h * .16
    forma = [(c, 0), (w, 0), (w, h), (c, h), (0, h - c), (0, c)]
    d.polygon(forma, fill=cor_fundo, outline=CINZA, width=4)
    d.ellipse([c * .55 - mm(2.6), h / 2 - mm(2.6), c * .55 + mm(2.6), h / 2 + mm(2.6)], fill=BRANCO, outline=CINZA, width=3)
    d.line([(c * 1.25, mm(4)), (c * 1.25, h - mm(4))], fill=cor_det, width=3)
    m = motivo(i, round(h * .5), cor_fundo); colar(img, m, c * 1.25 + (w - c * 1.25) * .23, h * .4)
    texto_c(d, (c * 1.25 + (w - c * 1.25) * .23, h * .82), "Feliz Natal", bodoni(round(h * .12)), cor_txt)
    x0 = c * 1.25 + (w - c * 1.25) * .48
    for k, rot in enumerate(("Para:", "De:")):
        y = h * (.36 + k * .3)
        d.text((x0, y), rot, font=inter(round(h * .1), 700), fill=cor_txt, anchor="ls")
        d.line([(x0 + h * .3, y), (w - mm(5), y)], fill=cor_det, width=3)
    return img

def folha_tags(var):
    img = pagina(); w, h = mm(88), mm(42)
    paleta = [(CREME, VERM_E, OURO), (VERM, BRANCO, OURO_C), (VERDE, BRANCO, OURO_C)] if var == 0 else [(BRANCO, VERDE_E, OURO), (VERDE, BRANCO, OURO_C), (VERM, BRANCO, OURO_C)]
    x0, y0 = (A4[0] - 2 * w - mm(8)) / 2, mm(16)
    for k in range(12):
        col, lin = k % 2, k // 2
        t = tag(w, h, k + var * 3, paleta[(k + lin) % 3])
        img.paste(t, (round(x0 + col * (w + mm(8))), round(y0 + lin * (h + mm(3.2)))), t)
    rodape(img, f"Tags de presente {var + 1}/2 · 12 tags · recorte na linha cinza e fure o círculo")
    return img

def postal_frente(w, h, i):
    img = Image.new("RGB", (w, h), [VERM, VERDE, CREME, VERM_E][i]); d = ImageDraw.Draw(img)
    claro = i != 2
    flocos_fundo(img, (0, 0, w, h), BRANCO if claro else VERDE, n=12, seed=10 + i, tam=(30, 70))
    d.rectangle([mm(5), mm(5), w - mm(5), h - mm(5)], outline=OURO_C if claro else OURO, width=6)
    colar(img, motivo([0, 3, 1, 2][i], round(h * .42), [VERM, VERDE, CREME, VERM_E][i]), w / 2, h * .36)
    texto_c(d, (w / 2, h * .68), "Feliz Natal", bodoni(round(w * .15)), BRANCO if claro else VERM_E)
    texto_c(d, (w / 2, h * .8), ["e um Ano Novo cheio de luz", "com amor e carinho", "boas festas!", "paz, amor e alegria"][i], inter(round(w * .052), 600), OURO_C if claro else VERDE)
    return img

def postal_verso(w, h, i):
    img = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(img)
    d.rectangle([mm(5), mm(5), w - mm(5), h - mm(5)], outline=OURO, width=4)
    colar(img, motivo([5, 6, 4, 2][i], mm(16)), w - mm(18), mm(18))
    d.text((mm(12), mm(14)), "Para:", font=inter(mm(4), 700), fill=VERM_E)
    d.line([(mm(28), mm(18.5)), (w - mm(30), mm(18.5))], fill=OURO, width=3)
    for k in range(5):
        y = mm(34) + k * mm(11)
        d.line([(mm(12), y), (w - mm(12), y)], fill=(225, 210, 185), width=3)
    d.text((w - mm(48), h - mm(18)), "De:", font=inter(mm(4), 700), fill=VERM_E)
    d.line([(w - mm(38), h - mm(13.5)), (w - mm(12), h - mm(13.5))], fill=OURO, width=3)
    return img

def folha_postais(verso):
    img = pagina(); w, h = mm(98), mm(138); d = ImageDraw.Draw(img)
    x0, y0 = (A4[0] - 2 * w - mm(4)) / 2, mm(8)
    for k in range(4):
        col, lin = k % 2, k // 2
        # no verso, inverte as colunas para casar com a frente ao imprimir frente e verso
        idx = (lin * 2 + (1 - col)) if verso else k
        p = postal_verso(w, h, idx) if verso else postal_frente(w, h, idx)
        x, y = round(x0 + col * (w + mm(4))), round(y0 + lin * (h + mm(4)))
        img.paste(p, (x, y)); d.rectangle([x, y, x + w, y + h], outline=CINZA, width=3)
    rodape(img, "Cartões de Natal · verso (imprima no outro lado da folha, virando pela borda maior)" if verso else "Cartões de Natal · frente · 4 cartões de 9,8 x 13,8 cm")
    return img

def folha_toppers():
    img = pagina(); d = ImageDraw.Draw(img); D = mm(44)
    x0, y0 = (A4[0] - 4 * D - 3 * mm(4)) / 2, mm(12)
    fundos = [CREME, VERM, VERDE, BRANCO]
    for k in range(20):
        col, lin = k % 4, k // 4
        cx, cy = x0 + col * (D + mm(4)) + D / 2, y0 + lin * (D + mm(13)) + D / 2
        f = fundos[(col + lin) % 4]
        d.ellipse([cx - D / 2, cy - D / 2, cx + D / 2, cy + D / 2], fill=f, outline=CINZA, width=4)
        d.ellipse([cx - D / 2 + mm(2.5), cy - D / 2 + mm(2.5), cx + D / 2 - mm(2.5), cy + D / 2 - mm(2.5)], outline=OURO if f in (CREME, BRANCO) else OURO_C, width=4)
        colar(img, motivo(k, round(D * .52), f), cx, cy - D * .08)
        texto_c(d, (cx, cy + D * .3), "Feliz Natal", bodoni(round(D * .11)), VERM_E if f in (CREME, BRANCO) else BRANCO)
    rodape(img, "Toppers para doces · 20 toppers de 4,4 cm · cole em palitos ou use papel adesivo")
    return img

def folha_rotulos():
    img = pagina(); d = ImageDraw.Draw(img); D = mm(62)
    x0, y0 = (A4[0] - 3 * D - 2 * mm(5)) / 2, mm(20)
    frases = ["Feliz Natal", "Boas Festas", "Com carinho"]
    for k in range(9):
        col, lin = k % 3, k // 3
        cx, cy = x0 + col * (D + mm(5)) + D / 2, y0 + lin * (D + mm(25)) + D / 2
        f = [VERM, CREME, VERDE][(col + lin) % 3]
        claro = f != CREME
        d.ellipse([cx - D / 2, cy - D / 2, cx + D / 2, cy + D / 2], fill=f, outline=CINZA, width=4)
        for a in range(0, 360, 15):
            x, y = cx + (D / 2 - mm(3.2)) * math.cos(math.radians(a)), cy + (D / 2 - mm(3.2)) * math.sin(math.radians(a))
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=OURO_C if claro else OURO)
        colar(img, motivo(k + 2, round(D * .4), f), cx, cy - D * .14)
        texto_c(d, (cx, cy + D * .17), frases[(k + lin) % 3], bodoni(round(D * .12)), BRANCO if claro else VERM_E)
        d.line([(cx - D * .26, cy + D * .33), (cx + D * .26, cy + D * .33)], fill=OURO_C if claro else OURO, width=3)
    rodape(img, "Rótulos redondos · 9 rótulos de 6,2 cm · escreva o nome na linha · ótimos em papel adesivo")
    return img

# ---------- peças extras do pack completo ----------
def caixinha(var):
    img = pagina(True); d = ImageDraw.Draw(img); s = mm(58)
    x0, y0 = (A4P[0] - 4 * s - mm(12)) / 2, mm(22) + s
    cor, cor2 = (VERM, VERDE) if var == 0 else (VERDE, VERM)
    faces = [(x0 + k * s, y0) for k in range(4)] + [(x0 + s, y0 - s), (x0 + s, y0 + s)]
    for k, (x, y) in enumerate(faces):
        d.rectangle([x, y, x + s, y + s], fill=cor if k in (0, 2, 4, 5) else CREME)
    # abas
    def aba(pts, cor_aba=OURO_C):
        d.polygon(pts, fill=cor_aba, outline=CINZA, width=4)
    t = mm(10)
    aba([(x0 + 4 * s, y0), (x0 + 4 * s + mm(10), y0 + t), (x0 + 4 * s + mm(10), y0 + s - t), (x0 + 4 * s, y0 + s)])
    for fx in (x0, x0 + 2 * s):
        aba([(fx, y0), (fx + t, y0 - mm(14)), (fx + s - t, y0 - mm(14)), (fx + s, y0)])
        aba([(fx, y0 + s), (fx + t, y0 + s + mm(14)), (fx + s - t, y0 + s + mm(14)), (fx + s, y0 + s)])
    aba([(x0 + s, y0 - s), (x0 + s + t, y0 - s - mm(14)), (x0 + 2 * s - t, y0 - s - mm(14)), (x0 + 2 * s, y0 - s)])
    aba([(x0 + s, y0 + 2 * s), (x0 + s + t, y0 + 2 * s + mm(14)), (x0 + 2 * s - t, y0 + 2 * s + mm(14)), (x0 + 2 * s, y0 + 2 * s)])
    # decoração
    for k, (x, y) in enumerate(faces):
        cx, cy = x + s / 2, y + s / 2
        if k == 1:
            colar(img, motivo(0 if var == 0 else 1, round(s * .5)), cx, cy - s * .08)
            texto_c(d, (cx, cy + s * .33), "Feliz Natal", bodoni(round(s * .14)), VERM_E)
        elif k == 3:
            texto_c(d, (cx, cy - s * .12), "Para:", inter(round(s * .09), 700), VERM_E)
            d.line([(x + s * .15, cy + s * .08), (x + s * .85, cy + s * .08)], fill=OURO, width=3)
            texto_c(d, (cx, cy + s * .24), "De:", inter(round(s * .09), 700), VERM_E)
            d.line([(x + s * .15, cy + s * .42), (x + s * .85, cy + s * .42)], fill=OURO, width=3)
        else:
            flocos_fundo(img, (x + mm(2), y + mm(2), x + s - mm(2), y + s - mm(2)), BRANCO, n=5, seed=k + var * 9, tam=(60, 120))
            colar(img, motivo([2, 3, 5, 4, 6, 2][k], round(s * .44), cor), cx, cy)
    # contorno de recorte e dobras
    contorno = Image.new("L", img.size, 0)
    for k, (x, y) in enumerate(faces):
        ImageDraw.Draw(contorno).rectangle([x, y, x + s, y + s], fill=255)
    borda = contorno.filter(ImageFilter.MaxFilter(5)).point(lambda v: 255 if v else 0)
    ext = Image.eval(borda, lambda v: v)
    d2 = ImageDraw.Draw(img)
    for k, (x, y) in enumerate(faces):
        for (a, b) in [((x, y), (x + s, y)), ((x, y + s), (x + s, y + s)), ((x, y), (x, y + s)), ((x + s, y), (x + s, y + s))]:
            interna = False
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            vizinhos = sum(1 for (fx, fy) in faces if fx - 2 <= mx <= fx + s + 2 and fy - 2 <= my <= fy + s + 2)
            if vizinhos > 1:
                tracejado(d2, a, b)
            else:
                abas_dobra = (a[1] == b[1] and (abs(x - x0) < 2 or abs(x - (x0 + 2 * s)) < 2 or abs(x - (x0 + s)) < 2)) or (abs(a[0] - (x0 + 4 * s)) < 2 and a[0] == b[0])
                if abas_dobra:
                    tracejado(d2, a, b)
                else:
                    d2.line([a, b], fill=CINZA, width=4)
    rodape(img, f"Caixinha para montar {var + 1}/2 · cubo de 5,8 cm · recorte as linhas contínuas, dobre as tracejadas e cole as abas douradas")
    return img

def folha_enfeites():
    img = pagina(); d = ImageDraw.Draw(img); D = mm(62)
    x0, y0 = (A4[0] - 3 * D - 2 * mm(4)) / 2, mm(14)
    for k in range(12):
        col, lin = k % 3, k // 3
        cx, cy = x0 + col * (D + mm(4)) + D / 2, y0 + lin * (D + mm(6)) + D / 2
        f = [VERM, VERDE, CREME, VERM_E][(k + lin) % 4]
        claro = f != CREME
        d.ellipse([cx - D / 2, cy - D / 2, cx + D / 2, cy + D / 2], fill=f, outline=CINZA, width=4)
        flocos_fundo(img, (cx - D * .35, cy - D * .35, cx + D * .35, cy + D * .35), BRANCO if claro else VERDE, n=4, seed=40 + k, tam=(50, 90))
        d.ellipse([cx - mm(2.4), cy - D / 2 + mm(3), cx + mm(2.4), cy - D / 2 + mm(7.8)], fill=BRANCO, outline=CINZA, width=3)
        colar(img, motivo(k, round(D * .44), f), cx, cy - D * .02)
        texto_c(d, (cx, cy + D * .32), "Natal 2026", bodoni(round(D * .1)), OURO_C if claro else VERM_E)
    rodape(img, "Enfeites de árvore · 12 enfeites de 6,2 cm · fure o círculo e passe uma fitinha")
    return img

def folha_bandeira(letras):
    img = pagina(); d = ImageDraw.Draw(img); w, h = mm(96), mm(128)
    x0, y0 = (A4[0] - 2 * w - mm(4)) / 2, mm(12)
    for k, L in enumerate(letras):
        col, lin = k % 2, k // 2
        x, y = x0 + col * (w + mm(4)), y0 + lin * (h + mm(10))
        f = [VERM, VERDE][(k + lin) % 2]
        aba = mm(10)
        d.rectangle([x, y, x + w, y + aba], fill=OURO_C)
        d.polygon([(x, y + aba), (x + w, y + aba), (x + w / 2, y + h)], fill=f)
        d.polygon([(x, y), (x + w, y), (x + w, y + aba), (x + w / 2, y + h), (x, y + aba)], outline=CINZA, width=4)
        tracejado(d, (x, y + aba), (x + w, y + aba))
        flocos_fundo(img, (x + w * .2, y + aba + mm(4), x + w * .8, y + h * .55), BRANCO, n=3, seed=60 + k, tam=(50, 90))
        if L == "*":
            colar(img, m_estrela(round(w * .42)), x + w / 2, y + h * .38)
        else:
            texto_c(d, (x + w / 2, y + h * .38), L, bodoni(mm(44)), BRANCO)
        d.ellipse([x + w / 2 - mm(3), y + h * .66, x + w / 2 + mm(3), y + h * .66 + mm(6)], fill=OURO_C)
    rodape(img, "Bandeirinha FELIZ NATAL · dobre a faixa dourada para trás e passe um barbante por dentro")
    return img

# ---------- montar PDFs ----------
BASICO = ["24 tags de presente (Para / De)", "4 cartões de Natal com verso para escrever",
          "20 toppers para doces", "9 rótulos redondos para potes e lembrancinhas"]
EXTRAS = ["2 caixinhas para montar (cubo de 5,8 cm)", "12 enfeites de árvore", "Bandeirinha FELIZ NATAL (12 peças)"]

def salvar(nome, paginas):
    rgb = [p.convert("RGB") for p in paginas]
    rgb[0].save(SAIDA / nome, save_all=True, append_images=rgb[1:], resolution=300, quality=88)
    for k, p in enumerate(rgb, 1):
        p.resize((p.width // 4, p.height // 4), Image.LANCZOS).save(PREV / f"{Path(nome).stem}_{k:02d}.jpg", quality=85)
    print(nome, len(rgb), "páginas")

if __name__ == "__main__":
    pastas(sys.argv[1], sys.argv[2])
    pecas_basico = [folha_tags(0), folha_tags(1), folha_postais(False), folha_postais(True), folha_toppers(), folha_rotulos()]
    pecas_extra = [caixinha(0), caixinha(1), folha_enfeites(), folha_bandeira("FELI"), folha_bandeira("Z*NA"), folha_bandeira("TAL*")]
    salvar("Pack_Lembrancinhas_Natal_Basico.pdf", [capa("Pack Básico", BASICO, DICAS)] + pecas_basico)
    salvar("Pack_Lembrancinhas_Natal_Completo.pdf", [capa("Pack Completo", BASICO + EXTRAS, DICAS)] + pecas_basico + pecas_extra)
