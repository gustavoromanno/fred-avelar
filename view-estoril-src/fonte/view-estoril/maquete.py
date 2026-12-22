# Maquete 3D do pavimento do View Estoril, montada em código a partir das plantas humanizadas do folder.
# O .glb leva o piso e as paredes: o piso troca o desenho do folder por madeira (quartos) e porcelanato (o resto), em
# escala real, sem os nomes dos cômodos; as paredes saem da planta (paredes.py). Os móveis e as plantas vão como lista
# (pavimento.json → "mobilia" e "plantas") e o site os monta com materiais e luz de verdade (src/motion/explorador/
# realismo.js). Grava public/modelos/pavimento-2048.glb e -4096.glb e pavimento.json.
#   python3 fonte/view-estoril/maquete.py
import json, math, struct, io, os
import numpy as np
from PIL import Image, ImageFilter
from paredes import mascara
from moveis import MOVEIS

AQUI = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(AQUI, '..', '..', 'public', 'modelos')
os.makedirs(PUB, exist_ok=True)

# área privativa do folder: dá a escala de cada planta (m por pixel), com ~12% de paredes e varanda
PLANTAS = {'q1': 42.85, 'q2a': 47.31, 'q2b': 54.44, 'q3': 59.12}
GRADE = [['q1', 'q2a'], ['q2b', 'q3']]
VAO = 1.8
H_PAREDE = 1.6
LAJE = 0.22
PAREDE = np.array([0.93, 0.91, 0.88])
CORTE = np.array([0.17, 0.16, 0.15])
LAJE_COR = np.array([0.80, 0.77, 0.72])
SOL = {(0, 0, 1): 1.0, (0, 0, -1): 1.0, (1, 0, 0): 1.0, (-1, 0, 0): 1.0}  # a luz agora é de verdade

def retangulos(m):
    """máscara → retângulos (y0, y1, x0, x1) unindo corridas iguais de linhas seguidas"""
    H, W = m.shape
    abertos, saida = {}, []
    for y in range(H + 1):
        corridas = set()
        if y < H:
            row = m[y]
            d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
            ini, fim = np.where(d == 1)[0], np.where(d == -1)[0]
            corridas = set(zip(ini.tolist(), fim.tolist()))
        for k in list(abertos):
            if k not in corridas:
                saida.append((abertos.pop(k), y, k[0], k[1]))
        for k in corridas:
            if k not in abertos:
                abertos[k] = y
    return saida

class Malha:
    def __init__(self):
        self.p, self.uv, self.c, self.i = [], [], [], []
    def quad(self, a, b, c, d, uv, cor):
        n = len(self.p)
        self.p += [a, b, c, d]; self.uv += uv; self.c += [cor] * 4
        self.i += [n, n + 1, n + 2, n, n + 2, n + 3]

def caixa(m, x0, x1, z0, z1, y0, y1, cor_lado, cor_topo, uv_topo, uv_lado, lados=True):
    # topo (y1), voltado para cima
    m.quad((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), uv_topo, cor_topo)
    if not lados:
        return
    for (nx, nz), pts in {
        (0, 1): [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
        (0, -1): [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)],
        (1, 0): [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)],
        (-1, 0): [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
    }.items():
        k = SOL[(nx, 0, nz)]
        # escurece embaixo (oclusão de contato)
        c = np.clip(cor_lado * k, 0, 1)
        cb = np.clip(cor_lado * k * 0.88, 0, 1)
        n = len(m.p)
        m.p += pts; m.uv += uv_lado(nx, nz); m.c += [tuple(cb), tuple(cb), tuple(c), tuple(c)]
        m.i += [n, n + 1, n + 2, n, n + 2, n + 3]

def monta():
    pecas = {}
    for k, area in PLANTAS.items():
        img = Image.open(os.path.join(AQUI, 'plantas', f'{k}.png')).convert('RGBA')
        a = np.asarray(img)
        pe = a[..., 3] > 128
        s = math.sqrt(area * 1.12 / pe.sum())
        pecas[k] = dict(img=img, pe=pe, s=s, W=img.size[0], H=img.size[1], w=img.size[0] * s, h=img.size[1] * s)
    larg = [max(pecas[GRADE[0][c]]['w'], pecas[GRADE[1][c]]['w']) for c in range(2)]
    alt = [max(pecas[k]['h'] for k in GRADE[r]) for r in range(2)]
    TW, TD = sum(larg) + VAO, sum(alt) + VAO
    for r in range(2):
        for c in range(2):
            k = GRADE[r][c]; P = pecas[k]
            cx = -TW / 2 + sum(larg[:c]) + VAO * c + larg[c] / 2
            cz = -TD / 2 + sum(alt[:r]) + VAO * r + alt[r] / 2
            P['ox'], P['oz'] = cx - P['w'] / 2, cz - P['h'] / 2
    return pecas, TW, TD

