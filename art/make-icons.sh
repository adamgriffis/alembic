#!/bin/sh
# Rebuilds the icon set and the share card in public/ (ImageMagick). Run from the repo root: sh art/make-icons.sh
# art/source/icon.png (the app icon) and art/source/share-bg.jpg (the share card picture) were painted with the Codex CLI;
# the small favicons come from the vector favicon.svg, which stays sharp at 16 px.
set -e
S=art/source; P=public
for n in 512 192 180; do
  f=$P/icon-$n.png; [ $n = 180 ] && f=$P/apple-touch-icon.png
  convert $S/icon.png -resize ${n}x${n} -strip -define png:compression-level=9 -colors 256 $f
done
node art/svg-to-png.js $P/favicon.svg $P/favicon 16 32 48
# maskable: the flask kept inside the safe circle, on a blurred copy of the same painting
convert \( $S/icon.png -resize 512x512 -blur 0x18 -modulate 80 \) \( $S/icon.png -resize 430x430 -alpha set -background none -vignette 0x14+4+4 \) -gravity center -composite -strip -colors 256 $P/icon-maskable-512.png
convert $S/share-bg.jpg -resize 1200x800^ -gravity north -crop 1200x630+0+40 +repage \
  \( -size 1200x630 xc:none -fill 'rgba(20,10,4,0.55)' -draw 'roundrectangle 520,190 1150,440 28,28' -blur 0x6 \) -composite \
  -font Caladea-Bold -pointsize 118 -fill 'rgba(0,0,0,0.6)' -gravity northwest -annotate +568+212 'Alembic' \
  -fill '#f3d98f' -annotate +564+206 'Alembic' \
  -font DejaVu-Sans -pointsize 38 -fill '#bff3ea' -annotate +570+350 'A daily liquid puzzle' -strip -interlace Plane -quality 84 $P/share-card.jpg
