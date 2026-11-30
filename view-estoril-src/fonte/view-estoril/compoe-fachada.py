import sys, numpy as np
from PIL import Image, ImageFilter, ImageOps
src, out = sys.argv[1:3]
im = Image.open(src).convert('RGB')
s = 1.2; Y0 = 215
crop = im.crop((14, Y0, 872, 1414))
crop = crop.resize((round(858*s), 1440), Image.LANCZOS)
W, H = 2560, 1440
crop = crop.resize((1200, 1440), Image.LANCZOS) if crop.size[1] != 1440 else crop
X0 = 750 + round(14*s)
cw = crop.size[0]
# fundo: espelho borrado dos lados
canvas = Image.new('RGB', (W, H))
left = ImageOps.mirror(crop.crop((0, 0, min(cw, X0), H)))
right = ImageOps.mirror(crop.crop((cw - (W - X0 - cw), 0, cw, H)))
bg = Image.new('RGB', (W, H))
bg.paste(crop, (X0, 0)); bg.paste(left, (X0 - left.size[0], 0)); bg.paste(right, (X0 + cw, 0))
# o que sobrar à esquerda (espelho só tem 750 px? cobre) 
bg = bg.filter(ImageFilter.GaussianBlur(28))
# escurece e esfria um pouco o fundo para a atenção ficar na foto
arr = np.asarray(bg).astype(np.float32) * 0.72
bg = Image.fromarray(np.clip(arr,0,255).astype(np.uint8))
canvas.paste(bg, (0, 0))
# cola a foto com as bordas laterais em degradê
mask = np.ones((H, cw), np.float32)
F = 200
ramp = np.linspace(0, 1, F)
mask[:, :F] *= ramp; FR = 60; mask[:, -FR:] *= np.linspace(0,1,FR)[::-1]
m = Image.fromarray((mask*255).astype(np.uint8))
canvas.paste(crop, (X0, 0), m)
canvas.save(out)
print('torre: x', X0 + 460*s, '..', X0 + 848*s, ' topo y', (300-Y0)*s, ' chão y', (1190-Y0)*s)
