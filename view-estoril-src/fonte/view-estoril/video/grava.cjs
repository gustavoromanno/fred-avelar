// Grava o vídeo de montagem de uma planta: abre montagem.html no `npm run dev` e salva cada quadro.
//   node fonte/view-estoril/video/grava.cjs <apto> <pasta-dos-quadros> [fps] [so-estes-segundos...]
// Depois: ffmpeg -framerate 30 -i <pasta>/%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 18 saida.mp4
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [apto, pasta, fpsArg, ...amostras] = process.argv.slice(2);
  const fps = +fpsArg || 30;
  fs.mkdirSync(pasta, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 720, height: 1280 } });
  p.on('pageerror', (e) => console.log('erro', e.message));
  await p.goto(`http://localhost:5197/view-estoril/fonte/view-estoril/video/montagem.html?apto=${apto}`);
  await p.waitForFunction(() => window.pronto, null, { timeout: 240000 });
  const T = await p.evaluate(() => window.T);
  const tempos = amostras.length ? amostras.map(Number) : Array.from({ length: Math.round(T * fps) }, (_, i) => i / fps);
  const ini = Date.now();
  for (const [i, t] of tempos.entries()) {
    await p.evaluate((t) => window.quadro(t), t);
    await p.screenshot({ path: `${pasta}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
    if (i % 60 === 0) console.log(apto, i, '/', tempos.length, Math.round((Date.now() - ini) / 1000) + 's');
  }
  await b.close();
})();
