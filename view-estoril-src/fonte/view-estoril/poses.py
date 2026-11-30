# Câmeras da maquete (eixos do glTF: y sobe, a frente é +z), no formato que o maquete3d.js lê.
import math

def orbita(alvo, az, el, dist):
    a, e = math.radians(az), math.radians(el)
    return [round(alvo[0] + math.sin(a) * math.cos(e) * dist, 3), round(alvo[1] + math.sin(e) * dist, 3), round(alvo[2] + math.cos(a) * math.cos(e) * dist, 3)]

# cômodos: (planta, câmera u v, alvo u v, lente) em pixels da planta — o olhar que termina na foto do decorado
COMODOS = {
    'q1': ('q1', (250, 410), (60, 150), 22),
    'q2a': ('q2a', (390, 215), (390, 40), 20),
    'q2b': ('q2b', (640, 360), (860, 150), 22),
    'q3': ('q3', (390, 610), (190, 450), 22),
    'living': ('q3', (860, 480), (620, 120), 22),
    'quarto': ('q3', (520, 235), (300, 70), 22),
}
# o ponto de cada apartamento na planta (o cômodo principal)
PONTOS = {'q1': (270, 200), 'q2a': (640, 330), 'q2b': (300, 230), 'q3': (690, 380)}

def poses(pecas, TW, TD, ponto, H, LAJE):
    alvo = [0.0, 0.0, 0.3]
    larg = TW
    corte = {'loc': orbita(alvo, -8, 56, larg * 2.05), 'alvo': alvo, 'lente': 50, 'sx': 0.0, 'sy': 0.0}
    frente_alvo = [0.0, 0.6, TD / 2]
    frente = {'loc': orbita(frente_alvo, -6, 7, larg / (0.72 * 0.72)), 'alvo': frente_alvo, 'lente': 50, 'sx': 0.0, 'sy': 0.0}
    comodos = {}
    for id_, (k, cam, olha, lente) in COMODOS.items():
        P = pecas[k]
        comodos[id_] = {'loc': ponto(P, *cam, 3.1), 'alvo': ponto(P, *olha, 0.2), 'lente': lente, 'sx': 0.0, 'sy': 0.0}
    hot = {k: ponto(pecas[k], *PONTOS[k], 0.9) for k in PONTOS}
    return {'tipologia': 'pavimento', 'quadro': [1600, 900], 'sensor': 36, 'frente': frente, 'corte': corte, 'comodos': comodos,
            'hotspots': hot, 'caixa': {'x': [round(-TW / 2, 2), round(TW / 2, 2)], 'y': [-LAJE, H], 'z': [round(-TD / 2, 2), round(TD / 2, 2)]},
            'centro': [0.0, 1.0, 0.0]}


def projeta(pose, p, W=3200, H=1800, sensor=36):
    """a mesma conta do fonte/hotspots.mjs: ponto 3D → fração do quadro da câmera do corte"""
    sub = lambda a, b: [a[i] - b[i] for i in range(3)]
    dot = lambda a, b: sum(a[i] * b[i] for i in range(3))
    norm = lambda a: [v / math.sqrt(dot(a, a)) for v in a]
    cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    f = norm(sub(pose['alvo'], pose['loc'])); r = norm(cross(f, [0, 1, 0])); u = cross(r, f)
    k = pose['lente'] / sensor
    d = sub(p, pose['loc']); z = dot(d, f)
    return [0.5 + (dot(d, r) / z) * k - pose['sx'], 0.5 - ((dot(d, u) / z) * k - pose['sy']) * (W / H)]

def pontos_2d(j):
    """hotspots.json da imagem fixa (a reserva sem WebGL), com o foco = a caixa da maquete projetada"""
    c = j['corte']; cx = j['caixa']
    cantos = [projeta(c, [x, y, z]) for x in cx['x'] for y in cx['y'] for z in cx['z']]
    xs = [p[0] for p in cantos]; ys = [p[1] for p in cantos]
    r4 = lambda v: round(v, 4)
    return {'res': {'pavimento': [3200, 1800]},
            'foco': {'pavimento': {'x0': r4(min(xs)), 'y0': r4(min(ys)), 'x1': r4(max(xs)), 'y1': r4(max(ys))}},
            'pavimento': {k: [r4(v) for v in projeta(c, p)] for k, p in j['hotspots'].items()}}
