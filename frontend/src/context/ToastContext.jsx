// Avisos breves ("toast") que se muestran un instante y se van solos, sin tapar el trabajo.
// El proveedor se monta una vez en main.jsx; cualquier pantalla los muestra con useToast().
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';

export const ToastContext = createContext(null);

// Cuánto dura visible cada aviso
export const DURACION_TOAST_MS = 4000;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const siguiente = useRef(1);
  const temporizadores = useRef(new Map());

  const descartar = useCallback((id) => {
    clearTimeout(temporizadores.current.get(id));
    temporizadores.current.delete(id);
    setToasts((lista) => lista.filter((t) => t.id !== id));
  }, []);

  // tipo: 'ok' (por defecto) o 'error'
  const mostrar = useCallback((texto, tipo = 'ok') => {
    const id = siguiente.current;
    siguiente.current += 1;
    setToasts((lista) => [...lista, { id, texto, tipo }]);
    temporizadores.current.set(id, setTimeout(() => descartar(id), DURACION_TOAST_MS));
  }, [descartar]);

  // Al desmontar el proveedor no quedan temporizadores sueltos
  useEffect(() => {
    const activos = temporizadores.current;
    return () => activos.forEach((t) => clearTimeout(t));
  }, []);

  const valor = useMemo(() => ({ mostrar }), [mostrar]);

  return (
    <ToastContext.Provider value={valor}>
      {children}
      {/* Región "viva": el lector de pantalla anuncia cada aviso al aparecer. Arriba en el celular para no
          chocar con la barra inferior; no se imprime. */}
      <div
        role="status"
        aria-live="polite"
        className="no-imprimir pointer-events-none fixed inset-x-0 top-0 z-50 flex flex-col items-center gap-2 p-4"
      >
        {toasts.map((t) => (
          <p
            key={t.id}
            className={`pointer-events-auto max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
              t.tipo === 'error'
                ? 'border-alerta/40 bg-superficie text-alerta'
                : 'border-ok/40 bg-superficie text-tinta'
            }`}
          >
            {t.texto}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
