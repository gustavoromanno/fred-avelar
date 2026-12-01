// A maquete do empreendimento inteiro, numa camada de tela cheia: o chão é a implantação do folder
// (public/modelos/empreendimento/chao.jpg) e por cima sobem as três torres, o edifício garagem com o View Open Mall,
// a piscina e as árvores, nas posições e alturas de empreendimento.json (fonte/view-estoril/implantacao.py).
// As fachadas são desenhadas em código (janelas, sacadas e a faixa marrom do projeto). Luz: dia, fim de tarde e noite
// (com as janelas acesas, como a maquete do estande). Three.js só é importado quando a camada abre.

const BASE = `${import.meta.env.BASE_URL}modelos/empreendimento/`;

export function empreendimento({ lenis }) {
  const camada = document.querySelector('.empr3d');
  if (!camada) return;
  let cena3d = null; // { para(), anda() }
  let aberta = false;

  async function abre() {
    if (aberta) return;
    aberta = true;
    lenis?.stop();
    document.documentElement.classList.add('travado');
    camada.hidden = false;
    requestAnimationFrame(() => camada.classList.add('empr3d--aberta'));
    camada.querySelector('.empr3d__fechar').focus({ preventScroll: true });
    try {
      cena3d ||= await monta(camada);
      cena3d.anda();
      camada.classList.add('empr3d--pronta');
    } catch (e) {
      camada.querySelector('.empr3d__carga').textContent = 'Não foi possível abrir a maquete neste aparelho.';
      console.error(e);
    }
  }

  function fecha(depois) {
    if (!aberta) return;
    aberta = false;
    camada.classList.remove('empr3d--aberta');
    cena3d?.para();
    setTimeout(() => {
      camada.hidden = true;
      document.documentElement.classList.remove('travado');
      lenis?.start();
      depois?.();
    }, 450);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-empr3d]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    abre();
  }, true);
  camada.querySelector('.empr3d__fechar').addEventListener('click', () => fecha());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberta) fecha(); });
  // "Explorar os andares" no rótulo do Bloco 1: fecha e sobe para a fachada
  camada.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ir-fachada]')) return;
    fecha(() => (lenis ? lenis.scrollTo(0, { duration: 1.2 }) : scrollTo({ top: 0, behavior: 'smooth' })));
  });
}

