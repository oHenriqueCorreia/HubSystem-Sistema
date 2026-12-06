"""2 criativos em imagem 1080x1920, estilo motion premium. Uso: criativo_imagem.py capa_produto previas saida_dir"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from estilo import *  # noqa
G, G_ESC = (28, 146, 78), (16, 100, 52)
VERM, VERM_ESC = ROSA, ROSA_ESC
CAPA, PREV, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])

def base(cor, seed=11, centro=(W / 2, 860)):
    img = Image.fromarray(fundo_base(cor)).convert("RGBA")
    amb = Ambiente(seed)
    amb.part = [p for p in amb.part if not (90 < p[1] < 330 or 1440 < p[1] < 1640)]
    amb.desenhar(img, 0.0, cor, centro=centro)
    return img

def moldura(foto, larg, raio=40, borda=10):
    f = foto.resize((larg, round(foto.height * larg / foto.width)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 50, 2))
    q = quadro_arredondado(f, borda=borda, raio=raio)
    s, folga = sombra(q.size, raio=raio)
    return q, s, folga

def preco_e_botao(img, topo, texto_botao):
    d = ImageDraw.Draw(img)
    d.text((W / 2, topo + 62), "Só R$ 4,99", font=fonte(118, 800), fill=TINTA + (255,), anchor="mm")
    b = botao(texto_botao, G, G_ESC, larg=820, alt=132, tam=54)
    img.alpha_composite(b, ((W - b.width) // 2, topo + 92))
    d.text((W / 2, topo + 92 + b.height - 6), "Pagamento único · Acesso imediato", font=fonte(36, 700), fill=(90, 90, 96, 255), anchor="mm")
    return topo + 92 + b.height + 20

# ---------- Imagem 1: capa do produto ----------
img = base(G)
Texto(["Lembrancinhas de Natal", "por menos de R$ 5"], {"natal": G, "r$": VERM, "5": VERM}, tam=72, y=280).desenhar(img, 99)
q, s, folga = moldura(Image.open(CAPA).convert("RGB").crop((0, 160, 1080, 742)), 960)
x, y = (W - q.width) // 2, 520
img.alpha_composite(s, (x - folga, y - folga)); img.alpha_composite(q, (x, y))
img.alpha_composite(emoji("🎄", 170).rotate(10, resample=Image.BICUBIC, expand=True), (x + q.width - 120, y - 110))
p1 = pilula("24 tags", VERM, VERM_ESC, tam=44, angulo=-4, marca="✓"); img.alpha_composite(p1, (0, y + q.height - 90))
p2 = pilula("20 toppers", G, G_ESC, tam=44, angulo=3, marca="✓"); img.alpha_composite(p2, (W - p2.width, y + q.height - 20))
fim = preco_e_botao(img, y + q.height + 150, "Quero o meu pack")
img.convert("RGB").save(OUT / "Natal_Criativo_Imagem_1.jpg", quality=95, subsampling=0)
print("img1 fim y≈", fim)

# ---------- Imagem 2: páginas reais em leque ----------
img = base(VERM, seed=5, centro=(W / 2, 900))
Texto(["Imprima, recorte e", "monte em casa."], {"imprima": VERM, "recorte": VERM, "monte": G, "casa": G}, tam=72, y=120).desenhar(img, 99)
folhas = [("Pack_Lembrancinhas_Natal_Basico_02.jpg", -9, 300, 750), ("Pack_Lembrancinhas_Natal_Basico_06.jpg", 8, 780, 750), ("Pack_Lembrancinhas_Natal_Basico_04.jpg", 0, 540, 710)]
for arq, ang, cx, cy in folhas:
    q, s, folga = moldura(Image.open(PREV / arq).convert("RGB"), 470, raio=26, borda=8)
    camada = Image.new("RGBA", (q.width + folga * 2, q.height + folga * 2), (0, 0, 0, 0))
    camada.alpha_composite(s); camada.alpha_composite(q, (folga, folga))
    camada = camada.rotate(ang, resample=Image.BICUBIC, expand=True)
    img.alpha_composite(camada, (round(cx - camada.width / 2), round(cy - camada.height / 2)))
p1 = pilula("Tags, cartões e toppers", G, G_ESC, tam=42, angulo=-3, marca="✓"); img.alpha_composite(p1, ((W - p1.width) // 2 - 70, 1010))
p2 = pilula("Imprima quantas vezes quiser", VERM, VERM_ESC, tam=42, angulo=2, marca="✓"); img.alpha_composite(p2, ((W - p2.width) // 2 + 40, 1125))
img.alpha_composite(emoji("✂️", 150).rotate(-12, resample=Image.BICUBIC, expand=True), (40, 290))
img.alpha_composite(emoji("🎁", 150).rotate(10, resample=Image.BICUBIC, expand=True), (W - 190, 320))
fim = preco_e_botao(img, 1320, "Quero o meu pack")
img.convert("RGB").save(OUT / "Natal_Criativo_Imagem_2.jpg", quality=95, subsampling=0)
print("img2 fim y≈", fim)
