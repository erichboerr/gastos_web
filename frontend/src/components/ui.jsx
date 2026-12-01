// Piezas de interfaz compartidas: campo de formulario, botón, aviso y encabezado de pantalla.
import { useId } from 'react';
import { LoaderCircle } from 'lucide-react';

// Campo de formulario con su etiqueta y mensaje de error asociados (accesible por lectores de pantalla)
export function Campo({ etiqueta, error, ayuda, derecha, ...props }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-tinta">{etiqueta}</label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error || ayuda ? `${id}-nota` : undefined}
          className={`block w-full rounded-lg border bg-superficie px-3.5 py-3 text-base text-tinta
            placeholder:text-tinta-suave/70 ${error ? 'border-alerta' : 'border-linea'} ${derecha ? 'pr-12' : ''}`}
          {...props}
        />
        {derecha && <div className="absolute inset-y-0 right-1 flex items-center">{derecha}</div>}
      </div>
      {(error || ayuda) && (
        <p id={`${id}-nota`} className={`text-sm ${error ? 'text-alerta' : 'text-tinta-suave'}`}>
          {error || ayuda}
        </p>
      )}
    </div>
  );
}

const VARIANTES = {
  primario: 'bg-primario text-sobre-primario hover:bg-primario-fuerte',
  secundario: 'border border-linea bg-superficie text-tinta hover:bg-papel',
};

// Botón con estado "cargando": se deshabilita para evitar envíos dobles
export function Boton({ variante = 'primario', cargando = false, children, className = '', ...props }) {
  return (
    <button
      disabled={cargando || props.disabled}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold
        transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTES[variante]} ${className}`}
      {...props}
    >
      {cargando && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

// Aviso de error o de información. `role="alert"` hace que lo lea el lector de pantalla al aparecer.
export function Aviso({ tipo = 'error', children }) {
  const colores = tipo === 'error'
    ? 'border-alerta/40 bg-alerta/10 text-alerta'
    : 'border-marcador/50 bg-marcador/15 text-tinta';
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3.5 py-3 text-sm ${colores}`}>
      {children}
    </p>
  );
}

// Título de pantalla cerrado con la regla doble de libro contable
export function Encabezado({ titulo, children }) {
  return (
    <header className="regla-doble mb-6 flex flex-wrap items-end justify-between gap-3 pb-3">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-tinta">{titulo}</h1>
      {children}
    </header>
  );
}
