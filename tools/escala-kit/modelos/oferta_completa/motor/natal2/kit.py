"""Gera os 5 PDFs da oferta Kit Brincadeiras de Natal em Família. Uso: kit.py pasta_pdfs pasta_previas"""
import math, random, sys
from pathlib import Path
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "natal" / "scripts"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import pack as P
import conteudo as T

P.pastas(sys.argv[1], sys.argv[2])
mm, inter, bodoni, colar, motivo = P.mm, P.inter, P.bodoni, P.colar, P.motivo
A4, A4P = P.A4, P.A4P
VERM, VERM_E, VERDE, VERDE_E, OURO, OURO_C, CREME, BRANCO, TINTA, CINZA = P.VERM, P.VERM_E, P.VERDE, P.VERDE_E, P.OURO, P.OURO_C, P.CREME, P.BRANCO, P.TINTA, P.CINZA
AZUL, AZUL_E = (34, 84, 150), (20, 52, 100)

# ---------- texto ----------
def quebrar(txt, f, larg):
    linhas, atual = [], ""
    for w in txt.split():
        t = (atual + " " + w).strip()
        if f.getlength(t) <= larg or not atual: atual = t
        else: linhas.append(atual); atual = w
    if atual: linhas.append(atual)
    return linhas

def bloco(d, box, txt, fonte, tmax, tmin, cor, peso=700, entre=1.18, alinhar="c"):
    x0, y0, x1, y1 = box
    for t in range(tmax, tmin - 1, -2):
        f = fonte(t, peso); ls = quebrar(txt, f, x1 - x0); h = len(ls) * t * entre
        if h <= y1 - y0 and all(f.getlength(l) <= x1 - x0 for l in ls): break
    y = (y0 + y1) / 2 - h / 2 + t * entre / 2
    for l in ls:
        if alinhar == "c": d.text(((x0 + x1) / 2, y), l, font=f, fill=cor, anchor="mm")
        else: d.text((x0, y), l, font=f, fill=cor, anchor="lm")
        y += t * entre

def linha_corte(d, box):
    d.rectangle(box, outline=(205, 198, 190), width=3)

# ---------- cartas ----------
def carta(w, h, rotulo, texto, cor, mot=0, resposta=None, fonte=None, tmax=None):
    img = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(img)
    r = mm(4); faixa = round(h * .25)
    d.rounded_rectangle([mm(2), mm(2), w - mm(2), h - mm(2)], r, fill=CREME, outline=cor, width=mm(1.2))
    d.rounded_rectangle([mm(2), mm(2), w - mm(2), faixa], r, fill=cor)
    d.rectangle([mm(2), faixa - r, w - mm(2), faixa], fill=cor)
    colar(img, motivo(mot, round(faixa * .78), cor), mm(4) + faixa * .45, faixa / 2 + mm(1))
    d.text((w / 2 + faixa * .25, faixa / 2 + mm(1)), rotulo, font=inter(round(faixa * .3), 800), fill=BRANCO, anchor="mm")
    baixo = h - (round(h * .2) if resposta else mm(6))
    bloco(d, (mm(8), faixa + mm(4), w - mm(8), baixo), texto, fonte or inter, tmax or round(h * .14), mm(3), TINTA, 700)
    if resposta:
        resp = Image.new("RGB", (w - mm(10), round(h * .15)), CREME); dr = ImageDraw.Draw(resp)
        bloco(dr, (0, 0, resp.width, resp.height), "Resposta: " + resposta, inter, round(h * .075), mm(2.4), VERM_E, 600)
        resp = resp.rotate(180); img.paste(resp, (mm(5), h - mm(4) - resp.height))
        P.tracejado(d, (mm(8), h - mm(5) - resp.height), (w - mm(8), h - mm(5) - resp.height), cor=OURO, w=3)
    return img

