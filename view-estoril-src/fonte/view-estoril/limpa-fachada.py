import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1:3]
a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = a.shape
r, g, b = a[...,0], a[...,1], a[...,2]
red = (r > 95) & (r > g + 40) & (r > b + 40)
red2 = (r > 80) & (r > g + 22) & (r > b + 22)
gold = (r > 130) & (r - b > 55) & (g - b > 15)
white = (r > 190) & (g > 190) & (b > 190)
# (caixa, máscara, deslocamento de onde copiar: dx, dy)
J = [
  ((880,630,1000,800), red2, (-60,0)),
  ((840,800,960,1015), red2, (60,0)),
  ((400,615,449,700), red2, (-48,0)),
  ((385,700,440,790), red2, (0,-95)),
  ((447,585,458,705), red2, (-14,0)),
  ((435,85,545,262), gold, (-70,0)),
  ((870,1180,1000,1262), gold, (0,-80)),
  ((120,450,265,500), red, (0,48)),
  ((75,450,125,610), red, (-45,0)),
  ((70,440,140,505), red2, (150,0)),
  ((0,690,90,750), gold, (0,-70)),
  ((140,150,840,210), white, (0,-70)),
  ((850,0,1000,260), gold, (-120,0)),
  ((0,0,130,100), red, (0,110)),
  ((0,80,80,280), gold, (90,0)),
  ((870,1300,980,1414), red, (-100,0)),
  ((0,1200,110,1414), gold, (120,0)),
]
res = a.copy()
for (x0,y0,x1,y1), cond, off in J:
    m = np.zeros((H,W), np.uint8)
    m[y0:y1,x0:x1] = cond[y0:y1,x0:x1]*255
    mi = Image.fromarray(m).filter(ImageFilter.MaxFilter(19)).filter(ImageFilter.GaussianBlur(9))
    mk = (np.asarray(mi).astype(np.float32)/255)[...,None]
    mk = np.clip(mk*1.4,0,1)
    if off is None:
        hard = np.asarray(mi) > 8
        f = res.copy()
        ys, xs = np.where(hard); yy0, yy1, xx0, xx1 = ys.min()-2, ys.max()+3, xs.min()-2, xs.max()+3
        sub = f[yy0:yy1, xx0:xx1]; hm = hard[yy0:yy1, xx0:xx1]
        sub[hm] = sub[~hm].mean(0)
        for _ in range(1500):
            pp = np.pad(sub, ((1,1),(1,1),(0,0)), mode='edge')
            av = (pp[:-2,1:-1]+pp[2:,1:-1]+pp[1:-1,:-2]+pp[1:-1,2:])/4
            sub[hm] = av[hm]
        f[yy0:yy1, xx0:xx1] = sub
        clone = f + np.random.normal(0, 1.4, f.shape).astype(np.float32)
    else:
        dx, dy = off
        clone = np.roll(np.roll(res, -dy, axis=0), -dx, axis=1)
    # suaviza o próprio carimbo dentro da máscara (some a emenda das nuvens)
    cb = np.asarray(Image.fromarray(np.clip(clone,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
    clone = clone*0.35 + cb*0.65
    res = res*(1-mk) + clone*mk
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save(out)
