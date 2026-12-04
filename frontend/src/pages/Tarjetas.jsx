// Tarjetas del usuario: alta, edición, baja/reactivación, acceso a sus resúmenes y carga de compras.
// También avisa de las compras en cuotas que todavía no tienen resumen (hay que crear el resumen de ese mes).
import { Ban, CreditCard, Pencil, Plus, ReceiptText, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { comprasSinResumen } from '../api/egresos.js';
import * as api from '../api/tarjetas.js';
import { Dialogo } from '../components/Dialogo.jsx';
import FormularioEgreso from '../components/FormularioEgreso.jsx';
import { Aviso, Boton, Campo, Casilla, Encabezado, Marca } from '../components/ui.jsx';
import { formatearFecha } from '../utils/fechas.js';
import { mensajeDeError } from '../utils/errores.js';

// Alta y edición de tarjeta (`tarjeta` = null para alta)
function FormularioTarjeta({ tarjeta, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(tarjeta?.nombre ?? '');
  const [marca, setMarca] = useState(tarjeta?.marca ?? '');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const datos = { nombre: nombre.trim(), marca: marca.trim() || null };
      if (tarjeta) await api.modificarTarjeta(tarjeta.id, datos);
      else await api.crearTarjeta(datos);
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" required
        ayuda="Por ejemplo: Visa Galicia, Mercado Pago." />
      <Campo etiqueta="Marca (opcional)" value={marca} onChange={(e) => setMarca(e.target.value)} autoComplete="off" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando} disabled={!nombre.trim()}>
          {tarjeta ? 'Guardar cambios' : 'Crear tarjeta'}
        </Boton>
      </div>
    </form>
  );
}

// Aviso con las compras cuyas cuotas no cayeron en ningún resumen
function SinResumen({ compras }) {
  if (compras.length === 0) return null;
  return (
    <section aria-label="Compras sin resumen" className="mb-6 space-y-3">
      <Aviso tipo="info">
        Tenés {compras.length} {compras.length === 1 ? 'compra' : 'compras'} con cuotas sin resumen. Cuando cargues el
        resumen del mes correspondiente, se asignan solas.
      </Aviso>
      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
        {compras.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <span><strong>{c.comercio.nombre}</strong> · {c.tarjeta.nombre} · {formatearFecha(c.fecha)}</span>
            <span className="text-tinta-suave">
              {c.cuotasSinResumen.length === 1 ? `cuota ${c.cuotasSinResumen[0].nroCuota}` : `${c.cuotasSinResumen.length} cuotas`} sin resumen
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Tarjetas() {
  const [tarjetas, setTarjetas] = useState(null);
  const [conBajas, setConBajas] = useState(false);
  const [sinResumen, setSinResumen] = useState([]);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [cargandoGasto, setCargandoGasto] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [lista, pendientes] = await Promise.all([api.listarTarjetas({ incluirBajas: conBajas }), comprasSinResumen()]);
      setTarjetas(lista);
      setSinResumen(pendientes);
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, [conBajas]);
  useEffect(() => { cargar(); }, [cargar]);

  const cambiarBaja = async (t) => {
    try {
      await (t.habilitado ? api.darDeBajaTarjeta(t.id) : api.reactivarTarjeta(t.id));
      await cargar();
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  return (
    <>
      <Encabezado titulo="Tarjetas">
        <div className="flex gap-2">
          <Boton variante="secundario" chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nueva tarjeta</Boton>
          <Boton chico onClick={() => setCargandoGasto(true)}><Plus className="size-4" aria-hidden="true" />Nuevo gasto</Boton>
        </div>
      </Encabezado>

      <SinResumen compras={sinResumen} />
      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {!tarjetas && !error && <p role="status" className="text-tinta-suave">Cargando tarjetas…</p>}
      {tarjetas?.length === 0 && (
        <p className="text-tinta-suave">Todavía no cargaste ninguna tarjeta. Creá la primera con «Nueva tarjeta».</p>
      )}

      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
        {tarjetas?.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <CreditCard className="size-5 shrink-0 text-primario" aria-hidden="true" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`font-semibold ${t.habilitado ? '' : 'text-tinta-suave line-through'}`}>{t.nombre}</span>
                  {!t.habilitado && <Marca tono="alerta">De baja</Marca>}
                </p>
                {t.marca && <p className="text-sm text-tinta-suave">{t.marca}</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/tarjetas/${t.id}`}
                aria-label={`Resúmenes de ${t.nombre}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-linea bg-superficie px-3.5 text-sm font-semibold hover:bg-papel"
              >
                <ReceiptText className="size-4" aria-hidden="true" />Resúmenes
              </Link>
              <Boton variante="secundario" chico onClick={() => setEditando(t)} aria-label={`Editar ${t.nombre}`}>
                <Pencil className="size-4" aria-hidden="true" />Editar
              </Boton>
              <Boton variante="secundario" chico onClick={() => cambiarBaja(t)} aria-label={`${t.habilitado ? 'Dar de baja' : 'Reactivar'} ${t.nombre}`}>
                {t.habilitado ? <Ban className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
                {t.habilitado ? 'Dar de baja' : 'Reactivar'}
              </Boton>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <Casilla etiqueta="Mostrar tarjetas dadas de baja" checked={conBajas} onChange={(e) => setConBajas(e.target.checked)} />
      </div>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar tarjeta' : 'Nueva tarjeta'}>
        <FormularioTarjeta tarjeta={editando} onCerrar={() => setEditando(undefined)} onGuardado={() => { setEditando(undefined); cargar(); }} />
      </Dialogo>
      <Dialogo abierto={cargandoGasto} onCerrar={() => setCargandoGasto(false)} titulo="Nuevo gasto">
        <FormularioEgreso onCerrar={() => setCargandoGasto(false)} onGuardado={() => { setCargandoGasto(false); cargar(); }} />
      </Dialogo>
    </>
  );
}
