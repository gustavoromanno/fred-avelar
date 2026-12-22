// Paralaxe leve nas fotos de dentro: 2,5% da distância ao centro da tela, alternando o sentido (data-paralaxe).
import { rolagem, reduzido } from './rolagem.js';

export function paralaxe() {
  if (reduzido()) return;
  const els = [...document.querySelectorAll('[data-paralaxe]')];
  rolagem(() => {
    const meio = innerHeight / 2;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > innerHeight + 200) continue;
      const d = r.top + r.height / 2 - meio;
      el.style.translate = `0 ${(d * 0.025 * +el.dataset.paralaxe).toFixed(1)}px`;
    }
    return false;
  });
}
