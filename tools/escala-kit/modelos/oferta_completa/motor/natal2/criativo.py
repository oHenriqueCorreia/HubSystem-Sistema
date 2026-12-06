"""Criativo vertical 1080x1920 no modelo da VSL da página (Kit Brincadeiras de Natal).
Mesmo miolo, cenas e voz da VSL; muda o gancho (4 primeiras falas) e o fechamento (CTA para "Saiba mais").
Uso: criativo.py c1|c2|c3 saida.mp4 [--previa t1,t2,...]"""
import math, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageFont
import visual as VI
from visual import bodoni, inter, colar, folha3d, pagina, KIT

V = Path(__file__).resolve().parent; FOT = V / "fotos"; CN = V / "criativos" / "narr"
FF = __import__("imageio_ffmpeg").get_ffmpeg_exe()
EMO = next((f for f in ("/System/Library/Fonts/Apple Color Emoji.ttc", "C:/Windows/Fonts/seguiemj.ttf", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf") if __import__("os").path.exists(f)), "C:/Windows/Fonts/seguiemj.ttf")
W, H, FPS, SR = 1080, 1920, 30, 44100
VERM, VERM_E, VERDE, VERDE_E, OURO, OURO_C, BRANCO = VI.VERM, VI.VERM_E, VI.VERDE, VI.VERDE_E, VI.OURO, VI.OURO_C, VI.BRANCO
AZUL = (40, 80, 150); GRAD = ((255, 240, 200), (232, 166, 50))
VAR = sys.argv[1]

def cl(x): return max(0.0, min(1.0, x))
def ease(x): x = cl(x); return 1 - (1 - x) ** 3
def back(x): x = cl(x); c = 1.7; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

# ---------- falas ----------
CORPO = [l.strip() for l in (V / "roteiro.txt").read_text(encoding="utf-8").splitlines() if l.strip()]
CTA_TXT = "Então não deixa a sua ceia passar em branco. Toca em Saiba Mais e garante agora o seu kit, por dois e noventa e nove."
GANCHOS = {
    "c1": (CORPO[:4], [V / "narr" / f"n{i}.mp3" for i in range(1, 5)]),
    "c2": (["Depois da ceia de Natal, cada um vai pro seu celular? Esse ano pode ser diferente.",
            "Com seis brincadeiras prontas pra imprimir, a família inteira brinca junto. E custa menos de três reais.",
            "Porque todo ano é a mesma coisa. A família se reúne, a comida fica pronta, e a conversa acaba rapidinho.",
            "As crianças ficam entediadas, os adultos ficam sem assunto, e a noite especial passa sem ninguém perceber."],
           [CN / f"c2_{i}.mp3" for i in range(1, 5)]),
    "c3": (["Bingo, quiz, mímica e amigo secreto de Natal. Tudo pronto pra imprimir, por menos de três reais.",
            "Fica até o final, porque eu vou te mostrar cada uma das seis brincadeiras.",
            "Sabe aquela ceia em que, depois de comer, cada um vai pro seu celular?",
            "Com este kit, a noite que era pra ser especial vira a noite mais divertida do ano."],
           [CN / f"c3_{i}.mp3" for i in range(1, 5)]),
}
FRASES = GANCHOS[VAR][0] + CORPO[4:16] + [CTA_TXT]
ARQS = GANCHOS[VAR][1] + [V / "narr" / f"n{i}.mp3" for i in range(5, 17)] + [CN / "cta.mp3"]

def ler(p):
    r = subprocess.run([FF, "-v", "error", "-i", str(p), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
    return np.frombuffer(r.stdout, np.float32).copy()
NARR = [ler(p) for p in ARQS]
GAP = .4; CENAS = []; t = .3
for a in NARR:
    d = len(a) / SR; CENAS.append([t, t + d + GAP, t]); t += d + GAP
CENAS[0][0] = 0.0; TOTAL = t + 1.5; CENAS[-1][1] = TOTAL

# ---------- fundos ----------
def foto(n):
    im = Image.open(FOT / n).convert("RGB")
    im = ImageEnhance.Contrast(im).enhance(1.05); return ImageEnhance.Color(im).enhance(1.08)
def cobrir(im, w, h):
    e = max(w / im.width, h / im.height); im = im.resize((round(im.width * e), round(im.height * e)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2; return im.crop((x, y, x + w, y + h))

def escurecer(b, a): b.alpha_composite(Image.new("RGBA", b.size, (12, 5, 3, int(255 * a))))
def grad_vert(b, topo=.9, base=.85, meio=.25):
    y = np.linspace(0, 1, H)[:, None]
    a = np.maximum(np.clip(1 - y / .42, 0, 1) ** 1.2 * topo, np.clip((y - .70) / .30, 0, 1) ** 1.2 * base); a = np.maximum(a, meio)
    a = np.repeat(a, W, 1) * 255; b.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (W, H), (14, 6, 4)).split(), Image.fromarray(a.astype(np.uint8)))))

_FT = {}
def fundo_cheio(n, t, d):
    """foto em tela cheia (só para fotos em pé)."""
    if n not in _FT: _FT[n] = cobrir(foto(n), int(W * 1.1), int(H * 1.1))
    im = _FT[n]; z = 1 + .07 * t / max(d, 1); w, h = int(im.width / z), int(im.height / z)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h)).resize((W, H), Image.BILINEAR).convert("RGBA")

_FB = {}
def fundo_card(n, t, d, cy=1020, esc_esc=.55):
    """foto deitada: fundo desfocado da própria foto + quadro nítido no meio, com zoom lento."""
    if n not in _FB:
        f = foto(n); bg = cobrir(f, W // 4, H // 4).filter(ImageFilter.GaussianBlur(6)).resize((W, H), Image.BICUBIC)
        _FB[n] = (bg, f)
    bg, f = _FB[n]; b = bg.convert("RGBA"); escurecer(b, esc_esc)
    cw, ch = 980, 654; z = 1 + .08 * t / max(d, 1)
    im = cobrir(f, int(cw * 1.1), int(ch * 1.1)); w, h = int(im.width / z), int(im.height / z)
    im = im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width + w) // 2, (im.height + h) // 2)).resize((cw, ch), Image.BILINEAR).convert("RGBA")
    m = Image.new("L", (cw, ch), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, cw - 1, ch - 1], 40, fill=255); im.putalpha(m)
    sh = Image.new("RGBA", (cw + 160, ch + 160), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([80, 100, 80 + cw, 100 + ch], 40, fill=(0, 0, 0, 170))
    b.alpha_composite(sh.filter(ImageFilter.GaussianBlur(30)), (W // 2 - cw // 2 - 80, cy - ch // 2 - 80))
    b.alpha_composite(im, (W // 2 - cw // 2, cy - ch // 2))
    ImageDraw.Draw(b).rounded_rectangle([W // 2 - cw // 2, cy - ch // 2, W // 2 + cw // 2, cy + ch // 2], 40, outline=(255, 230, 190, 120), width=3)
    return b

BOKEH = cobrir(foto("luzes_00.jpg"), W // 4, H // 4).filter(ImageFilter.GaussianBlur(8)).resize((int(W * 1.1), int(H * 1.1)), Image.BICUBIC)
BOKEH = ImageEnhance.Brightness(BOKEH).enhance(.45)
VIG = Image.radial_gradient("L").resize((W, H)).point(lambda v: int(v * .7))
def fundo_luz(t, cor=None):
    dy = int(50 + 50 * math.sin(t * .2)); b = BOKEH.crop((50, dy, 50 + W, dy + H)).convert("RGBA")
    if cor: b.alpha_composite(Image.new("RGBA", (W, H), cor + (70,)))
    b.alpha_composite(Image.merge("RGBA", (*Image.new("RGB", (W, H), (0, 0, 0)).split(), VIG))); return b

# ---------- peças ----------
_EMO = {}
def emoji(ch, tam):
    if (ch, tam) not in _EMO:
        f = ImageFont.truetype(EMO, 160); c = Image.new("RGBA", (220, 220), (0, 0, 0, 0))
        ImageDraw.Draw(c).text((110, 110), ch, font=f, embedded_color=True, anchor="mm"); c = c.crop(c.getbbox())
        e = tam / max(c.size); _EMO[(ch, tam)] = c.resize((round(c.width * e), round(c.height * e)), Image.LANCZOS)
    return _EMO[(ch, tam)]

_T = {}
def txt(s, tam, cor=BRANCO, fonte="b", grad=None, sombra=True, maxw=980):
    k = (s, tam, cor, fonte, grad, maxw)
    if k in _T: return _T[k]
    while True:
        f = bodoni(tam) if fonte == "b" else inter(tam, 800); bx = f.getbbox(s)
        if bx[2] - bx[0] <= maxw or tam < 30: break
        tam -= 3
    w, h = bx[2] - bx[0] + 60, bx[3] - bx[1] + 60
    m = Image.new("L", (w, h), 0); ImageDraw.Draw(m).text((30 - bx[0], 30 - bx[1]), s, font=f, fill=255)
    if grad:
        y = np.linspace(0, 1, h)[:, None, None]; g = np.array(grad[0]) * (1 - y) + np.array(grad[1]) * y
        fill = Image.fromarray(np.repeat(g, w, 1).astype(np.uint8))
    else: fill = Image.new("RGB", (w, h), cor)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); c.paste(fill, (0, 0), m)
    if sombra:
        s_ = Image.new("RGBA", (w, h), (0, 0, 0, 0)); s_.paste((0, 0, 0, 255), (4, 8), m.point(lambda v: int(v * .8))); s_ = s_.filter(ImageFilter.GaussianBlur(9)); s_.alpha_composite(c); c = s_
    _T[k] = c; return c

def pilula(s, tam, cor, tcor=BRANCO, pad=(34, 16), maxw=980):
    k = ("p", s, tam, cor, tcor, pad)
    if k in _T: return _T[k]
    while inter(tam, 800).getlength(s) + 2 * pad[0] > maxw and tam > 18: tam -= 2
    f = inter(tam, 800); w, h = int(f.getlength(s) + 2 * pad[0]), tam + 2 * pad[1]
    c = Image.new("RGBA", (w + 40, h + 50), (0, 0, 0, 0)); d = ImageDraw.Draw(c); esc = tuple(int(v * .6) for v in cor)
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
    for k_ in range(16, 0, -1): c.paste((int(120 - k_ * 3), int(70 - k_ * 2), 10, 255), (0, k_), m)
    y = np.linspace(0, 1, h)[:, None, None]; g = np.array((255, 246, 200)) * (1 - y) + np.array((232, 160, 40)) * y
    c.paste(Image.fromarray(np.repeat(g, w, 1).astype(np.uint8)), (0, 0), m)
    gl = Image.new("RGBA", (w, h), (0, 0, 0, 0)); gl.paste((255, 190, 80, 255), (0, 0), m); gl = gl.filter(ImageFilter.GaussianBlur(30))
    gl.alpha_composite(c); _T[k] = gl; return gl

print("preparando folhas 3D...", flush=True)
def F(n, alt, giro=0, ang=0): return folha3d(pagina(KIT, n), alt, giro, ang)
def capa3d(nome, alt, giro):
    im = Image.open(V / "capas" / f"{nome}.jpg").convert("RGB"); return folha3d(im, alt, giro, 0, espessura=10, brilho=True)
P3 = {
    "hero": [F(3, 400, .5, -7), F(10, 440, .2, 2), F(26, 400, .45, 9)],
    "seis": [F(n, 330, 0, a) for n, a in ((3, -6), (10, -2), (15, 3), (19, -3), (22, 2), (26, 6))],
    "bingo": [F(3, 720, .35, -4), F(9, 580, -.4, 6)],
    "quiz": [F(10, 720, .35, -4), F(11, 580, -.4, 6)],
    "mimica": [F(15, 680, .35, -5), F(19, 640, -.4, 6)],
    "amigo": [F(22, 680, .35, -5), F(24, 640, -.4, 6)],
    "verdade": [F(25, 680, .35, -5), F(27, 640, -.4, 6)],
    "capa": capa3d("Capa_Kit_Brincadeiras_de_Natal", 620, .4),
    "extras": [capa3d(n, 300, g) for n, g in (("Capa_Cartinha_do_Papai_Noel", .3), ("Capa_Calendario_Contagem_Regressiva", -.3), ("Capa_Plaquinhas_para_Fotos", .3), ("Capa_Atividades_para_Criancas", -.3))],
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
def pedacos(frase, n=5):
    out, atual = [], []
    for w in frase.split():
        atual.append(w)
        if len(atual) >= n or w[-1] in ".?!:,":
            if len(atual) >= 3 or w[-1] in ".?!": out.append(" ".join(atual)); atual = []
    if atual: out.append(" ".join(atual))
    return out
LEG = []
for i, (a, b, ini) in enumerate(CENAS):
    ps = pedacos(FRASES[i]); voz = len(NARR[i]) / SR; tot = sum(len(p) for p in ps); t0 = ini
    for p in ps: d = voz * len(p) / tot; LEG.append((t0, t0 + d, p)); t0 += d
LEG_Y = 1455
def legenda(b, t):
    for a, c, p in LEG:
        if a <= t < c:
            tam = 50
            while inter(tam, 800).getlength(p) > 940: tam -= 2
            f = inter(tam, 800); w = f.getlength(p)
            ov = Image.new("RGBA", (int(w + 60), 86), (0, 0, 0, 0)); ImageDraw.Draw(ov).rounded_rectangle([0, 0, ov.width - 1, 85], 24, fill=(0, 0, 0, 175))
            b.alpha_composite(ov, (int(W / 2 - ov.width / 2), LEG_Y - 43)); ImageDraw.Draw(b).text((W / 2, LEG_Y), p, font=f, fill=(255, 255, 255, 255), anchor="mm"); return

# ---------- cenas ----------
def titulos(b, t, l1, l2=None, l3=None, y=420):
    if l1: colar(b, txt(l1, 80), W / 2, y, alfa=cl(t / .3))
    if l2: colar(b, txt(l2, 100, grad=GRAD), W / 2, y + 112, esc=back((t - .2) / .35))
    if l3: colar(b, txt(l3, 80), W / 2, y + 224, alfa=cl((t - .4) / .3))

def c_gancho(fundo, topo, l1, l2, l3, pil, preco_t, cor_topo=VERDE):
    def f(t, d):
        if fundo is None: b = fundo_luz(t, VERM_E)
        elif fundo == "familia2_05.jpg": b = fundo_cheio(fundo, t, d)
        else: b = fundo_card(fundo, t, d, cy=1100, esc_esc=.5)
        grad_vert(b, .92, .7, .1 if fundo else 0)
        colar(b, pilula(topo, 30, cor_topo), W / 2, 290, esc=back(t / .3))
        titulos(b, t, l1, l2, l3, y=410)
        if t > 1.2: colar(b, pilula(pil, 32, VERM), W / 2, 760 if l3 else 650, esc=back((t - 1.2) / .3))
        if fundo is None or fundo == "familia2_05.jpg":
            for k, fo in enumerate(P3["hero"]):
                u = (t - .5 - k * .25) / .6
                colar(b, fo, W / 2 + (k - 1) * 290, 1170 + 22 * math.sin(t * 1.3 + k) + 600 * (1 - ease(u)), alfa=cl(u * 2))
        if t > preco_t:
            s = preco3d("MENOS DE R$ 3", 80); colar(b, s, W / 2, 870, esc=back((t - preco_t) / .4))
        return b
    return f

def c_foto_texto(nome, l1, l2, sub=None, em=None, cor=VERM):
    def f(t, d):
        b = fundo_card(nome, t, d, cy=1040); grad_vert(b, .9, .6, 0)
        titulos(b, t, l1, l2, None, y=440)
        if sub and t > .6: colar(b, pilula(sub, 30, cor), W / 2, 1420 - 80, esc=back((t - .6) / .3))
        if em: colar(b, emoji(em, 130), W / 2, 285 + 10 * math.sin(t * 3), esc=back((t - .3) / .35), ang=-8)
        return b
    return f

def raios(b, cx, cy, t, vel=12, a=22):
    r_ = Image.new("RGBA", (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(r_)
    for k in range(18): a0 = t * vel + k * 20; dr.pieslice([cx - 1800, cy - 1800, cx + 1800, cy + 1800], a0, a0 + 8, fill=(255, 210, 140, a))
    b.alpha_composite(r_.filter(ImageFilter.GaussianBlur(5)))

def c_revela(t, d):
    b = fundo_luz(t, VERM_E); raios(b, W // 2, 1060, t)
    colar(b, txt("Apresentamos o", 56, OURO_C), W / 2, 300, alfa=cl(t / .3))
    colar(b, txt("Kit Brincadeiras", 104, grad=GRAD), W / 2, 410, esc=back((t - .2) / .4))
    colar(b, txt("de Natal em Família", 78), W / 2, 520, esc=back((t - .4) / .4))
    if t > .9: colar(b, pilula("PDF PRONTO PARA IMPRIMIR", 32, VERDE), W / 2, 640, esc=back((t - .9) / .3))
    colar(b, P3["capa"], W / 2, 1050 + 14 * math.sin(t * 1.4), esc=.6 + .4 * back(t / .6))
    return b

def c_seis(t, d):
    b = fundo_luz(t, VERDE_E)
    colar(b, txt("6 jogos prontos", 100, grad=GRAD), W / 2, 310, esc=back(t / .35))
    nomes = ["Bingo", "Quiz", "Mímica", "Quem Sou Eu?", "Amigo Secreto", "Verdade ou Desafio"]
    for k, fo in enumerate(P3["seis"]):
        u = (t - .3 - k * .28) / .45; x = 190 + (k % 3) * 350; y = 640 + (k // 3) * 450 + 10 * math.sin(t * 1.5 + k)
        colar(b, fo, x, y + 500 * (1 - ease(u)), alfa=cl(u * 2))
        if u > .6: colar(b, pilula(nomes[k], 24, [VERM, VERDE, AZUL][k % 3], maxw=330), x, 640 + (k // 3) * 450 + 215, esc=back((u - .6) / .5))
    return b

def c_jogo(chave, titulo, sub, em):
    def f(t, d):
        b = fundo_luz(t, VERM_E if chave in ("bingo", "mimica", "verdade") else VERDE_E)
        f1, f2 = P3[chave]; u1, u2 = ease(t / .5), ease((t - .25) / .5)
        colar(b, emoji(em, 120), W / 2, 280 + 10 * math.sin(t * 3), esc=back((t - .2) / .3), ang=-8)
        colar(b, txt(titulo, 96, grad=GRAD), W / 2, 420, esc=back(t / .35))
        colar(b, pilula(sub, 32, VERM if chave != "quiz" else VERDE), W / 2, 545, esc=back((t - .4) / .3))
        colar(b, f2, 720 + 300 * (1 - u2), 1030 + 10 * math.sin(t * 1.2), alfa=cl(u2 * 2))
        colar(b, f1, 420 - 300 * (1 - u1), 1000 + 12 * math.sin(t * 1.4 + 1), alfa=cl(u1 * 2))
        return b
    return f

def c_passos(t, d):
    b = fundo_card("impressora_01.jpg", t, d, cy=960, esc_esc=.7); escurecer(b, .55)
    colar(b, txt("Simples assim", 100, grad=GRAD), W / 2, 310, esc=back(t / .35))
    for k, (em, a, s) in enumerate((("📥", "1. Baixe", "o PDF no celular ou computador"), ("🖨️", "2. Imprima", "em casa ou na papelaria"), ("✂️", "3. Recorte", "e comece a brincar"))):
        u = (t - .4 - k * .9) / .4
        if u <= 0: continue
        y = 560 + k * 250; vidro(b, (70, y - 105, W - 70, y + 105), .5)
        colar(b, emoji(em, 130), 190, y, esc=back(u))
        tx = txt(a, 66); colar(b, tx, 300 + tx.width / 2 - 30, y - 35, alfa=cl(u * 2))
        ImageDraw.Draw(b).text((300, y + 40), s, font=inter(32, 600), fill=(255, 236, 210, 255), anchor="lm")
    if t > 3.4: colar(b, pilula("IMPRIMA QUANTAS VEZES QUISER", 34, VERM), W / 2, 1310, esc=back((t - 3.4) / .3))
    return b

USOS = []
for n, rot in (("mesa_01.jpg", "Ceia de Natal"), ("familia2_05.jpg", "Almoço em família"), ("gorro_09.jpg", "Confraternizações")):
    fo = foto(n)
    if n == "familia2_05.jpg": fo = fo.crop((0, int(fo.height * .15), fo.width, int(fo.height * .62)))
    USOS.append((folha3d(cobrir(fo, 700, 300), 300, 0, 0, espessura=4), rot))
def c_usos(t, d):
    b = fundo_luz(t, VERDE_E)
    colar(b, txt("Para todo encontro", 92, grad=GRAD), W / 2, 290, esc=back(t / .35))
    colar(b, txt("de fim de ano", 72), W / 2, 395, alfa=cl((t - .2) / .3))
    for k, (f3, rot) in enumerate(USOS):
        u = (t - .3 - k * .5) / .45
        if u <= 0: continue
        x = W / 2 + [-40, 40, -40][k]; y = 630 + k * 300
        colar(b, f3, x + 400 * (1 - ease(u)) * (1 if k % 2 else -1), y + 6 * math.sin(t * 1.3 + k), alfa=cl(u * 2), ang=[-2, 2, -2][k])
        if u > .7: colar(b, pilula(rot, 32, [VERM, VERDE, AZUL][k]), x + [200, -200, 200][k], y + 118, esc=back((u - .7) / .4))
    return b

def c_completo(t, d):
    b = fundo_luz(t, VERM_E)
    colar(b, txt("Quer o kit completo?", 92, grad=GRAD), W / 2, 300, esc=back(t / .35))
    if t > 1.0: colar(b, pilula("KIT NATAL COMPLETO POR R$ 10", 38, VERM, pad=(40, 20)), W / 2, 430, esc=back((t - 1.0) / .3))
    nomes = ["Cartinha do Papai Noel", "Contagem Regressiva", "Plaquinhas para Fotos", "Atividades para Crianças"]
    for k, fo in enumerate(P3["extras"]):
        u = (t - 1.5 - k * 1.3) / .45; x = 290 + (k % 2) * 500; y = 730 + (k // 2) * 410
        colar(b, fo, x, y + 400 * (1 - ease(u)) + 8 * math.sin(t * 1.3 + k), alfa=cl(u * 2))
        if u > .6: colar(b, pilula(nomes[k], 24, [VERDE, VERDE, AZUL, VERDE][k], maxw=460), x, y + 190, esc=back((u - .6) / .4))
    return b

def c_preco(t, d):
    b = fundo_luz(t, VERM_E); raios(b, W // 2, 640, t, 18, 26)
    colar(b, txt("Tudo isso por apenas", 70), W / 2, 330, alfa=cl(t / .3))
    u = (t - .8) / .5
    if u > 0: colar(b, preco3d("R$ 2,99", 210), W / 2, 560, esc=1.5 - .5 * back(u))
    if t > 4.0: colar(b, pilula("PAGAMENTO ÚNICO", 40, VERDE, pad=(40, 20)), W / 2, 760, esc=back((t - 4.0) / .3))
    colar(b, P3["capa"], W / 2, 1110 + 12 * math.sin(t * 1.4), esc=.68)
    return b

def c_garantia(t, d):
    b = fundo_card("criancas_02.jpg", t, d, cy=1110, esc_esc=.6); grad_vert(b, .9, .6, 0)
    colar(b, txt("Acesso imediato", 100, grad=GRAD), W / 2, 330, esc=back(t / .35))
    colar(b, txt("assim que o pagamento é confirmado", 48), W / 2, 440, alfa=cl((t - .3) / .3))
    u = (t - 3.0) / .5
    if u > 0:
        colar(b, SELO, W / 2, 1000, esc=back(u) * .75, ang=6 * math.sin(t * 1.5))
        colar(b, pilula("OU O SEU DINHEIRO DE VOLTA", 34, VERM), W / 2, 1290, esc=back(u))
    return b

def c_cta(t, d):
    b = fundo_card("familia_00.jpg", t, d, cy=1180, esc_esc=.55); grad_vert(b, .92, .5, .15)
    colar(b, txt("Garanta agora", 100, grad=GRAD), W / 2, 330, esc=back(t / .35))
    colar(b, txt("o seu kit de Natal", 84, grad=GRAD), W / 2, 440, esc=back((t - .15) / .35))
    colar(b, txt("a ceia mais divertida do ano", 54), W / 2, 545, alfa=cl((t - .3) / .3))
    pu = 1 + .05 * math.sin(t * 8) ** 2
    colar(b, pilula("QUERO MEU KIT POR R$ 2,99", 46, VERDE, pad=(50, 28)), W / 2, 720, esc=back((t - .5) / .4) * pu)
    if t > 1.2: colar(b, pilula("TOQUE EM SAIBA MAIS", 32, VERM), W / 2, 1330, esc=back((t - 1.2) / .3))
    if t > 1.4: colar(b, emoji("👇", 110), W / 2 + 300, 1330 + 18 * math.sin(t * 6))
    if t > d - .6: b.alpha_composite(Image.new("RGBA", (W, H), (0, 0, 0, int(255 * ease((t - d + .6) / .6)))))
    return b

HOOK = {
    "c1": [c_gancho("familia2_05.jpg", "NOVIDADE DE NATAL", "A ceia de Natal", "mais divertida", "da sua família", "6 BRINCADEIRAS PRONTAS PARA IMPRIMIR", 4.6),
           c_foto_texto("familia_02.jpg", "Presta atenção", "nos próximos minutos", "VOU TE MOSTRAR COMO", "👀"),
           c_foto_texto("celular_04.jpg", "Depois da ceia...", "cada um no celular", None, "📱"),
           c_foto_texto("criancas_00.jpg", "E a noite especial", "passa em branco", "CRIANÇAS ENTEDIADAS, ADULTOS SEM ASSUNTO", "😴")],
    "c2": [c_gancho("celular_04.jpg", "NATAL EM FAMÍLIA", "Depois da ceia,", "cada um no celular?", None, "ESTE ANO PODE SER DIFERENTE", 99, VERM),
           c_gancho(None, "NOVIDADE DE NATAL", "6 brincadeiras", "prontas para imprimir", "para a família toda", "TODO MUNDO BRINCANDO JUNTO", 3.0),
           c_foto_texto("mesa_01.jpg", "A família se reúne...", "e a conversa acaba", None, "🍽️"),
           c_foto_texto("criancas_00.jpg", "E a noite especial", "passa em branco", "CRIANÇAS ENTEDIADAS, ADULTOS SEM ASSUNTO", "😴")],
    "c3": [c_gancho(None, "NOVIDADE DE NATAL", "Bingo, Quiz, Mímica", "e Amigo Secreto", "de Natal", "TUDO PRONTO PARA IMPRIMIR", 4.0),
           c_foto_texto("familia_02.jpg", "Fica até o final", "e veja as 6 brincadeiras", None, "👀"),
           c_foto_texto("celular_04.jpg", "Depois de comer...", "cada um no celular?", None, "📱"),
           c_foto_texto("risada_03.jpg", "A noite mais divertida", "do ano", "COM ESTE KIT", "🎉", VERDE)],
}
FUN = HOOK[VAR] + [c_revela, c_seis,
       c_jogo("bingo", "Bingo de Natal", "12 CARTELAS + 30 FICHAS", "🎄"),
       c_jogo("quiz", "Quiz de Natal", "40 PERGUNTAS COM RESPOSTA", "🧠"),
       c_jogo("mimica", "Mímica e Quem Sou Eu?", "30 + 24 CARTAS", "🎭"),
       c_jogo("amigo", "Amigo Secreto", "PAPEIZINHOS + LISTAS DE DESEJOS", "🎁"),
       c_jogo("verdade", "Verdade ou Desafio", "30 CARTAS PARA A FAMÍLIA", "😂"),
       c_passos, c_usos, c_completo, c_preco, c_garantia, c_cta]
assert len(FUN) == len(FRASES) == len(NARR)

def quadro(tg):
    k = next((i for i, c in enumerate(CENAS) if tg < c[1]), len(CENAS) - 1); a, b_, _ = CENAS[k]; t = tg - a
    img = FUN[k](t, b_ - a)
    for c in [x[0] for x in CENAS[1:]]:
        if c - .14 <= tg < c + .18:
            u = (tg - (c - .14)) / .32; s = math.sin(math.pi * u); z = 1 + .08 * s; w, h = W / z, H / z
            img = img.transform((W, H), Image.EXTENT, ((W - w) / 2, (H - h) / 2, (W + w) / 2, (H + h) / 2), Image.BILINEAR).filter(ImageFilter.GaussianBlur(14 * s))
    legenda(img, tg)
    return img.convert("RGB")

def audio(saida):
    n = int(TOTAL * SR) + SR; voz = np.zeros(n, np.float32)
    def aj(a, db): m = np.abs(a) > 1e-4; r = np.sqrt(np.mean(a[m] ** 2)) if m.any() else 1; return a * (10 ** (db / 20) / max(r, 1e-6))
    for i, a in enumerate(NARR): p = int(CENAS[i][2] * SR); s = aj(a, -16); voz[p:p + len(s)] += s[:n - p]
    r = np.random.default_rng(3); tr = np.zeros(n, np.float32); bt = 60 / 96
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
    mix = voz + tr + sfx; mix /= max(1.0, np.abs(mix).max() / .95); tmp = V / f"mix_{VAR}.f32"; mix.astype(np.float32).tofile(tmp)
    subprocess.run([FF, "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(tmp), "-af", "loudnorm=I=-14:TP=-1.2:LRA=9", "-ar", str(SR), "-ac", "2", str(saida)], check=True)
    tmp.unlink()

if __name__ == "__main__":
    out = sys.argv[2]
    if len(sys.argv) > 3 and sys.argv[3] == "--previa":
        ts = [float(x) for x in sys.argv[4].split(",")] if len(sys.argv) > 4 else [(c[0] + c[1]) / 2 + .8 for c in CENAS]
        ims = [quadro(t).resize((270, 480)) for t in ts]; cols = 9; c = Image.new("RGB", (270 * cols, 480 * math.ceil(len(ims) / cols)))
        for i, im in enumerate(ims): c.paste(im, ((i % cols) * 270, (i // cols) * 480))
        c.save(out, quality=85); print(f"{TOTAL:.1f}s"); sys.exit()
    wav = V / f"audio_{VAR}.wav"; audio(wav)
    enc = subprocess.Popen([FF, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", str(wav),
                            "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-shortest", out], stdin=subprocess.PIPE)
    nf = int(TOTAL * FPS)
    for f in range(nf):
        enc.stdin.write(quadro(f / FPS).tobytes())
        if f % 300 == 0: print(f"{f}/{nf}", flush=True)
    enc.stdin.close(); enc.wait(); wav.unlink(); print("ok", out)
