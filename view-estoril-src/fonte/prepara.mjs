// Prepara uma imagem nova (gerada no ChatGPT, render do arquiteto, foto do decorado) para o formato que o site lê.
// Corta em 16:9 sem deformar, leva ao tamanho certo e grava em fonte/render/; depois, `npm run otimiza` passa tudo
// para public/. Nunca mexe no conteúdo da imagem, só no corte e no tamanho (a fachada ganha também a versão acesa).
//
//   npm run prepara -- fachada <imagem> [--x 0.5] [--y 0.5]
//       → fonte/render/hero/base.png (2560×1440) e acesa.png, a mesma imagem com a luz dos apartamentos acesa em código
//         (o site recorta dela o andar sob o mouse). --x/--y: o ponto que o corte em 16:9 preserva (0 a 1).
//         Se a pessoa tiver uma versão acesa de verdade, alinhada pixel a pixel: --acesa <imagem>.
//   npm run prepara -- corte <tipologia> <imagem>
//       → fonte/render/<tipologia>/corte.png (3200×1800) e a cor do fundo, para pôr em `corte.fundo` (unidades.js)
//   npm run prepara -- foto <tipologia> <comodo> <imagem>     → fonte/render/fotos/<tipologia>/<comodo>.png
//   npm run prepara -- lazer <nome> <imagem>                  → fonte/render/fotos/lazer/<nome>.png
//   npm run prepara -- destaque <imagem>                      → fonte/render/fotos/predio/fachada.png
//
// Imagem pequena é ampliada (lanczos) até o tamanho pedido, e o script avisa: para mais nitidez, ampliar antes num
// ampliador de imagem (Upscayl, gratuito, ou o do gerador) e rodar de novo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { precisa, RENDER, PUBLIC } from './_deps.mjs';

const sharp = await precisa('sharp');
const args = process.argv.slice(2);
const opcao = (nome, padrao) => {
  const i = args.indexOf(`--${nome}`);
  if (i < 0) return padrao;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const fx = +opcao('x', 0.5);
const fy = +opcao('y', 0.5);
const acesaPronta = opcao('acesa', null);
const [tipo, ...resto] = args;

const COMO = `Uso:
  npm run prepara -- fachada <imagem> [--x 0.5] [--y 0.5] [--acesa <imagem acesa>]
  npm run prepara -- corte <tipologia> <imagem>
  npm run prepara -- foto <tipologia> <comodo> <imagem>
  npm run prepara -- lazer <nome> <imagem>
  npm run prepara -- destaque <imagem>`;

function sai(msg) {
  console.error(`\n${msg}\n\n${COMO}\n`);
  process.exit(1);
}

const confere = (arq) => {
  if (!arq || !fs.existsSync(arq)) sai(`Não achei a imagem "${arq ?? ''}".`);
  return arq;
};

/** corta em 16:9 em volta de (fx, fy) e leva a `largura`; devolve o sharp pronto e um aviso se ampliou */
async function emDezesseisNove(arq, largura) {
  const img = sharp(arq, { failOn: 'none' }).rotate();
  const { width: w, height: h } = await img.metadata();
  const alvo = 16 / 9;
  let cw = w, ch = h;
  if (w / h > alvo) cw = Math.round(h * alvo);
  else ch = Math.round(w / alvo);
  const left = Math.round(Math.min(Math.max(fx * w - cw / 2, 0), w - cw));
  const top = Math.round(Math.min(Math.max(fy * h - ch / 2, 0), h - ch));
  const avisos = [];
  if (Math.abs(w / h - alvo) > 0.02) {
    const perda = Math.round((1 - (cw * ch) / (w * h)) * 100);
    avisos.push(`a imagem tem ${w}×${h} (não é 16:9): o corte tirou ${perda}% ${cw < w ? 'das laterais' : 'de cima e de baixo'}`);
  }
  if (cw < largura * 0.5) avisos.push(`a imagem tem só ${cw} px de largura útil e foi ampliada para ${largura}: confira a nitidez; se ficar borrada, amplie 2× antes (Upscayl, gratuito) e rode de novo`);
  const altura = Math.round((largura * 9) / 16);
  const pronto = sharp(arq, { failOn: 'none' })
    .rotate()
    .extract({ left, top, width: cw, height: ch })
    .resize(largura, altura, { kernel: 'lanczos3' })
    .removeAlpha()
    .toColourspace('srgb');
  return { pronto, avisos, altura };
}

async function grava(pronto, destino) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  await pronto.png({ compressionLevel: 9 }).toFile(destino);
  console.log(`  ${path.relative(process.cwd(), destino)}`);
}

