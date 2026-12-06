"""Capas 1080x1080 dos 5 produtos, com páginas reais dos PDFs. Uso: capas.py previas previas_bumps saida"""
import sys, math
from pathlib import Path
from pack import *  # noqa

P1, P2, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); OUT.mkdir(parents=True, exist_ok=True)
S = 1080

def fundo(cor, cor2):
    import numpy as np
    y, x = np.mgrid[0:S, 0:S].astype(np.float32)
    g = np.clip(1 - np.sqrt(((x - S / 2) / 760) ** 2 + ((y - S * .42) / 760) ** 2), 0, 1)[..., None]
    img = Image.fromarray((np.array(cor2, np.float32) * (1 - g) + np.array(cor, np.float32) * g).astype(np.uint8)).convert("RGBA")
    flocos_fundo(img, (0, 0, S, S), BRANCO, n=26, seed=sum(cor), tam=(40, 110))
    return img

def folha(arq, larg, ang):
    p = Image.open(arq).convert("RGB")
    p = p.resize((larg, round(p.height * larg / p.width)), Image.LANCZOS)
    m = Image.new("RGBA", (p.width + 16, p.height + 16), (255, 255, 255, 255)); m.paste(p, (8, 8))
    m = m.rotate(ang, resample=Image.BICUBIC, expand=True)
    sh = Image.new("RGBA", (m.width + 80, m.height + 80), (0, 0, 0, 0))
    sh.paste((20, 0, 0, 120), (40, 52), m.getchannel("A"))
    sh = sh.filter(ImageFilter.GaussianBlur(18)); sh.alpha_composite(m, (40, 40))
    return sh

def selo(texto, cor, cor_txt=BRANCO, tam=34):
    f = inter(tam, 800); w = round(f.getlength(texto)) + tam * 2; h = round(tam * 2)
    c = Image.new("RGBA", (w, h + 8), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.rounded_rectangle([0, 8, w, h + 8], h // 2, fill=tuple(round(v * .7) for v in cor))
    d.rounded_rectangle([0, 0, w, h], h // 2, fill=cor)
    d.text((w / 2, h / 2), texto, font=f, fill=cor_txt, anchor="mm")
    return c

def capa(nome_arq, cor, cor2, folhas, linha1, titulo, selos, preco):
    img = fundo(cor, cor2)
    pos = [(-9, 300, 470), (8, 780, 470), (0, 540, 430)]
    for (ang, cx, cy), arq in zip(pos, folhas):
        f = folha(arq, 330, ang)
        img.alpha_composite(f, (round(cx - f.width / 2), round(cy - f.height / 2)))
    faixa = Image.new("RGBA", (S, 330), (0, 0, 0, 0)); df = ImageDraw.Draw(faixa)
    df.rectangle([0, 18, S, 330], fill=CREME + (255,)); df.rectangle([0, 0, S, 18], fill=OURO + (255,))
    img.alpha_composite(faixa, (0, S - 330))
    d = ImageDraw.Draw(img)
    texto_c(d, (S / 2, S - 270), linha1, inter(34, 800), VERDE)
    ft = bodoni(92)
    while ft.getlength(titulo) > S - 90:
        ft = bodoni(ft.size - 4)
    texto_c(d, (S / 2, S - 192), titulo, ft, VERM_E)
    xs = 0
    sls = [selo(t, c) for t, c in selos]
    tot = sum(s.width for s in sls) + 16 * (len(sls) - 1); x = (S - tot) / 2
    for s in sls:
        img.alpha_composite(s, (round(x), S - 118)); x += s.width + 16
    if preco:
        p = selo(preco, OURO, VERM_E, 42).rotate(8, resample=Image.BICUBIC, expand=True)
        img.alpha_composite(p, (S - p.width - 30, 30))
    img.convert("RGB").save(OUT / nome_arq, quality=92)
    print(nome_arq)

pb = lambda n: P1 / f"Pack_Lembrancinhas_Natal_Basico_{n:02d}.jpg"
pc = lambda n: P1 / f"Pack_Lembrancinhas_Natal_Completo_{n:02d}.jpg"
bb = lambda nome, n: P2 / f"{nome}_{n:02d}.jpg"
capa("Capa_Pack_Lembrancinhas_Natal.jpg", VERM, VERM_E, [pb(2), pb(4), pb(1)], "PACK DE",
     "Lembrancinhas de Natal", [("PDF para imprimir", VERDE), ("Acesso imediato", VERM)], "R$ 4,99")
capa("Capa_Pack_Completo_Natal.jpg", VERDE, VERDE_E, [pc(9), pc(12), pc(8)], "PACK COMPLETO DE",
     "Lembrancinhas de Natal", [("Tudo do pack + caixinhas", VERDE), ("Enfeites e bandeirinha", VERM)], "R$ 10")
capa("Capa_Kit_Ceia_de_Natal.jpg", VERM, VERM_E, [bb("Kit_Ceia_de_Natal", 4), bb("Kit_Ceia_de_Natal", 5), bb("Kit_Ceia_de_Natal", 3)], "KIT PARA IMPRIMIR",
     "Ceia de Natal", [("Marcadores e cardápio", VERDE), ("Guardanapo e garrafa", VERM)], "R$ 2,99")
capa("Capa_Desenhos_de_Natal_para_Colorir.jpg", VERDE, VERDE_E, [bb("Desenhos_de_Natal_para_Colorir", 2), bb("Desenhos_de_Natal_para_Colorir", 11), bb("Desenhos_de_Natal_para_Colorir", 4)], "10 DESENHOS DE NATAL",
     "Para Colorir", [("Para as crianças", VERDE), ("Imprima quantos quiser", VERM)], "R$ 2,99")
capa("Capa_Rotulos_Mini_Panetone.jpg", VERM, VERM_E, [bb("Rotulos_para_Mini_Panetone", 4), bb("Rotulos_para_Mini_Panetone", 5), bb("Rotulos_para_Mini_Panetone", 2)], "RÓTULOS PARA",
     "Mini Panetone", [("Faixas, topos e tags", VERDE), ("Mini panetone 80 a 100 g", VERM)], "R$ 2,99")