def folha_cartas(cartas, cols=2, rows=4, titulo=""):
    img = P.pagina(); d = ImageDraw.Draw(img)
    gw, gh = A4[0] - mm(24), A4[1] - mm(30)
    w, h = gw // cols, gh // rows
    for k, c in enumerate(cartas):
        x, y = mm(12) + (k % cols) * w, mm(14) + (k // cols) * h
        img.paste(c.resize((w, h)) if c.size != (w, h) else c, (x, y)); linha_corte(d, [x, y, x + w, y + h])
    P.rodape(img, titulo)
    return img

def tam_carta(cols=2, rows=4): return ((A4[0] - mm(24)) // cols, (A4[1] - mm(30)) // rows)

# ---------- capa ----------
def capa(sup, titulo, sub, itens, dicas, cor=VERM, mots=(0, 1, 2)):
    img = P.pagina(); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, A4[0], mm(118)], fill=cor); P.flocos_fundo(img, (0, 0, A4[0], mm(118)), BRANCO, n=22, seed=5)
    d.rectangle([0, mm(112), A4[0], mm(118)], fill=OURO)
    for i, cx in enumerate((mm(52), mm(105), mm(158))): colar(img, motivo(mots[i], mm(36), cor), cx, mm(38))
    P.texto_c(d, (A4[0] / 2, mm(70)), sup, inter(mm(5), 800), OURO_C)
    bloco(d, (mm(12), mm(76), A4[0] - mm(12), mm(97)), titulo, bodoni, mm(13), mm(8), BRANCO)
    P.texto_c(d, (A4[0] / 2, mm(104)), sub, inter(mm(4.6), 700), OURO_C)
    y = mm(128); d.text((mm(22), y), "O que tem neste material", font=bodoni(mm(8)), fill=VERM_E); y += mm(14)
    for it in itens:
        d.ellipse([mm(23), y + mm(1.2), mm(27), y + mm(5.2)], fill=VERDE); d.text((mm(31), y), it, font=inter(mm(4.2), 600), fill=TINTA); y += mm(7.6)
    y += mm(6); d.text((mm(22), y), "Como usar", font=bodoni(mm(8)), fill=VERM_E); y += mm(14)
    for k, it in enumerate(dicas, 1):
        d.text((mm(23), y), f"{k}.", font=inter(mm(4), 800), fill=VERDE)
        for l in quebrar(it, inter(mm(4), 500), A4[0] - mm(54)): d.text((mm(31), y), l, font=inter(mm(4), 500), fill=TINTA); y += mm(6.6)
        y += mm(.8)
    P.rodape(img, "Uso pessoal e familiar. Imprima quantas vezes quiser.")
    return img

def regras():
    img = P.pagina(); d = ImageDraw.Draw(img)
    P.texto_c(d, (A4[0] / 2, mm(24)), "Como jogar cada brincadeira", bodoni(mm(11)), VERM_E)
    R = [("Bingo de Natal", VERM, "Cada pessoa pega uma cartela. Recorte as fichas e sorteie uma por vez. Quem tiver a palavra marca com feijão ou caneta. Quem completar uma linha grita BINGO! O centro é livre."),
         ("Quiz de Natal", VERDE, "Divida a família em dois times. Leia a pergunta em voz alta. A resposta está de cabeça para baixo no pé da carta. Cada acerto vale 1 ponto."),
         ("Mímica de Natal", AZUL, "Uma pessoa tira uma carta e faz a mímica, sem falar. O time tem 1 minuto para adivinhar. Acertou, ganha 1 ponto."),
         ("Quem Sou Eu?", OURO, "Cada pessoa coloca uma carta na testa, sem ver. Ela faz perguntas de sim ou não até descobrir quem é."),
         ("Amigo Secreto", VERM, "Escreva os nomes nos papeizinhos, dobre e sorteie. Cada pessoa preenche a sua lista de desejos para ajudar quem tirou."),
         ("Verdade ou Desafio", VERDE, "Embaralhe as cartas viradas. Na sua vez, escolha verdade ou desafio e tire uma carta. Vale pular uma vez por rodada.")]
    y = mm(42)
    for i, (n, c, t) in enumerate(R):
        d.rounded_rectangle([mm(16), y, A4[0] - mm(16), y + mm(38)], mm(4), fill=CREME, outline=c, width=mm(.9))
        colar(img, motivo(i, mm(22), CREME), mm(32), y + mm(19))
        d.text((mm(48), y + mm(9)), n, font=inter(mm(5.4), 800), fill=c, anchor="lm")
        bloco(d, (mm(48), y + mm(14), A4[0] - mm(22), y + mm(35)), t, inter, mm(3.9), mm(3), TINTA, 500, alinhar="l")
        y += mm(42)
    P.rodape(img, "Kit Brincadeiras de Natal em Família")
    return img

# ---------- bingo ----------
def cartela(w, h, palavras, cor):
    img = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(img)
    d.rounded_rectangle([mm(2), mm(2), w - mm(2), h - mm(2)], mm(5), fill=CREME, outline=cor, width=mm(1.4))
    topo = mm(26); d.rounded_rectangle([mm(2), mm(2), w - mm(2), topo], mm(5), fill=cor); d.rectangle([mm(2), topo - mm(5), w - mm(2), topo], fill=cor)
    P.texto_c(d, (w / 2, mm(10)), "BINGO DE NATAL", inter(mm(5), 800), OURO_C)
    gx0, gx1 = mm(8), w - mm(8); cw = (gx1 - gx0) / 5
    for i, L in enumerate("NATAL"): P.texto_c(d, (gx0 + cw * (i + .5), mm(20)), L, bodoni(mm(9)), BRANCO)
    gy0, gy1 = topo + mm(4), h - mm(7); ch = (gy1 - gy0) / 5; k = 0
    for r in range(5):
        for c in range(5):
            box = [gx0 + c * cw, gy0 + r * ch, gx0 + (c + 1) * cw, gy0 + (r + 1) * ch]
            d.rectangle(box, fill=BRANCO, outline=cor, width=4)
            if r == 2 and c == 2:
                colar(img, P.m_estrela(round(ch * .62)), (box[0] + box[2]) / 2, (box[1] + box[3]) / 2 - mm(2))
                P.texto_c(d, ((box[0] + box[2]) / 2, box[3] - mm(3.5)), "LIVRE", inter(mm(3), 800), VERM_E)
            else:
                bloco(d, (box[0] + mm(1.5), box[1] + mm(1), box[2] - mm(1.5), box[3] - mm(1)), palavras[k], inter, mm(4.2), mm(2.6), TINTA, 700); k += 1
    return img

