"""VSL horizontal 1920x1080 do Kit Brincadeiras de Natal em Família: fotos reais CC0 + páginas reais em 3D.
Uso: vsl.py saida.mp4 [--previa t1,t2,...]"""
import math, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont
import visual as VI
from visual import bodoni, inter, colar, folha3d, pagina, KIT, CART, CAL, PLAC, ATIV

V = Path(__file__).resolve().parent; FOT = V / "fotos"
FF = __import__("imageio_ffmpeg").get_ffmpeg_exe()
EMO = next((f for f in ("/System/Library/Fonts/Apple Color Emoji.ttc", "C:/Windows/Fonts/seguiemj.ttf", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf") if __import__("os").path.exists(f)), "C:/Windows/Fonts/seguiemj.ttf")
W, H, FPS, SR = 1920, 1080, 30, 44100
VERM, VERM_E, VERDE, VERDE_E, OURO, OURO_C, BRANCO = VI.VERM, VI.VERM_E, VI.VERDE, VI.VERDE_E, VI.OURO, VI.OURO_C, VI.BRANCO
AMAR = (255, 214, 90)

def cl(x): return max(0.0, min(1.0, x))
def ease(x): x = cl(x); return 1 - (1 - x) ** 3
def back(x): x = cl(x); c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

# ---------- tempos ----------
def ler(p):
    r = subprocess.run([FF, "-v", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
    return np.frombuffer(r.stdout, np.float32).copy()
FRASES = [l.strip() for l in (V / "roteiro.txt").read_text(encoding="utf-8").splitlines() if l.strip()]
NARR = [ler(V / "narr" / f"n{i}.mp3") for i in range(1, len(FRASES) + 1)]
GAP = .4; CENAS = []; t = .3
for i, a in enumerate(NARR):
    d = len(a) / SR; CENAS.append([t, t + d + GAP, t]); t += d + GAP
CENAS[0][0] = 0.0; TOTAL = t + 1.5; CENAS[-1][1] = TOTAL

# ---------- ativos ----------
def foto(n):
    im = Image.open(FOT / n).convert("RGB")
    im = ImageEnhance.Contrast(im).enhance(1.05); im = ImageEnhance.Color(im).enhance(1.08); return im
def cobrir(im, w, h):
    e = max(w / im.width, h / im.height); im = im.resize((round(im.width * e), round(im.height * e)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))
FUNDO_FOTO = {}
def fundo_foto(n, t, d, escuro=.0, lado=0):
    if n not in FUNDO_FOTO: FUNDO_FOTO[n] = cobrir(foto(n), int(W * 1.12), int(H * 1.12))
    im = FUNDO_FOTO[n]; z = 1 + .08 * t / max(d, 1); w, h = int(im.width / z), int(im.height / z)
    x = (im.width - w) // 2 + int(lado * 30 * t / max(d, 1)); y = (im.height - h) // 2
    b = im.crop((x, y, x + w, y + h)).resize((W, H), Image.BILINEAR).convert("RGBA")
    if escuro: b.alpha_composite(Image.new("RGBA", (W, H), (10, 4, 2, int(255 * escuro))))
    return b

BOKEH = cobrir(foto("luzes_00.jpg"), W // 4, H // 4).filter(ImageFilter.GaussianBlur(8)).resize((int(W * 1.1), int(H * 1.1)), Image.BICUBIC)
BOKEH = ImageEnhance.Brightness(BOKEH).enhance(.45)
def fundo_luz(t, cor=None):
    dx = int(40 + 40 * math.sin(t * .2)); b = BOKEH.crop((dx, 30, dx + W, 30 + H)).convert("RGBA")
    if cor: b.alpha_composite(Image.new("RGBA", (W, H), cor + (70,)))
    vg = Image.radial_gradient("L").resize((W, H)).point(lambda v: int(v * .7)); b.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (W, H), (0, 0, 0)).split(), vg)))
    return b

def grad_lateral(b, forca=.85, lado="esq"):
    x = np.linspace(0, 1, W)[None, :]; a = np.clip(1 - x / .62, 0, 1) ** 1.3 if lado == "esq" else np.clip((x - .38) / .62, 0, 1) ** 1.3
    a = np.repeat(a, H, 0) * forca * 255; b.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (W, H), (14, 6, 4)).split(), Image.fromarray(a.astype(np.uint8)))))

