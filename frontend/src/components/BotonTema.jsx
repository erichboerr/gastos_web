// Interruptor de tema claro/oscuro: sol a la izquierda, luna a la derecha.
// Sin elección guardada la app sigue el tema del sistema; al tocarlo se fija el contrario y se recuerda
// en este navegador (solo una comodidad: si no hay almacenamiento, igual funciona en esta sesión).
import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

const CLAVE = 'gastos.tema';

// ¿El sistema prefiere el tema oscuro? (jsdom y navegadores viejos no tienen matchMedia)
const sistemaEsOscuro = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

// Tema efectivo ahora: el fijado en <html> (por el script de arranque o por este botón) o el del sistema
const temaActual = () => {
  const fijado = document.documentElement.getAttribute('data-tema');
  if (fijado === 'oscuro') return true;
  if (fijado === 'claro') return false;
  return sistemaEsOscuro();
};

export function BotonTema() {
  const [oscuro, setOscuro] = useState(temaActual);

  // Mientras no haya elección fijada, acompaña los cambios del tema del sistema
  useEffect(() => {
    const consulta = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!consulta) return undefined;
    const alCambiar = () => {
      if (!document.documentElement.hasAttribute('data-tema')) setOscuro(consulta.matches);
    };
    consulta.addEventListener('change', alCambiar);
    return () => consulta.removeEventListener('change', alCambiar);
  }, []);

  // Fija el tema contrario al actual y lo recuerda
  const alternar = () => {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    document.documentElement.setAttribute('data-tema', nuevo ? 'oscuro' : 'claro');
    try {
      localStorage.setItem(CLAVE, nuevo ? 'oscuro' : 'claro');
    } catch {
      // Sin almacenamiento: no se recuerda para la próxima vez
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={oscuro}
      aria-label="Tema oscuro"
      title={oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      onClick={alternar}
      className="no-imprimir relative inline-flex h-9 w-[4.5rem] items-center justify-between rounded-full border border-linea bg-superficie px-2.5"
    >
      {/* Perilla que se desliza hacia el lado activo */}
      <span
        aria-hidden="true"
        className={`absolute left-0.5 top-0.5 size-7 rounded-full bg-primario/15 transition-transform duration-200 motion-reduce:transition-none ${
          oscuro ? 'translate-x-9' : 'translate-x-0'
        }`}
      />
      <Sun className={`relative size-4 ${oscuro ? 'text-tinta-suave' : 'text-primario-fuerte'}`} aria-hidden="true" />
      <Moon className={`relative size-4 ${oscuro ? 'text-primario-fuerte' : 'text-tinta-suave'}`} aria-hidden="true" />
    </button>
  );
}
