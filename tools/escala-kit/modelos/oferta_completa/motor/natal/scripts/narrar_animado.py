"""Mesma voz padrão do kit (pt-BR-AntonioNeural e mesmo filtro), só com ritmo e tom mais animados para este vídeo.
O voice_config.json não é alterado. Uso: narrar_animado.py pasta_saida "frase 1" "frase 2" ..."""
import sys
sys.path.insert(0, str(__import__("pathlib").Path.home() / ".claude/escala/voz"))
import gerar_narracao as g
g.CFG["fala"]["velocidade"] = "+18%"
g.CFG["fala"]["tom"] = "+3Hz"
for i, frase in enumerate(sys.argv[2:], 1):
    print(g.gerar(frase, f"{sys.argv[1]}/n{i}.mp3"))
