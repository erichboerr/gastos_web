// Gráfico de barras simple, sin librerías: una columna por fila (mes) con una barra por serie, y un eje vertical
// con referencias "redondas" (de 10.000 en 10.000, o el paso que corresponda al tamaño de los datos: ver utils/escala.js).
//   series: [{ clave, nombre, color }]   color = clase de Tailwind de fondo, ej. 'bg-primario'
//   filas:  [{ etiqueta, valores: { [clave]: 'importe' } }]   importes como texto con 2 decimales
// Los importes llegan como texto: acá se pasan a número SOLO para calcular alturas (geometría);
// lo que se muestra en pantalla siempre sale de formatearPesos / rotuloEje. Los negativos (devoluciones) no dibujan barra.
// Accesibilidad: cada columna es una imagen con su descripción completa; el color no es la única pista
// (hay leyenda con nombres y, en las pantallas que lo usan, una tabla con los mismos datos). El eje es decorativo.
import { formatearPesos } from '../utils/dinero.js';
import { escalaEje, rotuloEje } from '../utils/escala.js';

export default function GraficoBarras({ titulo, series, filas }) {
  // Valor más alto de todo el gráfico → escala del eje; la barra más alta no pasa del tope de la escala
  const maximo = Math.max(0, ...filas.flatMap((f) => series.map((s) => Number(f.valores[s.clave] ?? 0))));
  const { tope, marcas } = escalaEje(maximo);
  const altura = (valor) => {
    const n = Number(valor ?? 0);
    if (tope <= 0 || n <= 0) return 0;
    return Math.max(2, (n / tope) * 100); // mínimo 2 % para que un valor chico se vea
  };
  const porcentaje = (marca) => (tope > 0 ? (marca / tope) * 100 : 0);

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

      <div className="flex gap-2">
        {/* Eje vertical: un rótulo por marca, alineado con su línea de guía */}
        <div className="relative h-36 w-14 shrink-0 text-right" aria-hidden="true">
          {marcas.map((m) => (
            <span
              key={m}
              className="cifras absolute right-0 translate-y-1/2 text-[0.65rem] leading-none text-tinta-suave sm:text-xs"
              style={{ bottom: `${porcentaje(m)}%` }}
            >
              {rotuloEje(m)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          {/* Zona de dibujo: líneas de guía detrás y las columnas encima */}
          <div className="relative h-36 border-b border-linea">
            {marcas.slice(1).map((m) => (
              <div
                key={m}
                className="absolute inset-x-0 border-t border-dashed border-linea/70"
                style={{ bottom: `${porcentaje(m)}%` }}
                aria-hidden="true"
              />
            ))}
            <div className="absolute inset-0 flex gap-1 sm:gap-2">
              {filas.map((f) => (
                <div
                  key={f.etiqueta}
                  role="img"
                  aria-label={`${f.etiqueta}: ${series.map((s) => `${s.nombre} ${formatearPesos(f.valores[s.clave] ?? '0.00')}`).join(', ')}`}
                  className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5"
                >
                  {series.map((s) => (
                    <div
                      key={s.clave}
                      className={`w-full max-w-4 rounded-t-sm ${s.color}`}
                      style={{ height: `${altura(f.valores[s.clave])}%` }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
          {/* Etiquetas de los meses, con las mismas columnas que arriba */}
          <div className="mt-1 flex gap-1 sm:gap-2" aria-hidden="true">
            {filas.map((f) => (
              <span key={f.etiqueta} className="min-w-0 flex-1 text-center text-[0.7rem] text-tinta-suave sm:text-xs">{f.etiqueta}</span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
