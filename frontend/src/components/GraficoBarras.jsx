// Gráfico de barras simple, sin librerías: una columna por fila (mes) con una barra por serie.
//   series: [{ clave, nombre, color }]   color = clase de Tailwind de fondo, ej. 'bg-primario'
//   filas:  [{ etiqueta, valores: { [clave]: 'importe' } }]   importes como texto con 2 decimales
// Los importes llegan como texto: acá se pasan a número SOLO para calcular la altura de cada barra (geometría);
// lo que se muestra en pantalla siempre sale de formatearPesos. Los negativos (devoluciones) no dibujan barra.
// Accesibilidad: cada columna es una imagen con su descripción completa; el color no es la única pista
// (hay leyenda con nombres y, en las pantallas que lo usan, una tabla con los mismos datos).
import { formatearPesos } from '../utils/dinero.js';

export default function GraficoBarras({ titulo, series, filas }) {
  // Valor más alto de todo el gráfico: la barra más alta ocupa el 100 % del alto
  const maximo = Math.max(0, ...filas.flatMap((f) => series.map((s) => Number(f.valores[s.clave] ?? 0))));
  const altura = (valor) => {
    const n = Number(valor ?? 0);
    if (maximo <= 0 || n <= 0) return 0;
    return Math.max(2, (n / maximo) * 100); // mínimo 2 % para que un valor chico se vea
  };

  return (
    <figure className="rounded-xl border border-linea bg-superficie p-4">
      <figcaption className="mb-3 text-sm font-medium text-tinta">{titulo}</figcaption>

      {/* Leyenda */}
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-tinta-suave">
        {series.map((s) => (
          <li key={s.clave} className="flex items-center gap-1.5">
            <span className={`inline-block size-3 rounded-sm ${s.color}`} aria-hidden="true" />{s.nombre}
          </li>
        ))}
      </ul>

      <div className="flex gap-1 sm:gap-2">
        {filas.map((f) => (
          <div
            key={f.etiqueta}
            role="img"
            aria-label={`${f.etiqueta}: ${series.map((s) => `${s.nombre} ${formatearPesos(f.valores[s.clave] ?? '0.00')}`).join(', ')}`}
            className="flex min-w-0 flex-1 flex-col items-center gap-1"
          >
            <div className="flex h-36 w-full items-end justify-center gap-0.5 border-b border-linea">
              {series.map((s) => (
                <div
                  key={s.clave}
                  className={`w-full max-w-4 rounded-t-sm ${s.color}`}
                  style={{ height: `${altura(f.valores[s.clave])}%` }}
                />
              ))}
            </div>
            <span className="text-[0.7rem] text-tinta-suave sm:text-xs" aria-hidden="true">{f.etiqueta}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
