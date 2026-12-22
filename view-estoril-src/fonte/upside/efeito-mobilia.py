# Vídeo "efeito mobília" do Upside Square: cada cômodo aparece vazio (a versão gerada no ChatGPT a partir de um
# quadro do vídeo do decorado), a mobília surge em cima e o vídeo real continua dali. 720×1280, 30 fps.
#   python3 efeito-mobilia.py <video-do-decorado> <pasta-dos-quadros> <saida.mp4>
# A pasta tem, por cômodo, <nome>.jpg (o quadro do vídeo) e <nome>-vazio.png; os tempos estão em CENAS.
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

VIDEO, PASTA, SAIDA = sys.argv[1:4]
W, H, FPS = 720, 1280, 30
# (quadro, tempo no vídeo, rótulo, segundos de vídeo real, de trás para a frente): no quarto a câmera do vídeo anda para
# o banheiro logo depois do quadro, então o trecho real toca invertido (a câmera recua mostrando o quarto)
CENAS = [('1-sala', 3.1, 'Sala e cozinha', 3.4, False), ('2-quarto', 23.3, 'Quarto', 2.8, True)]
VAZIO, PASSO, QUEDA, FUNDE = 1.1, 0.42, 0.6, 0.45
# os móveis de cada cena, na ordem em que entram: polígono (ou elipse) sobre o quadro mobiliado, em 720×1280.
# 'pousa' = o tapete, que assenta crescendo de leve; o resto cai do alto, como no exemplo.
PECAS = {
    '1-sala': [
        ('pousa', ('elipse', 280, 1000, 218, 102)),
        ('cai', [(0, 650), (640, 662), (648, 780), (612, 842), (612, 922), (560, 928), (450, 862), (330, 852), (150, 852), (132, 962), (0, 968)]),
        ('cai', [(150, 678), (405, 686), (412, 792), (150, 792)]),
        ('cai', [(176, 770), (362, 770), (368, 842), (352, 1024), (330, 1034), (180, 1024), (178, 842)]),
        ('cai', [(640, 716), (720, 688), (720, 1160), (700, 1110), (640, 884)]),
    ],
    '2-quarto': [
        ('pousa', ('elipse', 402, 802, 84, 28)),
        ('cai', [(0, 636), (305, 636), (314, 738), (160, 738), (102, 704), (0, 704)]),
        ('cai', [(276, 646), (384, 646), (444, 676), (446, 806), (350, 806), (330, 792), (290, 792)]),
        ('cai', [(0, 690), (102, 684), (300, 726), (364, 770), (378, 900), (330, 962), (232, 1180), (262, 1280), (0, 1280)]),
    ],
}

def mascara(forma, feather=3):
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    if forma[0] == 'elipse':
        _, cx, cy, rx, ry = forma
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    else:
        d.polygon(forma, fill=255)
    return m.filter(ImageFilter.GaussianBlur(feather))

def casa_cor(vazio, cheio, fora):
    """leva o tom do vazio (gerado) ao do quadro real, medindo só fora dos móveis"""
    a = np.asarray(vazio).astype(np.float32); b = np.asarray(cheio).astype(np.float32)
    f = fora > 0.5
    for c in range(3):
        ma, sa = a[..., c][f].mean(), a[..., c][f].std() + 1e-3
        mb, sb = b[..., c][f].mean(), b[..., c][f].std() + 1e-3
        a[..., c] = (a[..., c] - ma) * (sb / sa) + mb
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def borra_vertical(im, r):
    """rastro de movimento: média de cópias deslocadas na vertical"""
    if r < 1: return im
    a = np.asarray(im).astype(np.float32)
    n = int(min(9, r)) + 1
    acc = sum(np.roll(a, int(round(r * k / (n - 1) - r / 2)), axis=0) for k in range(n)) / n
    return Image.fromarray(acc.astype(np.uint8))

saltita = lambda x: 1 - (1 - x) ** 3 if x < 0.85 else 1 - 0.035 * np.sin((x - 0.85) / 0.15 * np.pi)
SERIF = '/home/user/fred-avelar/view-estoril-src/node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff'
SERIF_I = SERIF.replace('normal', 'italic')
SANS = '/usr/share/fonts/opentype/inter/Inter-Medium.otf'
fonte = lambda f, t: ImageFont.truetype(f, t)

