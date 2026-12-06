#!/usr/bin/env python3
"""Gera narração com a "voz padrão do kit".

Uso: .venv/Scripts/python.exe gerar_narracao.py "texto" saida.mp3
     .venv/Scripts/python.exe gerar_narracao.py --arquivo roteiro.txt saida.mp3

Sem voz reserva: se o serviço falhar, o script para com erro.
"""
import asyncio
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import edge_tts
import imageio_ffmpeg

PASTA = Path(__file__).resolve().parent
CFG = json.loads((PASTA / "voice_config.json").read_text(encoding="utf-8"))
PRON = json.loads((PASTA / CFG["dicionario_pronuncia"]).read_text(encoding="utf-8"))


def aplicar_pronuncia(texto):
    for orig, falado in PRON.items():
        if not orig.startswith("_"):
            texto = re.sub(rf"(?<!\w){re.escape(orig)}(?!\w)", falado, texto)
    return texto


async def sintetizar(texto, destino):
    await edge_tts.Communicate(
        texto, CFG["motor"]["voz"], rate=CFG["fala"]["velocidade"], pitch=CFG["fala"]["tom"]
    ).save(str(destino))


def gerar(texto, saida):
    saida = Path(saida)
    with tempfile.TemporaryDirectory() as tmp:
        bruto = Path(tmp) / "bruto.mp3"
        # O serviço às vezes não responde: tenta de novo, sempre com a MESMA voz.
        for tentativa in range(5):
            try:
                asyncio.run(sintetizar(aplicar_pronuncia(texto), bruto)); break
            except Exception:
                if tentativa == 4: raise
                time.sleep(2 + 3 * tentativa)
        subprocess.run(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-y", "-i", str(bruto),
             "-af", CFG["audio"]["filtro_ffmpeg"], "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k", str(saida)],
            check=True,
        )
    if saida.stat().st_size < 2000:
        raise RuntimeError(f"Áudio vazio ou curto demais: {saida}")
    return saida


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 3 and args[0] == "--arquivo":
        conteudo = Path(args[1]).read_text(encoding="utf-8")
        saida_arg = args[2]
    elif len(args) == 2:
        conteudo, saida_arg = args
    else:
        sys.exit(__doc__)
    print(gerar(conteudo.strip(), saida_arg))
