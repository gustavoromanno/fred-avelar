// Barra de rolagem própria: aparece ao rolar ou com o mouse perto da borda direita, e dá para arrastar.
import { rolagem, lenis } from './rolagem.js';

export function barra() {
  const el = document.querySelector('.barra');
  const pega = el.querySelector('i');
  let some = 0, arrasta = null;
  const mostra = () => { el.classList.add('is-on'); clearTimeout(some); some = setTimeout(() => !arrasta && el.classList.remove('is-on'), 1200); };
  const mede = () => {
    const total = document.documentElement.scrollHeight - innerHeight;
    const h = Math.max(40, (innerHeight / document.documentElement.scrollHeight) * el.clientHeight);
    pega.style.height = `${h}px`;
    pega.style.transform = `translateY(${((scrollY / Math.max(1, total)) * (el.clientHeight - h)).toFixed(1)}px)`;
  };
  rolagem(() => { mede(); return false; });
  addEventListener('scroll', mostra, { passive: true });
  addEventListener('mousemove', (e) => { if (innerWidth - e.clientX < 24) mostra(); }, { passive: true });
  pega.addEventListener('pointerdown', (e) => { arrasta = { y: e.clientY, s: scrollY }; pega.setPointerCapture(e.pointerId); });
  pega.addEventListener('pointermove', (e) => {
    if (!arrasta) return;
    const total = document.documentElement.scrollHeight - innerHeight;
    const k = total / (el.clientHeight - pega.offsetHeight);
    const y = arrasta.s + (e.clientY - arrasta.y) * k;
    lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y);
    mostra();
  });
  pega.addEventListener('pointerup', () => { arrasta = null; mostra(); });
  mede();
}
