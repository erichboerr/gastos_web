// Detalle de un resumen de tarjeta (`/tarjetas/:id/detalle/:resumenId`): las compras y cuotas del período,
// los pagos, y los totales (consumos, pagos y saldo). Se llega desde las cards del dashboard o desde la
// lista de resúmenes de la tarjeta.
//   · Las flechas recorren los resúmenes de la tarjeta (anterior = más viejo, siguiente = más nuevo).
//   · Cada fila de crédito se puede editar o borrar. Editar abre el formulario con el egreso COMPLETO
//     (total y cuotas), no con el monto de la cuota; borrar elimina la compra con todas sus cuotas.
//   · Los pagos se pueden registrar a mano, editar y borrar.
//   · «Por categoría» (bloque plegable) desglosa el consumo del resumen; al elegir una categoría la lista se filtra
//     y «Consumos» pasa a ser el de esa categoría (pagos y saldo no aplican: un pago no tiene categoría).
//     El filtro se limpia al cambiar de resumen y, si la categoría ya no existe tras recargar, deja de aplicarse.
//   · «Imprimir / PDF» (14.3) usa window.print(): el navegador genera el PDF («Guardar como PDF»). Lo que no va en
//     papel (navegación, botones) lleva `no-imprimir`; el título del documento va en `solo-imprimir`.
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { obtenerEgreso, eliminarEgreso } from '../api/egresos.js';
import { eliminarPago } from '../api/pagos.js';
import * as api from '../api/tarjetas.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import FormularioEgreso from '../components/FormularioEgreso.jsx';
import FormularioPago from '../components/FormularioPago.jsx';
import EtiquetaChip from '../components/EtiquetaChip.jsx';
import FiltroCategorias, { claveDeCategoria } from '../components/FiltroCategorias.jsx';
import { Aviso, Boton, Encabezado, Marca } from '../components/ui.jsx';
import { esPositivo, formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, hoy, nombreDeMes } from '../utils/fechas.js';

// Etiqueta del tipo de fila: "Pago único", "Cuota 3 de 12" o "Pago"
function EtiquetaTipo({ fila }) {
  if (fila.tipo === 'PAGO') return <Marca tono="primario">Pago</Marca>;
  if (fila.tipo === 'CUOTA') return <Marca tono="aviso">Cuota {fila.nroCuota} de {fila.totalCuotas}</Marca>;
  return <Marca>Pago único</Marca>;
}