def bingo():
    rnd = random.Random(2026); pags = []; w, h = A4[0] - mm(24), (A4[1] - mm(30)) // 2
    cores = [VERM, VERDE, AZUL, VERM_E, VERDE_E, OURO]
    cartelas = [cartela(w, h, rnd.sample(T.BINGO, 24), cores[i % 6]) for i in range(12)]
    for p in range(6): pags.append(folha_cartas(cartelas[p * 2:p * 2 + 2], 1, 2, f"Bingo de Natal · cartelas {p * 2 + 1} e {p * 2 + 2} de 12"))
    fw, fh = tam_carta(5, 6); fichas = []
    for i, p in enumerate(T.BINGO):
        c = Image.new("RGB", (fw, fh), BRANCO); d = ImageDraw.Draw(c)
        d.ellipse([mm(3), mm(3), fw - mm(3), fh - mm(3)], fill=[VERM, VERDE, AZUL][i % 3])
        bloco(d, (mm(7), mm(8), fw - mm(7), fh - mm(8)), p, inter, mm(4.4), mm(2.6), BRANCO, 800); fichas.append(c)
    pags.append(folha_cartas(fichas, 5, 6, "Fichas para sortear · recorte, dobre e coloque num pote"))
    return pags

# ---------- outros jogos ----------
def jogo_cartas(lista, rotulo, cores, titulo, cols=2, rows=4, respostas=None, tmax=None, branco_extra=0):
    w, h = tam_carta(cols, rows); cs = []
    for i, t in enumerate(lista):
        cs.append(carta(w, h, rotulo, t, cores[i % len(cores)], i, respostas[i] if respostas else None, tmax=tmax))
    for j in range(branco_extra): cs.append(carta(w, h, rotulo, "Crie a sua: ______________", cores[j % len(cores)], j))
    por = cols * rows; n = math.ceil(len(cs) / por)
    return [folha_cartas(cs[p * por:(p + 1) * por], cols, rows, f"{titulo} · folha {p + 1} de {n}") for p in range(n)]

def amigo_secreto():
    w, h = tam_carta(2, 6); ps = []
    for i in range(24):
        c = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(c); cor = [VERM, VERDE][i % 2]
        d.rounded_rectangle([mm(2), mm(2), w - mm(2), h - mm(2)], mm(3), fill=CREME, outline=cor, width=mm(1))
        colar(c, motivo(i, round(h * .6), CREME), mm(17), h / 2)
        d.text((mm(32), h * .32), "Seu amigo secreto é:", font=inter(mm(4), 800), fill=cor, anchor="lm")
        d.line([(mm(32), h * .66), (w - mm(8), h * .66)], fill=CINZA, width=3)
        d.text((w - mm(8), h * .86), "Shhh! É segredo.", font=inter(mm(2.8), 600), fill=CINZA, anchor="rm"); ps.append(c)
    pags = [folha_cartas(ps[p * 12:(p + 1) * 12], 2, 6, f"Papeizinhos do amigo secreto · folha {p + 1} de 2") for p in range(2)]
    w, h = tam_carta(2, 2); ls = []
    for i in range(4):
        c = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(c); cor = [VERM, VERDE, AZUL, VERM_E][i]
        d.rounded_rectangle([mm(2), mm(2), w - mm(2), h - mm(2)], mm(4), fill=CREME, outline=cor, width=mm(1.2))
        colar(c, motivo(i + 1, mm(20), CREME), w / 2, mm(16))
        P.texto_c(d, (w / 2, mm(32)), "Minha lista de desejos", bodoni(mm(6.4)), cor)
        y = mm(44)
        for rot in ("Meu nome:", "Eu gostaria de ganhar:", "1.", "2.", "3.", "Cor favorita:", "Tamanho:"):
            d.text((mm(8), y), rot, font=inter(mm(3.4), 700), fill=TINTA, anchor="ls")
            d.line([(mm(8) + inter(mm(3.4), 700).getlength(rot) + mm(2), y), (w - mm(8), y)], fill=CINZA, width=3); y += mm(11)
        ls.append(c)
    pags.append(folha_cartas(ls, 2, 2, "Listas de desejos · uma para cada participante"))
    return pags

