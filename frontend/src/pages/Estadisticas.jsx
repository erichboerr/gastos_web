// Estadísticas del año, en dos pestañas:
//   · Resumen anual: por mes, consumo, pago y deuda de crédito (resumen que CIERRA en ese mes, como Java) y, igual,
//     del Débito/Efectivo del mes calendario (pago = lo ya pagado). Filtro: todas, una tarjeta (sin contado) o solo
//     Débito/Efectivo (sin crédito).
//   · Por categoría: contado + crédito, con el crédito repartido POR CUOTA en el mes de su resumen
//     (120.000 en 12 cuotas pesan 10.000 por mes). Porcentaje sobre el total del año.
// Cada pestaña pide solo lo suyo. Los importes llegan como texto con 2 decimales: se muestran con formatearPesos.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import * as api from '../api/estadisticas.js';
import { listarTarjetas } from '../api/tarjetas.js';
import GraficoBarras from '../components/GraficoBarras.jsx';
import { Aviso, Boton, Encabezado, Selector } from '../components/ui.jsx';
import { formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { mesActual, nombreDeMes } from '../utils/fechas.js';

// 'noviembre de 2026' → 'noviembre' / 'nov'
const nombreMes = (mes) => nombreDeMes(mes).split(' ')[0];
const abreviado = (mes) => nombreMes(mes).slice(0, 3);
// '12.50' → '12,50 %'
const porcentaje = (p) => `${p.replace('.', ',')} %`;

// Una cifra con su título
function Dato({ titulo, valor }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{titulo}</dt>
      <dd className="cifras text-lg font-semibold">{formatearPesos(valor)}</dd>
    </div>
  );
}

// ---- Resumen anual -----------------------------------------------------------------------------------
// Celdas de consumo / pago / deuda de un bloque ({ consumo, pago, deuda }); lo usan las filas de la tabla y el total
const Celdas = ({ bloque }) => (
  <>
    <td className="cifras p-3 text-right">{formatearPesos(bloque.consumo)}</td>
    <td className="cifras p-3 text-right">{formatearPesos(bloque.pago)}</td>
    <td className="cifras p-3 text-right">{formatearPesos(bloque.deuda)}</td>
  </>
);

