# Paredes de cada planta do folder: o cinza escuro e neutro das paredes e o dourado do drywall, sem texto,
# sem bancada escura e sem móvel (o que é grosso demais ou pequeno demais não é parede).
import numpy as np
from PIL import Image, ImageFilter
from collections import deque

def mascara(arq):
    im = np.asarray(Image.open(arq).convert('RGBA')).astype(int)
    r, g, b, a = im[..., 0], im[..., 1], im[..., 2], im[..., 3]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    neutro = (np.abs(r - b) < 22) & (np.abs(r - g) < 18)
    escuro = (lum < 92) & neutro & (a > 128)
    dourado = (r > 150) & (g > 95) & (b < 90) & (r - b > 90) & (a > 128)
    # caixilhos de janela e traços finos (menos de 5 px) não são parede; o drywall dourado é fino e fica
    ei = Image.fromarray((escuro * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    escuro = np.asarray(ei) > 0
    m = escuro | dourado
    # grosso demais (bancada, móvel preto): sobrevive a uma erosão de 10 px de raio
    mi = Image.fromarray((m * 255).astype(np.uint8))
    grosso = np.asarray(mi.filter(ImageFilter.MinFilter(21)).filter(ImageFilter.MaxFilter(25))) > 0
    m = m & ~grosso
    # fecha frestas de 1-2 px
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    m = np.asarray(mi) > 0
    # componentes pequenos (letras, números, traços de móvel) saem
    H, W = m.shape
    lab = np.zeros((H, W), np.int32); n = 0; manter = np.zeros_like(m)
    for y0 in range(H):
        for x0 in np.where(m[y0] & (lab[y0] == 0))[0]:
            n += 1; q = deque([(y0, x0)]); lab[y0, x0] = n; pts = []
            while q:
                y, x = q.popleft(); pts.append((y, x))
                for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and m[yy, xx] and lab[yy, xx] == 0:
                        lab[yy, xx] = n; q.append((yy, xx))
            ys = [p[0] for p in pts]; xs = [p[1] for p in pts]
            extensao = max(max(ys) - min(ys), max(xs) - min(xs))
            w = max(xs) - min(xs) + 1; h = max(ys) - min(ys) + 1
            mancha = min(w, h) > 20 and len(pts) / (w * h) > 0.3 and len(pts) < 8000
            if len(pts) > 400 and extensao > 45 and not mancha:
                for p in pts: manter[p] = True
    return manter

if __name__ == '__main__':
    import sys
    for k in sys.argv[2:]:
        m = mascara(f'{sys.argv[1]}/{k}.png')
        base = Image.open(f'{sys.argv[1]}/{k}.png').convert('RGB')
        ov = np.asarray(base).copy(); ov[m] = [255, 0, 80]
        Image.fromarray(ov).save(f'/tmp/claude-0/-home-user-fred-avelar/862cae23-57c9-5424-a0eb-e2ae33c0c17c/scratchpad/pdf/par-{k}.png')
