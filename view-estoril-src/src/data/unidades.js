// Dados do prédio, das tipologias e das unidades do View Estoril (Bloco 1).
// O Bloco 1 tem 24 pavimentos com apartamentos, 8 unidades por andar e quatro plantas (do folder da EMCCAMP).
// Preço: sob consulta. Status: tudo disponível até a lista de vendas chegar (troque em STATUS_ANDAR).

// ---------- o prédio ----------
export const PREDIO = {
  // do primeiro ao último andar com unidades: o mesmo número que o mapa dos andares pinta em R (rgb(andar, 0, 255))
  primeiro: 1,
  ultimo: 24,
  // o andar de exemplo: os botões "Ver a planta" das seções abrem nele
  exemplo: 12,
  // sem voo de câmera até a cobertura
  voo: null,
  // a régua dos números à esquerda da torre
  regua: [1, 24],
  // a maquete 3D (public/modelos/pavimento-*.glb) sai de fonte/view-estoril/maquete.py
  maquete3d: true,
};

/** a tipologia de cada andar (uma chave de TIPOLOGIAS): todos os andares têm o mesmo pavimento tipo */
export const tipologiaDoAndar = () => 'pavimento';

export const STATUS = {
  disponivel: 'Disponível',
  reservado: 'Reservado',
  vendido: 'Vendido',
};

// status por andar (o que não está aqui é "disponivel"): { 3: 'vendido', 7: 'reservado' }
const STATUS_ANDAR = {};

// status por apartamento, se um dia a planta listar as unidades: { 1401: 'vendido' }
const STATUS_UNIDADE = {};

export const TIPOLOGIAS = {
  pavimento: {
    nome: 'Pavimento tipo',
    titulo: (andar) => `${andar}º pavimento`,
    resumo: '8 unidades · 1 a 3 quartos',
    // preço em milhões de reais (número) ou um texto
    preco: () => 'Sob consulta',
    texto:
      'Oito apartamentos por andar, em quatro plantas: 1 quarto com office e suíte, 2 quartos com suíte e varanda (em dois tamanhos) e 3 quartos com suíte e varanda. Arraste a maquete para girar e toque num apartamento para ver o decorado.',
    numeros: [
      ['8', 'unidades por andar'],
      ['42 a 59 m²', 'nas quatro plantas'],
      ['4', 'plantas'],
    ],
    corte: { img: 'img/pavimento/corte', fundo: '#0b1017' },
    // ordem da galeria: a primeira é a que a página pré-carrega. As quatro primeiras são as plantas (com ponto na
    // imagem do pavimento); as duas últimas são ambientes do decorado, sem ponto.
    comodos: [
      ['q1', '1 quarto com office · 42,85 m²'],
      ['q2a', '2 quartos · 47,31 m²'],
      ['q2b', '2 quartos · 54,44 m²'],
      ['q3', '3 quartos · 59,12 m²'],
      ['living', 'Living do decorado'],
      ['quarto', 'Quarto do decorado'],
    ],
  },
};

// ---------- montagem (não precisa mexer daqui para baixo) ----------
/** 10,8 → "R$ 10,8 mi"; 1,05 → "R$ 1,05 mi"; 0,85 → "R$ 850 mil"; um texto passa como está */
export const reais = (v) => {
  if (typeof v !== 'number') return v;
  if (v >= 2) return `R$ ${v.toFixed(1).replace('.', ',')} mi`;
  if (v >= 1) return `R$ ${v.toFixed(2).replace(/0$/, '').replace('.', ',')} mi`;
  return `R$ ${Math.round(v * 1000)} mil`;
};

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export const ANDARES = {};
for (let andar = PREDIO.primeiro; andar <= PREDIO.ultimo; andar++) {
  const tipologia = tipologiaDoAndar(andar);
  const tip = TIPOLOGIAS[tipologia];
  if (!tip?.unidades?.length) {
    // o andar como um todo
    const status = STATUS_ANDAR[andar] ?? 'disponivel';
    const preco = reais(tip.preco(andar));
    ANDARES[andar] = {
      andar,
      tipologia,
      status,
      preco,
      resumo: tip.resumo,
      precoCard: status === 'vendido' ? 'Andar vendido' : preco,
      unidades: null,
    };
    continue;
  }
  // várias unidades por andar
  const unidades = tip.unidades.map((un) => {
    const numero = `${andar}${un.final}`;
    const status = STATUS_UNIDADE[numero] ?? 'disponivel';
    const valor = un.preco(andar);
    return { ...un, numero, status, valor, preco: reais(valor) };
  });
  const livres = unidades.filter((u) => u.status !== 'vendido');
  const disponiveis = unidades.filter((u) => u.status === 'disponivel').length;
  const status = disponiveis ? 'disponivel' : livres.length ? 'reservado' : 'vendido';
  const valores = livres.map((u) => u.valor).filter((v) => typeof v === 'number');
  const preco = valores.length ? `a partir de ${reais(Math.min(...valores))}` : livres.length ? reais(livres[0].valor) : 'Andar vendido';
  ANDARES[andar] = {
    andar,
    tipologia,
    status,
    preco,
    resumo: `${plural(unidades.length, 'unidade', 'unidades')} · ${plural(disponiveis, 'disponível', 'disponíveis')}`,
    precoCard: preco,
    unidades,
  };
}

export const ordinal = (n) => `${n}º`;