_EMO = {}
def emoji(ch, tam):
    if (ch, tam) not in _EMO:
        f = ImageFont.truetype(EMO, 160); c = Image.new("RGBA", (220, 220), (0, 0, 0, 0))
        ImageDraw.Draw(c).text((110, 110), ch, font=f, embedded_color=True, anchor="mm"); c = c.crop(c.getbbox())
        e = tam / max(c.size); _EMO[(ch, tam)] = c.resize((round(c.width * e), round(c.height * e)), Image.LANCZOS)
    return _EMO[(ch, tam)]

_T = {}
def txt(s, tam, cor=BRANCO, fonte="b", grad=None, sombra=True):
    k = (s, tam, cor, fonte, grad)
    if k in _T: return _T[k]
    f = bodoni(tam) if fonte == "b" else inter(tam, 800)
    bx = f.getbbox(s); w, h = bx[2] - bx[0] + 60, bx[3] - bx[1] + 60
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).text((30 - bx[0], 30 - bx[1]), s, font=f, fill=255)
    if grad:
        y = np.linspace(0, 1, h)[:, None, None]; g = np.array(grad[0]) * (1 - y) + np.array(grad[1]) * y
        fill = Image.fromarray(np.repeat(g, w, 1).astype(np.uint8))
    else: fill = Image.new("RGB", (w, h), cor)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); c.paste(fill, (0, 0), m)
    if sombra:
        s_ = Image.new("RGBA", (w, h), (0, 0, 0, 0)); s_.paste((0, 0, 0, 255), (4, 8), m.point(lambda v: int(v * .75))); s_ = s_.filter(ImageFilter.GaussianBlur(9)); s_.alpha_composite(c); c = s_
    _T[k] = c; return c

def pilula(s, tam, cor, tcor=BRANCO, pad=(34, 16)):
    k = ("p", s, tam, cor, tcor)
    if k in _T: return _T[k]
    f = inter(tam, 800); w, h = int(f.getlength(s) + 2 * pad[0]), tam + 2 * pad[1]
    c = Image.new("RGBA", (w + 40, h + 50), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    esc = tuple(int(v * .6) for v in cor)
    d.rounded_rectangle([20, 28, 20 + w, 28 + h], h / 2, fill=(0, 0, 0, 90)); c = c.filter(ImageFilter.GaussianBlur(8)); d = ImageDraw.Draw(c)
    d.rounded_rectangle([20, 18, 20 + w, 18 + h], h / 2, fill=esc + (255,)); d.rounded_rectangle([20, 10, 20 + w, 10 + h], h / 2, fill=cor + (255,))
    d.text((20 + w / 2, 10 + h / 2), s, font=f, fill=tcor + (255,), anchor="mm"); _T[k] = c; return c

def vidro(b, box, alfa=.5, r=34):
    x0, y0, x1, y1 = [int(v) for v in box]; reg = b.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(18))
    reg.alpha_composite(Image.new("RGBA", reg.size, (20, 10, 8, int(255 * alfa))))
    m = Image.new("L", reg.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, reg.width - 1, reg.height - 1], r, fill=255)
    b.paste(reg, (x0, y0), m); ImageDraw.Draw(b).rounded_rectangle(box, r, outline=(255, 230, 190, 70), width=2)

