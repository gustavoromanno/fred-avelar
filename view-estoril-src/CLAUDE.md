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
  quatro plantas e as fotos do decorado em `comodos`).
- Maquete 3D (`PREDIO.maquete3d: true`): `public/modelos/pavimento-2048|4096.glb` (piso e paredes) e `pavimento.json`
  (câmeras, pontos e a lista dos móveis e das plantas), gerados por `fonte/view-estoril/maquete.py` a partir das
  plantas do folder (`fonte/view-estoril/plantas/`):
  - piso: madeira nos quartos (`moveis.QUARTOS`) e porcelanato no resto, em escala real, sem os textos do folder
    (`fonte/view-estoril/texturas/`), com sombra de contato; paredes da própria imagem (`paredes.py`, 1,6 m de corte);
  - móveis: `moveis.py` (tipo, pegada em pixels da planta, lado da cabeceira/encosto/fundo) e plantas em vaso
    (`PLANTAS_VASO`); o site os monta em `src/motion/explorador/realismo.js` com luz do sol e sombra, ambiente de
    interior e materiais físicos (tecido tingido com a cor do folder, carvalho, pedra, laca, louça, metal);
  - texturas e plantas em `public/modelos/real/`: carvalho, linho e `potted_plant_02|04` do Poly Haven (CC0,
    polyhaven.com, uso livre); pedra e porcelanato gerados. Plantas otimizadas com
    `npx @gltf-transform/cli optimize … --compress meshopt --texture-compress webp --texture-size 512`;
  - qualidade adaptável em `maquete3d.js`: se os quadros passam de ~45 ms, saem as sombras e depois a resolução;
  - câmeras em `poses.py`. Refazer: `cd fonte/view-estoril && python3 maquete.py` (grava também
    `public/img/hotspots.json`). A imagem fixa da planta (reserva sem WebGL ou com movimento reduzido) é um render da
    mesma cena: com o `npm run dev` rodando, abrir `fonte/view-estoril/render-corte.html` (o PNG fica em `window.png`),
    salvar em `fonte/render/pavimento/corte.png` e `npm run otimiza`. Não use `npm run prepara -- corte`: ele tira o
    `.glb` do site.
- Textos: `index.html`. Marca: `public/logo-view.png` (a logo do folder, branca com transparência, pintada por
  máscara CSS em `src/styles/view.css`). Cor da marca: `--musgo` em `src/styles/tokens.css` virou o vinho da View.
- Decorado na maquete: as cores e os móveis seguem os vídeos do estande (`realismo.js`, objeto `C`): sofá creme com
  manta marrom e almofadas carvão, tapete, mesa oval (mármore preto no 2 quartos, creme no 3 quartos) com cadeiras de
  bouclé e pendentes de globo, cozinha sálvia com quartzo bege, armários em carvalho claro, camas brancas com almofadas
  sálvia (2 quartos) ou taupe (3 quartos). `maquete.py` grava `apto` em cada móvel para isso.
- Luz da maquete: botões Quente / Média / Fria (`maquete3d.js` dispara o evento `maquete:luz`; `realismo.js`, `MODOS`,
  muda sol, céu, ambiente, exposição e acende os pendentes). A escolha fica no `localStorage`.
- Maquete na tela: giro livre de 360°, inclinação de 12° a 86°, zoom (rodinha, pinça, +/−), deslocamento (botão
  direito, dois dedos), inércia, setas do teclado e "Ver inteira" (`maquete3d.js`, seção arrasto/zoom).
- O empreendimento em 3D (`src/motion/empreendimento3d.js`, camada `.empr3d` no `index.html`): vista ampla das três
  torres, do edifício garagem com o View Open Mall, do lazer e das árvores, com rótulos, luz Dia / Fim de tarde / Noite
  (janelas e vitrines acesas) e OrbitControls. Abre pelos botões `[data-empr3d]` (fachada, celular, "A localização",
  rodapé). O chão é a implantação do folder limpa e as medidas estão em `public/modelos/empreendimento/`, gerados por
  `python3 fonte/view-estoril/implantacao.py` (fonte: `implantacao-folder.jpg`, página 7). Qual torre é cada bloco foi
  suposto (Bloco 1 = a torre à direita da piscina): confirmar e trocar os nomes em `torres` no script.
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