def enquadra(im):
    im = im.convert('RGB')
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))

def zoom(im, k):
    if abs(k - 1) < 1e-4: return im
    w, h = round(W * k), round(H * k)
    g = im.resize((w, h), Image.LANCZOS)
    return g.crop(((w - W) // 2, (h - H) // 2, (w - W) // 2 + W, (h - H) // 2 + H))

ease = lambda x: 1 - (1 - max(0, min(1, x))) ** 3

def legenda(im, topo, a):
    """o rótulo no alto, em caixa alta, com sombra suave"""
    if a <= 0: return im
    camada = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(camada)
    f = fonte(SANS, 24)
    txt = ' '.join(topo.upper())
    tw = d.textlength(txt, font=f)
    x, y = (W - tw) / 2, 92
    sombra = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(sombra).text((x, y + 2), txt, font=f, fill=(0, 0, 0, int(150 * a)))
    sombra = sombra.filter(ImageFilter.GaussianBlur(6))
    d.text((x, y), txt, font=f, fill=(255, 255, 255, int(240 * a)))
    return Image.alpha_composite(Image.alpha_composite(im.convert('RGBA'), sombra), camada).convert('RGB')

def quadros_do_video(t0, dur):
    tmp = tempfile.mkdtemp()
    subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(t0), '-i', VIDEO, '-t', str(dur), '-vf', f'fps={FPS}', f'{tmp}/%04d.png'], check=True)
    return [enquadra(Image.open(f'{tmp}/{n}')) for n in sorted(os.listdir(tmp))]