def preco3d(s, tam):
    k = ("preco", s, tam)
    if k in _T: return _T[k]
    f = inter(tam, 900); bx = f.getbbox(s); w, h = bx[2] - bx[0] + 80, bx[3] - bx[1] + 90
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).text((40 - bx[0], 30 - bx[1]), s, font=f, fill=255)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for k_ in range(18, 0, -1): c.paste((int(120 - k_ * 3), int(70 - k_ * 2), 10, 255), (0, k_), m)
    y = np.linspace(0, 1, h)[:, None, None]; g = np.array((255, 246, 200)) * (1 - y) + np.array((232, 160, 40)) * y
    c.paste(Image.fromarray(np.repeat(g, w, 1).astype(np.uint8)), (0, 0), m)
    gl = Image.new("RGBA", (w, h), (0, 0, 0, 0)); gl.paste((255, 190, 80, 255), (0, 0), m); gl = gl.filter(ImageFilter.GaussianBlur(30))
    gl.alpha_composite(c); _T[k] = gl; return gl

print("preparando folhas 3D...", flush=True)
def F(nome, n, alt, giro=0, ang=0): return folha3d(pagina(nome, n), alt, giro, ang)
CAPA_KIT = Image.open(V / "capas" / "Capa_Kit_Brincadeiras_de_Natal.jpg").convert("RGBA")
def capa3d(nome, alt, giro):
    im = Image.open(V / "capas" / f"{nome}.jpg").convert("RGB"); return folha3d(im, alt, giro, 0, espessura=10, brilho=True)
P3 = {
    "hero": [F(KIT, 3, 520, .5, -6), F(KIT, 10, 560, .3, 3), F(KIT, 26, 520, .45, 8)],
    "seis": [F(KIT, n, 430, 0, a) for n, a in ((3, -9), (10, -5), (15, -1), (19, 2), (22, 6), (26, 10))],
    "bingo": [F(KIT, 3, 700, .45, -5), F(KIT, 9, 560, -.4, 6)],
    "quiz": [F(KIT, 10, 700, .45, -5), F(KIT, 11, 560, -.4, 6)],
    "mimica": [F(KIT, 15, 640, .45, -6), F(KIT, 19, 640, -.45, 6)],
    "amigo": [F(KIT, 22, 640, .45, -6), F(KIT, 24, 640, -.45, 6)],
    "verdade": [F(KIT, 25, 640, .45, -6), F(KIT, 27, 640, -.45, 6)],
    "capa": capa3d("Capa_Kit_Brincadeiras_de_Natal", 640, .55),
    "extras": [capa3d(n, 380, g) for n, g in (("Capa_Cartinha_do_Papai_Noel", .5), ("Capa_Calendario_Contagem_Regressiva", .25), ("Capa_Plaquinhas_para_Fotos", -.25), ("Capa_Atividades_para_Criancas", -.5))],
    "completo": capa3d("Capa_Kit_Natal_Completo", 560, -.5),
}

def selo_garantia(r=200):
    s = Image.new("RGBA", (r * 2 + 40, r * 2 + 40), (0, 0, 0, 0)); d = ImageDraw.Draw(s); c = r + 20
    pts = [(c + (r if k % 2 == 0 else r * .9) * math.cos(math.radians(k * 7.5)), c + (r if k % 2 == 0 else r * .9) * math.sin(math.radians(k * 7.5))) for k in range(48)]
    d.polygon(pts, fill=OURO + (255,)); d.ellipse([c - r * .78, c - r * .78, c + r * .78, c + r * .78], fill=VERM + (255,), outline=OURO_C + (255,), width=6)
    d.text((c, c - r * .22), "7", font=inter(int(r * .7), 900), fill=OURO_C + (255,), anchor="mm")
    d.text((c, c + r * .32), "DIAS DE", font=inter(int(r * .15), 800), fill=BRANCO + (255,), anchor="mm"); d.text((c, c + r * .52), "GARANTIA", font=inter(int(r * .15), 800), fill=BRANCO + (255,), anchor="mm")
    return s
SELO = selo_garantia()

# ---------- legenda ----------
def pedacos(frase, n=7):
    ws = frase.split(); out = []; atual = []
    for w in ws:
        atual.append(w)
        if len(atual) >= n or w[-1] in ".?!:,":
            if len(atual) >= 3 or w[-1] in ".?!": out.append(" ".join(atual)); atual = []
    if atual: out.append(" ".join(atual))
    return out
