# Cuts generated art off its flat magenta background and trims it. Usage: python3 -I art/cutout.py in.png out.png [maxside]
import sys
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
maxside = int(sys.argv[3]) if len(sys.argv) > 3 else 512
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
m = np.minimum(r, b) - g  # how magenta a pixel is
alpha = 1 - np.clip((m - 40) / 120, 0, 1)
# remove the magenta cast left on soft edges
k = np.clip(np.minimum(r, b) - g, 0, None) * (1 - alpha)
out = np.dstack([np.clip(r - k, 0, 255), g, np.clip(b - k, 0, 255), alpha * 255]).astype(np.uint8)
img = Image.fromarray(out, 'RGBA')
img = img.crop(img.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
img.thumbnail((maxside, maxside), Image.LANCZOS)
img.save(dst, optimize=True)
print(dst, img.size)