// ---------- a fachada acesa em código ----------
// O vidro que reflete o céu (azulado e escuro) vira vidro com luz quente por dentro, com o caixilho mais escuro que o
// vidro; o resto (lajes, jardineiras, pele) ganha exposição quente. O site só mostra isso dentro da máscara do andar.
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
const passo = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
async function acende(base) {
  const { data, info } = await sharp(base).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const borrada = await sharp(base).removeAlpha().greyscale().blur(5).raw().toBuffer();
  const out = Buffer.alloc(W * H * 3);
  const QUENTE = [1.0, 0.55, 0.27];
  const yq = 0.2126 * QUENTE[0] + 0.7152 * QUENTE[1] + 0.0722 * QUENTE[2];
  const VIDRO = [1.0, 0.64, 0.33];
  for (let i = 0, p = 0; p < W * H; p++, i += 3) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const R = lin(r), G = lin(g), B = lin(b);
    const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    // exposição quente com teto suave (Reinhard); a cor puxa para o quente, menos no que já é claro (laje branca)
    const vs = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const y = (0.9 * 12 * l) / (1 + 12 * l);
    const k = Math.max(l, 1e-5);
    const mix = 0.8 * (1 - passo(0.45, 0.8, vs));
    const quente = [0, 1, 2].map((c) => srgb(Math.min(1, ((QUENTE[c] / yq) * mix + ([R, G, B][c] / k) * (1 - mix)) * y)));
    // vidro refletindo o céu: azulado, do escuro ao médio (o céu claro fica de fora)
    const frio = Math.min(1, Math.max(0, (b - r) * 14)) * passo(0.62, 0.45, vs);
    const detalhe = vs - borrada[p] / 255;
    const brilho = Math.min(1.05, Math.max(0.2, 0.68 + 4 * detalhe));
    for (let c = 0; c < 3; c++) {
      const v = quente[c] * (1 - frio) + VIDRO[c] * brilho * frio;
      out[i + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } });
}

/** a cor do fundo do corte: a mediana da borda (onde o gerador pinta o fundo liso) */
async function corDoFundo(arq) {
  const { data, info } = await sharp(arq).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const borda = [[], [], []];
  const m = Math.round(H * 0.03);
  for (let y = 0; y < H; y += 3) {
    for (let x = 0; x < W; x += 3) {
      if (y >= m && y < H - m && x >= m && x < W - m) continue; // só a moldura de 3% em volta
      const i = (y * W + x) * 3;
      for (let c = 0; c < 3; c++) borda[c].push(data[i + c]);
    }
  }
  const med = borda.map((v) => v.sort((a, b) => a - b)[v.length >> 1]);
  const espalha = borda.map((v) => v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]);
  return { hex: `#${med.map((v) => v.toString(16).padStart(2, '0')).join('')}`, liso: Math.max(...espalha) < 28 };
}

// ---------- o que é do prédio da demo sai do site ----------
// A torre em alta do zoom, o voo da cobertura e a maquete 3D são renders do prédio da Arbo: com a fachada ou o corte
// novos, eles mostrariam o prédio errado. Vão para fonte/demo/ (não se apagam) e o site usa a reserva de cada um.
const DEMO = fileURLToPath(new URL('./demo/', import.meta.url));
function aposenta(rel) {
  const de = `${PUBLIC}${rel}`;
  if (!fs.existsSync(de)) return false;
  const para = `${DEMO}${rel}`;
  fs.mkdirSync(path.dirname(para), { recursive: true });
  fs.rmSync(para, { recursive: true, force: true });
  fs.renameSync(de, para);
  console.log(`  ${rel} → fonte/demo/ (era do prédio da demo)`);
  return true;
}
function tiraDoManifesto(...chaves) {
  const arq = `${PUBLIC}img/assets.json`;
  if (!fs.existsSync(arq)) return;
  const a = JSON.parse(fs.readFileSync(arq, 'utf8'));
  for (const k of chaves) delete a[k];
  fs.writeFileSync(arq, JSON.stringify(a, null, 1));
}

