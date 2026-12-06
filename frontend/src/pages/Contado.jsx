// Débito/Efectivo del mes: gastos que se pagan completos, agrupados por MES CALENDARIO de su fecha.
// Cada gasto está pendiente hasta que se aprieta «Pagar» (guarda la fecha de pago; se puede deshacer).
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/egresos.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import EtiquetaChip from '../components/EtiquetaChip.jsx';
import FormularioEgreso from '../components/FormularioEgreso.jsx';
import { Aviso, Boton, Encabezado, Marca } from '../components/ui.jsx';
import { formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, mesActual, nombreDeMes, sumarMeses } from '../utils/fechas.js';

// Total, pagado y pendiente del mes
function Totales({ totales }) {
  const datos = [['Total', totales.total], ['Pagado', totales.pagado], ['Pendiente', totales.pendiente]];
  return (
    <dl className="mb-6 grid grid-cols-3 gap-3 rounded-xl border border-linea bg-superficie p-4">
      {datos.map(([titulo, valor]) => (
        <div key={titulo}>
          <dt className="text-sm text-tinta-suave">{titulo}</dt>
          <dd className={`cifras text-lg font-semibold ${titulo === 'Pendiente' && valor !== '0.00' ? 'text-tinta' : ''}`}>{formatearPesos(valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Contado() {
  const [mes, setMes] = useState(mesActual);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [borrando, setBorrando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setDatos(await api.listarContado(mes));
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, [mes]);

  useEffect(() => {
    setDatos(null);
    cargar();
  }, [cargar]);

  const alternarPago = async (e) => {
    try {
      await (e.pagado ? api.deshacerPago(e.id) : api.pagarEgreso(e.id));
      await cargar();
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const guardado = () => { setEditando(undefined); cargar(); };

  return (
    <>
      <Encabezado titulo="Débito/Efectivo">
        <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nuevo gasto</Boton>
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
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando gastos…</p>}

      {datos && (
        <>
          <Totales totales={datos.totales} />
          {datos.egresos.length === 0 && (
            <p className="text-tinta-suave">No hay gastos en {nombreDeMes(mes)}. Cargá uno con «Nuevo gasto».</p>
          )}
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
            {datos.egresos.map((e) => (
              <li key={e.id} data-etiqueta={e.etiqueta?.color} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${e.etiqueta ? 'fila-etiqueta' : ''}`}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="texto-etiqueta font-semibold">{e.comercio.nombre}</span>
                    <EtiquetaChip etiqueta={e.etiqueta} />
                    {e.pagado ? <Marca tono="primario">Pagado</Marca> : <Marca tono="aviso">Pendiente</Marca>}
                  </p>
                  <p className="text-sm text-tinta-suave">
                    {formatearFecha(e.fecha)}{e.pagado && ` · pagado el ${formatearFecha(e.fechaPago)}`}{e.nota && ` · ${e.nota}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="cifras texto-etiqueta mr-1 text-lg font-semibold">{formatearPesos(e.monto)}</span>
                  <Boton
                    variante={e.pagado ? 'secundario' : 'primario'}
                    chico
                    onClick={() => alternarPago(e)}
                    aria-label={`${e.pagado ? 'Deshacer pago de' : 'Pagar'} ${e.comercio.nombre}`}
                  >
                    {e.pagado ? <Undo2 className="size-4" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
                    {e.pagado ? 'Deshacer' : 'Pagar'}
                  </Boton>
                  <Boton variante="secundario" chico onClick={() => setEditando(e)} aria-label={`Editar ${e.comercio.nombre}`}>
                    <Pencil className="size-4" aria-hidden="true" />
                  </Boton>
                  <Boton variante="secundario" chico onClick={() => setBorrando(e)} aria-label={`Borrar ${e.comercio.nombre}`}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Boton>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar gasto' : 'Nuevo gasto'}>
        <FormularioEgreso
          egreso={editando}
          medioInicial="CONTADO"
          onCerrar={() => setEditando(undefined)}
          onGuardado={guardado}
        />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar gasto"
        texto={`Se borra el gasto en ${borrando?.comercio.nombre} por ${formatearPesos(borrando?.monto)}.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarEgreso(borrando.id); await cargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
