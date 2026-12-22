# Vídeo do Upside Square com a linha de luz: o cômodo vazio, uma linha luminosa sobe pela tela e atrás dela os móveis
# aparecem (o quadro real do decorado); o vídeo segue andando e, ao chegar na cama, o quarto fica vazio e a linha passa
# de novo. 720×1280, 30 fps.
#   python3 efeito-linha.py <video-do-decorado> <pasta-dos-quadros> <saida.mp4>
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

VIDEO, PASTA, SAIDA = sys.argv[1:4]
W, H, FPS = 720, 1280, 30
T_SALA, T_QUARTO, T_FIM = 3.1, 23.3, 31.0
SERIF = '/home/user/fred-avelar/view-estoril-src/node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff'
SERIF_I = SERIF.replace('normal', 'italic')
SANS = '/usr/share/fonts/opentype/inter/Inter-Medium.otf'
LUZ = np.array([255, 205, 130], np.float32)

def enquadra(im):
    im = im.convert('RGB')
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return np.asarray(im.crop((x, y, x + W, y + H))).astype(np.float32)

def quadros(t0, dur, fps_fonte=FPS):
    """quadros do vídeo de t0 a t0+dur; fps_fonte menor que 30 acelera (20 = 1,5×)"""
    tmp = tempfile.mkdtemp()
    subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t0), '-i', VIDEO, '-t', str(dur), '-vf', f'fps={fps_fonte}', f'{tmp}/%04d.png'], check=True)
    return [enquadra(Image.open(f'{tmp}/{n}')) for n in sorted(os.listdir(tmp))]

def casa_cor(a, b):
    a = a.copy()
    for c in range(3):
        a[..., c] = (a[..., c] - a[..., c].mean()) * (b[..., c].std() / (a[..., c].std() + 1e-3)) + b[..., c].mean()
    return np.clip(a, 0, 255)

ease = lambda x: 0.5 - 0.5 * np.cos(np.pi * max(0.0, min(1.0, x)))
yy = np.arange(H, dtype=np.float32)[:, None]
rng = np.random.default_rng(3)

def linha(vazio, cheio, u, faiscas):
    """a linha na altura ly (sobe de baixo para cima); abaixo dela já está mobiliado"""
    ly = H + 60 - (H + 120) * ease(u)
    onda = 6 * np.sin(np.arange(W) / 70 + u * 9)[None, :]  # a linha ondula de leve
    d = yy - (ly + onda)
    revela = np.clip(d / 14 + 0.5, 0, 1)[..., None]
    q = vazio * (1 - revela) + cheio * revela
    # brilho logo atrás da linha: os móveis "acendendo" ao surgir
    rastro = np.exp(-np.clip(d, 0, None) / 90) * (d > 0)
    q = q + (LUZ - q) * (0.22 * rastro)[..., None]
    # a linha e o halo
    nucleo = np.exp(-(d / 2.2) ** 2)
    halo = np.exp(-(d / 26) ** 2) * 0.55 + np.exp(-(d / 90) ** 2) * 0.18
    q = q + LUZ * (nucleo * 1.1 + halo)[..., None]
    # faíscas que sobem da linha
    for f in faiscas:
        f[1] -= f[3]; f[2] -= 0.025
        if f[2] > 0:
            x, y = int(f[0]), int(f[1])
            if 3 <= x < W - 3 and 3 <= y < H - 3:
                q[y - 2:y + 3, x - 2:x + 3] += LUZ * f[2] * 0.9
    if 0 < u < 1:
        for _ in range(5):
            faiscas.append([rng.uniform(0, W), ly + rng.uniform(-6, 6), rng.uniform(0.6, 1.0), rng.uniform(1, 4)])
    return np.clip(q, 0, 255)

def cena_linha(vazio_png, cheio, saida, segurar=0.7, dur=1.8):
    vazio = casa_cor(enquadra(Image.open(vazio_png)), cheio)
    for k in range(int(segurar * FPS)):
        saida.append(vazio)
    faiscas = []
    n = int(dur * FPS)
    for k in range(n + 1):
        saida.append(linha(vazio, cheio, k / n, faiscas))
    return vazio

saida = []
# 1) a sala vazia e a linha
sala = quadros(T_SALA, T_QUARTO - T_SALA + 0.05, 20)  # 1,5×: o caminho até o quarto
cena_linha(f'{PASTA}/1-sala-vazio.png', sala[0], saida)
# 2) o vídeo anda até a cama
saida += sala[1:]
# 3) o quarto esvazia num instante e a linha passa de novo
cheio_q = saida[-1]
vazio_q = casa_cor(enquadra(Image.open(f'{PASTA}/2-quarto-vazio.png')), cheio_q)
for k in range(12):
    saida.append(cheio_q * (1 - ease((k + 1) / 12)) + vazio_q * ease((k + 1) / 12))
cena_linha(f'{PASTA}/2-quarto-vazio.png', cheio_q, saida, segurar=0.35)
# 4) e o vídeo segue
saida += quadros(T_QUARTO + 0.03, T_FIM - T_QUARTO, 24)[1:]

# 5) encerramento
fim = saida[-1]
f = lambda arq, t: ImageFont.truetype(arq, t)
for k in range(int(3.2 * FPS)):
    u = k / (3.2 * FPS)
    q = Image.fromarray(np.clip(fim * (1 - 0.82 * ease(u * 2)) + np.array([18, 15, 13]) * 0.82 * ease(u * 2), 0, 255).astype(np.uint8)).convert('RGBA')
    a = ease((u - 0.15) * 2.5)
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    for txt, fo, y, al in [('Upside Square', f(SERIF, 78), 520, 1), ('do vazio ao decorado', f(SERIF_I, 40), 612, 0.85),
                           ('FRED AVELAR IMÓVEIS', f(SANS, 22), 740, 0.75), ('(31) 99157-9033', f(SANS, 30), 778, 0.95)]:
        tw = d.textlength(txt, font=fo)
        d.text(((W - tw) / 2, y + (1 - a) * 18), txt, font=fo, fill=(246, 241, 232, int(255 * a * al)))
    saida.append(np.asarray(Image.alpha_composite(q, c).convert('RGB')).astype(np.float32))

tmp = tempfile.mkdtemp()
for k, q in enumerate(saida): Image.fromarray(np.clip(q, 0, 255).astype(np.uint8)).save(f'{tmp}/{k:04d}.jpg', quality=93)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{tmp}/%04d.jpg', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                '-crf', '18', '-movflags', '+faststart', SAIDA], check=True)
print(SAIDA, round(len(saida) / FPS, 1), 's')