export default function DetalleTarjeta() {
  const { id, resumenId } = useParams();
  const navegar = useNavigate();
  const [detalle, setDetalle] = useState(null);
  const [resumenes, setResumenes] = useState([]); // de la más nueva a la más vieja, para las flechas
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0); // sube para volver a pedir el detalle tras un cambio
  const [editandoEgreso, setEditandoEgreso] = useState(null); // egreso completo en edición
  const [pago, setPago] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [borrando, setBorrando] = useState(null); // fila a borrar
  const [categoria, setCategoria] = useState(null); // clave de la categoría elegida como filtro (null = todas)

  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  // Pide el detalle y la lista de resúmenes (para navegar). Descarta respuestas de pantallas anteriores.
  useEffect(() => {
    let vigente = true;
    setError(null);
    Promise.all([api.detalleDeResumen(id, resumenId), api.listarResumenes(id)])
      .then(([d, lista]) => {
        if (!vigente) return;
        setDetalle(d);
        setResumenes(lista);
      })
      .catch((err) => { if (vigente) setError(mensajeDeError(err, 'No se pudo cargar el detalle.')); });
    return () => { vigente = false; };
  }, [id, resumenId, version]);

  // Al cambiar de resumen se vuelve a la pantalla de carga y se limpia el filtro (las categorías pueden ser otras)
  useEffect(() => { setDetalle(null); setCategoria(null); }, [resumenId]);

  // Vecinos del resumen actual en la lista (ordenada de más nuevo a más viejo)
  const posicion = resumenes.findIndex((r) => String(r.id) === String(resumenId));
  const masViejo = posicion >= 0 ? resumenes[posicion + 1] : undefined;
  const masNuevo = posicion > 0 ? resumenes[posicion - 1] : undefined;
  const irA = (r) => navegar(`/tarjetas/${id}/detalle/${r.id}`, { replace: true });

  // Abre el formulario de edición con el egreso completo (la fila solo trae el monto de la cuota)
  const editarCompra = async (fila) => {
    try {
      setEditandoEgreso(await obtenerEgreso(fila.egresoId));
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const guardado = () => {
    setEditandoEgreso(null);
    setPago(undefined);
    recargar();
  };

  const borrar = async () => {
    if (borrando.tipo === 'PAGO') await eliminarPago(borrando.pagoId);
    else await eliminarEgreso(borrando.egresoId);
    recargar();
  };

  const resumen = detalle?.resumen;
  const saldo = detalle?.totales.saldo;

  // Filtro por categoría: `activa` es el desglose de la categoría elegida (o null). Si tras recargar la categoría
  // ya no tiene consumos (se borró la compra), no se encuentra y la lista vuelve a mostrarse completa.
  const categorias = detalle?.porCategoria ?? [];
  const activa = categorias.find((c) => claveDeCategoria(c.categoriaId) === categoria) ?? null;
  // Con filtro solo quedan las compras y cuotas de esa categoría (los pagos no tienen categoría)
  const filas = !detalle ? [] : activa
    ? detalle.filas.filter((f) => f.tipo !== 'PAGO' && claveDeCategoria(f.categoria.id) === categoria)
    : detalle.filas;

  return (
    <>
      <Link to={`/tarjetas/${id}`} className="no-imprimir mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primario">
        <ArrowLeft className="size-4" aria-hidden="true" />Resúmenes de la tarjeta
      </Link>
      <div className="no-imprimir">
        <Encabezado titulo={detalle ? `Detalle de ${detalle.tarjeta.nombre}` : 'Detalle de tarjeta'}>
          {resumen && (
            <>
              <Boton chico variante="secundario" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />Imprimir / PDF
              </Boton>
              <Boton chico onClick={() => setPago(null)}><Plus className="size-4" aria-hidden="true" />Registrar pago</Boton>
            </>
          )}
        </Encabezado>
      </div>

      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {!detalle && !error && <p role="status" className="text-tinta-suave">Cargando detalle…</p>}

      {resumen && (
        <>
          {/* Título del documento: solo sale en papel / PDF (en pantalla ya está el encabezado y la navegación) */}
          <header className="solo-imprimir mb-4 border-b-2 border-double border-linea pb-3">
            <p className="text-sm text-tinta-suave">gastos · Impreso el {formatearFecha(hoy())}</p>
            <h1 className="font-display text-2xl font-semibold">
              Resumen de {detalle.tarjeta.nombre}{detalle.tarjeta.marca ? ` (${detalle.tarjeta.marca})` : ''}
            </h1>
            <p className="text-lg first-letter:uppercase">{nombreDeMes(resumen.mes)}</p>
            <p className="text-sm">
              Consumos del {formatearFecha(resumen.fechaDesde)} al {formatearFecha(resumen.fechaCierre)} · vence el {formatearFecha(resumen.fechaVencimiento)}
            </p>
            {/* Si se imprime con un filtro activo, el papel lo aclara para que no se lea como el resumen completo */}
            {activa && <p className="text-sm font-semibold">Solo la categoría {activa.nombre}</p>}
          </header>

          <div className="no-imprimir mb-4 flex items-center justify-between gap-2">
            <Boton variante="secundario" chico aria-label="Resumen anterior" disabled={!masViejo} onClick={() => irA(masViejo)}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Boton>
            <div className="text-center">
              <h2 className="font-display text-xl font-semibold first-letter:uppercase">{nombreDeMes(resumen.mes)}</h2>
              <p className="text-sm text-tinta-suave">
                Consumos del {formatearFecha(resumen.fechaDesde)} al {formatearFecha(resumen.fechaCierre)} · vence el {formatearFecha(resumen.fechaVencimiento)}
              </p>
            </div>
            <Boton variante="secundario" chico aria-label="Resumen siguiente" disabled={!masNuevo} onClick={() => irA(masNuevo)}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Boton>
          </div>

          {/* Desglose por categoría (contraído al abrir la pantalla); elegir una filtra la lista y los totales */}
          <FiltroCategorias categorias={categorias} seleccion={activa ? categoria : null} onCambio={setCategoria} />

          {/* Con un filtro activo solo aplica «Consumos» (el de la categoría): pagos y saldo no tienen categoría */}
          <dl aria-label="Totales del resumen" className="mb-6 grid grid-cols-3 gap-3 rounded-xl border border-linea bg-superficie p-4">
            <div>
              <dt className="text-sm text-tinta-suave">{activa ? `Consumos · ${activa.nombre}` : 'Consumos'}</dt>
              <dd className="cifras text-lg font-semibold">{formatearPesos(activa ? activa.total : detalle.totales.consumos)}</dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Pagos</dt>
              <dd className="cifras text-lg font-semibold text-ok">
                {activa ? <>—<span className="sr-only"> no aplica con un filtro activo</span></> : formatearPesos(detalle.totales.pagos)}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-tinta-suave">Saldo</dt>
              <dd className={`cifras text-lg font-semibold ${!activa && esPositivo(saldo) ? 'text-alerta' : 'text-ok'}`}>
                {activa ? <>—<span className="sr-only"> no aplica con un filtro activo</span></> : formatearPesos(saldo)}
              </dd>
            </div>
          </dl>

          {filas.length === 0 && (
            <p className="text-tinta-suave">Este resumen todavía no tiene movimientos.</p>
          )}
          <ul aria-label="Movimientos del resumen" className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
            {filas.map((f) => {
              const titulo = f.tipo === 'PAGO' ? 'Pago' : f.comercio.nombre;
              return (
                <li key={f.tipo === 'PAGO' ? `p${f.pagoId}` : `e${f.egresoId}-${f.nroCuota}`} data-etiqueta={f.etiqueta?.color} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${f.etiqueta ? 'fila-etiqueta' : ''}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="texto-etiqueta font-semibold">{titulo}</span>
                      <EtiquetaChip etiqueta={f.etiqueta} />
                      <EtiquetaTipo fila={f} />
                      {f.tipo !== 'PAGO' && f.monto.startsWith('-') && <Marca tono="primario">Devolución</Marca>}
                    </p>
                    <p className="text-sm text-tinta-suave">{formatearFecha(f.fecha)}{f.nota && ` · ${f.nota}`}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`cifras mr-1 text-lg font-semibold ${f.tipo === 'PAGO' ? 'text-ok' : 'texto-etiqueta'}`}>{formatearPesos(f.monto)}</span>
                    <div className="no-imprimir flex gap-2">
                    <Boton
                      variante="secundario"
                      chico
                      aria-label={`Editar ${titulo} del ${formatearFecha(f.fecha)}`}
                      onClick={() => (f.tipo === 'PAGO' ? setPago({ id: f.pagoId, fecha: f.fecha, monto: f.monto, nota: f.nota }) : editarCompra(f))}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Boton>
                    <Boton
                      variante="secundario"
                      chico
                      aria-label={`Borrar ${titulo} del ${formatearFecha(f.fecha)}`}
                      onClick={() => setBorrando(f)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Boton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Dialogo abierto={!!editandoEgreso} onCerrar={() => setEditandoEgreso(null)} titulo="Editar compra">
        <FormularioEgreso egreso={editandoEgreso} onCerrar={() => setEditandoEgreso(null)} onGuardado={guardado} />
      </Dialogo>
      <Dialogo abierto={pago !== undefined} onCerrar={() => setPago(undefined)} titulo={pago ? 'Editar pago' : 'Registrar pago'}>
        <FormularioPago
          resumenId={resumen?.id}
          pago={pago}
          montoSugerido={esPositivo(saldo) && !pago ? saldo : ''}
          onCerrar={() => setPago(undefined)}
          onGuardado={guardado}
        />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo={borrando?.tipo === 'PAGO' ? 'Borrar pago' : 'Borrar compra'}
        texto={borrando?.tipo === 'PAGO'
          ? `Se borra el pago de ${formatearPesos(borrando?.monto)} del ${formatearFecha(borrando?.fecha)}.`
          : `Se borra la compra en ${borrando?.comercio?.nombre}${borrando?.totalCuotas > 1 ? ' con todas sus cuotas, también las de otros resúmenes' : ''}.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={borrar}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
