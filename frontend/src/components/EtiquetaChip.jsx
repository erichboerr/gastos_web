// Chip con el nombre de la etiqueta de un gasto o ingreso. El color nunca es la única pista:
// además del tono, siempre se lee el nombre (accesible y también en blanco y negro al imprimir).
// `etiqueta` es { nombre, color }; si no hay, no dibuja nada.
import { Tag } from 'lucide-react';

// Colores válidos (los mismos que acepta el backend); el estilo de cada uno está en index.css
export const COLORES_ETIQUETA = ['azul', 'verde', 'ambar', 'rojo', 'violeta'];

export default function EtiquetaChip({ etiqueta }) {
  if (!etiqueta) return null;
  return (
    <span
      data-etiqueta={etiqueta.color}
      className="chip-etiqueta inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
    >
      <Tag className="size-3" aria-hidden="true" />
      {etiqueta.nombre}
    </span>
  );
}
