// A nav fica clara quando o topo de uma seção clara passa da metade dela.
import { rolagem } from './rolagem.js';

export function nav() {
  const el = document.querySelector('[data-nav]');
  const claras = [...document.querySelectorAll('[data-clara]')];
  rolagem(() => {
    const meio = el.offsetHeight / 2;
    const clara = claras.some((s) => { const r = s.getBoundingClientRect(); return r.top <= meio && r.bottom > meio; });
    el.classList.toggle('is-clara', clara);
    return false;
  });
}
