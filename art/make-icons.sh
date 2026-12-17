#!/bin/sh
# Rebuilds the icon set in public/ from art/source/icon.png (the app icon) and the share card from the background art.
# Needs ImageMagick (convert). Run from the repo root: sh art/make-icons.sh
set -e
S=art/source; P=public
convert $S/icon.png -resize 512x512 $P/icon-512.png
convert $S/icon.png -resize 192x192 $P/icon-192.png
convert $S/icon.png -resize 180x180 $P/apple-touch-icon.png
for n in 16 32 48; do convert $S/icon.png -resize ${n}x${n} $P/favicon-$n.png; done
convert -size 512x512 xc:'#2a180e' \( $S/icon.png -resize 400x400 \) -gravity center -composite $P/icon-maskable-512.png
convert $S/bg-landscape.jpg -resize 1200x800^ -gravity center -crop 1200x630+0+0 +repage \( $S/icon.png -resize 360x360 \) -gravity west -geometry +90+0 -composite \
  -font DejaVu-Serif-Bold -pointsize 96 -fill '#f3e2b8' -gravity west -annotate +520-40 'Alembic' \
  -font DejaVu-Sans -pointsize 34 -fill '#bfe9e0' -annotate +524+60 'A daily liquid puzzle' -quality 88 $P/share-card.jpg
