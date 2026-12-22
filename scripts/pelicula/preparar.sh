#!/usr/bin/env bash
# Prepara la película de la entrada a partir del original aprobado.
#   scripts/pelicula/preparar.sh <original.mp4> [segundo de corte]
# - Recorta la portada: el original lleva «Hola, Sergio.» quemado y ese trozo no puede llegar a nadie.
#   El corte por defecto (2,4583 s, fotograma 59) es el primero con la pantalla ya partida y sin texto.
# - Quita la pista de sonido.
# - Deja public/pelicula/entrada.webm y entrada.mp4. El original no se guarda en el repo.
set -euo pipefail
src=$1; cut=${2:-2.4583}
out="$(dirname "$0")/../../public/pelicula"; mkdir -p "$out"
color=(-colorspace smpte170m -color_primaries bt709 -color_trc bt709 -color_range tv)
ffmpeg -v error -y -ss "$cut" -i "$src" -an -map_metadata -1 -c:v libx264 -preset slow -crf 24 -profile:v high \
  -pix_fmt yuv420p "${color[@]}" -movflags +faststart "$out/entrada.mp4" &
ffmpeg -v error -y -ss "$cut" -i "$src" -an -map_metadata -1 -c:v libvpx-vp9 -crf 38 -b:v 0 -row-mt 1 -cpu-used 3 \
  -pix_fmt yuv420p "${color[@]}" "$out/entrada.webm" &
wait
for f in "$out"/entrada.*; do
  ls -la "$f"
  ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,nb_frames:format=duration -of default=nw=1 "$f"
done