LEG = []
for i, (a, b, ini) in enumerate(CENAS):
    ps = pedacos(FRASES[i]); voz = len(NARR[i]) / SR; tot = sum(len(p) for p in ps); t0 = ini
    for p in ps: d = voz * len(p) / tot; LEG.append((t0, t0 + d, p)); t0 += d
FLEG = inter(42, 700)
def legenda(b, t):
    for a, c, p in LEG:
        if a <= t < c:
            w = FLEG.getlength(p); x0 = W / 2 - w / 2 - 28; y0 = H - 118
            ov = Image.new("RGBA", (int(w + 56), 74), (0, 0, 0, 0)); ImageDraw.Draw(ov).rounded_rectangle([0, 0, ov.width - 1, 73], 20, fill=(0, 0, 0, 165))
            b.alpha_composite(ov, (int(x0), y0)); ImageDraw.Draw(b).text((W / 2, y0 + 37), p, font=FLEG, fill=(255, 255, 255, 255), anchor="mm"); return

# ---------- cenas ----------
def titulo_esq(b, t, l1, l2, sub=None, cor_sub=VERM, y=360):
    colar(b, txt(l1, 76), 120 + txt(l1, 76).width / 2 - 30, y, alfa=cl(t / .3))
    if l2: colar(b, txt(l2, 96, grad=((255, 240, 200), (232, 166, 50))), 120 + txt(l2, 96, grad=((255, 240, 200), (232, 166, 50))).width / 2 - 30, y + 105, esc=back((t - .2) / .35))
    if sub and t > .6: p = pilula(sub, 34, cor_sub); colar(b, p, 120 + p.width / 2 - 20, y + 230, esc=back((t - .6) / .3))

def c_gancho(t, d):
    b = fundo_foto("familia2_05.jpg", t, d, .1); grad_lateral(b, .9)
    colar(b, pilula("NOVIDADE DE NATAL", 30, VERDE), 300, 190, esc=back(t / .3))
    titulo_esq(b, t, "A ceia de Natal", "mais divertida", None, y=320)
    colar(b, txt("da sua família", 76), 120 + txt("da sua família", 76).width / 2 - 30, 530, alfa=cl((t - .4) / .3))
    if t > 1.2: p = pilula("6 BRINCADEIRAS PRONTAS PARA IMPRIMIR", 32, VERM); colar(b, p, 120 + p.width / 2 - 20, 650, esc=back((t - 1.2) / .3))
    if t > 4.6:
        u = (t - 4.6) / .4; s = preco3d("MENOS DE R$ 3", 64); colar(b, s, 120 + s.width / 2 - 20, 780, esc=back(u))
    for k, f in enumerate(P3["hero"]):
        u = (t - .5 - k * .25) / .6
        colar(b, f, 1440 + (k - 1) * 210, 560 + 26 * math.sin(t * 1.3 + k) + 500 * (1 - ease(u)), alfa=cl(u * 2))
    return b

def c_foto_texto(nome, l1, l2, sub=None, em=None, escuro=.15, cor=VERM):
    def f(t, d):
        b = fundo_foto(nome, t, d, escuro, lado=1); grad_lateral(b, .88)
        titulo_esq(b, t, l1, l2, sub, cor)
        if em: colar(b, emoji(em, 150), 1720, 220 + 12 * math.sin(t * 3), esc=back((t - .4) / .35), ang=-10)
        return b
    return f

