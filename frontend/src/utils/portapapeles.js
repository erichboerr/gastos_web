// Copiar texto al portapapeles. `navigator.clipboard` solo existe en contextos seguros (HTTPS o
// localhost) y la app se usa por http://IP-de-la-red-local, así que hay un camino de respaldo.
export async function copiarTexto(texto) {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // sigue con el respaldo
  }
  // Respaldo: un textarea oculto. Dentro de un diálogo modal el resto de la página está "inerte",
  // por eso se agrega dentro del mismo diálogo y no al body.
  const contenedor = document.activeElement?.closest?.('dialog') ?? document.body;
  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  contenedor.appendChild(area);
  area.select();
  let copiado; // se asigna en el try o en el catch
  try {
    copiado = document.execCommand('copy');
  } catch {
    copiado = false;
  }
  area.remove();
  return copiado;
}
