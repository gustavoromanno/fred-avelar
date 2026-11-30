# Mapa dos andares do Bloco 1 (View Estoril) sobre a fachada do folder, medido na imagem.
# A torre aparece de quina: cada andar é desenhado nas três faces (lateral esquerda, frente e lateral direita recuada),
# com a inclinação da perspectiva (forte no topo, nula no chão). Gera fonte/render/hero/ids.png (R = andar, G = 0, B = 255)
# e a conferência; depois: node fonte/andares.mjs
from PIL import Image, ImageDraw, ImageFont
W, H = 2560, 1440
PRIMEIRO, ULTIMO = 1, 24
def centro_M(k):  # centro do andar k na frente, em x = 1470 (medido: 24º em 180, passo 42,5)
    return 180 + (ULTIMO - k) * 42.5
def centro_R(k):  # lateral direita recuada, em x = 1700 (24º em 340, passo 34,5)
    return 340 + (ULTIMO - k) * 34.5
def incl(k):      # inclinação das linhas: 0,64 no topo, zero no chão
    return 0.64 * max(k - 1, 0) / (ULTIMO - 1)
ids = Image.new('RGB', (W, H), (0, 0, 0))
d = ImageDraw.Draw(ids)
conf = Image.open('fonte/render/hero/base.png').convert('RGB')
ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); do = ImageDraw.Draw(ov)
def faixa(cx, cy, s, x0, x1, meia):
    ya, yb = cy + s * (x0 - cx), cy + s * (x1 - cx)
    return [(x0, ya - meia), (x1, yb - meia), (x1, yb + meia), (x0, ya + meia)]
for k in range(PRIMEIRO, ULTIMO + 1):
    s = incl(k); cM = centro_M(k); m = 21.25
    yQ = cM + s * (1415 - 1470)  # na quina
    # lateral esquerda: de 1302 até a quina, inclinação contrária, encontrando a frente na quina
    yL = cM + 0.0  # em x = 1340 o andar está na mesma altura da frente em 1470 (medido)
    sL = (yQ - yL) / (1415 - 1340)
    polys = [
        faixa(1340, yL, sL, 1302, 1415, m),
        faixa(1470, cM, s, 1415, 1650, m),
        faixa(1700, centro_R(k), s, 1650, 1776, 17.25),
    ]
    for p in polys:
        d.polygon(p, fill=(k, 0, 255))
        cor = (255, 179, 71, 95) if k % 2 else (79, 195, 247, 95)
        do.polygon(p, fill=cor, outline=cor[:3] + (255,))
    do.text((1240, cM - 8), f'{k}', fill=(255, 255, 255, 255))
# recorta pelo céu: o que é azul (céu) ou branco-azulado (nuvem) fora da torre não é andar
import numpy as np
b = np.asarray(conf).astype(int)
ceu = ((b[...,2] > b[...,0] + 25) & (b[...,2] > 110)) | ((b[...,0] > 215) & (b[...,2] >= b[...,0]))
a = np.asarray(ids).copy(); a[ceu] = 0
o = np.asarray(ov).copy(); o[ceu] = 0
ids = Image.fromarray(a); ov = Image.fromarray(o)
ids.save('fonte/render/hero/ids.png')
Image.alpha_composite(conf.convert('RGBA'), ov).convert('RGB').save('fonte/render/hero/conferencia.jpg', quality=85)
print('ok')
