"""Busca fotos CC0 no Openverse (fontes de banco de imagens) e baixa as versões grandes. Uso: buscar.py pasta"""
import json, sys, urllib.request, urllib.parse, io
from pathlib import Path
from PIL import Image, ImageDraw
OUT = Path(sys.argv[1]); UA = {"User-Agent": "HeroStudio/1.0"}
TEMAS = {
 "familia": "family christmas", "ceia": "christmas dinner family", "jogo": "family playing board game", "risada": "friends laughing party",
 "criancas": "kids christmas", "celular": "phone bored family", "presentes": "christmas gifts", "carta": "child writing letter",
 "arvore": "christmas tree lights", "impressora": "printer", "tesoura": "scissors paper", "festa": "christmas party",
 "gorro": "santa hat family", "cartas": "playing cards table", "mesa": "christmas table", "luzes": "christmas lights bokeh",
}
ANTIGO = {
 "presentes": "christmas gifts", "embrulho": "wrapping christmas presents", "arvore": "christmas tree lights", "familia": "family christmas",
 "mae_filha": "mother daughter christmas", "biscoitos": "christmas cookies", "doces": "christmas sweets", "mesa": "christmas dinner table",
 "compras": "christmas shopping", "cartao": "christmas card", "tesoura": "scissors paper craft", "impressora": "printer",
 "notebook": "woman laptop", "celular": "woman smartphone", "decoracao": "christmas decoration", "laco": "gift ribbon",
}
meta = {}
def get(url):
    import time
    for t in range(4):  # o Openverse às vezes responde 504: tenta de novo
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
        except Exception:
            if t == 3: raise
            time.sleep(3 + 4 * t)
for k, q in TEMAS.items():  # noqa
    url = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode({"q": q, "license": "cc0", "source": "stocksnap", "page_size": 12})
    try: res = json.loads(get(url))["results"]
    except Exception as e: print(k, "erro", e); continue
    thumbs = []
    for i, r in enumerate(res):
        try:
            b = get(f"https://api.openverse.org/v1/images/{r['id']}/thumb/?full_size=true")
            im = Image.open(io.BytesIO(b)).convert("RGB")
        except Exception: continue
        nome = f"{k}_{i:02d}.jpg"; im.save(OUT / nome, quality=95)
        meta[nome] = {"id": r["id"], "licenca": r["license"], "fonte": r["source"], "pagina": r["foreign_landing_url"], "titulo": r["title"], "tam": im.size}
        thumbs.append((nome, im))
    # folha de contato
    if thumbs:
        c = Image.new("RGB", (4 * 300, ((len(thumbs) + 3) // 4) * 300), "white"); d = ImageDraw.Draw(c)
        for j, (n, im) in enumerate(thumbs):
            t = im.copy(); t.thumbnail((290, 290)); c.paste(t, ((j % 4) * 300 + 5, (j // 4) * 300 + 5)); d.text(((j % 4) * 300 + 10, (j // 4) * 300 + 10), n, fill=(255, 0, 0))
        c.save(OUT / f"_folha_{k}.jpg", quality=80)
    print(k, len(thumbs), flush=True)
(OUT / "_creditos.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
