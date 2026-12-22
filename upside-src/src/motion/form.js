// Agendamento: valida os três campos, mostra o obrigado e abre o WhatsApp do Fred com a mensagem pronta.
const WHATSAPP = '5531991579033';

export function form() {
  const f = document.querySelector('[data-form]');
  if (!f) return;
  const aviso = f.querySelector('.form__aviso');
  const whats = f.whats;
  whats.addEventListener('input', () => {
    const d = whats.value.replace(/\D/g, '').slice(0, 11);
    whats.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const nome = f.nome.value.trim(), dia = f.dia.value, num = whats.value.replace(/\D/g, '');
    const faltam = [[f.nome, !nome], [whats, !num], [f.dia, !dia]];
    faltam.forEach(([c, ruim]) => c.setAttribute('aria-invalid', ruim));
    if (faltam.some(([, r]) => r)) { aviso.textContent = 'Preencha os três campos para marcar a visita.'; return; }
    if (num.length < 10) { whats.setAttribute('aria-invalid', true); aviso.textContent = 'Confira o WhatsApp: com DDD, só números.'; return; }
    const texto = `Olá, Fred! Sou ${nome} e quero visitar o decorado do Upside Square (${dia.toLowerCase()}). Meu WhatsApp: ${whats.value}.`;
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    const ok = document.createElement('p');
    ok.className = 'form__obrigado';
    ok.textContent = `Obrigado, ${nome.split(' ')[0]}. A mensagem abriu no WhatsApp: é só enviar, e o Fred confirma o horário (${dia.toLowerCase()}).`;
    f.replaceWith(ok);
  });
}