// ---------- os tipos de imagem ----------
const avisa = (avisos) => avisos.forEach((a) => console.warn(`  aviso: ${a}`));

if (tipo === 'fachada') {
  const arq = confere(resto[0]);
  console.log('Fachada:');
  const { pronto, avisos } = await emDezesseisNove(arq, 2560);
  const base = `${RENDER}hero/base.png`;
  await grava(pronto, base);
  if (acesaPronta) {
    const a = await emDezesseisNove(confere(acesaPronta), 2560);
    await grava(a.pronto, `${RENDER}hero/acesa.png`);
  } else {
    await grava(await acende(base), `${RENDER}hero/acesa.png`);
  }
  avisa(avisos);
  for (const rel of ['img/placa', 'img/hero/torre-base.webp', 'img/hero/torre-acesa.webp', 'video/cobertura-ida.mp4', 'video/cobertura-volta.mp4']) aposenta(rel);
  tiraDoManifesto('placa', 'torre', 'video');
  console.log(`\nPróximo passo: marcar os andares sobre a fachada.\n  npm run marcador\n`);
} else if (tipo === 'corte') {
  const [tip, arq] = resto;
  if (!tip || !/^[a-z0-9_]+$/.test(tip)) sai('Diga a tipologia (tipo, cobertura, garden...), em minúsculas e sem espaço.');
  confere(arq);
  console.log(`Corte (${tip}):`);
  const { pronto, avisos } = await emDezesseisNove(arq, 3200);
  const destino = `${RENDER}${tip}/corte.png`;
  await grava(pronto, destino);
  avisa(avisos);
  for (const lado of [4096, 2048]) aposenta(`modelos/${tip}-${lado}.glb`);
  // os pontos e a área da maquete eram da planta antiga: o marcador começa do zero
  const hs = `${PUBLIC}img/hotspots.json`;
  if (fs.existsSync(hs)) {
    const h = JSON.parse(fs.readFileSync(hs, 'utf8'));
    delete h[tip];
    if (h.foco) delete h.foco[tip];
    if (h.res) h.res[tip] = [3200, 1800];
    fs.writeFileSync(hs, JSON.stringify(h, null, 1));
  }
  const fundo = await corDoFundo(destino);
  console.log(`\nFundo do corte: ${fundo.hex}. Ponha em TIPOLOGIAS.${tip}.corte.fundo, em src/data/unidades.js.`);
  if (!fundo.liso) console.warn('  aviso: o fundo da imagem não é liso (degradê, sombra ou cenário na borda). A emenda com o fundo do site vai aparecer: peça ao gerador um fundo de cor única, sem vinheta.');
  console.log(`Próximo passo: marcar a área da maquete e os pontos dos cômodos.\n  npm run marcador\n`);
} else if (tipo === 'foto' || tipo === 'lazer' || tipo === 'destaque') {
  let destino, arq, largura = 1672;
  if (tipo === 'foto') {
    const [tip, comodo, a] = resto;
    if (!tip || !comodo) sai('Diga a tipologia e o cômodo (o id do cômodo em src/data/unidades.js).');
    destino = `${RENDER}fotos/${tip}/${comodo}.png`;
    arq = a;
  } else if (tipo === 'lazer') {
    const [nome, a] = resto;
    if (!nome) sai('Diga o nome do ambiente (lobby, terraco...).');
    destino = `${RENDER}fotos/lazer/${nome}.png`;
    arq = a;
  } else {
    destino = `${RENDER}fotos/predio/fachada.png`;
    arq = resto[0];
    largura = 1920;
  }
  confere(arq);
  console.log('Foto:');
  const { pronto, avisos } = await emDezesseisNove(arq, largura);
  await grava(pronto, destino);
  avisa(avisos);
  console.log('\nDepois de preparar todas as imagens: npm run otimiza\n');
} else {
  sai(tipo ? `Não conheço "${tipo}".` : 'Diga o tipo de imagem.');
}
