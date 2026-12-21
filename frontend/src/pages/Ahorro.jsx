// Caja de ahorro: lista de las cajas del usuario con su saldo y el total ahorrado.
// Desde cada card se puede depositar, retirar, editar el nombre y dar de baja o reactivar.
//   · La baja solo se permite con saldo cero: con saldo el botón queda deshabilitado y se explica por qué
//     (el backend también lo rechaza con 409 CAJA_CON_SALDO).
//   · Retirar está deshabilitado si no hay saldo.
//   · Tocar el nombre o el saldo abre el detalle de la caja (/ahorro/:id).
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { Ban, Minus, Pencil, PiggyBank, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as api from '../api/cajas.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import FormularioCaja from '../components/FormularioCaja.jsx';
import FormularioMovimientoCaja from '../components/FormularioMovimientoCaja.jsx';
import { Aviso, Boton, Casilla, Encabezado, Marca } from '../components/ui.jsx';
import { tituloDeMovimiento } from '../utils/cajas.js';
import { esPositivo, formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';

// Card de una caja con sus acciones
function CardCaja({ caja, onDepositar, onRetirar, onEditar, onBaja, onReactivar }) {
  const conSaldo = esPositivo(caja.saldo);
  return (
    <li className="rounded-xl border border-linea bg-superficie p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link to={`/ahorro/${caja.id}`} className="flex min-w-0 items-center gap-3">
          <PiggyBank className="size-6 shrink-0 text-primario" aria-hidden="true" />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className={`font-semibold ${caja.habilitado ? '' : 'text-tinta-suave line-through'}`}>{caja.nombre}</span>
              {!caja.habilitado && <Marca tono="alerta">De baja</Marca>}
            </span>
            <span className="cifras block text-2xl font-semibold">{formatearPesos(caja.saldo)}</span>
          </span>
        </Link>
        <div className="flex gap-2">
          <Boton variante="secundario" chico onClick={onEditar} aria-label={`Editar ${caja.nombre}`}>
            <Pencil className="size-4" aria-hidden="true" />Editar
          </Boton>
          {caja.habilitado ? (
            <Boton
              variante="secundario"
              chico
              onClick={onBaja}
              disabled={conSaldo}
              title={conSaldo ? 'Retirá el saldo antes de darla de baja' : undefined}
              aria-label={`Dar de baja ${caja.nombre}`}
            >
              <Ban className="size-4" aria-hidden="true" />Dar de baja
            </Boton>
          ) : (
            <Boton variante="secundario" chico onClick={onReactivar} aria-label={`Reactivar ${caja.nombre}`}>
              <RotateCcw className="size-4" aria-hidden="true" />Reactivar
            </Boton>
          )}
        </div>
      </div>

      {caja.habilitado && (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <Boton chico onClick={onDepositar} aria-label={`Depositar en ${caja.nombre}`}>
              <Plus className="size-4" aria-hidden="true" />Depositar
            </Boton>
            <Boton
              variante="secundario"
              chico
              onClick={onRetirar}
              disabled={!conSaldo}
              title={conSaldo ? undefined : 'No hay saldo para retirar'}
              aria-label={`Retirar de ${caja.nombre}`}
            >
              <Minus className="size-4" aria-hidden="true" />Retirar
            </Boton>
          </div>
          {conSaldo && (
            <p className="mt-3 text-xs text-tinta-suave">Retirá el saldo antes de darla de baja.</p>
          )}
        </>
      )}
    </li>
  );
}

export default function Ahorro() {
  const [datos, setDatos] = useState(null); // { cajas, total }
  const [conBajas, setConBajas] = useState(false);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [movimiento, setMovimiento] = useState(null); // { caja, sentido } mientras el formulario está abierto
  const [bajando, setBajando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setDatos(await api.listarCajas({ incluirBajas: conBajas }));
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar las cajas.'));
    }
  }, [conBajas]);
  useEffect(() => { cargar(); }, [cargar]);

  const reactivar = async (caja) => {
    try {
      await api.reactivarCaja(caja.id);
      await cargar();
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  // Tras guardar una caja: cierra el diálogo y, si el saldo inicial no pudo cargarse, lo avisa
  const cajaGuardada = (avisoDelFormulario) => {
    setEditando(undefined);
    setAviso(avisoDelFormulario ?? null);
    cargar();
  };

  return (
    <>
      <Encabezado titulo="Caja de ahorro">
        <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nueva caja</Boton>
      </Encabezado>

      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {aviso && <div className="mb-4"><Aviso tipo="info">{aviso}</Aviso></div>}
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando cajas…</p>}

      {datos && datos.cajas.length > 0 && (
        <dl className="mb-6 rounded-xl border border-linea bg-superficie p-4">
          <dt className="text-sm text-tinta-suave">Total ahorrado</dt>
          <dd className="cifras text-3xl font-semibold text-ok">{formatearPesos(datos.total)}</dd>
        </dl>
      )}

      {datos?.cajas.length === 0 && (
        <div className="rounded-xl border border-linea bg-superficie p-8 text-center">
          <PiggyBank className="mx-auto mb-3 size-10 text-primario" aria-hidden="true" />
          <p className="mb-4 text-tinta-suave">
            {conBajas ? 'No hay cajas de ahorro.' : 'Todavía no tenés ninguna caja de ahorro.'}
          </p>
          {!conBajas && <Boton onClick={() => setEditando(null)}>Crear mi primera caja</Boton>}
        </div>
      )}

      <ul className="space-y-3 empty:hidden">
        {datos?.cajas.map((c) => (
          <CardCaja
            key={c.id}
            caja={c}
            onDepositar={() => setMovimiento({ caja: c, sentido: 'ENTRADA' })}
            onRetirar={() => setMovimiento({ caja: c, sentido: 'SALIDA' })}
            onEditar={() => setEditando(c)}
            onBaja={() => setBajando(c)}
            onReactivar={() => reactivar(c)}
          />
        ))}
      </ul>
      <div className="mt-4">
        <Casilla etiqueta="Mostrar cajas dadas de baja" checked={conBajas} onChange={(e) => setConBajas(e.target.checked)} />
      </div>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar caja' : 'Nueva caja'}>
        <FormularioCaja caja={editando} onCerrar={() => setEditando(undefined)} onGuardado={cajaGuardada} />
      </Dialogo>
      <Dialogo
        abierto={!!movimiento}
        onCerrar={() => setMovimiento(null)}
        titulo={movimiento ? tituloDeMovimiento(movimiento.caja, movimiento.sentido, null) : ''}
      >
        {movimiento && (
          <FormularioMovimientoCaja
            caja={movimiento.caja}
            sentido={movimiento.sentido}
            onCerrar={() => setMovimiento(null)}
            onGuardado={() => { setMovimiento(null); cargar(); }}
          />
        )}
      </Dialogo>
      <Confirmar
        abierto={!!bajando}
        titulo="Dar de baja la caja"
        texto={`La caja «${bajando?.nombre}» deja de aparecer en la lista. El historial se conserva y podés reactivarla cuando quieras.`}
        etiqueta="Dar de baja"
        peligro
        alConfirmar={async () => { await api.darDeBajaCaja(bajando.id); await cargar(); }}
        onCerrar={() => setBajando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
