// Maquete cortada em 3D de verdade: o .glb assado no Blender (fonte/exporta_glb.py), ao vivo no Three.js.
//
// Material sem luz: o atlas já traz a luz do Cycles e o tom (AgX), então o pixel é o que o render daria.
// Câmera igual à do Blender: lente e sensor de 36 mm (quadro virtual de 1600×900, 16:9) mais shift. Uma pose é
// { loc, alvo, lente, sx, sy, q }, em que q = { x, y, s } diz onde esse quadro virtual fica no palco; assim o corte
// em 3D cai exatamente no mesmo lugar da imagem fixa (planta.t), e a pose "de frente" encaixa a laje sobre a laje da
// fachada no fim do zoom. O canvas cobre o palco inteiro e o frustum é recortado do quadro virtual a cada desenho.
//
// O módulo é importado sob demanda (three não entra no carregamento inicial da página).
import { gsap } from 'gsap';
import {
  Color,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  Vector2,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const QUADRO = [1600, 900];
const SENSOR = 36;
const ARRASTO = { az: 25, elMin: 20, elMax: 70 }; // limites do arrasto (graus)
// zoom: 1 é a vista do corte; até ZOOM_MIN da distância (perto de um apartamento). Aproximado, o giro solta mais.
const ZOOM_MIN = 0.28;
const ZOOM_MAX = 1.3;
// giro livre (360°) e inclinação de quase a pino até bem de lado
const EL_MIN = 12;
const EL_MAX = 86;
const lerp = (a, b, u) => a + (b - a) * u;
const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** { loc, alvo } → azimute, elevação e distância em volta do alvo (eixos do glTF: y sobe, a frente é +z) */
function polar(loc, alvo) {
  const dx = loc[0] - alvo[0], dy = loc[1] - alvo[1], dz = loc[2] - alvo[2];
  const dist = Math.hypot(dx, dy, dz);
  return { az: Math.atan2(dx, dz), el: Math.asin(dy / dist), dist };
}

function deOrbita(alvo, az, el, dist) {
  return [
    alvo[0] + Math.sin(az) * Math.cos(el) * dist,
    alvo[1] + Math.sin(el) * dist,
    alvo[2] + Math.cos(az) * Math.cos(el) * dist,
  ];
}

/** arco entre duas poses: gira em volta do alvo em vez de cortar em linha reta */
export function arco(a, b, u) {
  const pa = polar(a.loc, a.alvo), pb = polar(b.loc, b.alvo);
  const alvo = lerp3(a.alvo, b.alvo, u);
  // o azimute dá a volta pelo lado curto
  let daz = pb.az - pa.az;
  if (daz > Math.PI) daz -= Math.PI * 2;
  if (daz < -Math.PI) daz += Math.PI * 2;
  return {
    loc: deOrbita(alvo, pa.az + daz * u, lerp(pa.el, pb.el, u), lerp(pa.dist, pb.dist, u)),
    alvo,
    lente: lerp(a.lente, b.lente, u),
    sx: lerp(a.sx, b.sx, u),
    sy: lerp(a.sy, b.sy, u),
    q: { x: lerp(a.q.x, b.q.x, u), y: lerp(a.q.y, b.q.y, u), s: lerp(a.q.s, b.q.s, u) },
  };
}

/**
 * mergulho no cômodo: a câmera anda por cima das paredes até ficar sobre o cômodo e desce pelo vão sem teto até a
 * altura dos olhos, no olhar exato da foto. O alvo só vira para o da foto na descida.
 */
function mergulho(a, b, u, topoY) {
  const p0 = a.loc, p3 = b.loc;
  const acima = [p3[0], Math.max(topoY + 3.2, p3[1] + 3.6), p3[2]];
  const p1 = [lerp(p0[0], p3[0], 0.55), lerp(p0[1], acima[1], 0.5), lerp(p0[2], p3[2], 0.55)];
  const v = 1 - u;
  const loc = [0, 1, 2].map((i) => v * v * v * p0[i] + 3 * v * v * u * p1[i] + 3 * v * u * u * acima[i] + u * u * u * p3[i]);
  const ua = smooth(0.1, 0.92, u);
  const us = smooth(0.25, 1, u);
  return {
    loc,
    alvo: lerp3(a.alvo, b.alvo, ua),
    lente: lerp(a.lente, b.lente, us),
    sx: lerp(a.sx, b.sx, us),
    sy: lerp(a.sy, b.sy, us),
    q: { x: lerp(a.q.x, b.q.x, us), y: lerp(a.q.y, b.q.y, us), s: lerp(a.q.s, b.q.s, us) },
  };
}

// sombra de contato: um retângulo de borda macia sob a maquete (no render era o shadow catcher)
function texturaSombra() {
  const n = 128;
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = Math.abs((x + 0.5) / n - 0.5) * 2;
      const dy = Math.abs((y + 0.5) / n - 0.5) * 2;
      const a = (1 - smooth(0.66, 1, dx)) * (1 - smooth(0.62, 1, dy));
      // alphaMap do three lê o canal verde
      px.fill(Math.round(a * 255), (y * n + x) * 4, (y * n + x) * 4 + 4);
    }
  }
  const t = new DataTexture(px, n, n, RGBAFormat);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

