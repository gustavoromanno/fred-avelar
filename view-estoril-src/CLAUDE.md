# View Estoril — página de apresentação (fredavelar.com.br/view-estoril/)

Página do View Estoril (EMCCAMP, Estoril, Belo Horizonte) feita a partir da template **Arbo** (ProfitizeBuild):
o Bloco 1 é a interface. Cada um dos 24 andares acende no hover; o clique aproxima e abre a planta do pavimento
(as quatro plantas do folder), e cada planta abre a foto do decorado. Abaixo, a página clara: localização, plantas,
lazer, ficha e contato pelo WhatsApp do Fred.

## Onde fica cada coisa
- O código-fonte está aqui (`view-estoril-src/`, Vite sem framework). O build sai pronto em `../view-estoril/`,
  que o GitHub Pages serve em fredavelar.com.br/view-estoril/ (`vite.config.js`: `base: '/view-estoril/'`).
- Os caminhos de imagem no JS usam `import.meta.env.BASE_URL` (por causa da subpasta).
- Dados: `src/data/unidades.js` (24 andares, 8 unidades, preço "Sob consulta", status em `STATUS_ANDAR`, as
  quatro plantas e as fotos do decorado em `comodos`). Sem maquete 3D (`PREDIO.maquete3d: false`): a planta é a
  imagem fixa `public/img/pavimento/corte-*.webp`, com os pontos em `public/img/hotspots.json`.
- Textos: `index.html`. Marca: `public/logo-view.png` (a logo do folder, branca com transparência, pintada por
  máscara CSS em `src/styles/view.css`). Cor da marca: `--musgo` em `src/styles/tokens.css` virou o vinho da View.
- Contato: `src/motion/contato.js` abre o WhatsApp (31) 99157-9033 com a mensagem pronta.

## Como as imagens foram feitas (do PDF do folder)
- `pdfimages -j` no PDF completo dá cada página em 2000×1414.
- Fachada: página 6 (o Bloco 1 é a torre mais alta). `fonte/view-estoril/limpa-fachada.py` tira as faixas gráficas
  vermelhas e douradas, `compoe-fachada.py` monta o 16:9 (laterais desfocadas), e então
  `npm run prepara -- fachada entrada/fachada.png`. O mapa dos andares foi medido na imagem:
  `python3 fonte/view-estoril/andares-bloco1.py && node fonte/andares.mjs` (três faces por andar, com a perspectiva).
- Planta: as quatro plantas das páginas 16 a 19 lado a lado sobre `#0b1017` → `npm run prepara -- corte pavimento`.
- Fotos: os renders das mesmas páginas (`npm run prepara -- foto pavimento <id>`), lazer das páginas 8 a 11
  (`-- lazer <nome>`) e a vista aérea da página 4 (`-- destaque`). Depois `npm run otimiza`.

## Comandos
- `npm ci`, depois `npm run dev` (porta 5197) para trabalhar; `npm run build` para publicar (gera `../view-estoril/`).
- As ferramentas de `fonte/` pedem o `sharp` (já está nas devDependencies).

## Regras (da template)
- Nada corta: cada passo dissolve no seguinte. `prefers-reduced-motion`: só fades.
- Fato nunca se inventa (preço, área, registro): o que não veio do folder ou do Fred fica de fora ou `[preencher]`.
- O mapa dos andares não pode ter borda suavizada (o script desenha sem antisserrilhado).