def c_revela(t, d):
    b = fundo_luz(t, VERM_E)
    raios = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(raios)
    for k in range(18): a0 = t * 12 + k * 20; dr.pieslice([1300 - 1600, 540 - 1600, 1300 + 1600, 540 + 1600], a0, a0 + 8, fill=(255, 210, 140, 22))
    b.alpha_composite(raios.filter(ImageFilter.GaussianBlur(5)))
    colar(b, P3["capa"], 1300, 560 + 14 * math.sin(t * 1.4), esc=.6 + .4 * back(t / .6))
    colar(b, txt("Apresentamos o", 54, OURO_C), 520, 330, alfa=cl(t / .3))
    colar(b, txt("Kit Brincadeiras", 96, grad=((255, 240, 200), (232, 166, 50))), 520, 450, esc=back((t - .2) / .4))
    colar(b, txt("de Natal em Família", 76), 520, 560, esc=back((t - .4) / .4))
    if t > .9: colar(b, pilula("PDF PRONTO PARA IMPRIMIR", 32, VERDE), 520, 690, esc=back((t - .9) / .3))
    return b

def c_seis(t, d):
    b = fundo_luz(t, VERDE_E)
    colar(b, txt("6 jogos prontos", 92, grad=((255, 240, 200), (232, 166, 50))), W / 2, 150, esc=back(t / .35))
    nomes = ["Bingo", "Quiz", "Mímica", "Quem Sou Eu?", "Amigo Secreto", "Verdade ou Desafio"]
    for k, f in enumerate(P3["seis"]):
        u = (t - .3 - k * .28) / .45; x = 260 + k * 280; y = 600 + 12 * math.sin(t * 1.5 + k)
        colar(b, f, x, y + 400 * (1 - ease(u)), alfa=cl(u * 2))
        if u > .6: p = pilula(nomes[k], 26, [VERM, VERDE, (40, 80, 150)][k % 3]); colar(b, p, x, 905, esc=back((u - .6) / .5))
    return b

def c_jogo(chave, titulo, sub, em):
    def f(t, d):
        b = fundo_luz(t, VERM_E if chave in ("bingo", "mimica", "verdade") else VERDE_E)
        f1, f2 = P3[chave]; u1, u2 = ease(t / .5), ease((t - .25) / .5)
        colar(b, f2, 1500 + 300 * (1 - u2), 560 + 10 * math.sin(t * 1.2), alfa=cl(u2 * 2))
        colar(b, f1, 1120 + 400 * (1 - u1), 540 + 12 * math.sin(t * 1.4 + 1), alfa=cl(u1 * 2))
        tm = 92
        while txt(titulo, tm, grad=((255, 240, 200), (232, 166, 50))).width > 860: tm -= 4
        tt = txt(titulo, tm, grad=((255, 240, 200), (232, 166, 50))); colar(b, tt, 120 + tt.width / 2 - 30, 400, esc=back(t / .35))
        p = pilula(sub, 34, VERM if chave != "quiz" else VERDE); colar(b, p, 120 + p.width / 2 - 20, 540, esc=back((t - .4) / .3))
        colar(b, emoji(em, 130), 230, 220 + 10 * math.sin(t * 3), esc=back((t - .2) / .3), ang=-10)
        return b
    return f

def c_passos(t, d):
    b = fundo_foto("impressora_01.jpg", t, d, .55)
    colar(b, txt("Simples assim", 88, grad=((255, 240, 200), (232, 166, 50))), W / 2, 170, esc=back(t / .35))
    for k, (em, a, s) in enumerate((("📥", "1. Baixe", "o PDF no celular ou computador"), ("🖨️", "2. Imprima", "em casa ou na papelaria"), ("✂️", "3. Recorte", "e comece a brincar"))):
        u = (t - .4 - k * .9) / .4
        if u <= 0: continue
        x = 400 + k * 560; vidro(b, (x - 240, 330, x + 240, 820), .45)
        colar(b, emoji(em, 150), x, 460, esc=back(u)); colar(b, txt(a, 64), x, 610, alfa=cl(u * 2))
        lines = s.split(" ", 2) if len(s) > 22 else [s]
        ImageDraw.Draw(b).text((x, 700), s, font=inter(26, 600), fill=(255, 236, 210, 255), anchor="mm")
    if t > 3.4: colar(b, pilula("IMPRIMA QUANTAS VEZES QUISER", 34, VERM), W / 2, 900, esc=back((t - 3.4) / .3))
    return b

