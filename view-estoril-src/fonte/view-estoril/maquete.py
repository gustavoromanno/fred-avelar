# Maquete 3D do pavimento do View Estoril, montada em código a partir das plantas humanizadas do folder.
# O piso de cada apartamento é a própria planta (textura); as paredes saem da planta (paredes.py) e sobem 2,1 m;
# os móveis principais sobem em volumes simples com o desenho da planta no tampo. A luz vai assada nas cores dos
# vértices (o site desenha sem luz). Grava public/modelos/pavimento-2048.glb e -4096.glb e pavimento.json.
#   python3 fonte/view-estoril/maquete.py
import json, math, struct, io, os
import numpy as np
from PIL import Image
from paredes import mascara
from moveis import MOVEIS

AQUI = os.path.dirname(os.path.abspath(__file__))
PUB = os.path.join(AQUI, '..', '..', 'public', 'modelos')
os.makedirs(PUB, exist_ok=True)

# área privativa do folder: dá a escala de cada planta (m por pixel), com ~12% de paredes e varanda
PLANTAS = {'q1': 42.85, 'q2a': 47.31, 'q2b': 54.44, 'q3': 59.12}
GRADE = [['q1', 'q2a'], ['q2b', 'q3']]
VAO = 1.8
H_PAREDE = 1.5
LAJE = 0.22
PAREDE = np.array([0.90, 0.86, 0.80])
CORTE = np.array([0.17, 0.16, 0.15])
LAJE_COR = np.array([0.80, 0.77, 0.72])
SOL = {(0, 0, 1): 0.96, (0, 0, -1): 0.62, (1, 0, 0): 0.80, (-1, 0, 0): 0.72}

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
        cb = np.clip(cor_lado * k * 0.72, 0, 1)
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

def textura(P):
    """a planta com uma faixa branca embaixo (o branco que paredes e laterais usam, tingido pela cor do vértice)"""
    W, H = P['W'], P['H']
    t = Image.new('RGB', (W, H + 16), (255, 255, 255))
    fundo = Image.new('RGB', (W, H), (235, 229, 220))
    fundo.paste(P['img'].convert('RGB'), (0, 0), P['img'])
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
    # paredes: células de 3 px
    C = 3
    par = mascara(os.path.join(AQUI, 'plantas', f'{k}.png'))
    par = par[: H // C * C, : W // C * C].reshape(H // C, C, W // C, C).mean((1, 3)) > 0.4
    for (y0, y1, x0, x1) in retangulos(par):
        caixa(m, X(x0 * C), X(x1 * C), Z(y0 * C), Z(y1 * C), 0.0, H_PAREDE, PAREDE, tuple(CORTE), branco, lambda nx, nz: branco)
    # móveis: o tampo leva o desenho da planta; as laterais, a cor média do móvel
    arr = np.asarray(P['img'].convert('RGB')).astype(float) / 255
    for (u0, v0, u1, v1, alto) in MOVEIS.get(k, []):
        cor = arr[v0:v1, u0:u1].reshape(-1, 3).mean(0) * 0.95
        n0 = len(m.p)
        caixa(m, X(u0), X(u1), Z(v0), Z(v1), 0.0, alto, cor, (1, 1, 1),
              [U(u0, v1), U(u1, v1), U(u1, v0), U(u0, v0)], lambda nx, nz: branco)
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

def ponto(P, u, v, y=0.0):
    return [round(P['ox'] + u * P['s'], 3), y, round(P['oz'] + v * P['s'], 3)]

if __name__ == '__main__':
    pecas, TW, TD = monta()
    malhas = {k: (malha_da_planta(k, P), textura(P)) for k, P in pecas.items()}
    for lado in (2048, 4096):
        glb(os.path.join(PUB, f'pavimento-{lado}.glb'), malhas)
    from poses import poses
    j = poses(pecas, TW, TD, ponto, H_PAREDE, LAJE)
    json.dump(j, open(os.path.join(PUB, 'pavimento.json'), 'w'), indent=1)
    from poses import pontos_2d
    json.dump(pontos_2d(j), open(os.path.join(PUB, '..', 'img', 'hotspots.json'), 'w'), indent=1)
    print('ok', round(TW, 2), 'x', round(TD, 2), 'm;', sum(len(m.i) // 3 for m, _ in malhas.values()), 'triângulos')
