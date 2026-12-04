// Aplica el tema elegido (claro u oscuro) antes de que se pinte la pantalla, para evitar un parpadeo.
// Si no hay elección guardada no hace nada: manda el tema del sistema (ver index.css).
try {
  var tema = localStorage.getItem('gastos.tema');
  if (tema === 'claro' || tema === 'oscuro') document.documentElement.setAttribute('data-tema', tema);
} catch {
  // Sin almacenamiento (ventana privada o bloqueado): se queda con el tema del sistema
}
