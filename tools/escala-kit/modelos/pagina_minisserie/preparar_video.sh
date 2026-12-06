#!/bin/bash
# Prepara o vídeo da série para a página: HLS em partes de 6 s (o sistema aceita no máximo 50 MB por arquivo) e um poster.
# Uso: preparar_video.sh video.mp4 pasta_da_pagina [segundos_finais_a_cortar] [segundo_do_poster]
set -euo pipefail
VIDEO="${1:?Informe o vídeo}"; PAGINA="${2:?Informe a pasta da página}"; CORTE="${3:-0}"; POSTER="${4:-60}"
PY="$HOME/.claude/escala/.venv/Scripts/python.exe"; [ -x "$PY" ] || PY="$HOME/.claude/escala/.venv/bin/python"
FF=$("$PY" -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())")
DUR=$({ "$FF" -i "$VIDEO" 2>&1 || true; } | sed -n 's/.*Duration: \([0-9:.]*\).*/\1/p' | awk -F: '{print $1*3600+$2*60+$3}')
FIM=$(awk "BEGIN{print $DUR-$CORTE}"); FADE=$(awk "BEGIN{print $FIM-1}")
mkdir -p "$PAGINA/video/completo"
"$FF" -v error -y -ss "$POSTER" -i "$VIDEO" -frames:v 1 -vf "scale=720:-2" -q:v 3 "$PAGINA/video/poster.jpg"
cd "$PAGINA/video/completo"
"$FF" -v error -y -i "$VIDEO" -t "$FIM" -vf "scale=720:-2,setsar=1,fade=t=out:st=$FADE:d=1" -af "afade=t=out:st=$FADE:d=1" \
  -c:v libx264 -preset medium -crf 25 -maxrate 1200k -bufsize 2400k -g 60 -keyint_min 60 -sc_threshold 0 -pix_fmt yuv420p \
  -c:a aac -b:a 96k -f hls -hls_time 6 -hls_playlist_type vod -hls_segment_filename "parte_%03d.ts" serie.m3u8
echo "Pronto: $(ls | wc -l | tr -d ' ') arquivos, $(du -sh . | cut -f1), duração usada ${FIM}s"
