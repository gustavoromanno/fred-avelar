// Formulário de contato: valida o nome e abre o WhatsApp do Fred com a mensagem pronta (planta de interesse incluída).
const WHATSAPP = '5531991579033';

export function contato() {
  const form = document.querySelector('.form');
  const aviso = form.querySelector('.form__aviso');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const campo = form.nome;
    const valido = !!campo.value.trim();
    campo.setAttribute('aria-invalid', !valido);
    if (!valido) {
      campo.focus();
      aviso.textContent = 'Diga seu nome para o Fred saber com quem fala.';
      return;
    }
    const nome = campo.value.trim();
    const planta = form.tipologia.value;
    const texto = `Olá, Fred! Sou ${nome} e quero saber mais sobre o View Estoril, a planta de ${planta}.`;
    window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    aviso.textContent = `Abrimos o WhatsApp com a sua mensagem, ${nome.split(' ')[0]}. É só enviar.`;
  });
}