# ---------- bump 1: cartinha do Papai Noel ----------
def cabecalho(img, titulo, cor=VERM, mot=(0, 1, 2)):
    d = ImageDraw.Draw(img); d.rectangle([0, 0, img.width, mm(52)], fill=cor); P.flocos_fundo(img, (0, 0, img.width, mm(52)), BRANCO, n=12, seed=9)
    d.rectangle([0, mm(49), img.width, mm(52)], fill=OURO)
    colar(img, motivo(mot[0], mm(30), cor), mm(26), mm(25)); colar(img, motivo(mot[1], mm(30), cor), img.width - mm(26), mm(25))
    bloco(d, (mm(45), mm(8), img.width - mm(45), mm(44)), titulo, bodoni, mm(13), mm(7), BRANCO)

def linhas(d, x0, x1, y, n, passo=mm(11)):
    for k in range(n): d.line([(x0, y + k * passo), (x1, y + k * passo)], fill=(200, 190, 180), width=3)
    return y + n * passo

def cartinha():
    img = P.pagina(); d = ImageDraw.Draw(img); cabecalho(img, "Querido Papai Noel", VERM, (2, 1))
    x0, x1, y = mm(18), A4[0] - mm(18), mm(68); f = inter(mm(4.4), 600)
    d.text((x0, y), "Meu nome é", font=f, fill=TINTA, anchor="ls"); d.line([(x0 + mm(28), y), (x1 - mm(42), y)], fill=CINZA, width=3)
    d.text((x1 - mm(38), y), "e tenho", font=f, fill=TINTA, anchor="ls"); d.line([(x1 - mm(18), y), (x1 - mm(8), y)], fill=CINZA, width=3); d.text((x1, y), "anos.", font=f, fill=TINTA, anchor="rs")
    y += mm(14); d.text((x0, y), "Este ano eu fui:", font=inter(mm(4.4), 800), fill=VERM_E, anchor="ls"); y += mm(10)
    for k, op in enumerate(("muito bonzinho(a)", "bonzinho(a)", "bonzinho(a) quase sempre")):
        xx = x0 + k * mm(60); d.rounded_rectangle([xx, y - mm(5), xx + mm(5.5), y + mm(.5)], mm(1), outline=VERDE, width=4); d.text((xx + mm(8), y), op, font=inter(mm(3.8), 600), fill=TINTA, anchor="ls")
    y += mm(15); d.text((x0, y), "Eu me comportei bem quando...", font=inter(mm(4.4), 800), fill=VERM_E, anchor="ls"); y = linhas(d, x0, x1, y + mm(11), 3)
    d.text((x0, y + mm(4)), "Neste Natal, eu gostaria de ganhar:", font=inter(mm(4.4), 800), fill=VERM_E, anchor="ls"); y = linhas(d, x0, x1, y + mm(15), 3)
    d.text((x0, y + mm(4)), "Faça um desenho para o Papai Noel:", font=inter(mm(4.4), 800), fill=VERM_E, anchor="ls")
    d.rounded_rectangle([x0, y + mm(9), x1, A4[1] - mm(36)], mm(4), outline=OURO, width=5)
    d.text((x1, A4[1] - mm(22)), "Com carinho, ____________________", font=inter(mm(4.2), 600), fill=TINTA, anchor="rs")
    P.rodape(img, "Kit Cartinha do Papai Noel · imprima uma para cada criança"); return img

def resposta():
    img = P.pagina(); d = ImageDraw.Draw(img); cabecalho(img, "Uma carta do Polo Norte", VERDE, (3, 4))
    x0, x1, y = mm(22), A4[0] - mm(22), mm(74)
    d.text((x1, y), "Polo Norte, dezembro", font=inter(mm(4), 600), fill=CINZA, anchor="rs"); y += mm(16)
    d.text((x0, y), "Querido(a) ______________________,", font=bodoni(mm(7.5)), fill=VERM_E, anchor="ls"); y += mm(14)
    txt = ["Recebi a sua cartinha e fiquei muito feliz! Os meus duendes leram tudo com atenção e me contaram que você se esforçou bastante este ano.",
           "Eu vi quando você ajudou em casa, quando dividiu as suas coisas e quando foi gentil com as pessoas. Isso deixa o meu coração quentinho, mesmo aqui no frio do Polo Norte.",
           "As renas já estão treinando para a grande noite. Continue sendo essa criança especial, obedeça aos adultos que cuidam de você e não se esqueça de dormir cedo na véspera de Natal.",
           "Um abraço bem apertado e um Feliz Natal para você e toda a sua família!"]
    for p in txt:
        for l in quebrar(p, inter(mm(4.6), 500), x1 - x0): d.text((x0, y), l, font=inter(mm(4.6), 500), fill=TINTA, anchor="ls"); y += mm(8.4)
        y += mm(5)
    y += mm(10); d.text((x1, y), "Papai Noel", font=bodoni(mm(12)), fill=VERM, anchor="rs")
    colar(img, P.m_estrela(mm(26)), x0 + mm(16), y - mm(6))
    P.rodape(img, "Kit Cartinha do Papai Noel · escreva o nome da criança e entregue no dia 24"); return img