def c_usos(t, d):
    b = fundo_luz(t, VERDE_E)
    colar(b, txt("Para todo encontro de fim de ano", 72), W / 2, 150, esc=back(t / .35))
    for k, (n, rot) in enumerate((("mesa_01.jpg", "Ceia de Natal"), ("familia2_05.jpg", "Almoço em família"), ("gorro_09.jpg", "Confraternizações"))):
        u = (t - .3 - k * .5) / .45
        if u <= 0: continue
        fo = foto(n)
        if n == "gorro_09.jpg": fo = fo.crop((int(fo.width * .2), 0, int(fo.width * .72), int(fo.height * .95)))
        im = cobrir(fo, 500, 360)
        f3 = folha3d(im, 360, [.35, 0, -.35][k], [-4, 0, 4][k], espessura=4)
        x = 420 + k * 540; colar(b, f3, x, 540 + 300 * (1 - ease(u)) + 8 * math.sin(t * 1.3 + k), alfa=cl(u * 2))
        if u > .7: colar(b, pilula(rot, 32, [VERM, VERDE, (40, 80, 150)][k]), x, 790, esc=back((u - .7) / .4))
    return b

def c_completo(t, d):
    b = fundo_luz(t, VERM_E)
    colar(b, txt("Quer o kit completo?", 80, grad=((255, 240, 200), (232, 166, 50))), W / 2, 130, esc=back(t / .35))
    nomes = ["Cartinha do Papai Noel", "Contagem Regressiva", "Plaquinhas para Fotos", "Atividades para Crianças"]
    for k, f in enumerate(P3["extras"]):
        u = (t - 1.5 - k * 1.3) / .45; x = 300 + k * 440
        colar(b, f, x, 520 + 300 * (1 - ease(u)) + 10 * math.sin(t * 1.3 + k), alfa=cl(u * 2))
        if u > .6: colar(b, pilula(nomes[k], 26, [VERDE, VERDE, (40, 80, 150), VERDE][k]), x, 790, esc=back((u - .6) / .4))
    if t > 1.0: colar(b, pilula("KIT NATAL COMPLETO POR R$ 10", 40, VERM, pad=(40, 20)), W / 2, 920, esc=back((t - 1.0) / .3))
    return b

def c_preco(t, d):
    b = fundo_luz(t, VERM_E)
    raios = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(raios)
    for k in range(18): a0 = t * 18 + k * 20; dr.pieslice([W / 2 - 1600, 560 - 1600, W / 2 + 1600, 560 + 1600], a0, a0 + 8, fill=(255, 210, 140, 26))
    b.alpha_composite(raios.filter(ImageFilter.GaussianBlur(5)))
    colar(b, P3["capa"], 360, 560 + 12 * math.sin(t * 1.4), esc=.75)
    colar(b, txt("Tudo isso por apenas", 64), 1180, 300, alfa=cl(t / .3))
    u = (t - .8) / .5
    if u > 0: colar(b, preco3d("R$ 2,99", 230), 1180, 540, esc=1.6 - .6 * back(u))
    if t > 4.2: colar(b, pilula("PAGAMENTO ÚNICO", 40, VERDE, pad=(40, 20)), 1180, 800, esc=back((t - 4.2) / .3))
    return b

def c_garantia(t, d):
    b = fundo_foto("criancas_02.jpg", t, d, .2, lado=-1); grad_lateral(b, .9)
    colar(b, txt("Acesso imediato", 92, grad=((255, 240, 200), (232, 166, 50))), 120 + txt("Acesso imediato", 92, grad=((255, 240, 200), (232, 166, 50))).width / 2 - 30, 330, esc=back(t / .35))
    colar(b, txt("assim que o pagamento é confirmado", 46), 120 + txt("assim que o pagamento é confirmado", 46).width / 2 - 30, 440, alfa=cl((t - .3) / .3))
    u = (t - 3.0) / .5
    if u > 0:
        colar(b, SELO, 270, 700, esc=back(u) * .6, ang=6 * math.sin(t * 1.5))
        tx = txt("ou o seu dinheiro de volta", 46); colar(b, tx, 440 + tx.width / 2, 700, alfa=cl(u * 2))
    return b