function ResumenAnual({ datos }) {
  const { meses, totales, tarjetas, tarjetaId } = datos;
  // Según el filtro: «Todas» trae crédito y Débito/Efectivo; una tarjeta, solo crédito; «Débito/Efectivo», solo contado
  const conCredito = totales.credito !== null;
  const conContado = totales.contado !== null;

  const series = [];
  if (conCredito) series.push({ clave: 'credito', nombre: 'Crédito (consumo)', color: 'bg-primario' });
  if (conContado) series.push({ clave: 'contado', nombre: 'Débito/Efectivo (consumo)', color: 'bg-marcador' });

  return (
    <div className="space-y-6">
      <dl aria-label="Totales del año" className="grid grid-cols-2 gap-3 rounded-xl border border-linea bg-superficie p-4 sm:grid-cols-3">
        {conCredito && (
          <>
            <Dato titulo="Consumo de crédito" valor={totales.credito.consumo} />
            <Dato titulo="Pagos de crédito" valor={totales.credito.pago} />
            <Dato titulo="Deuda de crédito" valor={totales.credito.deuda} />
          </>
        )}
        {conContado && (
          <>
            <Dato titulo="Gasto Débito/Efectivo" valor={totales.contado.consumo} />
            <Dato titulo="Pagado Débito/Efectivo" valor={totales.contado.pago} />
            <Dato titulo="Pendiente Débito/Efectivo" valor={totales.contado.deuda} />
          </>
        )}
      </dl>

      <GraficoBarras
        titulo={`Gasto por mes de ${datos.anio}`}
        series={series}
        filas={meses.map((m) => ({
          etiqueta: abreviado(m.mes),
          valores: { credito: m.credito?.consumo ?? '0.00', contado: m.contado?.consumo ?? '0.00' },
        }))}
      />

      {/* Mismos datos del gráfico, en tabla (con scroll horizontal dentro de su caja en pantallas angostas) */}
      <div className="overflow-x-auto rounded-xl border border-linea bg-superficie">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <caption className="sr-only">Detalle mensual de {datos.anio}</caption>
          <thead className="border-b border-linea text-tinta-suave">
            <tr>
              <th scope="col" rowSpan={2} className="p-3 font-medium">Mes</th>
              {conCredito && <th scope="colgroup" colSpan={3} className="px-3 pt-3 text-center font-medium">Crédito</th>}
              {conContado && <th scope="colgroup" colSpan={3} className="px-3 pt-3 text-center font-medium">Débito/Efectivo</th>}
            </tr>
            <tr>
              {[conCredito && 'credito', conContado && 'contado'].filter(Boolean).flatMap((grupo) => ['Consumo', 'Pago', 'Deuda'].map((t) => (
                <th key={`${grupo}-${t}`} scope="col" className="p-3 text-right font-medium">{t}</th>
              )))}
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {meses.map((m) => (
              <tr key={m.mes}>
                <th scope="row" className="p-3 font-medium first-letter:uppercase">{nombreMes(m.mes)}</th>
                {conCredito && <Celdas bloque={m.credito} />}
                {conContado && <Celdas bloque={m.contado} />}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-linea font-semibold">
            <tr>
              <th scope="row" className="p-3">Total</th>
              {conCredito && <Celdas bloque={totales.credito} />}
              {conContado && <Celdas bloque={totales.contado} />}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Por tarjeta: solo cuando se miran todas */}
      {tarjetaId === null && tarjetas.length > 0 && (
        <section aria-label="Totales por tarjeta">
          <h3 className="mb-2 font-display text-lg font-semibold">Por tarjeta</h3>
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
            {tarjetas.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 p-4">
                <span className="font-semibold">{t.nombre}{!t.habilitada && ' (de baja)'}</span>
                <span className="cifras text-sm text-tinta-suave">
                  Consumo {formatearPesos(t.total.consumo)} · Pago {formatearPesos(t.total.pago)} · Deuda {formatearPesos(t.total.deuda)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ---- Por categoría -----------------------------------------------------------------------------------
function PorCategoria({ datos }) {
  const { categorias, cuotasSinResumen, tarjetaId } = datos;

  return (
    <div className="space-y-4">
      {tarjetaId !== null && (
        <Aviso tipo="info">Con una tarjeta elegida solo cuenta el crédito de esa tarjeta (el Débito/Efectivo no pertenece a ninguna).</Aviso>
      )}
      {datos.medio === 'CONTADO' && <Aviso tipo="info">Solo cuenta el Débito/Efectivo (sin compras con tarjeta).</Aviso>}
      {cuotasSinResumen.cantidad > 0 && (
        <Aviso tipo="info">
          Hay {cuotasSinResumen.cantidad} {cuotasSinResumen.cantidad === 1 ? 'cuota' : 'cuotas'} sin resumen por {formatearPesos(cuotasSinResumen.monto)}:
          todavía no suman a ningún mes.
        </Aviso>
      )}

      <dl className="rounded-xl border border-linea bg-superficie p-4">
        <dt className="text-sm text-tinta-suave">Total de {datos.anio}</dt>
        <dd className="cifras text-2xl font-semibold">{formatearPesos(datos.total)}</dd>
      </dl>

      {categorias.length === 0 && <p className="text-tinta-suave">No hay gastos en {datos.anio}.</p>}
      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
        {categorias.map((c) => (
          <li key={c.categoriaId ?? 'sin'} className="space-y-2 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{c.nombre}</span>
              <span className="cifras text-lg font-semibold">{formatearPesos(c.total)}</span>
            </div>
            {/* Barra del porcentaje (decorativa: el número está al lado) */}
            <div className="flex items-center gap-3">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-linea/60" aria-hidden="true">
                <div className="h-full rounded-full bg-primario" style={{ width: `${Math.min(100, Math.max(0, Number(c.porcentaje)))}%` }} />
              </div>
              <span className="cifras w-16 text-right text-sm font-medium">{porcentaje(c.porcentaje)}</span>
            </div>
            <p className="cifras text-sm text-tinta-suave">
              Crédito {formatearPesos(c.credito)} · Débito/Efectivo {formatearPesos(c.contado)}
            </p>
            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-primario-fuerte">Mes a mes</summary>
              <div className="mt-2">
                <GraficoBarras
                  titulo={`${c.nombre}, mes a mes`}
                  series={[{ clave: 'total', nombre: 'Total del mes', color: 'bg-primario' }]}
                  filas={c.meses.map((m) => ({ etiqueta: abreviado(m.mes), valores: { total: m.total } }))}
                />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- Pantalla ----------------------------------------------------------------------------------------
const PESTANAS = [
  { clave: 'anual', texto: 'Resumen anual' },
  { clave: 'categoria', texto: 'Por categoría' },
];

export default function Estadisticas() {
  const [pestana, setPestana] = useState('anual');
  const [anio, setAnio] = useState(() => Number(mesActual().slice(0, 4)));
  const [tarjetaId, setTarjetaId] = useState(''); // '' = todas
  const [tarjetas, setTarjetas] = useState([]);
  // La respuesta guarda a qué pestaña pertenece: al cambiar de pestaña no se puede dibujar la nueva con datos de la vieja
  const [respuesta, setRespuesta] = useState(null);
  const [error, setError] = useState(null);
  const datos = respuesta?.pestana === pestana ? respuesta.datos : null;

  // Tarjetas para el filtro (con las de baja: pueden tener historia en el año)
  useEffect(() => {
    let vigente = true;
    listarTarjetas({ incluirBajas: true })
      .then((lista) => { if (vigente) setTarjetas(lista); })
      .catch(() => {}); // sin la lista el filtro queda en «Todas»
    return () => { vigente = false; };
  }, []);

  // Pide los datos de la pestaña activa. Si cambia algo mientras llega la respuesta, se descarta la vieja.
  useEffect(() => {
    let vigente = true;
    setRespuesta(null);
    setError(null);
    const pedir = pestana === 'anual' ? api.resumenAnual : api.porCategoria;
    pedir(anio, tarjetaId || undefined)
      .then((d) => { if (vigente) setRespuesta({ pestana, datos: d }); })
      .catch((err) => { if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar las estadísticas.')); });
    return () => { vigente = false; };
  }, [pestana, anio, tarjetaId]);

  return (
    <>
      <Encabezado titulo="Estadísticas" />

      <div role="tablist" aria-label="Tipo de estadística" className="mb-4 flex gap-1 rounded-lg border border-linea bg-superficie p-1">
        {PESTANAS.map((p) => (
          <button
            key={p.clave}
            type="button"
            role="tab"
            id={`pestana-${p.clave}`}
            aria-selected={pestana === p.clave}
            aria-controls="panel-estadistica"
            onClick={() => setPestana(p.clave)}
            className={`min-h-10 flex-1 rounded-md px-3 text-sm font-semibold transition-colors ${
              pestana === p.clave ? 'bg-primario text-sobre-primario' : 'text-tinta-suave hover:bg-papel'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 sm:items-end">
        <div className="flex items-center justify-between gap-2">
          <Boton variante="secundario" chico aria-label="Año anterior" onClick={() => setAnio(anio - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Boton>
          <h2 className="font-display text-xl font-semibold">{anio}</h2>
          <Boton variante="secundario" chico aria-label="Año siguiente" onClick={() => setAnio(anio + 1)}>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Boton>
        </div>
        <Selector etiqueta="Tarjeta" value={tarjetaId} onChange={(e) => setTarjetaId(e.target.value)}>
          <option value="">Todas</option>
          <option value={api.FILTRO_CONTADO}>Débito/Efectivo</option>
          {tarjetas.map((t) => (
            <option key={t.id} value={t.id}>{t.nombre}{t.habilitado === false ? ' (de baja)' : ''}</option>
          ))}
        </Selector>
      </div>

      <div role="tabpanel" id="panel-estadistica" aria-labelledby={`pestana-${pestana}`}>
        {error && <Aviso>{error}</Aviso>}
        {!datos && !error && <p role="status" className="text-tinta-suave">Cargando estadísticas…</p>}
        {datos && (pestana === 'anual' ? <ResumenAnual datos={datos} /> : <PorCategoria datos={datos} />)}
      </div>
    </>
  );
}
