// Resúmenes de una tarjeta: alta, edición y borrado. Cada resumen es un período de consumo:
// empieza el día siguiente al cierre del anterior y termina en su fecha de cierre (lo calcula el backend).
// Las cuotas se asignan al resumen por MES, así que al crear o corregir uno se reasignan solas.
import { ArrowLeft, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../api/tarjetas.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import { Aviso, Boton, Campo, Encabezado } from '../components/ui.jsx';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, nombreDeMes } from '../utils/fechas.js';

// Alta y edición de resumen (`resumen` = null para alta)
function FormularioResumen({ tarjetaId, resumen, onCerrar, onGuardado }) {
  const [fechaCierre, setFechaCierre] = useState(resumen?.fechaCierre ?? '');
  const [fechaVencimiento, setFechaVencimiento] = useState(resumen?.fechaVencimiento ?? '');
  const [mes, setMes] = useState(resumen ? resumen.mes.slice(0, 7) : '');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    if (fechaVencimiento <= fechaCierre) {
      setError('El vencimiento tiene que ser posterior al cierre.');
      return;
    }
    setEnviando(true);
    try {
      const datos = { fechaCierre, fechaVencimiento, ...(mes ? { mes } : {}) };
      if (resumen) await api.modificarResumen(resumen.id, datos);
      else await api.crearResumen({ tarjetaId: Number(tarjetaId), ...datos });
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="Fecha de cierre" type="date" value={fechaCierre} onChange={(e) => setFechaCierre(e.target.value)} required />
      <Campo etiqueta="Fecha de vencimiento" type="date" value={fechaVencimiento} onChange={(e) => setFechaVencimiento(e.target.value)} required />
      <Campo
        etiqueta="Mes del resumen (opcional)"
        type="month"
        value={mes}
        onChange={(e) => setMes(e.target.value)}
        ayuda="Si lo dejás vacío es el mes del cierre. Si cierra a principios de mes pero es el resumen del anterior (Mercado Pago, por ejemplo), elegí ese mes."
      />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando} disabled={!fechaCierre || !fechaVencimiento}>
          {resumen ? 'Guardar cambios' : 'Crear resumen'}
        </Boton>
      </div>
    </form>
  );
}

export default function TarjetaResumenes() {
  const { id } = useParams();
  const [tarjeta, setTarjeta] = useState(null);
  const [resumenes, setResumenes] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined);
  const [borrando, setBorrando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const [t, lista] = await Promise.all([api.obtenerTarjeta(id), api.listarResumenes(id)]);
      setTarjeta(t);
      setResumenes(lista);
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar la tarjeta.'));
    }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);

  const guardado = () => { setEditando(undefined); cargar(); };

  return (
    <>
      <Link to="/tarjetas" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primario">
        <ArrowLeft className="size-4" aria-hidden="true" />Tarjetas
      </Link>
      <Encabezado titulo={tarjeta ? `Resúmenes de ${tarjeta.nombre}` : 'Resúmenes'}>
        {tarjeta?.habilitado && (
          <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nuevo resumen</Boton>
        )}
      </Encabezado>

      {error && <Aviso>{error}</Aviso>}
      {!resumenes && !error && <p role="status" className="text-tinta-suave">Cargando resúmenes…</p>}
      {resumenes?.length === 0 && (
        <p className="text-tinta-suave">Esta tarjeta todavía no tiene resúmenes. Cargá el primero con la fecha de cierre y de vencimiento.</p>
      )}

      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
        {resumenes?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold first-letter:uppercase">{nombreDeMes(r.mes)}</p>
              <p className="text-sm text-tinta-suave">
                Consumos del {formatearFecha(r.fechaDesde)} al {formatearFecha(r.fechaCierre)} · vence el {formatearFecha(r.fechaVencimiento)}
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to={`/tarjetas/${id}/detalle/${r.id}`}
                aria-label={`Detalle del resumen de ${nombreDeMes(r.mes)}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-linea bg-superficie px-3.5 text-sm font-semibold hover:bg-papel"
              >
                <FileText className="size-4" aria-hidden="true" />Detalle
              </Link>
              <Boton variante="secundario" chico onClick={() => setEditando(r)} aria-label={`Editar resumen de ${nombreDeMes(r.mes)}`}>
                <Pencil className="size-4" aria-hidden="true" />Editar
              </Boton>
              <Boton variante="secundario" chico onClick={() => setBorrando(r)} aria-label={`Borrar resumen de ${nombreDeMes(r.mes)}`}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Boton>
            </div>
          </li>
        ))}
      </ul>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar resumen' : 'Nuevo resumen'}>
        <FormularioResumen tarjetaId={id} resumen={editando} onCerrar={() => setEditando(undefined)} onGuardado={guardado} />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar resumen"
        texto={`Se borra el resumen de ${nombreDeMes(borrando?.mes)}. Si ya tiene cuotas o pagos no se puede borrar.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarResumen(borrando.id); await cargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
