"""2 criativos em foto 1080x1920, com o mesmo visual dos vídeos. Uso: criativo_foto.py pasta_saida"""
import sys, math
sys.argv = ["x", "c1", "x"]
OUT = None
import criativo as C
from criativo import W, H, txt, pilula, preco3d, colar, emoji, GRAD, VERM, VERDE, AZUL, P3, grad_vert, fundo_cheio, fundo_luz, raios
from PIL import Image
from pathlib import Path

def foto1():
    b = fundo_cheio("familia2_05.jpg", 0, 1); grad_vert(b, .92, .85, .15)
    colar(b, pilula("NOVIDADE DE NATAL", 30, VERDE), W / 2, 290)
    colar(b, txt("A ceia de Natal", 80), W / 2, 410)
    colar(b, txt("mais divertida", 104, grad=GRAD), W / 2, 522)
    colar(b, txt("da sua família", 80), W / 2, 634)
    colar(b, pilula("6 BRINCADEIRAS PRONTAS PARA IMPRIMIR", 32, VERM), W / 2, 760)
    for k, fo in enumerate(P3["hero"]): colar(b, fo, W / 2 + (k - 1) * 290, 1080 + [10, -10, 10][k])
    colar(b, txt("por apenas", 56), W / 2, 1330)
    colar(b, preco3d("R$ 2,99", 150), W / 2, 1450)
    colar(b, pilula("PAGAMENTO ÚNICO  •  ACESSO IMEDIATO", 30, VERDE), W / 2, 1590)
    return b

def foto2():
    b = fundo_luz(3, C.VERDE_E); raios(b, W // 2, 900, 3, a=14)
    colar(b, txt("6 brincadeiras de Natal", 84, grad=GRAD), W / 2, 300)
    colar(b, txt("prontas para imprimir", 66), W / 2, 400)
    nomes = ["Bingo", "Quiz", "Mímica", "Quem Sou Eu?", "Amigo Secreto", "Verdade ou Desafio"]
    for k, fo in enumerate(P3["seis"]):
        x = 190 + (k % 3) * 350; y = 660 + (k // 3) * 440
        colar(b, fo, x, y); colar(b, pilula(nomes[k], 24, [VERM, VERDE, AZUL][k % 3], maxw=330), x, y + 212)
    colar(b, emoji("🎄", 84), 105, 405, ang=-10); colar(b, emoji("🎁", 84), W - 105, 405, ang=10)
    colar(b, txt("Tudo por apenas", 56), W / 2, 1385)
    colar(b, preco3d("R$ 2,99", 150), W / 2, 1500)
    colar(b, pilula("PDF EM A4  •  IMPRIMA QUANTAS VEZES QUISER", 28, VERM), W / 2, 1640)
    return b

o = Path(sys.argv_out if hasattr(sys, "argv_out") else "criativos")
foto1().convert("RGB").save(C.V / "criativos" / "Criativo_Foto_1_Kit_Natal.jpg", quality=93)
foto2().convert("RGB").save(C.V / "criativos" / "Criativo_Foto_2_Kit_Natal.jpg", quality=93)
print("ok")
