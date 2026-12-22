// Cada .entra ganha .is-in uma vez, ao chegar na tela.
export function entradas() {
  const io = new IntersectionObserver((itens) => {
    for (const i of itens) if (i.isIntersecting) { i.target.classList.add('is-in'); io.unobserve(i.target); }
  }, { rootMargin: '0px 0px -15% 0px' });
  document.querySelectorAll('.entra').forEach((el) => io.observe(el));
}
