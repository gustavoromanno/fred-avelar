# Upside Square — passeio pelo decorado (fredavelar.com.br/upside/)

Página feita a partir da template **Clareira** (ProfitizeBuild): o vídeo do decorado do Upside Square (31 s, um plano
só) desenhado num canvas e preso à rolagem, com sete marcos de texto que entram e saem por tempo; depois, seções
claras com a torre, o lazer, as áreas comuns e a visita (abre o WhatsApp do Fred).

- Vite sem framework. `npm ci`, `npm run dev` (porta 5174), `npm run build` gera `../upside/`, servido pelo GitHub
  Pages (`vite.config.js`: `base: '/upside/'`; no HTML os caminhos começam com `/`, o Vite acrescenta a subpasta).
- `src/motion/filme.js`, `voo.js`, `carga.js` e `rolagem.js` vêm da Clareira. Só mudaram os números no topo do `voo.js`
  (`PARADAS`, `VMAX`, `SALTO`, `DUR` = 31) e o caminho dos quadros (`import.meta.env.BASE_URL`).
- Quadros: `public/frames/desktop/` (1440×810, o vídeo vertical no centro com o próprio vídeo desfocado dos lados) e
  `public/frames/mobile/` (720×1280), 20 fps, 620 quadros, gerados com ffmpeg (libwebp) do vídeo do decorado.
- Marcos: os `.marco` no `index.html` (`data-de` = segundo do vídeo). Fotos das seções recortadas das artes em
  `../img/upside/`.