def ocupacao(k, P):
    """paredes (alisadas) e pegada dos móveis, em pixels da planta"""
    W, H = P['W'], P['H']
    par = mascara(os.path.join(AQUI, 'plantas', f'{k}.png'))
    # alisa a borda serrilhada: mediana e depois fecha frestas
    im = Image.fromarray((par * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(7))
    im = im.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    par = np.asarray(im) > 127
    mov = np.zeros((H, W), bool)
    for (_, u0, v0, u1, v1, _l) in MOVEIS.get(k, []):
        mov[v0:v1, u0:u1] = True
    return par, mov

TEX = os.path.join(AQUI, 'texturas')
MATERIAIS_PISO = {  # arquivo e quantos metros a imagem cobre
    'madeira': ('madeira-piso.jpg', 1.6),
    'porcelanato': ('porcelanato.jpg', 1.8),
}

def classes_do_piso(P, k):
    """madeira nos quartos (moveis.QUARTOS), porcelanato no resto"""
    from moveis import QUARTOS
    m = np.zeros((P['H'], P['W']), bool)
    for (u0, v0, u1, v1) in QUARTOS.get(k, []):
        m[v0:v1, u0:u1] = True
    return m

def ladrilha(arq, metros, P, escala):
    """o material repetido em escala real sobre a área da planta (alinhado ao mundo, para os apartamentos emendarem)"""
    W, H, s = P['W'] * escala, P['H'] * escala, P['s'] / escala
    src = np.asarray(Image.open(os.path.join(TEX, arq)).convert('RGB'))
    n = src.shape[0]
    xs = ((P['ox'] + (np.arange(W) + 0.5) * s) / metros * n).astype(np.int64) % n
    zs = ((P['oz'] + (np.arange(H) + 0.5) * s) / metros * n).astype(np.int64) % n
    return src[zs[:, None], xs[None, :]].astype(np.float32)

def textura(P, k, escala):
    """o piso de verdade (madeira e porcelanato em escala real) com a sombra de contato das paredes e dos móveis, e uma
    faixa branca embaixo (o branco que paredes e laterais usam, tingido pela cor do vértice)"""
    W, H = P['W'], P['H']
    madeira = classes_do_piso(P, k)
    par, mov = P['ocup']
    occ = Image.fromarray(((par | mov) * 255).astype(np.uint8))
    r = max(2, round(0.12 / P['s']))
    perto = np.asarray(occ.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
    escurece = 1 - 0.22 * perto
    escurece[par] = 1.0
    grande = lambda m, modo=Image.NEAREST: np.asarray(Image.fromarray(m).resize((W * escala, H * escala), modo))
    mad = grande((madeira * 255).astype(np.uint8), Image.BILINEAR).astype(np.float32)[..., None] / 255
    esc = grande((escurece * 255).astype(np.uint8), Image.BILINEAR).astype(np.float32)[..., None] / 255
    piso = ladrilha(*MATERIAIS_PISO['madeira'], P, escala) * mad + ladrilha(*MATERIAIS_PISO['porcelanato'], P, escala) * (1 - mad)
    piso *= esc
    fundo = Image.fromarray(np.clip(piso, 0, 255).astype(np.uint8))
    t = Image.new('RGB', (W * escala, (H + 16) * escala), (255, 255, 255))
    t.paste(fundo, (0, 0))
    return t

def malha_da_planta(k, P):
    m = Malha()
    W, H, s, ox, oz = P['W'], P['H'], P['s'], P['ox'], P['oz']
    Ht = H + 16
    U = lambda u, v: (u / W, v / Ht)
    branco = [(8 / W, (H + 8) / Ht)] * 4
    X = lambda u: ox + u * s
    Z = lambda v: oz + v * s
    # piso: o contorno da planta em células de 4 px, com a laje por baixo
    C = 4
    pe = P['pe'][: H // C * C, : W // C * C].reshape(H // C, C, W // C, C).mean((1, 3)) > 0.5
    for (y0, y1, x0, x1) in retangulos(pe):
        u0, u1, v0, v1 = x0 * C, x1 * C, y0 * C, y1 * C
        caixa(m, X(u0), X(u1), Z(v0), Z(v1), -LAJE, 0.0, LAJE_COR, (1, 1, 1),
              [U(u0, v1), U(u1, v1), U(u1, v0), U(u0, v0)], lambda nx, nz: branco)
    # paredes: células de 3 px, da máscara alisada
    C = 3
    par = P['ocup'][0]
    par = par[: H // C * C, : W // C * C].reshape(H // C, C, W // C, C).mean((1, 3)) > 0.5
    for (y0, y1, x0, x1) in retangulos(par):
        caixa(m, X(x0 * C), X(x1 * C), Z(y0 * C), Z(y1 * C), 0.0, H_PAREDE, PAREDE, tuple(CORTE), branco, lambda nx, nz: branco)
    return m

def glb(arquivo, malhas):
    """grava um .glb: uma malha e um material (textura) por apartamento"""
    bin_ = bytearray(); views, acessos, meshes, mats, texs, imgs = [], [], [], [], [], []
    def view(dados, alvo=None):
        while len(bin_) % 4: bin_.append(0)
        off = len(bin_); bin_.extend(dados)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(dados)}
        if alvo: v['target'] = alvo
        views.append(v); return len(views) - 1
    def acesso(arr, tipo, comp, minmax=False, alvo=34962):
        a = {'bufferView': view(arr.tobytes(), alvo), 'componentType': comp, 'count': len(arr), 'type': tipo}
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        acessos.append(a); return len(acessos) - 1
    for nome, (m, tex) in malhas.items():
        buf = io.BytesIO(); tex.save(buf, 'JPEG', quality=90)
        imgs.append({'bufferView': view(buf.getvalue()), 'mimeType': 'image/jpeg'})
        texs.append({'source': len(imgs) - 1, 'sampler': 0})
        mats.append({'name': nome, 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(texs) - 1}, 'metallicFactor': 0}, 'doubleSided': True})
        P = np.array(m.p, np.float32); UV = np.array(m.uv, np.float32); Cc = np.array(m.c, np.float32); I = np.array(m.i, np.uint32)
        prim = {'attributes': {'POSITION': acesso(P, 'VEC3', 5126, True), 'TEXCOORD_0': acesso(UV, 'VEC2', 5126), 'COLOR_0': acesso(Cc, 'VEC3', 5126)},
                'indices': acesso(I, 'SCALAR', 5125, alvo=34963), 'material': len(mats) - 1}
        meshes.append({'name': nome, 'primitives': [prim]})
    while len(bin_) % 4: bin_.append(0)
    gltf = {'asset': {'version': '2.0', 'generator': 'view-estoril maquete.py'}, 'scene': 0,
            'scenes': [{'nodes': list(range(len(meshes)))}], 'nodes': [{'mesh': i, 'name': meshes[i]['name']} for i in range(len(meshes))],
            'meshes': meshes, 'materials': mats, 'textures': texs, 'images': imgs,
            'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
            'accessors': acessos, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
    js = json.dumps(gltf, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    with open(arquivo, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)

def mobilia(pecas):
    """os móveis em metros, com a cor média do folder na pegada (o tecido da cama e do sofá sai dela)"""
    from moveis import PLANTAS_VASO
    lista, plantas = [], []
    r3 = lambda v: round(float(v), 3)
    for k, P in pecas.items():
        arr = np.asarray(P['img'].convert('RGB')).astype(float) / 255
        for (tipo, u0, v0, u1, v1, lado) in MOVEIS.get(k, []):
            reg = arr[v0:v1, u0:u1].reshape(-1, 3)
            cor = np.median(reg, 0)
            item = {'apto': k, 'tipo': tipo, 'x': [r3(P['ox'] + u0 * P['s']), r3(P['ox'] + u1 * P['s'])],
                    'z': [r3(P['oz'] + v0 * P['s']), r3(P['oz'] + v1 * P['s'])], 'cor': [r3(c) for c in cor]}
            if isinstance(lado, str): item['lado'] = lado
            elif lado is not None: item['h'] = float(lado)
            lista.append(item)
        for (modelo, u, v, altura) in PLANTAS_VASO.get(k, []):
            plantas.append({'modelo': modelo, 'p': [r3(P['ox'] + u * P['s']), 0, r3(P['oz'] + v * P['s'])], 'altura': altura})
    return lista, plantas

def ponto(P, u, v, y=0.0):
    return [round(P['ox'] + u * P['s'], 3), y, round(P['oz'] + v * P['s'], 3)]

if __name__ == '__main__':
    pecas, TW, TD = monta()
    for k, P in pecas.items():
        P['ocup'] = ocupacao(k, P)
    geo = {k: malha_da_planta(k, P) for k, P in pecas.items()}
    for lado, escala in ((2048, 1), (4096, 2)):
        glb(os.path.join(PUB, f'pavimento-{lado}.glb'), {k: (geo[k], textura(P, k, escala)) for k, P in pecas.items()})
    from poses import poses
    j = poses(pecas, TW, TD, ponto, H_PAREDE, LAJE)
    j['mobilia'], j['plantas'] = mobilia(pecas)
    j['parede'] = H_PAREDE
    j['folhas'] = {k: {'ox': round(P['ox'], 4), 'oz': round(P['oz'], 4), 's': P['s'], 'W': P['W'], 'H': P['H']} for k, P in pecas.items()}
    json.dump(j, open(os.path.join(PUB, 'pavimento.json'), 'w'), indent=1)
    from poses import pontos_2d
    json.dump(pontos_2d(j), open(os.path.join(PUB, '..', 'img', 'hotspots.json'), 'w'), indent=1)
    print('ok', round(TW, 2), 'x', round(TD, 2), 'm;', sum(len(m.i) // 3 for m in geo.values()), 'triângulos')
