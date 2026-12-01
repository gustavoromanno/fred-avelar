# Maquete do empreendimento inteiro: o chão é a implantação do folder (página 7), limpa (sem o fundo vinho, os textos e
# o recorte do edifício garagem), e por cima o site levanta as torres, o edifício garagem e o View Open Mall
# (src/motion/empreendimento3d.js). Grava public/modelos/empreendimento/chao.jpg e empreendimento.json.
#   python3 fonte/view-estoril/implantacao.py
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
SAI = os.path.join(AQUI, '..', '..', 'public', 'modelos', 'empreendimento')
os.makedirs(SAI, exist_ok=True)

X0, Y0, X1, Y1 = 380, 0, 2000, 1414          # recorte da página (px da página de 2000×1414)
M = 0.17                                      # metros por pixel do recorte (pelo terreno de 18.889 m²)
W, H = X1 - X0, Y1 - Y0

im = Image.open(os.path.join(AQUI, 'implantacao-folder.jpg')).convert('RGB').crop((X0, Y0, X1, Y1))
a = np.asarray(im).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]

# 1) o fundo vinho (e o texto branco sobre ele) vira o terreno em volta, neutro
verm = ((r - g) > 40) & ((r - b) > 40)
mi = Image.fromarray((verm * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.MinFilter(11))
fundo = np.asarray(mi) > 127
rng = np.random.default_rng(5)
terreno = np.array([150, 150, 138], np.float32) * (0.95 + 0.06 * rng.random((H, W, 1)))
a[fundo] = terreno[fundo]

# 2) o logo, o título e o recorte do edifício garagem saem: terreno a oeste da rua, a rua e o gramado a leste
grama = np.median(np.asarray(im).astype(np.float32)[820:960, 330:520].reshape(-1, 3), 0)  # o gramado de baixo à esquerda
def pinta(caixa, cor, ruido=0.06):
    x0, y0, x1, y1 = caixa
    n = (1 - ruido / 2 + ruido * rng.random((y1 - y0, x1 - x0, 1)))
    a[y0:y1, x0:x1] = cor * n
pinta((0, 90, 330, 330), np.array([150, 150, 138], np.float32))
pinta((236, 325, 846, 762), np.array([150, 150, 138], np.float32))
img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
d = ImageDraw.Draw(img)
gr = tuple(int(v) for v in grama)
d.polygon([(642, 322), (848, 322), (848, 762), (392, 762)], fill=gr)
rua = tuple(int(v) for v in np.median(np.asarray(im)[1310:1330, 700:900].reshape(-1, 3), 0))
d.line([(612, 335), (340, 775)], fill=rua, width=62)
# o gramado pintado recebe a textura do gramado de verdade ao lado (um retalho repetido)
g2 = np.asarray(img).astype(np.float32)
ret = np.asarray(im).astype(np.float32)[850:960, 400:540]
ret = np.concatenate([ret, ret[:, ::-1]], 1); ret = np.concatenate([ret, ret[::-1]], 0)  # espelhado: sem emenda
th, tw = ret.shape[:2]
msk = np.zeros((H, W), bool); msk[322:762, 380:848] = True
igual = msk & (np.abs(g2 - np.array(gr)).sum(2) < 6)
ys, xs = np.where(igual)
g2[ys, xs] = ret[ys % th, xs % tw]
img = Image.fromarray(np.clip(g2, 0, 255).astype(np.uint8))
img = img.filter(ImageFilter.UnsharpMask(1.5, 40, 2))
lado = 2048
img.resize((lado, round(lado * H / W)), Image.LANCZOS).save(os.path.join(SAI, 'chao.jpg'), quality=86)

# 3) em metros: o centro do recorte é a origem; x para a direita, z para baixo (sul, a avenida)
mx = lambda u: round((u - W / 2) * M, 2)
mz = lambda v: round((v - H / 2) * M, 2)
def caixa(u0, v0, u1, v1):
    return {'x': [mx(u0), mx(u1)], 'z': [mz(v0), mz(v1)]}

# torres medidas sobre a implantação (px do recorte). Qual torre é cada bloco: confirmar com a incorporadora.
torres = [
    {'nome': 'Bloco 1', 'andares': 24, **caixa(1262, 170, 1393, 480)},
    {'nome': 'Bloco 2', 'andares': 20, **caixa(897, 250, 1003, 525)},
    {'nome': 'Bloco 3', 'andares': 20, **caixa(1133, 565, 1433, 690)},
]
garagem = caixa(753, 740, 1491, 1072)
lazer = {'piscina': caixa(1100, 300, 1143, 440), 'quiosques': [caixa(1060, 460, 1130, 535), caixa(1140, 222, 1205, 275), caixa(1062, 222, 1107, 275)]}

# 4) árvores: manchas de verde-escuro no gramado (as copas desenhadas no folder), fora dos prédios
arr = np.asarray(im).astype(np.float32)
R, G, B = arr[..., 0], arr[..., 1], arr[..., 2]
lum = 0.3 * R + 0.59 * G + 0.11 * B
copa = (G > R + 8) & (G > B + 4) & (lum < 95)
laranja = (R > 200) & (G > 130) & (B < 80)            # as árvores amarelas da avenida
ocupado = np.zeros((H, W), bool)
for t in torres:
    pass
for (u0, v0, u1, v1) in [(1262, 170, 1393, 480), (897, 250, 1003, 525), (1133, 565, 1433, 690), (753, 740, 1491, 1072), (236, 325, 846, 760)]:
    ocupado[v0:v1, u0:u1] = True
arvores = []
passo = 16
for v in range(0, H - passo, passo):
    for u in range(0, W - passo, passo):
        if ocupado[v:v + passo, u:u + passo].any():
            continue
        c = copa[v:v + passo, u:u + passo].mean()
        l = laranja[v:v + passo, u:u + passo].mean()
        if c > 0.42 or l > 0.25:
            j = rng.uniform(-4, 4, 2)
            arvores.append({'p': [mx(u + passo / 2 + j[0]), mz(v + passo / 2 + j[1])], 'tipo': 'ipe' if l > 0.25 else 'copa', 'h': round(float(rng.uniform(5, 9)), 1)})

json.dump({'escala': M, 'chao': {'w': round(W * M, 2), 'd': round(H * M, 2)}, 'torres': torres, 'garagem': garagem, 'lazer': lazer,
           'arvores': arvores, 'pe_direito': 2.9}, open(os.path.join(SAI, 'empreendimento.json'), 'w'), indent=1)
print('chão', W * M, 'x', H * M, 'm;', len(arvores), 'árvores')
