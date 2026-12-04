// Pantalla de espera mientras se recupera la sesión.
import { LoaderCircle } from 'lucide-react';

export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div role="status" className="grid min-h-dvh place-items-center text-tinta-suave">
      <div className="flex items-center gap-3">
        <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
        <span>{texto}</span>
      </div>
    </div>
  );
}
