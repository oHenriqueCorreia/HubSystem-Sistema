"""Vídeo da página do Pack de Lembrancinhas de Natal. Uso: video.py test x.jpg capa | video.py render x.mp4 capa"""
import subprocess, sys, wave
from pathlib import Path
RAIZ = Path(__file__).resolve().parent
sys.path.insert(0, str(RAIZ))
from estilo import *  # noqa
NARR = Path(sys.argv[4])
PREV = RAIZ.parent / "previas"
FF = __import__("imageio_ffmpeg").get_ffmpeg_exe()
FPS, SR = 30, 48000
G, G_ESC = (28, 146, 78), (16, 100, 52)
OURO = (206, 150, 60)
R = ROSA
CAPA_ARQ = sys.argv[3]

def ler(c):
    cmd = [FF, "-v", "error", "-i", str(c), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()

def ajustar(a, db):
    return a * (10 ** (db / 20) / (float(np.sqrt(np.mean(a ** 2))) or 1e-6))

narr = {i: ler(NARR / f"n{i}.mp3") for i in range(1, len(list(NARR.glob("n*.mp3"))) + 1)}
dn = {i: len(a) / SR for i, a in narr.items()}
def pg(n):
    return PREV / f"Pack_Lembrancinhas_Natal_Basico_{n:02d}.jpg"

VARIANTES = {
    "v1": [
        dict(n=1, tipo="icone", clima=R, linhas=["Pare de gastar com", "lembrancinha pronta!"], dest={"gastar": R, "pronta": R}, icone="💸", selo=("Caro demais", R, ROSA_ESC, "×")),
        dict(n=2, tipo="capa", clima=G, linhas=["Imprima tudo", "em casa."], dest={"imprima": G, "casa": G}, selo=("PDF para imprimir", G, G_ESC, "✓"), foto="CAPA"),
        dict(n=3, tipo="capa", clima=G, linhas=["24 tags de presente", "com Para e De."], dest={"24": G, "tags": G}, selo=("24 tags", R, ROSA_ESC, "✓"), foto=pg(2)),
        dict(n=4, tipo="capa", clima=G, linhas=["Cartões de Natal e", "toppers para doces."], dest={"cartões": G, "toppers": G}, selo=("20 toppers", G, G_ESC, "✓"), foto=pg(6)),
        dict(n=5, tipo="capa", clima=G, linhas=["E ainda rótulos para", "os seus potinhos!"], dest={"rótulos": G, "potinhos": G}, selo=("9 rótulos", R, ROSA_ESC, "✓"), foto=pg(7)),
        dict(n=6, tipo="fim", clima=G, linhas=["Tudo isso por", "apenas R$ 4,99."], dest={"r$": G, "4,99": G}),
    ],
    "v2": [
        dict(n=1, tipo="icone", clima=R, linhas=["Lembrancinha para a", "família e a turma?"], dest={"lembrancinha": R, "família": R, "turma": R}, icone="🤔", selo=None),
        dict(n=2, tipo="capa", clima=G, linhas=["Imprima, recorte e", "monte. Fica lindo!"], dest={"imprima": G, "recorte": G, "lindo": G}, selo=("Fica lindo", G, G_ESC, "✓"), foto=pg(4)),
        dict(n=3, tipo="capa", clima=G, linhas=["Imprima quantas", "vezes quiser."], dest={"quantas": G, "quiser": G}, selo=("Sem limite", R, ROSA_ESC, "✓"), foto=pg(3)),
        dict(n=4, tipo="icone", clima=G, linhas=["Comprou,", "recebeu na hora!"], dest={"hora": G, "recebeu": G}, icone="📲", selo=("Acesso imediato", G, G_ESC, "✓")),
        dict(n=5, tipo="fim", clima=G, linhas=["Garanta o seu por", "apenas R$ 4,99."], dest={"r$": G, "4,99": G}),
    ],
}
CENAS = VARIANTES[sys.argv[5]]
t = 0.0
for c in CENAS:
    c["dur"] = dn[c["n"]] + (1.0 if c["tipo"] == "fim" else .25)
    c["ini"], t = t, t + c["dur"]
    c["txt"] = Texto(c["linhas"], c["dest"], tam=72, y=150)
    c["ic"] = emoji(c["icone"], 300) if c.get("icone") else None
    s = c.get("selo")
    c["pl"] = pilula(s[0], s[1], s[2], tam=50, marca=s[3]) if s else None
    s2 = c.get("selo2")
    c["pl2"] = pilula(s2[0], s2[1], s2[2], tam=50, marca=s2[3], angulo=3) if s2 else None
    if c.get("foto"):
        _f = Image.open(CAPA_ARQ if c["foto"] == "CAPA" else c["foto"]).convert("RGB")
        _lw = 820 if c["foto"] == "CAPA" else 700
        _f = _f.resize((_lw, round(_f.height * _lw / _f.width)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 50, 2))
        c["CG"] = quadro_arredondado(_f, borda=10, raio=36)
        c["CGS"] = sombra(c["CG"].size, raio=36)[0]
TOTAL = t
NF = round(TOTAL * FPS)
BASES = {R: fundo_base(R), G: fundo_base(G)}
amb = Ambiente()
capa = Image.open(CAPA_ARQ).convert("RGB")
_g = capa.resize((740, round(capa.height * 740 / capa.width)), Image.LANCZOS)
CG = quadro_arredondado(_g, borda=10, raio=40)
CGS, _ = sombra(CG.size, raio=40)
_p = capa.resize((540, round(capa.height * 540 / capa.width)), Image.LANCZOS)
CP = quadro_arredondado(_p, borda=9, raio=34)
CPS, _ = sombra(CP.size, raio=34)
BOTAO = botao("Quero o meu pack", G, G_ESC, larg=880, alt=160, tam=60)
DEDO = emoji("👆", 170)

def colar(img, cam, cx, cy, e):
    if e <= .02:
        return
    w, h = max(1, round(cam.width * e)), max(1, round(cam.height * e))
    img.alpha_composite(cam.resize((w, h), Image.BILINEAR), (round(cx - w / 2), round(cy - h / 2)))

def icone(img, c, tc, cy=1000):
    cor = c["clima"]
    br = Image.new("RGBA", (760, 760), (0, 0, 0, 0))
    ImageDraw.Draw(br).ellipse([150, 150, 610, 610], fill=cor + (70,))
    br = br.filter(ImageFilter.GaussianBlur(70))
    d = ImageDraw.Draw(br)
    for k in (0, 1):
        f = (tc * .7 + k * .5) % 1
        r = 170 + f * 190
        d.ellipse([380 - r, 380 - r, 380 + r, 380 + r], outline=cor + (int(120 * (1 - f)),), width=4)
    img.alpha_composite(br, (W // 2 - 380, cy - 380))
    s = Image.new("RGBA", (420, 90), (0, 0, 0, 0))
    ImageDraw.Draw(s).ellipse([40, 20, 380, 70], fill=(40, 30, 20, 60))
    img.alpha_composite(s.filter(ImageFilter.GaussianBlur(14)), (W // 2 - 210, cy + 190))
    colar(img, c["ic"], W / 2, cy + math.sin(tc * 2.2) * 14, back(tc / .38))
    if c.get("pl2") is not None:
        if tc > .9:
            colar(img, c["pl"], W / 2 - 40, cy + 330, back((tc - .9) / .3))
        if tc > 1.6:
            colar(img, c["pl2"], W / 2 + 60, cy + 470, back((tc - 1.6) / .3))
    elif c["pl"] is not None and tc > .5:
        colar(img, c["pl"], W / 2, cy + 370, back((tc - .5) / .3))

def quadro(i):
    tg = i / FPS
    c = next(x for x in reversed(CENAS) if tg >= x["ini"] - 1e-6)
    j = CENAS.index(c)
    tc = tg - c["ini"]
    ant = CENAS[j - 1]["clima"] if j else c["clima"]
    mis = min(1, tc / .4)
    base = BASES[c["clima"]] if ant == c["clima"] or mis >= 1 else (BASES[ant] * (1 - mis) + BASES[c["clima"]] * mis).astype(np.uint8)
    img = Image.fromarray(base).convert("RGBA")
    amb.desenhar(img, tg, c["clima"])
    if c["tipo"] == "icone":
        icone(img, c, tc)
    elif c["tipo"] == "capa":
        cy = 1060
        e = back(tc / .4)
        cg, cgs = c.get("CG", CG), c.get("CGS", CGS)
        z = 1 + .03 * min(1, tc / c["dur"])
        colar(img, cgs, W / 2, cy, e * z)
        colar(img, cg, W / 2, cy + math.sin(tc * 2) * 6, e * z)
        if tc > .45:
            colar(img, c["pl"], W / 2 + 230, cy - cg.height / 2 + 10, back((tc - .45) / .3))
    else:
        cy = 700
        e = back(tc / .35)
        colar(img, CPS, W / 2, cy, e)
        colar(img, CP, W / 2, cy + math.sin(tc * 2) * 5, e)
        by = 1330
        if tc > .25:
            colar(img, BOTAO, W / 2, by, back((tc - .25) / .3) * (1 + .025 * math.sin(tc * 7)))
        if tc > .7:
            colar(img, DEDO, W / 2 + 270, by + 160 + abs(math.sin((tc - .7) * 4.2)) * 34, back((tc - .7) / .25))
        if tc > .4:
            ImageDraw.Draw(img).text((W / 2, 1150), "Pagamento único · Acesso imediato", font=fonte(44, 800), fill=TINTA + (255,), anchor="mm")
    c["txt"].desenhar(img, tc)
    resto = c["dur"] - tc
    forca = 1 - tc / .16 if (tc < .16 and j) else (1 - resto / .12 if (resto < .12 and j < len(CENAS) - 1) else 0)
    saida = img.convert("RGB")
    if forca > 0:
        z = 1 + .05 * forca
        w, h = round(W / z), round(H / z)
        x, y = (W - w) // 2, (H - h) // 2
        saida = saida.crop((x, y, x + w, y + h)).resize((W, H), Image.BILINEAR).filter(ImageFilter.GaussianBlur(16 * forca))
    return saida

def audio():
    n = int(TOTAL * SR) + SR
    voz = np.zeros(n, np.float32)
    for c in CENAS:
        p = int((c["ini"] + .05) * SR)
        s = ajustar(narr[c["n"]], -16)
        voz[p:p + len(s)] += s[:n - p]
    # trilha natalina suave: acordes em Dó maior com sininho
    notas = [(130.81, 261.63, 329.63), (110.0, 220.0, 261.63), (87.31, 174.61, 220.0), (98.0, 196.0, 246.94)]
    tr = np.zeros(n, np.float32)
    dur = 2.0
    for b in range(int(TOTAL / dur) + 2):
        ini = int(b * dur * SR)
        m = min(n - ini, int((dur + 1.0) * SR))
        if m <= 0:
            break
        x = np.arange(m) / SR
        env = np.minimum(1, x / .4) * np.minimum(1, (dur + 1.0 - x) / .9)
        som = sum(np.sin(2 * np.pi * f * x) + .25 * np.sin(4 * np.pi * f * x + .4) for f in notas[b % 4])
        tr[ini:ini + m] += (som * env).astype(np.float32)
        for k, f in enumerate((1046.5, 1318.5, 1568.0, 1318.5)):
            p = ini + int(k * .5 * SR)
            mm = min(n - p, int(.9 * SR))
            if mm > 0:
                xx = np.arange(mm) / SR
                tr[p:p + mm] += (.5 * np.sin(2 * np.pi * f * xx) * np.exp(-xx * 6)).astype(np.float32)
    tr = ajustar(tr, -21)
    at = np.convolve((np.abs(voz) > 1e-4).astype(np.float32), np.ones(SR // 5) / (SR // 5), "same")
    tr *= 1 - .6 * np.clip(at * 2.2, 0, 1)
    sfx = np.zeros(n, np.float32)
    rng = np.random.default_rng(3)
    def pos(s, tv, g):
        p = int(tv * SR)
        m = min(len(s), n - p)
        if p >= 0 and m > 0:
            sfx[p:p + m] += (s[:m] * g).astype(np.float32)
    m = int(.3 * SR)
    ru = np.cumsum(rng.standard_normal(m)) * .02
    ru -= np.convolve(ru, np.ones(220) / 220, "same")
    wh = ru * np.sin(np.pi * np.arange(m) / m) ** 2
    wh /= np.max(np.abs(wh))
    x = np.arange(int(.1 * SR)) / SR
    pop = np.sin(2 * np.pi * (620 - 2600 * x) * x) * np.exp(-x * 38)
    x = np.arange(int(.7 * SR)) / SR
    ding = (np.sin(2 * np.pi * 1320 * x) + .5 * np.sin(2 * np.pi * 1980 * x)) * np.exp(-x * 7) / 1.5
    for j, c in enumerate(CENAS):
        if j:
            pos(wh, c["ini"] - .14, .13)
        pos(pop, c["ini"] + .1, .16)
        if c.get("selo") or c["tipo"] in ("capa", "fim"):
            pos(ding, c["ini"] + (.9 if c.get("selo2") else .5), .09)
        if c.get("selo2"):
            pos(ding, c["ini"] + 1.6, .09)
    f = (voz + tr + sfx)[:int(TOTAL * SR)]
    cau = int(.5 * SR)
    f[-cau:] *= np.linspace(1, 0, cau)
    return f * min(1, .95 / max(1e-6, float(np.max(np.abs(f)))))

if sys.argv[1] == "test":
    cel = [quadro(round((c["ini"] + c["dur"] * .8) * FPS)).resize((270, 480), Image.LANCZOS) for c in CENAS]
    fl = Image.new("RGB", (len(cel) * 270, 480))
    for i, q in enumerate(cel):
        fl.paste(q, (i * 270, 0))
    fl.save(sys.argv[2], quality=90)
    print(f"total {TOTAL:.2f}s")
else:
    sd = Path(sys.argv[2])
    tmp, wv = sd.with_suffix(".mudo.mp4"), sd.with_suffix(".wav")
    p = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(tmp)], stdin=subprocess.PIPE)
    for i in range(NF):
        p.stdin.write(quadro(i).tobytes())
    p.stdin.close(); p.wait()
    a = audio()
    with wave.open(str(wv), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes())
    subprocess.run([FF, "-v", "error", "-y", "-i", str(tmp), "-i", str(wv), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                    "-af", "loudnorm=I=-14:TP=-1:LRA=9,aresample=48000", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(sd)], check=True)
    tmp.unlink(); wv.unlink()
    print("pronto", sd.name, f"{TOTAL:.2f}s")
