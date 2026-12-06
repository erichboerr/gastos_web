// Ingresos del mes (sueldos, extras...): lista por MES CALENDARIO de la fecha, con el total del mes.
// Alta, edición y borrado. Los tipos se sugieren a partir de los ya usados (ver FormularioIngreso).
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/ingresos.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import EtiquetaChip from '../components/EtiquetaChip.jsx';
import FormularioIngreso from '../components/FormularioIngreso.jsx';
import { Aviso, Boton, Encabezado } from '../components/ui.jsx';
import { formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, hoy, mesActual, nombreDeMes, sumarMeses } from '../utils/fechas.js';

export default function Ingresos() {
  const [mes, setMes] = useState(mesActual);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [borrando, setBorrando] = useState(null);

  // Pide los ingresos del mes. Si se cambia de mes mientras llega la respuesta, se descarta la vieja.
  const cargar = useCallback(async (vigente = () => true) => {
    try {
      const d = await api.listarIngresos(mes);
      if (vigente()) { setDatos(d); setError(null); }
    } catch (err) {
      if (vigente()) setError(mensajeDeError(err, 'No se pudieron cargar los ingresos.'));
    }
  }, [mes]);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    cargar(() => vigente);
    return () => { vigente = false; };
  }, [cargar]);

  const guardado = () => { setEditando(undefined); cargar(); };

  // En el mes actual el alta propone hoy; en otro mes, el día 1 de ese mes (para que el ingreso quede en la lista)
  const fechaInicial = mes === mesActual() ? hoy() : `${mes}-01`;

  return (
    <>
      <Encabezado titulo="Ingresos">
        <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nuevo ingreso</Boton>
      </Encabezado>

      <div className="mb-4 flex items-center justify-between gap-2">
        <Boton variante="secundario" chico aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}>
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Boton>
        <h2 className="font-display text-xl font-semibold first-letter:uppercase">{nombreDeMes(mes)}</h2>
        <Boton variante="secundario" chico aria-label="Mes siguiente" onClick={() => setMes(sumarMeses(mes, 1))}>
          <ChevronRight className="size-4" aria-hidden="true" />
        </Boton>
      </div>

      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando ingresos…</p>}

      {datos && (
        <>
          <dl className="mb-6 rounded-xl border border-linea bg-superficie p-4">
            <dt className="text-sm text-tinta-suave">Total del mes</dt>
            <dd className="cifras text-2xl font-semibold text-ok">{formatearPesos(datos.total)}</dd>
          </dl>

          {datos.ingresos.length === 0 && (
            <p className="text-tinta-suave">No hay ingresos en {nombreDeMes(mes)}. Cargá uno con «Nuevo ingreso».</p>
          )}
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
            {datos.ingresos.map((i) => (
              <li key={i.id} data-etiqueta={i.etiqueta?.color} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${i.etiqueta ? 'fila-etiqueta' : ''}`}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="texto-etiqueta font-semibold">{i.tipo}</span>
                    <EtiquetaChip etiqueta={i.etiqueta} />
                  </p>
                  <p className="text-sm text-tinta-suave">{formatearFecha(i.fecha)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="cifras texto-etiqueta mr-1 text-lg font-semibold">{formatearPesos(i.monto)}</span>
                  <Boton variante="secundario" chico onClick={() => setEditando(i)} aria-label={`Editar ${i.tipo} del ${formatearFecha(i.fecha)}`}>
                    <Pencil className="size-4" aria-hidden="true" />
                  </Boton>
                  <Boton variante="secundario" chico onClick={() => setBorrando(i)} aria-label={`Borrar ${i.tipo} del ${formatearFecha(i.fecha)}`}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar ingreso' : 'Nuevo ingreso'}>
        <FormularioIngreso
          ingreso={editando}
          fechaInicial={fechaInicial}
          onCerrar={() => setEditando(undefined)}
          onGuardado={guardado}
        />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar ingreso"
        texto={`Se borra el ingreso «${borrando?.tipo}» de ${formatearPesos(borrando?.monto)} del ${formatearFecha(borrando?.fecha)}.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarIngreso(borrando.id); await cargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