def c_cta(t, d):
    b = fundo_foto("familia_00.jpg", t, d, .45)
    colar(b, txt("Garanta agora o seu kit", 96, grad=((255, 240, 200), (232, 166, 50))), W / 2, 260, esc=back(t / .35))
    colar(b, txt("e faça desta a ceia mais divertida do ano", 50), W / 2, 380, alfa=cl((t - .3) / .3))
    pu = 1 + .05 * math.sin(t * 8) ** 2
    colar(b, pilula("QUERO MEU KIT POR R$ 2,99", 56, VERDE, pad=(60, 30)), W / 2, 600, esc=back((t - .5) / .4) * pu)
    if t > 1.2: colar(b, emoji("👇", 140), W / 2, 820 + 22 * math.sin(t * 6))
    if t > d - .6: b.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * ease((t - d + .6) / .6)))))
    return b

FUN = [c_gancho,
       c_foto_texto("familia_02.jpg", "Presta atenção", "nos próximos minutos", "VOU TE MOSTRAR COMO", "👀"),
       c_foto_texto("celular_04.jpg", "Depois da ceia...", "cada um no celular", None, "📱", .2),
       c_foto_texto("criancas_00.jpg", "E a noite especial", "passa em branco", "CRIANÇAS ENTEDIADAS, ADULTOS SEM ASSUNTO", "😴", .25),
       c_revela, c_seis,
       c_jogo("bingo", "Bingo de Natal", "12 CARTELAS + 30 FICHAS", "🎄"),
       c_jogo("quiz", "Quiz de Natal", "40 PERGUNTAS COM RESPOSTA", "🧠"),
       c_jogo("mimica", "Mímica e Quem Sou Eu?", "30 + 24 CARTAS", "🎭"),
       c_jogo("amigo", "Amigo Secreto", "PAPEIZINHOS + LISTAS DE DESEJOS", "🎁"),
       c_jogo("verdade", "Verdade ou Desafio", "30 CARTAS PARA A FAMÍLIA", "😂"),
       c_passos, c_usos, c_completo, c_preco, c_garantia, c_cta]
assert len(FUN) == len(FRASES)

def quadro(tg):
    k = next((i for i, c in enumerate(CENAS) if tg < c[1]), len(CENAS) - 1); a, b_, _ = CENAS[k]; t = tg - a
    img = FUN[k](t, b_ - a)
    # transição: desfoque + zoom
    for c in [x[0] for x in CENAS[1:]]:
        if c - .14 <= tg < c + .18:
            u = (tg - (c - .14)) / .32; s = math.sin(math.pi * u)
            z = 1 + .08 * s; w, h = W / z, H / z
            img = img.transform((W, H), Image.EXTENT, ((W - w) / 2, (H - h) / 2, (W + w) / 2, (H + h) / 2), Image.BILINEAR).filter(ImageFilter.GaussianBlur(14 * s))
    legenda(img, tg)
    return img.convert("RGB")

