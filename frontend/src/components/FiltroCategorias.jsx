// Bloque plegable «Por categoría» del detalle de una tarjeta: muestra cuánto se consumió en cada categoría del
// resumen y, al tocar una, la elige como filtro (la pantalla filtra la lista y recalcula los totales).
//   · Arranca CONTRAÍDO (en celular y en PC) para no ocupar lugar: se despliega con el botón «Por categoría».
//   · Si hay una categoría elegida, su nombre queda siempre visible en la barra con una ✕ para quitar el filtro,
//     aunque el bloque esté contraído: así no se olvida que la lista está filtrada.
//   · Tocar de nuevo la categoría elegida también quita el filtro.
// Los importes y porcentajes llegan del backend como texto: se muestran sin pasar por Number.
// Todo el bloque lleva `no-imprimir`: en papel solo sale el título del documento con la categoría filtrada.
import { ChevronDown, X } from 'lucide-react';
import { useId, useState } from 'react';
import { formatearPesos } from '../utils/dinero.js';

// Clave con la que se identifica una categoría (las filas «Sin categoría» tienen id null)
export const claveDeCategoria = (categoriaId) => (categoriaId ?? 'sin');

// `categorias` es `porCategoria` del backend; `seleccion` es la clave elegida o null; `onCambio(clave | null)`
export default function FiltroCategorias({ categorias, seleccion, onCambio }) {
  const [abierto, setAbierto] = useState(false);
  const idLista = useId();

  // Sin consumos no hay nada que desglosar
  if (categorias.length === 0) return null;

  const activa = categorias.find((c) => claveDeCategoria(c.categoriaId) === seleccion);

  return (
    <section aria-label="Filtro por categoría" className="no-imprimir mb-4 rounded-xl border border-linea bg-superficie">
      <div className="flex flex-wrap items-center justify-between gap-2 p-2">
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls={idLista}
          onClick={() => setAbierto(!abierto)}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 font-semibold text-tinta"
        >
          <ChevronDown className={`size-4 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
          Por categoría
        </button>
        {activa && (
          <button
            type="button"
            aria-label={`Quitar el filtro ${activa.nombre}`}
            onClick={() => onCambio(null)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primario/15 px-3 text-sm font-semibold text-primario-fuerte"
          >
            {activa.nombre}
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {abierto && (
        <ul id={idLista} className="divide-y divide-linea border-t border-linea">
          {categorias.map((c) => {
            const clave = claveDeCategoria(c.categoriaId);
            const elegida = clave === seleccion;
            return (
              <li key={clave}>
                <button
                  type="button"
                  aria-pressed={elegida}
                  onClick={() => onCambio(elegida ? null : clave)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left
                    ${elegida ? 'bg-primario/10' : ''}`}
                >
                  <span className={`min-w-0 truncate ${elegida ? 'font-semibold' : ''}`}>{c.nombre}</span>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="cifras font-semibold">{formatearPesos(c.total)}</span>
                    <span className="cifras w-16 text-right text-sm text-tinta-suave">{c.porcentaje.replace('.', ',')} %</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