// ---------- a cena ----------
async function monta(camada) {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
  const dados = await fetch(BASE + 'empreendimento.json').then((r) => r.json());
  const movel = matchMedia('(max-width: 760px), (pointer: coarse)').matches;

  const canvas = camada.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, movel ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const cena = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 2, 2000);
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  // ---------- chão ----------
  const chaoT = await new THREE.TextureLoader().loadAsync(BASE + 'chao.jpg');
  chaoT.colorSpace = THREE.SRGBColorSpace;
  chaoT.anisotropy = aniso;
  const { w: CW, d: CD } = dados.chao;
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(CW, CD), new THREE.MeshStandardMaterial({ map: chaoT, roughness: 0.95 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  cena.add(chao);
  // a base da maquete: uma placa escura em volta, com borda
  const placa = new THREE.Mesh(new THREE.BoxGeometry(CW + 16, 3, CD + 16), new THREE.MeshStandardMaterial({ color: 0x23201c, roughness: 0.6 }));
  placa.position.y = -1.52;
  placa.receiveShadow = true;
  cena.add(placa);

  // ---------- fachadas desenhadas ----------
  /** fachada de `cols` módulos por `andares` andares (térreo embaixo, coroamento em cima): cor e janelas acesas */
  function fachada(cols, andares, semente) {
    const MW = 48, AH = 30, TER = 46, COR = 40;
    const w = cols * MW, h = TER + andares * AH + COR;
    const c = document.createElement('canvas'), e = document.createElement('canvas');
    c.width = e.width = w;
    c.height = e.height = h;
    const g = c.getContext('2d'), ge = e.getContext('2d');
    let s = semente * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    g.fillStyle = '#dccdb2';
    g.fillRect(0, 0, w, h);
    ge.fillStyle = '#000';
    ge.fillRect(0, 0, w, h);
    // coroamento: platibanda e a faixa escura
    g.fillStyle = '#cbbb9f';
    g.fillRect(0, 0, w, COR);
    g.fillStyle = '#6e5241';
    g.fillRect(0, COR - 8, w, 8);
    // o desenho de cada coluna: janela, sacada (dupla) ou a faixa marrom
    const tipo = (i) => {
      const k = i % 6;
      return k === 2 ? 'faixa' : k === 0 || k === 4 ? 'sacada' : 'janela';
    };
    for (let a = 0; a < andares; a++) {
      const y = COR + a * AH;
      for (let i = 0; i < cols; i++) {
        const x = i * MW, t = tipo(i);
        const acesa = rnd() < 0.42;
        const tom = 0.75 + rnd() * 0.25;
        const luz = `rgb(${Math.round(255 * tom)},${Math.round(196 * tom)},${Math.round(120 * tom)})`;
        if (t === 'faixa') {
          g.fillStyle = '#7b5a46';
          g.fillRect(x + 4, y, MW - 8, AH);
          g.fillStyle = '#2b3036';
          g.fillRect(x + 14, y + 8, MW - 28, AH - 14);
          if (acesa) { ge.fillStyle = luz; ge.fillRect(x + 14, y + 8, MW - 28, AH - 14); }
        } else if (t === 'sacada') {
          g.fillStyle = '#8c7a64';
          g.fillRect(x + 3, y + 2, MW - 6, AH - 4);
          g.fillStyle = '#3a4048';
          g.fillRect(x + 7, y + 4, MW - 14, AH - 10);
          g.fillStyle = 'rgba(214,226,232,0.55)';
          g.fillRect(x + 3, y + AH - 12, MW - 6, 9);
          g.fillStyle = '#efe7da';
          g.fillRect(x + 2, y + AH - 3, MW - 4, 3);
          if (acesa) { ge.fillStyle = luz; ge.fillRect(x + 7, y + 4, MW - 14, AH - 16); }
        } else {
          g.fillStyle = '#efe9df';
          g.fillRect(x + 11, y + 6, MW - 22, AH - 11);
          g.fillStyle = '#2d343c';
          g.fillRect(x + 13, y + 8, MW - 26, AH - 15);
          if (acesa) { ge.fillStyle = luz; ge.fillRect(x + 13, y + 8, MW - 26, AH - 15); }
        }
      }
      // a linha da laje
      g.fillStyle = 'rgba(120,100,80,0.25)';
      g.fillRect(0, y + AH - 1, w, 1);
    }
    // térreo: vidro e pilares
    const yT = COR + andares * AH;
    g.fillStyle = '#56504a';
    g.fillRect(0, yT, w, TER);
    for (let i = 0; i < cols; i++) {
      g.fillStyle = '#2a3137';
      g.fillRect(i * MW + 6, yT + 8, MW - 12, TER - 8);
      ge.fillStyle = '#c99a5e';
      ge.fillRect(i * MW + 6, yT + 8, MW - 12, TER - 8);
    }
    const mapa = new THREE.CanvasTexture(c), brilho = new THREE.CanvasTexture(e);
    mapa.colorSpace = brilho.colorSpace = THREE.SRGBColorSpace;
    mapa.anisotropy = brilho.anisotropy = aniso;
    return { mapa, brilho };
  }

  const materiaisAcesos = []; // materiais com brilho (janelas, vitrines): a luz da noite acende
  function matFachada(cols, andares, semente) {
    const { mapa, brilho } = fachada(cols, andares, semente);
    const m = new THREE.MeshStandardMaterial({ map: mapa, emissiveMap: brilho, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.75 });
    materiaisAcesos.push(m);
    return m;
  }

  // ---------- torres ----------
  const PD = dados.pe_direito ?? 2.9;
  const rotulos = [];
  const cobertura = new THREE.MeshStandardMaterial({ color: 0xb5a991, roughness: 0.9 });
  dados.torres.forEach((t, i) => {
    const w = t.x[1] - t.x[0], d = t.z[1] - t.z[0];
    const altura = 4.5 + t.andares * PD + 3;
    const colsW = Math.max(3, Math.round(w / 3.2)), colsD = Math.max(3, Math.round(d / 3.2));
    const mW = matFachada(colsW, t.andares, i * 7 + 1), mW2 = matFachada(colsW, t.andares, i * 7 + 2);
    const mD = matFachada(colsD, t.andares, i * 7 + 3), mD2 = matFachada(colsD, t.andares, i * 7 + 4);
    // ordem do BoxGeometry: +x, -x, +y, -y, +z, -z
    const torre = new THREE.Mesh(new THREE.BoxGeometry(w, altura, d), [mD, mD2, cobertura, cobertura, mW, mW2]);
    torre.position.set((t.x[0] + t.x[1]) / 2, altura / 2, (t.z[0] + t.z[1]) / 2);
    torre.castShadow = torre.receiveShadow = true;
    cena.add(torre);
    // casa de máquinas no topo
    const cm = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.45, 4, Math.min(w, d) * 0.6), new THREE.MeshStandardMaterial({ color: 0xc9b99c, roughness: 0.9 }));
    cm.position.set(torre.position.x, altura + 2, torre.position.z);
    cm.castShadow = true;
    cena.add(cm);
    rotulos.push({ nome: t.nome, sub: `${t.andares} andares`, p: new THREE.Vector3(torre.position.x, altura + 8, torre.position.z), bloco1: t.nome === 'Bloco 1' });
  });

  // ---------- edifício garagem e View Open Mall ----------
  const G = dados.garagem;
  const gw = G.x[1] - G.x[0], gd = G.z[1] - G.z[0], gh = 9;
  const concreto = (() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, 512, 128);
    for (const y of [22, 64, 106]) { g.fillStyle = '#4a4744'; g.fillRect(0, y - 9, 512, 14); }
    for (let x = 0; x < 512; x += 64) { g.fillStyle = '#a49c90'; g.fillRect(x, 0, 6, 128); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  })();
  const ladoG = (rep) => { const t = concreto.clone(); t.repeat.set(rep, 1); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); };
  // a frente do mall: dois pisos de vitrines com o ripado de madeira, como no render do folder
  const mall = (() => {
    const W = 2048, H = 256;
    const c = document.createElement('canvas'), e = document.createElement('canvas');
    c.width = e.width = W; c.height = e.height = H;
    const g = c.getContext('2d'), ge = e.getContext('2d');
    g.fillStyle = '#6b4a35'; g.fillRect(0, 0, W, H);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
    for (const [y0, y1] of [[30, 118], [150, 250]]) {
      g.fillStyle = '#2e3a40'; g.fillRect(0, y0, W, y1 - y0);
      ge.fillStyle = '#ffc982'; ge.fillRect(0, y0, W, y1 - y0);
      for (let x = 0; x < W; x += 72) { g.fillStyle = '#3d2a1f'; g.fillRect(x, y0, 6, y1 - y0); ge.fillStyle = '#000'; ge.fillRect(x, y0, 6, y1 - y0); }
    }
    // ripado horizontal de madeira na frente do piso de cima
    for (let y = 32; y < 118; y += 9) { g.fillStyle = '#8a6448'; g.fillRect(0, y, W, 4); ge.fillStyle = '#000'; ge.fillRect(0, y, W, 4); }
    g.fillStyle = '#f1ece3'; g.font = '600 44px Inter, sans-serif'; g.textAlign = 'center';
    g.fillText('V I E W   O P E N   M A L L', W / 2, 24);
    const m = new THREE.CanvasTexture(c), b = new THREE.CanvasTexture(e);
    m.colorSpace = b.colorSpace = THREE.SRGBColorSpace;
    m.anisotropy = aniso;
    const mat = new THREE.MeshStandardMaterial({ map: m, emissiveMap: b, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5 });
    materiaisAcesos.push(mat);
    return mat;
  })();
  // a cobertura da garagem é a própria implantação (o estacionamento de cima)
  const tetoT = chaoT.clone();
  tetoT.repeat.set(gw / CW, gd / CD);
  tetoT.offset.set((G.x[0] + CW / 2) / CW, 1 - (G.z[1] + CD / 2) / CD);
  tetoT.needsUpdate = true;
  const teto = new THREE.MeshStandardMaterial({ map: tetoT, roughness: 0.9 });
  const garagem = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), [ladoG(gd / 12), ladoG(gd / 12), teto, teto, mall, ladoG(gw / 12)]);
  garagem.position.set((G.x[0] + G.x[1]) / 2, gh / 2, (G.z[0] + G.z[1]) / 2);
  garagem.castShadow = garagem.receiveShadow = true;
  cena.add(garagem);
  rotulos.push({ nome: 'View Open Mall', sub: '17 lojas e 4 salas', p: new THREE.Vector3(garagem.position.x, gh + 10, G.z[1] - 6) });

  // ---------- lazer: piscina e quiosques ----------
  const P = dados.lazer.piscina;
  const agua = new THREE.MeshStandardMaterial({ color: 0x5fb6c4, roughness: 0.08, metalness: 0.1, emissive: 0x2a8fb0, emissiveIntensity: 0 });
  materiaisAcesos.push(agua);
  const piscina = new THREE.Mesh(new THREE.PlaneGeometry(P.x[1] - P.x[0], P.z[1] - P.z[0]), agua);
  piscina.rotation.x = -Math.PI / 2;
  piscina.position.set((P.x[0] + P.x[1]) / 2, 0.06, (P.z[0] + P.z[1]) / 2);
  cena.add(piscina);
  const madeira = new THREE.MeshStandardMaterial({ color: 0x8a6448, roughness: 0.7 });
  for (const q of dados.lazer.quiosques) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(q.x[1] - q.x[0], 3.4, q.z[1] - q.z[0]), madeira);
    k.position.set((q.x[0] + q.x[1]) / 2, 1.7, (q.z[0] + q.z[1]) / 2);
    k.castShadow = k.receiveShadow = true;
    cena.add(k);
  }
  rotulos.push({ nome: 'Lazer', sub: 'piscina e deck', p: new THREE.Vector3(piscina.position.x, 14, piscina.position.z) });

  // ---------- árvores ----------
  const arv = dados.arvores;
  const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 1, 6), new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 }), arv.length);
  const copaG = new THREE.IcosahedronGeometry(1, 1);
  const copa = new THREE.InstancedMesh(copaG, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), arv.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), cor = new THREE.Color();
  arv.forEach((a, i) => {
    const h = a.h, r = h * 0.32;
    mtx.compose(v.set(a.p[0], h * 0.3, a.p[1]), q.identity(), sc.set(1, h * 0.6, 1));
    tronco.setMatrixAt(i, mtx);
    q.setFromEuler(new THREE.Euler(0, (i * 1.7) % 6.28, 0));
    mtx.compose(v.set(a.p[0], h * 0.68, a.p[1]), q, sc.set(r, r * 0.9, r));
    copa.setMatrixAt(i, mtx);
    copa.setColorAt(i, a.tipo === 'ipe' ? cor.setHex(0xe2b13c) : cor.setHSL(0.27 + (i % 7) * 0.012, 0.42, 0.28 + (i % 5) * 0.025));
  });
  tronco.castShadow = copa.castShadow = true;
  copa.receiveShadow = true;
  cena.add(tronco, copa);

  // ---------- luz ----------
  const ceu = new THREE.HemisphereLight(0xffffff, 0x7a7466, 1);
  const sol = new THREE.DirectionalLight(0xffffff, 3);
  sol.castShadow = true;
  const lado = movel ? 1024 : 2048;
  sol.shadow.mapSize.set(lado, lado);
  Object.assign(sol.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 10, far: 700 });
  sol.shadow.bias = -0.0005;
  sol.shadow.normalBias = 0.4;
  cena.add(ceu, sol, sol.target);
  const MODOS = {
    dia: { fundo: 0xc9d6df, ceu: [0xf4f7fb, 0x857b68, 1.15], sol: [0xfff4e2, 3.1, [-120, 210, 140]], exp: 0.95, acende: 0 },
    tarde: { fundo: 0xd9b48f, ceu: [0xffd3a6, 0x6f5a48, 0.7], sol: [0xffb36b, 2.8, [-260, 90, 60]], exp: 0.95, acende: 0.55 },
    noite: { fundo: 0x0c1422, ceu: [0x334766, 0x14161c, 0.35], sol: [0x9bb4dd, 0.45, [140, 220, -120]], exp: 1.05, acende: 1.6 },
  };
  function luz(nome) {
    const m = MODOS[nome];
    cena.background = new THREE.Color(m.fundo);
    cena.fog = new THREE.Fog(m.fundo, 520, 1300);
    ceu.color.setHex(m.ceu[0]); ceu.groundColor.setHex(m.ceu[1]); ceu.intensity = m.ceu[2];
    sol.color.setHex(m.sol[0]); sol.intensity = m.sol[1]; sol.position.set(...m.sol[2]);
    renderer.toneMappingExposure = m.exp;
    for (const mat of materiaisAcesos) mat.emissiveIntensity = mat === agua ? m.acende * 0.5 : m.acende;
    camada.querySelectorAll('[data-luz-empr]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.luzEmpr === nome)));
    camada.dataset.luz = nome;
  }
  camada.querySelector('.empr3d__luz').addEventListener('click', (e) => {
    const b = e.target.closest('[data-luz-empr]');
    if (b) luz(b.dataset.luzEmpr);
  });
  luz('tarde');

  // ---------- câmera e controles ----------
  // no celular (tela em pé) a câmera mira o centro das torres, de mais longe
  const alvo = movel ? new THREE.Vector3(62, 30, -42) : new THREE.Vector3(40, 22, -25);
  camera.position.set(movel ? 250 : 265, movel ? 300 : 170, movel ? 430 : 300);
  const ctr = new OrbitControls(camera, canvas);
  ctr.target.copy(alvo);
  ctr.enableDamping = true;
  ctr.dampingFactor = 0.06;
  ctr.minDistance = 45;
  ctr.maxDistance = 520;
  ctr.maxPolarAngle = 1.42;
  ctr.screenSpacePanning = true;
  ctr.autoRotate = true;
  ctr.autoRotateSpeed = 0.5;
  ctr.addEventListener('start', () => (ctr.autoRotate = false));
  // o alvo não sai do terreno
  ctr.addEventListener('change', () => {
    ctr.target.x = Math.max(-CW / 2, Math.min(CW / 2, ctr.target.x));
    ctr.target.z = Math.max(-CD / 2, Math.min(CD / 2, ctr.target.z));
    ctr.target.y = Math.max(2, Math.min(70, ctr.target.y));
  });

  // ---------- rótulos ----------
  const caixaR = camada.querySelector('.empr3d__rotulos');
  for (const r of rotulos) {
    const el = document.createElement('div');
    el.className = 'empr3d__rotulo';
    el.innerHTML = `<b>${r.nome}</b><span>${r.sub}</span>${r.bloco1 ? '<button type="button" data-ir-fachada>Explorar os andares →</button>' : ''}`;
    caixaR.append(el);
    r.el = el;
  }
  const tmp = new THREE.Vector3();
  function poeRotulos(W, H) {
    for (const r of rotulos) {
      tmp.copy(r.p).project(camera);
      const fora = tmp.z > 1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1;
      r.el.style.opacity = fora ? 0 : 1;
      r.el.style.transform = `translate(${((tmp.x + 1) / 2) * W}px, ${((1 - tmp.y) / 2) * H}px) translate(-50%, -100%)`;
    }
  }

  // ---------- laço ----------
  let laco = 0;
  function tamanho() {
    const W = camada.clientWidth, H = camada.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    return [W, H];
  }
  let dim = tamanho();
  addEventListener('resize', () => { if (laco) dim = tamanho(); });
  function quadro() {
    laco = requestAnimationFrame(quadro);
    ctr.update();
    renderer.render(cena, camera);
    poeRotulos(...dim);
  }
  return {
    anda() { dim = tamanho(); cancelAnimationFrame(laco); laco = requestAnimationFrame(quadro); },
    para() { cancelAnimationFrame(laco); laco = 0; },
  };
}