def audio(saida):
    n = int(TOTAL * SR) + SR; voz = np.zeros(n, np.float32)
    def aj(a, db): m = np.abs(a) > 1e-4; r = np.sqrt(np.mean(a[m] ** 2)) if m.any() else 1; return a * (10 ** (db / 20) / max(r, 1e-6))
    for i, a in enumerate(NARR): p = int(CENAS[i][2] * SR); s = aj(a, -16); voz[p:p + len(s)] += s[:n - p]
    # trilha natalina suave: sinos + baixo + pad
    r = np.random.default_rng(3); tr = np.zeros(n, np.float32); bpm = 96; bt = 60 / bpm
    prog = [(261.63, 329.63, 392.0), (220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (196.0, 246.94, 293.66)]
    mel = [784, 659, 698, 784, 880, 784, 659, 587]
    for k in range(int(TOTAL / bt) + 2):
        p = int(k * bt * SR)
        if p >= n: break
        ac = prog[(k // 4) % 4]; m = min(n - p, int(bt * SR)); x = np.arange(m) / SR
        if k % 4 == 0:
            mm_ = min(n - p, int(4 * bt * SR)); xx = np.arange(mm_) / SR
            for f in ac: tr[p:p + mm_] += .12 * np.sin(2 * np.pi * f * xx) * (1 - np.exp(-xx * 3)) * np.exp(-xx * .5)
        tr[p:p + m] += .35 * np.sin(2 * np.pi * ac[0] / 2 * x) * np.exp(-x * 4)
        if k % 2 == 0:
            f = mel[(k // 2) % 8]; mm_ = min(n - p, int(1.2 * SR)); xx = np.arange(mm_) / SR
            tr[p:p + mm_] += .16 * (np.sin(2 * np.pi * f * xx) + .4 * np.sin(2 * np.pi * f * 2.76 * xx) + .2 * np.sin(2 * np.pi * f * 5.4 * xx)) * np.exp(-xx * 3.5)
        q = p + int(bt / 2 * SR); mm_ = min(n - q, int(.05 * SR))
        if mm_ > 0: tr[q:q + mm_] += .08 * r.standard_normal(mm_).astype(np.float32) * np.exp(-np.arange(mm_) / SR * 70)
    tr = aj(tr, -24)
    at = np.convolve((np.abs(voz) > 1e-4).astype(np.float32), np.ones(SR // 5) / (SR // 5), "same"); tr *= 1 - .4 * np.clip(at * 2, 0, 1)
    sfx = np.zeros(n, np.float32)
    for c in [x[0] for x in CENAS[1:]]:
        p = int((c - .2) * SR); m = int(.4 * SR); x = np.arange(m) / SR
        w = np.convolve(r.standard_normal(m).astype(np.float32), np.ones(24) / 24, "same") * np.sin(np.pi * x / .4) ** 2; sfx[p:p + m] += w[:n - p]
    for t0 in (CENAS[4][0] + .2, CENAS[14][0] + 1.0, CENAS[15][0] + 3.0):
        p = int(t0 * SR); m = int(1.5 * SR); x = np.arange(m) / SR
        sfx[p:p + m] += 1.2 * (np.sin(2 * np.pi * 1318 * x) + .5 * np.sin(2 * np.pi * 1976 * x)) * np.exp(-x * 3)
    sfx = aj(sfx, -28)
    mix = voz + tr + sfx; mix /= max(1.0, np.abs(mix).max() / .95); tmp = V / "mix.f32"; mix.astype(np.float32).tofile(tmp)
    subprocess.run([FF, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(tmp), "-af", "loudnorm=I=-14:TP=-1.2:LRA=9", "-ar", str(SR), "-ac", "2", str(saida)], check=True)

if __name__ == "__main__":
    out = sys.argv[1]
    if len(sys.argv) > 2 and sys.argv[2] == "--previa":
        ts = [float(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 else [(c[0] + c[1]) / 2 + .8 for c in CENAS]
        ims = [quadro(t).resize((480, 270)) for t in ts]; c = Image.new("RGB", (480 * 4, 270 * math.ceil(len(ims) / 4)))
        for i, im in enumerate(ims): c.paste(im, ((i % 4) * 480, (i // 4) * 270))
        c.save(V / "previa.jpg", quality=85); print(f"{TOTAL:.1f}s"); sys.exit()
    wav = V / "audio.wav"; audio(wav)
    enc = subprocess.Popen([FF, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", str(wav),
                            "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
    nf = int(TOTAL * FPS)
    for f in range(nf):
        enc.stdin.write(quadro(f / FPS).tobytes())
        if f % 300 == 0: print(f"{f}/{nf}", flush=True)
    enc.stdin.close(); enc.wait(); print("ok", out)