// vidro: quase invisível de frente, com a borda de fresnel que o render tinha; sem transmissão de verdade
function materialVidro() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { cor: { value: new Color('#9c8a64') }, a0: { value: 0.17 }, a1: { value: 0.5 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 cor; uniform float a0; uniform float a1;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(cor, mix(a0, a1, f * f * f));
        #include <colorspace_fragment>
      }`,
  });
}

export function criaMaquete({ palco, canvas, movel, base = `${import.meta.env.BASE_URL}modelos` }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;

  const cena = new Scene();
  const camera = new PerspectiveCamera();
  camera.matrixAutoUpdate = true;
  const raiz = new Group();
  cena.add(raiz);

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const carga = {}; // tipologia → Promise<{grupo, poses}>
  let atual = null;

  let W = 0, H = 0;
  let dprMax = 2;
  function medeTela() {
    const w = palco.clientWidth, h = palco.clientHeight;
    const dpr = Math.min(devicePixelRatio || 1, movel() ? 1.5 : 2, dprMax);
    if (w === W && h === H && renderer.getPixelRatio() === dpr) return;
    W = w;
    H = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
  }

  /** versão do modelo pelo tamanho da tela em pixels do aparelho */
  const versao = () => (!movel() && Math.max(palco.clientWidth, palco.clientHeight) * Math.min(devicePixelRatio || 1, 2) > 1400 ? '4096' : '2048');

  function preparaMateriais(raizGltf) {
    const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    const malhas = [];
    raizGltf.traverse((o) => { if (o.isMesh) malhas.push(o); });
    for (const m of malhas) {
      const nome = (m.material?.name || m.name || '').toLowerCase();
      if (nome.startsWith('vidro')) {
        m.material = materialVidro();
        m.renderOrder = 3;
      } else if (nome.startsWith('agua')) {
        m.material = new MeshBasicMaterial({ color: 0x3f8583, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide, toneMapped: false });
        m.renderOrder = 1;
      } else if (nome.startsWith('cortinas')) {
        m.material = new MeshBasicMaterial({ color: 0xd9c3a0, transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide, toneMapped: false });
        m.renderOrder = 2;
      } else if (nome.startsWith('folhas')) {
        m.material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
      } else {
        const map = m.material.map;
        if (map) {
          map.colorSpace = SRGBColorSpace;
          map.anisotropy = aniso;
          map.minFilter = LinearMipmapLinearFilter;
          map.magFilter = LinearFilter;
          map.needsUpdate = true;
        }
        // a luz assada nas cores dos vértices (a maquete montada em código) multiplica a textura
        const vertexColors = !!m.geometry.attributes.color;
        m.material = new MeshBasicMaterial({ map, vertexColors, side: DoubleSide, toneMapped: false });
      }
    }
  }

  function carrega(tipologia) {
    return (carga[tipologia] ||= (async () => {
      const poses = await fetch(`${base}/${tipologia}.json`).then((r) => {
        if (!r.ok) throw new Error(`poses ${r.status}`);
        return r.json();
      });
      const gltf = await loader.loadAsync(`${base}/${tipologia}-${versao()}.glb`);
      const grupo = new Group();
      grupo.add(gltf.scene);
      if (poses.mobilia) {
        // a maquete do View Estoril: piso e paredes do .glb, móveis montados aqui, com luz e materiais de verdade
        const { deixaReal } = await import('./realismo.js');
        await deixaReal({ renderer, cena, grupo, modelo: gltf.scene, poses, base, loader, movel: movel() });
      } else {
        preparaMateriais(gltf.scene);
      }
      const { x: [x0, x1], z: [z0, z1], y: [y0] } = poses.caixa;
      const sombra = new Mesh(
        new PlaneGeometry((x1 - x0) * 1.42, (z1 - z0) * 1.5),
        new MeshBasicMaterial({ color: 0x03060a, alphaMap: texturaSombra(), transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }),
      );
      sombra.rotation.x = -Math.PI / 2;
      sombra.position.set((x0 + x1) / 2 + 0.5, y0 - 0.02, (z0 + z1) / 2 - 0.4);
      sombra.renderOrder = -1;
      grupo.add(sombra);
      grupo.visible = false;
      raiz.add(grupo);
      // sobe a textura para a GPU agora: o primeiro quadro da transição não engasga
      renderer.compile(cena, camera);
      grupo.traverse((o) => { if (o.isMesh && o.material?.map) renderer.initTexture(o.material.map); });
      return { grupo, poses };
    })());
  }

  // ---------- pose e desenho ----------
  let pose = null;
  const v = new Vector3();
  const alvoV = new Vector3();
  let hotspots = []; // { id, el, p: Vector3 }
  let aoDesenhar = null;

  function aplicaCamera(p) {
    medeTela();
    const k = SENSOR / p.lente; // largura do sensor na distância focal: tamanho do quadro em profundidade 1
    const fw = QUADRO[0] * p.q.s, fh = QUADRO[1] * p.q.s;
    const asp = QUADRO[1] / QUADRO[0];
    const u0 = (0 - p.q.x) / fw, u1 = (W - p.q.x) / fw;
    const v0 = (0 - p.q.y) / fh, v1 = (H - p.q.y) / fh;
    camera.position.set(p.loc[0], p.loc[1], p.loc[2]);
    alvoV.set(p.alvo[0], p.alvo[1], p.alvo[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(alvoV);
    camera.updateMatrixWorld();
    const dist = camera.position.distanceTo(alvoV);
    const near = Math.max(0.05, dist * 0.2);
    const far = dist + 120;
    camera.near = near;
    camera.far = far;
    const esq = (u0 - 0.5 + p.sx) * k * near;
    const dir = (u1 - 0.5 + p.sx) * k * near;
    const cima = ((0.5 - v0) * asp + p.sy) * k * near;
    const baixo = ((0.5 - v1) * asp + p.sy) * k * near;
    camera.projectionMatrix.makePerspective(esq, dir, cima, baixo, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function projeta(p3) {
    v.copy(p3).project(camera);
    return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z];
  }

  // qualidade que se adapta: se o aparelho não dá conta (quadros acima de ~45 ms), primeiro saem as sombras, depois a
  // resolução cai para 1x. Assim a maquete segue fluida em celular fraco e as transições não arrastam.
  const qualidade = { nivel: 0, t: 0, n: 0, soma: 0 };
  function mede(dt) {
    if (qualidade.nivel >= 2 || dt > 2000) return;
    qualidade.n++;
    qualidade.soma += dt;
    if (qualidade.n < 12) return;
    const media = qualidade.soma / qualidade.n;
    qualidade.n = qualidade.soma = 0;
    if (media < 45) return;
    qualidade.nivel++;
    if (qualidade.nivel === 1 && renderer.shadowMap.enabled) {
      renderer.shadowMap.enabled = false;
      cena.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
    } else {
      dprMax = 1;
      W = H = 0;
    }
  }

  function desenha() {
    if (!pose || !atual) return;
    const t0 = performance.now();
    aplicaCamera(pose);
    renderer.render(cena, camera);
    aoDesenhar?.();
    if (qualidade.t) mede(t0 - qualidade.t);
    qualidade.t = t0;
  }

  function setPose(p) {
    pose = p;
    desenha();
  }

  // ---------- parado: flutua; arrasto limitado com retorno suave ----------
  let laco = 0;
  let poseCorte = null;
  const orbita = { az: 0, el: 0, azAlvo: 0, elAlvo: 0, solto: true, t0: 0, flutua: 0, zoom: 1, zoomAlvo: 1, foco: [0, 0, 0], focoAlvo: [0, 0, 0] };
  // perto (zoom baixo) o giro e a inclinação soltam mais
  const elMax = () => EL_MAX;
  const inercia = { az: 0, el: 0 };

  function passo(agora) {
    laco = requestAnimationFrame(passo);
    if (!poseCorte) return;
    // amortece até o alvo do arrasto
    orbita.az += (orbita.azAlvo - orbita.az) * 0.12;
    orbita.el += (orbita.elAlvo - orbita.el) * 0.12;
    const t = (agora - orbita.t0) / 1000;
    const dz = orbita.flutua * Math.sin(t * 0.55) * 0.011;
    const de = orbita.flutua * Math.sin(t * 0.41 + 1.1) * 0.007;
    const pc0 = polar(poseCorte.loc, poseCorte.alvo);
    orbita.zoom += (orbita.zoomAlvo - orbita.zoom) * 0.14;
    for (let i = 0; i < 3; i++) orbita.foco[i] += (orbita.focoAlvo[i] - orbita.foco[i]) * 0.14;
    const pc = polar(poseCorte.loc, poseCorte.alvo);
    // inércia: depois de soltar, o giro continua e desacelera
    if (!arrasto && (Math.abs(inercia.az) > 1e-4 || Math.abs(inercia.el) > 1e-4)) {
      orbita.azAlvo += inercia.az;
      orbita.elAlvo = Math.max(rad(EL_MIN) - pc0.el, Math.min(rad(EL_MAX) - pc0.el, orbita.elAlvo + inercia.el));
      inercia.az *= 0.92;
      inercia.el *= 0.9;
    }
    const el = Math.min(rad(EL_MAX), Math.max(rad(EL_MIN), pc.el + orbita.el + de));
    const alvo = [0, 1, 2].map((i) => poseCorte.alvo[i] + orbita.foco[i]);
    pose = { ...poseCorte, alvo, loc: deOrbita(alvo, pc.az + orbita.az + dz, el, pc.dist * orbita.zoom) };
    desenha();
  }
  const rad = (g) => (g * Math.PI) / 180;

  /** liga o laço de desenho na pose do corte (entrada terminada) */
  function assenta(p) {
    poseCorte = p;
    Object.assign(orbita, { az: 0, el: 0, azAlvo: 0, elAlvo: 0, t0: performance.now(), zoom: 1, zoomAlvo: 1, foco: [0, 0, 0], focoAlvo: [0, 0, 0] });
    marcaPerto(false);
    gsap.killTweensOf(orbita);
    gsap.to(orbita, { flutua: 1, duration: 1.2, ease: 'power1.inOut' });
    cancelAnimationFrame(laco);
    laco = requestAnimationFrame(passo);
  }

  function solta() {
    cancelAnimationFrame(laco);
    laco = 0;
    gsap.killTweensOf(orbita);
    orbita.flutua = 0;
    poseCorte = null;
  }

  // ---------- arrasto, zoom e deslocamento ----------
  // um dedo ou o botão esquerdo giram; dois dedos, o botão direito ou shift+arrasto deslocam; a rodinha e a pinça
  // aproximam no ponto sob o cursor. Ao soltar, o giro volta devagar só na vista inteira (zoom 1).
  const ray = new Raycaster();
  const chao = new Plane(new Vector3(0, 1, 0), 0);
  const ndc = new Vector2();
  const hit = new Vector3();
  /** ponto do chão (y = 0) sob a posição de tela (clientX, clientY), ou null */
  function noChao(cx, cy) {
    if (!pose) return null;
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    aplicaCamera(pose);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(chao, hit) ? hit.clone() : null;
  }
  function limitaFoco() {
    const c = atual?.poses.caixa;
    if (!c) return;
    const f = orbita.focoAlvo, a = poseCorte.alvo;
    f[0] = Math.min(c.x[1] - a[0], Math.max(c.x[0] - a[0], f[0]));
    f[2] = Math.min(c.z[1] - a[2], Math.max(c.z[0] - a[2], f[2]));
  }
  /** aproxima (fator < 1) ou afasta, mantendo parado o ponto do chão sob (cx, cy) */
  function zoomEm(fator, cx, cy) {
    if (!poseCorte) return;
    const antes = orbita.zoomAlvo;
    const novo = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, antes * fator));
    if (novo === antes) return;
    const p = cx == null ? null : noChao(cx, cy);
    const k = novo / antes;
    if (p) {
      // o alvo anda em direção ao ponto na mesma proporção em que a distância encolhe
      for (const i of [0, 2]) {
        const alvo = poseCorte.alvo[i] + orbita.focoAlvo[i];
        orbita.focoAlvo[i] = p.getComponent(i) + (alvo - p.getComponent(i)) * k - poseCorte.alvo[i];
      }
    }
    orbita.zoomAlvo = novo;
    limitaFoco();
    marcaPerto(novo < 0.999);
    marcaMexida();
  }
  /** desloca o alvo pelo chão, em pixels de tela */
  function desloca(dx, dy) {
    const pc = polar(pose.loc, pose.alvo);
    const metros = (pc.dist * (SENSOR / pose.lente)) / (QUADRO[0] * pose.q.s); // metros por pixel no alvo
    const az = pc.az;
    // direita da tela e "para cima" da tela projetada no chão
    const dir = [Math.cos(az), 0, -Math.sin(az)];
    const frente = [-Math.sin(az), 0, -Math.cos(az)];
    const sobe = 1 / Math.max(0.35, Math.sin(pc.el));
    for (const i of [0, 2]) orbita.focoAlvo[i] -= (dir[i] * dx - frente[i] * dy * sobe) * metros;
    limitaFoco();
  }
  function voltaInteira() {
    orbita.zoomAlvo = 1;
    orbita.focoAlvo = [0, 0, 0];
    inercia.az = inercia.el = 0;
    // volta pelo lado curto do giro
    const volta = Math.round(orbita.azAlvo / (2 * Math.PI)) * 2 * Math.PI;
    gsap.to(orbita, { azAlvo: volta, elAlvo: 0, duration: 1.2, ease: 'power2.inOut', onComplete: () => { orbita.az -= volta; orbita.azAlvo -= volta; } });
    controles?.classList.remove('mexida');
    marcaPerto(false);
  }
  /** aproximado: os botões mostram 'Ver inteira' e, no computador, o card sai da frente */
  /** 'Ver inteira' aparece quando a maquete saiu da vista do corte (zoom, giro, inclinação ou deslocamento) */
  function marcaMexida() {
    const mexida = Math.abs(orbita.zoomAlvo - 1) > 0.01 || Math.abs(orbita.azAlvo) > 0.03 || Math.abs(orbita.elAlvo) > 0.03 || orbita.focoAlvo.some((v) => Math.abs(v) > 0.05);
    controles?.classList.toggle('mexida', mexida);
  }
  function marcaPerto(sim) {
    controles?.classList.toggle('perto', sim);
    controles?.closest('.planta')?.classList.toggle('planta--perto', sim);
  }

  let arrasto = null;
  const toques = new Map();
  let pinca = null;
  let controles = null;
  function ligaArrasto(el, podeArrastar) {
    el.addEventListener('pointerdown', (e) => {
      if (!poseCorte || !podeArrastar(e) || e.target.closest('.zoom3d')) return;
      // todo dedo conta para a pinça, até o que cai num ponto; sobre um ponto, um toque só não gira (é o clique)
      const noPonto = !!e.target.closest('.ponto');
      toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (!noPonto) el.setPointerCapture?.(e.pointerId);
      gsap.killTweensOf(orbita, 'azAlvo,elAlvo');
      if (toques.size === 2) {
        const [a, b] = [...toques.values()];
        pinca = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
        arrasto = null;
        return;
      }
      if (noPonto) return;
      const pan = e.button === 2 || e.shiftKey;
      inercia.az = inercia.el = 0;
      arrasto = { x: e.clientX, y: e.clientY, az: orbita.azAlvo, el: orbita.elAlvo, pan };
      orbita.flutua = 0;
      el.classList.add('arrastando');
    });
    el.addEventListener('contextmenu', (e) => { if (poseCorte) e.preventDefault(); });
    el.addEventListener('pointermove', (e) => {
      if (toques.has(e.pointerId)) toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinca && toques.size === 2) {
        const [a, b] = [...toques.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        zoomEm(pinca.d / d, m[0], m[1]);
        desloca(m[0] - pinca.m[0], m[1] - pinca.m[1]);
        marcaMexida();
        pinca = { d, m };
        return;
      }
      if (!arrasto) return;
      if (arrasto.pan) {
        desloca(e.clientX - arrasto.x, e.clientY - arrasto.y);
        marcaMexida();
        arrasto.x = e.clientX;
        arrasto.y = e.clientY;
        return;
      }
      const pc = polar(poseCorte.loc, poseCorte.alvo);
      const az = arrasto.az - rad((e.clientX - arrasto.x) * 0.35);
      const el = Math.max(rad(EL_MIN) - pc.el, Math.min(rad(EL_MAX) - pc.el, arrasto.el + rad((e.clientY - arrasto.y) * 0.25)));
      // velocidade do último trecho, para a inércia
      const agora = performance.now(), dt = Math.max(8, agora - (arrasto.t ?? agora - 16));
      inercia.az = ((az - orbita.azAlvo) / dt) * 16;
      inercia.el = ((el - orbita.elAlvo) / dt) * 16;
      arrasto.t = agora;
      orbita.azAlvo = az;
      orbita.elAlvo = el;
      marcaMexida();
    });
    const fim = (e) => {
      toques.delete(e.pointerId);
      if (toques.size < 2) pinca = null;
      if (!arrasto || toques.size) return;
      const t = arrasto.t;
      arrasto = null;
      el.classList.remove('arrastando');
      // fica onde a pessoa deixou; se parou o dedo antes de soltar, sem inércia
      if (performance.now() - (t ?? 0) > 80) inercia.az = inercia.el = 0;
      marcaMexida();
    };
    el.addEventListener('pointerup', fim);
    el.addEventListener('pointercancel', fim);
    el.addEventListener('wheel', (e) => {
      if (!poseCorte || !podeArrastar(e)) return;
      e.preventDefault();
      const passo = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomEm(Math.exp(passo * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    el.addEventListener('dblclick', (e) => {
      if (!poseCorte || e.target.closest('.ponto, .zoom3d')) return;
      if (orbita.zoomAlvo > 0.5) zoomEm(0.4 / orbita.zoomAlvo, e.clientX, e.clientY);
      else voltaInteira();
    });

    // os botões: + / − aproximam no centro da maquete, ⟲ volta à vista inteira
    controles = document.createElement('div');
    controles.className = 'zoom3d';
    controles.innerHTML = `<button type="button" data-z="mais" aria-label="Aproximar a maquete">+</button><button type="button" data-z="menos" aria-label="Afastar a maquete">−</button><button type="button" data-z="esq" aria-label="Girar a maquete para a esquerda">⟲</button><button type="button" data-z="dir" aria-label="Girar a maquete para a direita">⟳</button><button type="button" data-z="volta" class="zoom3d__volta" aria-label="Ver a maquete inteira">Ver inteira</button><div class="luz3d" role="group" aria-label="Luz da maquete"><span class="luz3d__rotulo">Luz</span><button type="button" data-luz="quente" aria-pressed="false">Quente</button><button type="button" data-luz="media" aria-pressed="true">Média</button><button type="button" data-luz="fria" aria-pressed="false">Fria</button></div><p class="zoom3d__dica"><span class="so-mouse">Role para aproximar · arraste para girar · botão direito move</span><span class="so-toque">Pince para aproximar · um dedo gira · dois movem</span></p>`;
    // luz quente, média ou fria (realismo.js ouve o evento); a escolha fica guardada neste navegador
    const poeLuz = (nome) => {
      document.documentElement.dataset.luzMaquete = nome;
      controles.querySelectorAll('[data-luz]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.luz === nome)));
      document.dispatchEvent(new CustomEvent('maquete:luz', { detail: nome }));
    };
    try { const salva = localStorage.getItem('view-estoril:luz'); if (salva) poeLuz(salva); } catch { /* sem armazenamento */ }
    controles.addEventListener('click', (e) => {
      const l = e.target.closest('[data-luz]');
      if (l) {
        poeLuz(l.dataset.luz);
        try { localStorage.setItem('view-estoril:luz', l.dataset.luz); } catch { /* sem armazenamento */ }
        return;
      }
    });
    controles.addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]');
      if (!b || !poseCorte) return;
      const centro = () => {
        const r = canvas.getBoundingClientRect();
        const c = pose ? projeta(new Vector3(...pose.alvo)) : [r.width / 2, r.height / 2];
        return [r.left + c[0], r.top + c[1]];
      };
      if (b.dataset.z === 'mais') zoomEm(0.6, ...centro());
      else if (b.dataset.z === 'menos') zoomEm(1 / 0.6, ...centro());
      else if (b.dataset.z === 'esq' || b.dataset.z === 'dir') {
        inercia.az = inercia.el = 0;
        orbita.flutua = 0;
        gsap.to(orbita, { azAlvo: orbita.azAlvo + rad(b.dataset.z === 'esq' ? -45 : 45), duration: 0.7, ease: 'power2.inOut', onUpdate: marcaMexida });
      }
      else voltaInteira();
    });
    el.append(controles);
    addEventListener('keydown', (e) => {
      if (!poseCorte || !podeArrastar(e) || e.target.closest?.('input, textarea')) return;
      const k = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
      if (k) {
        e.preventDefault();
        orbita.flutua = 0;
        const pc = polar(poseCorte.loc, poseCorte.alvo);
        orbita.azAlvo += rad(k[0]);
        orbita.elAlvo = Math.max(rad(EL_MIN) - pc.el, Math.min(rad(EL_MAX) - pc.el, orbita.elAlvo + rad(k[1])));
        marcaMexida();
      } else if (e.key === '+' || e.key === '=') zoomEm(0.75);
      else if (e.key === '-') zoomEm(1 / 0.75);
    });
  }

  // ---------- API ----------
  return {
    carrega,
    /** mostra a tipologia (já carregada) e monta as âncoras dos hotspots */
    async usa(tipologia) {
      const r = await carrega(tipologia);
      if (atual) atual.grupo.visible = false;
      atual = r;
      r.grupo.visible = true;
      hotspots = Object.entries(r.poses.hotspots).map(([id, p]) => ({ id, p: new Vector3(...p) }));
      return r.poses;
    },
    get poses() { return atual?.poses; },
    /** fim do desenho de cada quadro: { id: [x, y] } dos hotspots, em pixels do palco */
    aoDesenhar(fn) {
      aoDesenhar = () => fn(Object.fromEntries(hotspots.map((h) => [h.id, projeta(h.p)])));
    },
    /** pose de câmera do JSON + onde fica o quadro virtual no palco */
    pose(nome, q) {
      const d = nome === 'frente' || nome === 'corte' ? atual.poses[nome] : atual.poses.comodos[nome];
      return { loc: d.loc, alvo: d.alvo, lente: d.lente, sx: d.sx, sy: d.sy, q };
    },
    setPose,
    arco,
    mergulho: (a, b, u) => mergulho(a, b, u, atual.poses.caixa.y[1]),
    assenta,
    solta,
    ligaArrasto,
    ajusta: () => {
      medeTela();
      desenha();
    },
    get ligado() { return !!laco; },
    get poseAtual() { return pose; },
    QUADRO,
  };
}