def certificado():
    img = P.pagina(True); d = ImageDraw.Draw(img); W_, H_ = img.size
    d.rectangle([mm(8), mm(8), W_ - mm(8), H_ - mm(8)], outline=VERM, width=mm(3)); d.rectangle([mm(13), mm(13), W_ - mm(13), H_ - mm(13)], outline=OURO, width=mm(1))
    for cx, cy in ((mm(28), mm(28)), (W_ - mm(28), mm(28)), (mm(28), H_ - mm(28)), (W_ - mm(28), H_ - mm(28))): colar(img, P.m_floco(mm(18), VERDE), cx, cy)
    P.texto_c(d, (W_ / 2, mm(36)), "CERTIFICADO OFICIAL", inter(mm(6), 800), VERDE)
    P.texto_c(d, (W_ / 2, mm(58)), "Criança Boazinha", bodoni(mm(20)), VERM_E)
    P.texto_c(d, (W_ / 2, mm(80)), "Certificamos que", inter(mm(5), 500), TINTA)
    d.line([(mm(70), mm(102)), (W_ - mm(70), mm(102))], fill=CINZA, width=4)
    bloco(d, (mm(50), mm(108), W_ - mm(50), mm(136)), "foi muito bem-comportado(a) neste ano e está oficialmente na Lista dos Bonzinhos do Papai Noel.", inter, mm(5.2), mm(4), TINTA, 500)
    d.line([(mm(40), mm(168)), (mm(110), mm(168))], fill=CINZA, width=3); P.texto_c(d, (mm(75), mm(175)), "Data", inter(mm(3.6), 600), CINZA)
    P.texto_c(d, (W_ - mm(75), mm(162)), "Papai Noel", bodoni(mm(10)), VERM); d.line([(W_ - mm(110), mm(168)), (W_ - mm(40), mm(168))], fill=CINZA, width=3)
    P.texto_c(d, (W_ - mm(75), mm(175)), "Assinatura", inter(mm(3.6), 600), CINZA)
    d.ellipse([W_ / 2 - mm(20), mm(146), W_ / 2 + mm(20), mm(186)], fill=OURO); d.ellipse([W_ / 2 - mm(16), mm(150), W_ / 2 + mm(16), mm(182)], outline=OURO_C, width=4)
    colar(img, P.m_estrela(mm(22)), W_ / 2, mm(166))
    return img

def envelope():
    img = P.pagina(); d = ImageDraw.Draw(img); cx, cy = A4[0] / 2, A4[1] / 2 + mm(6); w, h = mm(150), mm(100)
    x0, y0, x1, y1 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
    abas = [[(x0, y0), (x1, y0), (cx, y0 - mm(62))], [(x0, y1), (x1, y1), (cx, y1 + mm(62))], [(x0, y0), (x0, y1), (x0 - mm(26), cy)], [(x1, y0), (x1, y1), (x1 + mm(26), cy)]]
    for k, a in enumerate(abas): d.polygon(a, fill=[VERM, VERM_E, CREME, CREME][k], outline=CINZA, width=3)
    d.rectangle([x0, y0, x1, y1], fill=BRANCO)
    for a, b in (((x0, y0), (x1, y0)), ((x0, y1), (x1, y1)), ((x0, y0), (x0, y1)), ((x1, y0), (x1, y1))): P.tracejado(d, a, b)
    d.rectangle([x1 - mm(34), y0 + mm(8), x1 - mm(8), y0 + mm(38)], outline=VERM, width=4); colar(img, P.m_arvore(mm(22)), x1 - mm(21), y0 + mm(23))
    d.text((x0 + mm(12), y0 + mm(46)), "Para: Papai Noel", font=bodoni(mm(8)), fill=VERM_E, anchor="ls")
    d.text((x0 + mm(12), y0 + mm(60)), "Casa do Papai Noel, Polo Norte", font=inter(mm(4.4), 600), fill=TINTA, anchor="ls")
    d.text((x0 + mm(12), y0 + mm(80)), "De: ______________________", font=inter(mm(4.4), 600), fill=TINTA, anchor="ls")
    P.texto_c(d, (A4[0] / 2, mm(14)), "Envelope para a cartinha", bodoni(mm(8)), VERM_E)
    P.rodape(img, "Recorte na linha contínua, dobre nas tracejadas (laterais primeiro) e cole as abas"); return img

