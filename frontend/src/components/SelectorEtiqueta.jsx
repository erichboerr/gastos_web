// Lista para elegir la etiqueta de un gasto o ingreso (opcional: «Sin etiqueta»).
//   · Trae mis etiquetas habilitadas de la API. Si no llegan, el formulario sigue funcionando
//     (solo queda «Sin etiqueta» y, al editar, la que ya tenía).
//   · Al editar, si la etiqueta actual está dada de baja se mantiene en la lista para no perderla sin querer.
// Props: `valor` (id como texto, '' = sin etiqueta), `onCambio(texto)`, `actual` (etiqueta que ya tenía) y `error`.
import { useEffect, useState } from 'react';
import { listarEtiquetas } from '../api/etiquetas.js';
import { Selector } from './ui.jsx';

export default function SelectorEtiqueta({ valor, onCambio, actual = null, error }) {
  const [etiquetas, setEtiquetas] = useState([]);

  useEffect(() => {
    let vigente = true;
    listarEtiquetas()
      .then((lista) => { if (vigente) setEtiquetas(lista); })
      .catch(() => {});
    return () => { vigente = false; };
  }, []);

  // La etiqueta que ya tenía (aunque esté de baja) siempre debe poder verse elegida
  const opciones = actual && !etiquetas.some((e) => e.id === actual.id) ? [...etiquetas, actual] : etiquetas;

  return (
    <Selector etiqueta="Etiqueta (opcional)" value={valor} onChange={(e) => onCambio(e.target.value)} error={error}>
      <option value="">Sin etiqueta</option>
      {opciones.map((e) => <option key={e.id} value={String(e.id)}>{e.nombre}</option>)}
    </Selector>
  );
}
