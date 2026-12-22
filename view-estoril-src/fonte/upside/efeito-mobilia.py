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
VAZIO, SURGE = 1.5, 1.1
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
    vazio = enquadra(Image.open(f'{PASTA}/{nome}-vazio.png'))
    real = quadros_do_video(t0 - REAL, REAL + 0.04)[::-1] if inverte else quadros_do_video(t0, REAL + 0.2)
    cheio = real[0]
    # 1) o cômodo vazio, com um avanço lento
    n = int(VAZIO * FPS)
    for k in range(n):
        u = k / n
        q = zoom(vazio, 1.0 + 0.03 * u)
        if i > 0 and k < 9:  # dissolve curto vindo da cena anterior
            q = Image.blend(saida[-1], q, (k + 1) / 9)
        saida.append(legenda(q, f'{rotulo} · vazio', ease(u * 3)))
    # 2) a mobília surge: desfocada e transparente, firmando no lugar (e o zoom volta ao do vídeo)
    n = int(SURGE * FPS)
    for k in range(n):
        u = (k + 1) / n
        z = 1.03 - 0.03 * ease(u)
        a = ease(u * 1.15)
        r = 14 * (1 - ease(u))
        mov = zoom(cheio, z * (1 + 0.05 * (1 - ease(u))))
        if r > 0.3: mov = mov.filter(ImageFilter.GaussianBlur(r))
        q = Image.blend(zoom(vazio, z), mov, a)
        # um clarão leve no meio da transição
        brilho = 1 + 0.12 * np.sin(np.pi * min(1, u * 1.2))
        q = Image.fromarray(np.clip(np.asarray(q).astype(np.float32) * brilho, 0, 255).astype(np.uint8))
        saida.append(legenda(q, f'{rotulo} · vazio', 1 - ease(u * 2)))
    # 3) o vídeo real continua dali
    for k, q in enumerate(real[: int(REAL * FPS)]):
        saida.append(legenda(q, f'{rotulo} · decorado', ease((k - 6) / 12)))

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