saida = []
for i, (nome, t0, rotulo, REAL, inverte) in enumerate(CENAS):
    real = quadros_do_video(t0 - REAL, REAL + 0.04)[::-1] if inverte else quadros_do_video(t0, REAL + 0.2)
    cheio = real[0]
    pecas = [(modo, mascara(forma)) for modo, forma in PECAS[nome]]
    # cada peça tem a própria imagem: o que as peças seguintes cobrem nela é preenchido com as cores em volta
    # (o tapete inteiro, sem a cadeira; o sofá inteiro, sem a mesa na frente)
    def preenche(img, conhecido):
        out = img.copy()
        falta = conhecido < 0.5
        for r in (3, 6, 12, 24, 48, 96):
            num = np.stack([np.asarray(Image.fromarray((img[..., c] * conhecido).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for c in range(3)], -1)
            den = np.asarray(Image.fromarray((conhecido * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255
            ok = (den[..., 0] > 0.02) & falta
            out[ok] = (num[ok] / den[ok])
            falta = falta & ~ok
            if not falta.any(): break
        return out
    cheio_a0 = np.asarray(cheio).astype(np.float32)
    imagens = []
    for j in range(len(pecas)):
        resto = [np.asarray(m).astype(np.float32) / 255 for _, m in pecas[j + 1:]]
        if resto:
            corte = np.maximum.reduce(resto)
            imagens.append(preenche(cheio_a0, (corte < 0.3).astype(np.float32)))
        else:
            imagens.append(cheio_a0)
    uniao = np.maximum.reduce([np.asarray(m).astype(np.float32) / 255 for _, m in pecas])
    vazio = casa_cor(enquadra(Image.open(f'{PASTA}/{nome}-vazio.png')), cheio, 1 - uniao)
    # 1) o cômodo vazio
    n = int(VAZIO * FPS)
    for k in range(n):
        q = vazio
        if i > 0 and k < 9:
            q = Image.blend(saida[-1], q, (k + 1) / 9)
        saida.append(legenda(q, f'{rotulo} · vazio', ease(k / n * 3)))
    # 2) os móveis entram um a um: o tapete assenta, o resto cai do alto com rastro e sombra
    dur = PASSO * (len(pecas) - 1) + QUEDA
    n = int(dur * FPS)
    cheio_a = np.asarray(cheio).astype(np.float32)
    for k in range(n + 1):
        t = k / FPS
        base = np.asarray(vazio).astype(np.float32)
        for j, (modo, m) in enumerate(pecas):
            fonte_j = imagens[j]
            u = max(0.0, min(1.0, (t - j * PASSO) / QUEDA))
            if u <= 0: continue
            ma = np.asarray(m).astype(np.float32) / 255
            # sombra que chega antes da peça
            sombra = np.asarray(m.filter(ImageFilter.GaussianBlur(18))).astype(np.float32) / 255
            base *= 1 - 0.22 * sombra[..., None] * min(1, u * 1.5) * (1 - ma[..., None])
            e = saltita(u)
            if modo == 'pousa':
                k_esc = 1.12 - 0.12 * e
                ys, xs = np.nonzero(ma > 0.05); cx, cy = xs.mean(), ys.mean()
                camada = Image.fromarray(np.clip(fonte_j, 0, 255).astype(np.uint8)).transform((W, H), Image.AFFINE, (1 / k_esc, 0, cx - cx / k_esc, 0, 1 / k_esc, cy - cy / k_esc), Image.BILINEAR)
                mm = m.transform((W, H), Image.AFFINE, (1 / k_esc, 0, cx - cx / k_esc, 0, 1 / k_esc, cy - cy / k_esc), Image.BILINEAR)
                alfa = np.asarray(mm).astype(np.float32) / 255 * min(1, u * 2.2)
                cam = np.asarray(camada).astype(np.float32)
            else:
                dy = -int((1 - e) * 340)
                vel = 340 * 3 * (1 - u) ** 2 / (QUEDA * FPS)  # px por quadro
                cam = np.roll(fonte_j, dy, axis=0)
                alfa = np.roll(ma, dy, axis=0) * min(1, u * 3)
                if vel > 1.5:
                    cam = np.asarray(borra_vertical(Image.fromarray(cam.astype(np.uint8)), vel * 1.4)).astype(np.float32)
                    alfa = np.asarray(borra_vertical(Image.fromarray((alfa * 255).astype(np.uint8)), vel * 1.4)).astype(np.float32) / 255
                if dy < 0: alfa[dy:] = 0  # o que dá a volta pelo np.roll não aparece
            base = base * (1 - alfa[..., None]) + cam * alfa[..., None]
        saida.append(legenda(Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)), f'{rotulo} · vazio', 1 - ease(t / 0.5)))
    # 3) o resto do cômodo (paredes, luzes, objetos pequenos) funde no quadro real, e o vídeo segue
    ult = saida[-1]
    n = int(FUNDE * FPS)
    for k in range(n):
        saida.append(legenda(Image.blend(ult, cheio, ease((k + 1) / n)), f'{rotulo} · decorado', ease(k / n)))
    for q in real[1: int(REAL * FPS)]:
        saida.append(legenda(q, f'{rotulo} · decorado', 1))

# 4) encerramento: o último quadro escurece e entra o texto
fim = saida[-1]
for k in range(int(3.0 * FPS)):
    u = k / (3.0 * FPS)
    q = Image.blend(fim, Image.new('RGB', (W, H), (18, 15, 13)), ease(u * 2) * 0.82).convert('RGBA')
    a = ease((u - 0.15) * 2.5)
    c = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    cor = lambda al: (246, 241, 232, int(255 * a * al))
    for txt, f, y, al in [('Upside Square', fonte(SERIF, 78), 520, 1), ('o decorado, do vazio ao pronto', fonte(SERIF_I, 40), 612, 0.85),
                          ('FRED AVELAR IMÓVEIS', fonte(SANS, 22), 740, 0.75), ('(31) 99157-9033', fonte(SANS, 30), 778, 0.95)]:
        tw = d.textlength(txt, font=f)
        d.text(((W - tw) / 2, y + (1 - a) * 18), txt, font=f, fill=cor(al))
    saida.append(Image.alpha_composite(q, c).convert('RGB'))

tmp = tempfile.mkdtemp()
for k, q in enumerate(saida): q.save(f'{tmp}/{k:04d}.jpg', quality=93)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', f'{tmp}/%04d.jpg', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                '-crf', '18', '-movflags', '+faststart', SAIDA], check=True)
print(SAIDA, len(saida) / FPS, 's')