# ---------- bump 2: calendário ----------
def poster_calendario():
    img = P.pagina(); d = ImageDraw.Draw(img); cabecalho(img, "Contagem Regressiva para o Natal", VERDE, (0, 6))
    P.texto_c(d, (A4[0] / 2, mm(62)), "Pinte uma bolinha por dia e faça a atividade da cartinha do dia", inter(mm(4), 600), TINTA)
    cw, ch = (A4[0] - mm(30)) / 4, mm(36)
    for i in range(24):
        cx, cy = mm(15) + cw * (i % 4 + .5), mm(86) + ch * (i // 4)
        cor = [VERM, VERDE, AZUL, OURO][(i + i // 4) % 4]
        d.ellipse([cx - mm(13), cy - mm(13), cx + mm(13), cy + mm(13)], outline=cor, width=mm(1.2))
        d.rectangle([cx - mm(2.5), cy - mm(17), cx + mm(2.5), cy - mm(13)], fill=OURO)
        P.texto_c(d, (cx, cy), str(i + 1), bodoni(mm(10)), cor)
    y = mm(86) + ch * 6 - mm(4)
    colar(img, P.m_estrela(mm(30)), A4[0] / 2 - mm(40), y + mm(8)); P.texto_c(d, (A4[0] / 2 + mm(10), y + mm(8)), "25 · É NATAL!", bodoni(mm(11)), VERM_E)
    P.rodape(img, "Calendário Contagem Regressiva · cole na geladeira"); return img

def cartas_calendario():
    w, h = tam_carta(2, 4); cs = []
    for i, t in enumerate(T.CALENDARIO):
        cs.append(carta(w, h, f"DIA {i + 1} DE DEZEMBRO", t, [VERM, VERDE, AZUL][i % 3], i))
    return [folha_cartas(cs[p * 8:(p + 1) * 8], 2, 4, f"Cartinhas das atividades · folha {p + 1} de 3") for p in range(3)]

# ---------- bump 3: plaquinhas ----------
def placa(w, h, txt, cor, i):
    img = Image.new("RGB", (w, h), BRANCO); d = ImageDraw.Draw(img)
    if i % 2 == 0:
        d.rounded_rectangle([mm(6), mm(6), w - mm(6), h - mm(22)], mm(14), fill=cor)
        d.polygon([(w * .28, h - mm(23)), (w * .38, h - mm(23)), (w * .24, h - mm(6))], fill=cor)
    else:
        d.rounded_rectangle([mm(6), mm(6), w - mm(6), h - mm(14)], mm(8), fill=cor)
        d.rounded_rectangle([mm(10), mm(10), w - mm(10), h - mm(18)], mm(6), outline=OURO_C, width=mm(1.2))
    P.flocos_fundo(img, (mm(10), mm(10), w - mm(10), h - mm(26)), BRANCO, n=8, seed=i)
    bloco(d, (mm(22), mm(16), w - mm(22), h - mm(32)), txt, bodoni, mm(26), mm(10), BRANCO, 700)
    colar(img, motivo(i, mm(26), cor), w - mm(26), mm(24))
    return img

def plaquinhas():
    w, h = A4[0] - mm(24), (A4[1] - mm(30)) // 2; cores = [VERM, VERDE, AZUL, VERM_E, VERDE_E, OURO]
    ps = [placa(w, h, t, cores[i % 6], i) for i, t in enumerate(T.PLACAS)]
    return [folha_cartas(ps[p * 2:p * 2 + 2], 1, 2, f"Plaquinhas para fotos · {p + 1} de 8 · recorte e cole num palito de churrasco") for p in range(8)]

# ---------- bônus: atividades ----------
def sem_acento(s):
    import unicodedata; return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")

def gerar_caca(palavras, n, diag, seed):
    rnd = random.Random(seed); dirs = [(0, 1), (1, 0)] + ([(1, 1), (-1, 1)] if diag else [])
    while True:
        g = [[""] * n for _ in range(n)]; pos = {}; ok = True
        for p in sorted(palavras, key=len, reverse=True):
            for _ in range(400):
                dr, dc = rnd.choice(dirs); r, c = rnd.randrange(n), rnd.randrange(n)
                cel = [(r + dr * k, c + dc * k) for k in range(len(p))]
                if all(0 <= a < n and 0 <= b < n and g[a][b] in ("", p[k]) for k, (a, b) in enumerate(cel)):
                    for k, (a, b) in enumerate(cel): g[a][b] = p[k]
                    pos[p] = cel; break
            else: ok = False; break
        if ok: break
    for r in range(n):
        for c in range(n):
            if not g[r][c]: g[r][c] = rnd.choice("ABCDEFGHIJLMNOPRSTUV")
    return g, pos

def folha_caca(titulo, palavras, n, diag, seed, gabarito=False):
    g, pos = gerar_caca(palavras, n, diag, seed)
    img = P.pagina(); d = ImageDraw.Draw(img); cabecalho(img, titulo, AZUL, (5, 0))
    lado = A4[0] - mm(40); cel = lado / n; x0, y0 = mm(20), mm(64)
    d.rounded_rectangle([x0 - mm(3), y0 - mm(3), x0 + lado + mm(3), y0 + lado + mm(3)], mm(4), outline=AZUL, width=mm(1))
    if gabarito:
        for p, cs in pos.items():
            (a0, b0), (a1, b1) = cs[0], cs[-1]
            d.line([(x0 + cel * (b0 + .5), y0 + cel * (a0 + .5)), (x0 + cel * (b1 + .5), y0 + cel * (a1 + .5))], fill=(255, 214, 120), width=round(cel * .7))
    for r in range(n):
        for c in range(n): P.texto_c(d, (x0 + cel * (c + .5), y0 + cel * (r + .5)), g[r][c], inter(round(cel * .52), 700), TINTA)
    y = y0 + lado + mm(10); d.text((x0, y), "Encontre as palavras:" if not gabarito else "Gabarito", font=inter(mm(4.4), 800), fill=AZUL, anchor="ls")
    y += mm(9); cols = 3; pw = lado / cols
    for k, p in enumerate(palavras): d.text((x0 + pw * (k % cols), y + mm(8) * (k // cols)), p, font=inter(mm(4.2), 600), fill=TINTA, anchor="ls")
    P.rodape(img, "Atividades de Natal para crianças"); return img

def labirinto(titulo, cols, rows, seed, gabarito=False):
    rnd = random.Random(seed); vis = [[False] * cols for _ in range(rows)]; par = {}
    paredes = {(r, c): {"N", "S", "L", "O"} for r in range(rows) for c in range(cols)}
    pilha = [(0, 0)]; vis[0][0] = True
    D = {"N": (-1, 0, "S"), "S": (1, 0, "N"), "L": (0, 1, "O"), "O": (0, -1, "L")}
    while pilha:
        r, c = pilha[-1]; viz = [(k, r + dr, c + dc, op) for k, (dr, dc, op) in D.items() if 0 <= r + dr < rows and 0 <= c + dc < cols and not vis[r + dr][c + dc]]
        if not viz: pilha.pop(); continue
        k, nr, nc, op = rnd.choice(viz); paredes[(r, c)].discard(k); paredes[(nr, nc)].discard(op); vis[nr][nc] = True; par[(nr, nc)] = (r, c); pilha.append((nr, nc))
    img = P.pagina(); d = ImageDraw.Draw(img); cabecalho(img, titulo, VERDE, (1, 4))
    cel = min((A4[0] - mm(40)) / cols, (A4[1] - mm(110)) / rows); x0 = (A4[0] - cel * cols) / 2; y0 = mm(70)
    if gabarito:
        p = (rows - 1, cols - 1); cam = [p]
        while p != (0, 0): p = par[p]; cam.append(p)
        d.line([(x0 + cel * (c + .5), y0 + cel * (r + .5)) for r, c in cam], fill=(255, 190, 90), width=round(cel * .35), joint="curve")
    for (r, c), ps in paredes.items():
        X, Y = x0 + c * cel, y0 + r * cel; w = mm(1)
        if "N" in ps and (r, c) != (0, 0): d.line([(X, Y), (X + cel, Y)], fill=TINTA, width=w)
        if "O" in ps: d.line([(X, Y), (X, Y + cel)], fill=TINTA, width=w)
        if "S" in ps and (r, c) != (rows - 1, cols - 1): d.line([(X, Y + cel), (X + cel, Y + cel)], fill=TINTA, width=w)
        if "L" in ps: d.line([(X + cel, Y), (X + cel, Y + cel)], fill=TINTA, width=w)
    colar(img, P.m_sino(mm(16)), x0 + cel / 2, y0 - mm(9)); colar(img, P.m_presente(mm(18)), x0 + cel * (cols - .5), y0 + cel * rows + mm(10))
    d.text((x0 + cel + mm(2), y0 - mm(9)), "Comece aqui", font=inter(mm(3.8), 700), fill=VERDE, anchor="lm")
    d.text((x0 + cel * (cols - 1) - mm(2), y0 + cel * rows + mm(10)), "Chegue ao presente!", font=inter(mm(3.8), 700), fill=VERM, anchor="rm")
    P.rodape(img, "Atividades de Natal para crianças" + (" · gabarito" if gabarito else "")); return img

# ---------- montagem ----------
if __name__ == "__main__":
    principal = [capa("KIT", "Brincadeiras de Natal em Família", "6 jogos prontos para imprimir",
                      ["Bingo de Natal: 12 cartelas diferentes e 30 fichas", "Quiz de Natal: 40 perguntas com resposta",
                       "Mímica de Natal: 30 cartas", "Quem Sou Eu?: 24 cartas", "Amigo secreto: 24 papeizinhos e 4 listas de desejos",
                       "Verdade ou Desafio de Natal: 30 cartas"],
                      ["Imprima em A4, em tamanho real (100%). Papel sulfite comum funciona; papel 180 g deixa as cartas mais firmes.",
                       "Recorte as cartas na linha cinza.", "Leia as regras na próxima página e divida a família em times.",
                       "Pode imprimir quantas vezes quiser, para todo Natal e confraternização."]), regras()]
    principal += bingo()
    principal += jogo_cartas([q for q, _ in T.QUIZ], "QUIZ DE NATAL", [VERDE, VERM, AZUL], "Quiz de Natal", respostas=[a for _, a in T.QUIZ])
    principal += jogo_cartas(T.MIMICA, "MÍMICA", [AZUL, VERM, VERDE], "Mímica de Natal", branco_extra=2)
    principal += jogo_cartas(T.QUEM_SOU, "QUEM SOU EU?", [OURO, VERM, VERDE], "Quem Sou Eu? · segure a carta na testa", tmax=mm(8))
    principal += amigo_secreto()
    principal += jogo_cartas(T.VERDADES, "VERDADE", [AZUL, VERDE], "Verdade ou Desafio · verdades", branco_extra=1)
    principal += jogo_cartas(T.DESAFIOS, "DESAFIO", [VERM, VERM_E], "Verdade ou Desafio · desafios", branco_extra=1)
    P.salvar("Kit_Brincadeiras_de_Natal_em_Familia.pdf", principal)

    P.salvar("Kit_Cartinha_do_Papai_Noel.pdf", [capa("KIT", "Cartinha do Papai Noel", "Para fazer a magia do Natal em casa",
             ["Cartinha para a criança escrever e desenhar", "Resposta do Papai Noel, já escrita", "Certificado Oficial de Criança Boazinha", "Envelope do Polo Norte para montar"],
             ["Imprima uma cartinha para cada criança e deixe que ela escreva e desenhe.", "Escreva o nome da criança na resposta e no certificado.",
              "Entregue a resposta e o certificado na noite do dia 24 ou na manhã do Natal."], VERM, (2, 1, 4)), cartinha(), envelope(), resposta(), certificado()])

    P.salvar("Calendario_Contagem_Regressiva_de_Natal.pdf", [capa("CALENDÁRIO", "Contagem Regressiva para o Natal", "24 atividades em família, de 1 a 24 de dezembro",
             ["Pôster com 24 bolinhas para pintar", "24 cartinhas com uma atividade para cada dia"],
             ["Cole o pôster na geladeira ou na parede.", "Recorte as cartinhas e coloque num pote ou envelope.", "Todo dia, pinte a bolinha do dia e faça a atividade juntos."], VERDE, (0, 6, 2)),
             poster_calendario()] + cartas_calendario())

    P.salvar("Plaquinhas_para_Fotos_de_Natal.pdf", [capa("KIT", "Plaquinhas para Fotos de Natal", "16 plaquinhas divertidas para a ceia",
             ["16 plaquinhas com frases engraçadas de Natal"], ["Imprima em papel 180 g ou mais grosso.", "Recorte e cole um palito de churrasco atrás com fita.", "Deixe num pote perto da árvore para todo mundo tirar foto."], AZUL, (3, 1, 5))] + plaquinhas())

    P.salvar("Atividades_de_Natal_para_Criancas.pdf", [capa("BÔNUS", "Atividades de Natal para Crianças", "Para distrair os pequenos na ceia",
             ["Caça-palavras fácil e difícil", "2 labirintos de Natal", "Gabaritos de todas as atividades"],
             ["Imprima em papel sulfite comum.", "Deixe lápis de cor por perto.", "Os gabaritos estão no final."], VERDE, (5, 0, 1)),
             folha_caca("Caça-palavras de Natal (fácil)", T.CACA_FACIL, 11, False, 7), folha_caca("Caça-palavras de Natal (difícil)", T.CACA_DIFICIL, 14, True, 9),
             labirinto("Labirinto do Papai Noel", 10, 12, 3), labirinto("Labirinto do Presente", 14, 17, 5),
             folha_caca("Caça-palavras (fácil): gabarito", T.CACA_FACIL, 11, False, 7, True), folha_caca("Caça-palavras (difícil): gabarito", T.CACA_DIFICIL, 14, True, 9, True),
             labirinto("Labirinto do Papai Noel: gabarito", 10, 12, 3, True), labirinto("Labirinto do Presente: gabarito", 14, 17, 5, True)])
    print("ok")
