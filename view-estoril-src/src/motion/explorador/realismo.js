// A maquete "de verdade": luz do sol com sombra, luz ambiente de interior e materiais físicos (tecido, carvalho, pedra,
// laca, louça, metal) nos móveis, montados aqui a partir da lista do pavimento.json ("mobilia" e "plantas", gravada
// por fonte/view-estoril/maquete.py). O .glb traz só o piso (madeira e porcelanato em escala real) e as paredes.
// Texturas: carvalho, linho e plantas em vaso do Poly Haven (CC0); a pedra e o porcelanato são gerados.
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PMREMGenerator,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Color,
  Box3,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const preparados = new WeakSet();

/** sombra suave, tom de cinema e o reflexo de uma sala clara (uma vez por renderer) */
function preparaRenderer(renderer, cena) {
  if (preparados.has(renderer)) return;
  preparados.add(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  const pmrem = new PMREMGenerator(renderer);
  cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  cena.environmentIntensity = 0.32;
  pmrem.dispose();
}

export async function deixaReal({ renderer, cena, grupo, modelo, poses, base, loader, movel }) {
  preparaRenderer(renderer, cena);
  const dir = `${base}/real/`;
  const tl = new TextureLoader();
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const carrega = (arq, cor = true) =>
    tl.loadAsync(dir + arq).then((t) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = aniso;
      if (cor) t.colorSpace = SRGBColorSpace;
      return t;
    });
  const [tecidoT, tecidoN, carvalhoT, carvalhoN, pedraT] = await Promise.all([
    carrega('tecido.jpg'), carrega('tecido-nor.jpg', false), carrega('carvalho.jpg'), carrega('carvalho-nor.jpg', false), carrega('pedra.jpg'),
  ]);

  // ---------- piso e paredes do .glb ----------
  modelo.traverse((o) => {
    if (!o.isMesh) return;
    const map = o.material.map;
    if (map) {
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = aniso;
    }
    o.geometry.computeVertexNormals();
    o.material = new MeshStandardMaterial({ map, vertexColors: !!o.geometry.attributes.color, roughness: 0.6, metalness: 0, side: DoubleSide });
    o.castShadow = o.receiveShadow = true;
  });

  // ---------- luz ----------
  const { x: [x0, x1], z: [z0, z1] } = poses.caixa;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const ceu = new HemisphereLight(0xf3f1ee, 0x9c8a72, 0.55);
  const sol = new DirectionalLight(0xffe7c8, 3.4);
  sol.position.set(cx - 12, 11, cz + 9);
  sol.target.position.set(cx, 0, cz);
  sol.castShadow = true;
  const lado = movel ? 1024 : 2048;
  sol.shadow.mapSize.set(lado, lado);
  const sc = sol.shadow.camera;
  const meio = Math.max(x1 - x0, z1 - z0) * 0.62;
  sc.left = -meio; sc.right = meio; sc.top = meio; sc.bottom = -meio; sc.near = 1; sc.far = 50;
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.02;
  sol.shadow.radius = 4;
  grupo.add(ceu, sol, sol.target);

  // ---------- materiais ----------
  const repete = (t, u, v) => {
    const c = t.clone();
    c.repeat.set(u, v);
    c.needsUpdate = true;
    return c;
  };
  const cache = new Map();
  const mat = (chave, faz) => (cache.has(chave) ? cache.get(chave) : (cache.set(chave, faz()), cache.get(chave)));
  const tecido = (cor, escala = 1.5) =>
    mat(`tecido${cor}${escala}`, () => new MeshStandardMaterial({ color: new Color(cor), map: repete(tecidoT, escala, escala), normalMap: repete(tecidoN, escala, escala), roughness: 0.95 }));
  const carvalho = (u = 1, v = 1) => mat(`carvalho${u}${v}`, () => new MeshStandardMaterial({ map: repete(carvalhoT, u, v), normalMap: repete(carvalhoN, u, v), roughness: 0.5 }));
  const laca = mat('laca', () => new MeshStandardMaterial({ color: 0xe6ded1, roughness: 0.38 }));
  const pedra = mat('pedra', () => new MeshStandardMaterial({ map: pedraT, roughness: 0.22 }));
  const louca = mat('louca', () => new MeshStandardMaterial({ color: 0xf7f6f3, roughness: 0.1 }));
  const metal = mat('metal', () => new MeshStandardMaterial({ color: 0x232325, roughness: 0.35, metalness: 0.7 }));
  const inox = mat('inox', () => new MeshStandardMaterial({ color: 0xc9cbcd, roughness: 0.28, metalness: 0.9 }));
  const vidroPreto = mat('vidroPreto', () => new MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.12, metalness: 0.3 }));
  const sombraRodape = mat('rodape', () => new MeshStandardMaterial({ color: 0x3a3631, roughness: 0.8 }));

  const moveis = new Group();
  grupo.add(moveis);
  /** caixa de cantos arredondados: x, y e z em metros (de, até) */
  function caixa(material, xa, xb, ya, yb, za, zb, raio = 0.01) {
    const w = Math.abs(xb - xa), h = Math.abs(yb - ya), d = Math.abs(zb - za);
    if (w < 0.004 || h < 0.004 || d < 0.004) return null;
    const r = Math.min(raio, Math.min(w, h, d) / 2 - 0.001);
    const g = r > 0.004 ? new RoundedBoxGeometry(w, h, d, 3, r) : new BoxGeometry(w, h, d);
    const m = new Mesh(g, material);
    m.position.set((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2);
    m.castShadow = m.receiveShadow = true;
    moveis.add(m);
    return m;
  }
  function cilindro(material, x, z, r, ya, yb, sx = 1, sz = 1) {
    const m = new Mesh(new CylinderGeometry(r, r, yb - ya, 28), material);
    m.position.set(x, (ya + yb) / 2, z);
    m.scale.set(sx, 1, sz);
    m.castShadow = m.receiveShadow = true;
    moveis.add(m);
    return m;
  }

  // retângulo da peça e recortes a partir do lado (cabeceira, encosto, fundo)
  const ret = (it) => ({ x0: it.x[0], x1: it.x[1], z0: it.z[0], z1: it.z[1] });
  const prof = (r, lado) => (lado === 'n' || lado === 's' ? r.z1 - r.z0 : r.x1 - r.x0);
  const larg = (r, lado) => (lado === 'n' || lado === 's' ? r.x1 - r.x0 : r.z1 - r.z0);
  /** de a até b metros a partir do lado */
  function faixa(r, lado, a, b) {
    if (lado === 'n') return { ...r, z0: r.z0 + a, z1: r.z0 + b };
    if (lado === 's') return { ...r, z0: r.z1 - b, z1: r.z1 - a };
    if (lado === 'o') return { ...r, x0: r.x0 + a, x1: r.x0 + b };
    return { ...r, x0: r.x1 - b, x1: r.x1 - a };
  }
  /** de a até b metros ao longo do lado */
  function ao_longo(r, lado, a, b) {
    if (lado === 'n' || lado === 's') return { ...r, x0: r.x0 + a, x1: r.x0 + b };
    return { ...r, z0: r.z0 + a, z1: r.z0 + b };
  }
  const encolhe = (r, e) => ({ x0: r.x0 + e, x1: r.x1 - e, z0: r.z0 + e, z1: r.z1 - e });
  const bx = (material, r, ya, yb, raio) => caixa(material, r.x0, r.x1, ya, yb, r.z0, r.z1, raio);
  const hex = (c, k = 1) => new Color(c[0] * k, c[1] * k, c[2] * k).getHex();
  /** o tom do folder, puxado para um tecido claro e natural */
  const suaviza = (c, claro = 0.35) => [0, 1, 2].map((i) => c[i] * (1 - claro) + 0.9 * claro);

  const ACENTOS = [0xb4683f, 0x7f8c63, 0xc9a56b, 0x6f8190];
  let acento = 0;

  for (const it of poses.mobilia) {
    const r = ret(it);
    const L = it.lado;
    switch (it.tipo) {
      case 'cama': {
        const p = prof(r, L), w = larg(r, L);
        bx(metal, encolhe(r, 0.12), 0, 0.1, 0.01);
        bx(tecido(0xcfc7ba, 2), encolhe(faixa(r, L, 0.06, p), 0.02), 0.1, 0.32, 0.04);
        bx(tecido(0xf4f1ec, 2), encolhe(faixa(r, L, 0.08, p), 0.03), 0.32, 0.55, 0.07);
        bx(tecido(hex(suaviza(it.cor, 0.05)), 2.5), encolhe(faixa(r, L, p * 0.42, p + 0.01), -0.015), 0.5, 0.6, 0.04);
        bx(tecido(hex(suaviza(it.cor, 0.0), 0.8), 2), faixa(r, L, 0, 0.08), 0, 1.15, 0.035);
        const n = w < 1.2 ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const a = n === 1 ? w * 0.18 : i === 0 ? w * 0.08 : w * 0.53;
          const b = n === 1 ? w * 0.82 : i === 0 ? w * 0.47 : w * 0.92;
          bx(tecido(0xfbfaf7, 1), faixa(ao_longo(r, L, a, b), L, 0.12, 0.5), 0.55, 0.7, 0.07);
        }
        break;
      }
      case 'sofa': {
        const p = prof(r, L), w = larg(r, L);
        const cor = hex(suaviza(it.cor, 0.12));
        for (const [a, b] of [[0.06, 0.12], [w - 0.12, w - 0.06]]) {
          for (const [c, d] of [[0.06, 0.12], [p - 0.12, p - 0.06]]) bx(metal, faixa(ao_longo(r, L, a, b), L, c, d), 0, 0.1, 0.005);
        }
        bx(tecido(cor), encolhe(r, 0.01), 0.1, 0.4, 0.05);
        bx(tecido(cor), faixa(ao_longo(r, L, 0.02, w - 0.02), L, 0.01, 0.24), 0.4, 0.86, 0.08);
        for (const [a, b] of [[0, 0.16], [w - 0.16, w]]) bx(tecido(cor), ao_longo(r, L, a, b), 0.1, 0.62, 0.06);
        const n = Math.max(2, Math.round((w - 0.32) / 0.75));
        const passo = (w - 0.32) / n;
        for (let i = 0; i < n; i++) {
          bx(tecido(cor), faixa(ao_longo(r, L, 0.16 + i * passo + 0.01, 0.16 + (i + 1) * passo - 0.01), L, 0.24, p - 0.02), 0.4, 0.52, 0.06);
        }
        for (const [a, b] of [[0.2, 0.62], [w - 0.62, w - 0.2]]) {
          bx(tecido(ACENTOS[acento++ % ACENTOS.length], 1.2), faixa(ao_longo(r, L, a, b), L, 0.25, 0.39), 0.52, 0.9, 0.07);
        }
        break;
      }
      case 'mesa': {
        const w = r.x1 - r.x0, d = r.z1 - r.z0;
        caixa(carvalho(w / 0.9, d / 0.9), r.x0, r.x1, 0.72, 0.76, r.z0, r.z1, 0.012);
        const e = 0.09;
        for (const [x, z] of [[r.x0 + e, r.z0 + e], [r.x1 - e, r.z0 + e], [r.x0 + e, r.z1 - e], [r.x1 - e, r.z1 - e]]) cilindro(metal, x, z, 0.02, 0, 0.72);
        const vertical = d > w;
        const comp = vertical ? d : w;
        const n = Math.max(1, Math.floor(comp / 0.62));
        const c = 0.44, f = 0.1;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          for (const lado of [0, 1]) {
            let q, enc;
            if (vertical) {
              const zc = r.z0 + d * t, xa = lado === 0 ? r.x0 - f - c : r.x1 + f;
              q = { x0: xa, x1: xa + c, z0: zc - c / 2, z1: zc + c / 2 };
              enc = lado === 0 ? 'o' : 'l';
            } else {
              const xc = r.x0 + w * t, za = lado === 0 ? r.z0 - f - c : r.z1 + f;
              q = { x0: xc - c / 2, x1: xc + c / 2, z0: za, z1: za + c };
              enc = lado === 0 ? 'n' : 's';
            }
            for (const [a, b] of [[0.03, 0.06], [c - 0.06, c - 0.03]]) {
              for (const [g, h] of [[0.03, 0.06], [c - 0.06, c - 0.03]]) bx(carvalho(0.2, 1), faixa(ao_longo(q, enc, a, b), enc, g, h), 0, 0.44, 0.006);
            }
            bx(tecido(0xd8cebf, 1), q, 0.44, 0.5, 0.03);
            bx(carvalho(0.6, 0.6), faixa(ao_longo(q, enc, 0.02, c - 0.02), enc, 0, 0.035), 0.5, 0.86, 0.012);
          }
        }
        break;
      }
      case 'bancada': {
        const w = larg(r, L);
        bx(sombraRodape, faixa(r, L, 0, prof(r, L) - 0.06), 0, 0.1, 0.002);
        bx(laca, r, 0.1, 0.86, 0.006);
        bx(pedra, encolhe(r, -0.015), 0.86, 0.9, 0.006);
        const p = prof(r, L);
        if (w > 1.5) {
          bx(vidroPreto, faixa(ao_longo(r, L, w * 0.12, w * 0.12 + 0.6), L, (p - 0.5) / 2, (p + 0.5) / 2), 0.9, 0.908, 0.01);
          const pia = faixa(ao_longo(r, L, w * 0.55, w * 0.55 + 0.55), L, (p - 0.42) / 2, (p + 0.42) / 2);
          bx(inox, pia, 0.902, 0.906, 0.02);
          bx(inox, faixa(ao_longo(r, L, w * 0.55 + 0.25, w * 0.55 + 0.29), L, 0.04, 0.08), 0.9, 1.22, 0.01);
        }
        break;
      }
      case 'armario': {
        const h = (poses.parede ?? 1.6) - 0.03;
        bx(laca, r, 0, h, 0.008);
        // as juntas das portas nos dois lados compridos
        const horizontal = r.x1 - r.x0 > r.z1 - r.z0;
        const comp = horizontal ? r.x1 - r.x0 : r.z1 - r.z0;
        const n = Math.max(1, Math.round(comp / 0.5));
        for (let i = 1; i < n; i++) {
          const t = (horizontal ? r.x0 : r.z0) + (comp * i) / n;
          for (const lado of [0, 1]) {
            if (horizontal) {
              const z = lado ? r.z1 : r.z0;
              caixa(sombraRodape, t - 0.003, t + 0.003, 0.04, h - 0.04, z - 0.002, z + 0.002, 0);
            } else {
              const x = lado ? r.x1 : r.x0;
              caixa(sombraRodape, x - 0.002, x + 0.002, 0.04, h - 0.04, t - 0.003, t + 0.003, 0);
            }
          }
        }
        break;
      }
      case 'vaso': {
        const p = prof(r, L);
        const caixaT = faixa(r, L, 0, Math.min(0.18, p * 0.32));
        bx(louca, encolhe(caixaT, 0.02), 0, 0.78, 0.04);
        const bacia = faixa(r, L, p * 0.3, p);
        const bxc = (bacia.x0 + bacia.x1) / 2, bzc = (bacia.z0 + bacia.z1) / 2;
        const ladoX = L === 'o' || L === 'l';
        const raio = Math.min(bacia.x1 - bacia.x0, bacia.z1 - bacia.z0) / 2 * 0.9;
        cilindro(louca, bxc, bzc, raio * 0.7, 0, 0.36);
        cilindro(louca, bxc, bzc, raio, 0.36, 0.42, ladoX ? 1.25 : 1, ladoX ? 1 : 1.25);
        break;
      }
      case 'pia': {
        bx(carvalho(0.8, 0.8), r, 0.15, 0.82, 0.01);
        bx(pedra, encolhe(r, -0.01), 0.82, 0.85, 0.006);
        const c = encolhe(r, Math.min(r.x1 - r.x0, r.z1 - r.z0) * 0.22);
        bx(louca, c, 0.85, 0.97, 0.05);
        break;
      }
      case 'painel': {
        // rack baixo, o painel ripado atrás e a TV na frente (L = lado que olha para o sofá)
        const fundo = { n: 's', s: 'n', o: 'l', l: 'o' }[L];
        const p = prof(r, L), w = larg(r, L);
        bx(carvalho(w / 1.2, 0.4), faixa(r, L, 0.02, p - 0.06), 0.18, 0.55, 0.01);
        const placa = faixa(r, fundo, 0, 0.03);
        bx(carvalho(w / 1.2, 1.4), placa, 0, 1.58, 0.004);
        // ripas: uma instância por ripa
        const ripas = Math.floor(w / 0.06);
        const g = new BoxGeometry(1, 1, 1);
        const im = new InstancedMesh(g, carvalho(0.08, 1.4), ripas);
        const mtx = new Matrix4();
        for (let i = 0; i < ripas; i++) {
          const q = faixa(ao_longo(r, fundo, i * 0.06 + 0.01, i * 0.06 + 0.045), fundo, 0.03, 0.055);
          mtx.makeScale(q.x1 - q.x0, 1.58, q.z1 - q.z0).setPosition((q.x0 + q.x1) / 2, 0.79, (q.z0 + q.z1) / 2);
          im.setMatrixAt(i, mtx);
        }
        im.castShadow = im.receiveShadow = true;
        moveis.add(im);
        const tw = Math.min(1.25, w * 0.62);
        bx(vidroPreto, faixa(ao_longo(r, L, (w - tw) / 2, (w + tw) / 2), fundo, 0.06, 0.1), 0.82, 1.52, 0.006);
        break;
      }
      case 'bloco': {
        bx(carvalho((r.x1 - r.x0) / 0.9, (r.z1 - r.z0) / 0.9), r, 0, it.h ?? 0.75, 0.012);
        break;
      }
    }
  }

  // ---------- plantas em vaso (Poly Haven, CC0) ----------
  const modelos = {};
  await Promise.all(
    [...new Set((poses.plantas ?? []).map((p) => p.modelo))].map((n) =>
      loader.loadAsync(`${dir}${n}.glb`).then((g) => (modelos[n] = g.scene)).catch(() => null),
    ),
  );
  const caixaP = new Box3(), tam = new Vector3();
  for (const p of poses.plantas ?? []) {
    const fonte = modelos[p.modelo];
    if (!fonte) continue;
    const pl = fonte.clone(true);
    caixaP.setFromObject(pl).getSize(tam);
    const k = p.altura / tam.y;
    pl.scale.setScalar(k);
    pl.position.set(p.p[0], 0, p.p[2]);
    pl.rotation.y = (p.p[0] * 7.1 + p.p[2] * 3.3) % (Math.PI * 2);
    pl.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true;
        if (o.material) o.material.side = DoubleSide;
      }
    });
    moveis.add(pl);
  }
  return grupo;
}
