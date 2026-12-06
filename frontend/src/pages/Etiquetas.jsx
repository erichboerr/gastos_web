// Cuentas por etiqueta (cuenta corriente): cuánto debe cada persona a fin de mes.
//   · Gastos de la etiqueta (crédito por el mes del resumen en que se CONSUMIÓ, contado por su fecha) menos
//     los ingresos con la misma etiqueta (lo que ya te dio) = saldo.
//     Saldo positivo → «te debe»; negativo → «saldo a favor» de esa persona.
//   · Se muestra el saldo ACUMULADO (arrastra meses anteriores: es lo que realmente falta) y el del mes.
//   · Las cuotas todavía sin resumen no suman a ningún mes: se avisan aparte.
//   · Acá también se crean, renombran, recolorean, dan de baja y reactivan las etiquetas.
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Ban } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/etiquetas.js';
import { Dialogo } from '../components/Dialogo.jsx';
import EtiquetaChip, { COLORES_ETIQUETA } from '../components/EtiquetaChip.jsx';
import { Aviso, Boton, Campo, Casilla, Encabezado, Marca } from '../components/ui.jsx';
import { esPositivo, formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { mesActual, nombreDeMes, sumarMeses } from '../utils/fechas.js';

// Nombre legible de cada color para los botones de elección
const NOMBRE_COLOR = { azul: 'Azul', verde: 'Verde', ambar: 'Ámbar', rojo: 'Rojo', violeta: 'Violeta' };

// Alta y edición de una etiqueta (`etiqueta` = null para alta)
function FormularioEtiqueta({ etiqueta, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(etiqueta?.nombre ?? '');
  const [color, setColor] = useState(etiqueta?.color ?? 'azul');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    if (!nombre.trim()) { setError('Escribí el nombre de la etiqueta (por ejemplo, una persona).'); return; }
    setEnviando(true);
    try {
      const datos = { nombre: nombre.trim(), color };
      if (etiqueta) await api.modificarEtiqueta(etiqueta.id, datos);
      else await api.crearEtiqueta(datos);
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={100} autoComplete="off" autoFocus />
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium text-tinta">Color</legend>
        <div className="flex flex-wrap gap-2">
          {COLORES_ETIQUETA.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={`rounded-lg border-2 px-1 py-1 ${color === c ? 'border-tinta' : 'border-transparent'}`}
            >
              <EtiquetaChip etiqueta={{ nombre: NOMBRE_COLOR[c], color: c }} />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{etiqueta ? 'Guardar cambios' : 'Crear etiqueta'}</Boton>
      </div>
    </form>
  );
}

// Texto y tono del saldo: positivo = te debe, negativo = saldo a favor, cero = al día
function describirSaldo(saldo) {
  if (esPositivo(saldo)) return { texto: 'Te debe', color: 'text-alerta' };
  if (String(saldo).startsWith('-')) return { texto: 'Saldo a favor', color: 'text-ok' };
  return { texto: 'Al día', color: 'text-tinta-suave' };
}

// Una fila de la cuenta: rótulo + importe
const Linea = ({ rotulo, valor }) => (
  <div className="flex items-baseline justify-between gap-3">
    <dt className="text-sm text-tinta-suave">{rotulo}</dt>
    <dd className="cifras text-sm font-medium">{formatearPesos(valor)}</dd>
  </div>
);

// Tarjeta de una etiqueta con su cuenta del mes y acumulada
function CuentaEtiqueta({ e, mes, onEditar, onCambiarEstado }) {
  const acumulado = describirSaldo(e.acumulado.saldo);
  const delMes = describirSaldo(e.mes.saldo);
  const saldoMes = String(e.mes.saldo).replace('-', '');
  return (
    <li className="space-y-3 rounded-xl border border-linea bg-superficie p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2">
          <EtiquetaChip etiqueta={e} />
          {!e.habilitado && <Marca>De baja</Marca>}
        </p>
        <div className="flex gap-2">
          <Boton variante="secundario" chico onClick={() => onEditar(e)} aria-label={`Editar la etiqueta ${e.nombre}`}>
            <Pencil className="size-4" aria-hidden="true" />
          </Boton>
          <Boton
            variante="secundario"
            chico
            onClick={() => onCambiarEstado(e)}
            aria-label={`${e.habilitado ? 'Dar de baja' : 'Reactivar'} la etiqueta ${e.nombre}`}
          >
            {e.habilitado ? <Ban className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
          </Boton>
        </div>
      </div>

      {/* Lo que realmente falta: arrastra los meses anteriores */}
      <div>
        <p className="text-sm text-tinta-suave">{acumulado.texto} (acumulado hasta fin de {nombreDeMes(mes)})</p>
        <p className={`cifras text-2xl font-semibold ${acumulado.color}`}>
          {formatearPesos(String(e.acumulado.saldo).replace('-', ''))}
        </p>
      </div>

      <dl className="space-y-1 border-t border-linea pt-3">
        <p className="pb-1 text-xs font-medium uppercase tracking-wide text-tinta-suave first-letter:uppercase">{nombreDeMes(mes)}</p>
        <Linea rotulo="Crédito (consumo del mes)" valor={e.mes.credito} />
        <Linea rotulo="Débito/Efectivo" valor={e.mes.contado} />
        <Linea rotulo="Ingresos (lo que ya dio)" valor={e.mes.ingresos} />
        <div className="flex items-baseline justify-between gap-3 border-t border-linea pt-1">
          <dt className="text-sm font-medium">{delMes.texto}</dt>
          <dd className={`cifras text-sm font-semibold ${delMes.color}`}>{formatearPesos(saldoMes)}</dd>
        </div>
      </dl>

      {e.cuotasSinResumen > 0 && (
        <Aviso tipo="info">
          {e.cuotasSinResumen === 1 ? 'Hay 1 cuota' : `Hay ${e.cuotasSinResumen} cuotas`} sin resumen todavía:
          no suma a ningún mes hasta que cargues el resumen.
        </Aviso>
      )}
    </li>
  );
}

export default function Etiquetas() {
  const [mes, setMes] = useState(mesActual);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [verBajas, setVerBajas] = useState(false);
  const [bajas, setBajas] = useState([]); // etiquetas de baja sin movimiento (no salen en los saldos)

  // Pide los saldos del mes. Si se cambia de mes mientras llega la respuesta, se descarta la vieja.
  const cargar = useCallback(async (vigente = () => true) => {
    try {
      const d = await api.saldosDeEtiquetas(mes);
      if (vigente()) { setDatos(d); setError(null); }
    } catch (err) {
      if (vigente()) setError(mensajeDeError(err, 'No se pudieron cargar las cuentas.'));
    }
  }, [mes]);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    cargar(() => vigente);
    return () => { vigente = false; };
  }, [cargar]);

  // Las de baja se piden aparte, solo si la persona quiere verlas
  const cargarBajas = useCallback(async () => {
    try {
      const todas = await api.listarEtiquetas({ incluirBajas: true });
      setBajas(todas.filter((t) => !t.habilitado));
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, []);

  useEffect(() => {
    if (verBajas) cargarBajas();
  }, [verBajas, cargarBajas]);

  const refrescar = () => { cargar(); if (verBajas) cargarBajas(); };
  const guardado = () => { setEditando(undefined); refrescar(); };

  // Baja o reactivación según el estado actual
  const cambiarEstado = async (e) => {
    try {
      if (e.habilitado) await api.darDeBajaEtiqueta(e.id);
      else await api.reactivarEtiqueta(e.id);
      refrescar();
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  // Las de baja que ya aparecen con saldo no se repiten en la lista de bajas
  const idsConSaldo = new Set((datos?.etiquetas ?? []).map((t) => t.id));
  const bajasAparte = bajas.filter((t) => !idsConSaldo.has(t.id));

  return (
    <>
      <Encabezado titulo="Cuentas por etiqueta">
        <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nueva etiqueta</Boton>
      </Encabezado>

      <p className="mb-4 text-sm text-tinta-suave">
        Etiquetá gastos e ingresos (por ejemplo con el nombre de una persona) y acá ves cuánto te debe:
        sus gastos menos lo que ya te dio.
      </p>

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
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando cuentas…</p>}

      {datos && datos.etiquetas.length === 0 && (
        <p className="text-tinta-suave">Todavía no hay etiquetas. Creá una con «Nueva etiqueta».</p>
      )}
      {datos && (
        <ul className="space-y-4 empty:hidden">
          {datos.etiquetas.map((e) => (
            <CuentaEtiqueta key={e.id} e={e} mes={mes} onEditar={setEditando} onCambiarEstado={cambiarEstado} />
          ))}
        </ul>
      )}

      <div className="mt-6">
        <Casilla etiqueta="Ver etiquetas dadas de baja" checked={verBajas} onChange={(ev) => setVerBajas(ev.target.checked)} />
        {verBajas && bajasAparte.length === 0 && <p className="text-sm text-tinta-suave">No hay otras etiquetas de baja.</p>}
        {verBajas && bajasAparte.length > 0 && (
          <ul className="mt-2 divide-y divide-linea rounded-xl border border-linea bg-superficie">
            {bajasAparte.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 p-3">
                <p className="flex items-center gap-2"><EtiquetaChip etiqueta={t} /><Marca>De baja</Marca></p>
                <Boton variante="secundario" chico onClick={() => cambiarEstado(t)} aria-label={`Reactivar la etiqueta ${t.nombre}`}>
                  <RotateCcw className="size-4" aria-hidden="true" />Reactivar
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar etiqueta' : 'Nueva etiqueta'}>
        <FormularioEtiqueta etiqueta={editando} onCerrar={() => setEditando(undefined)} onGuardado={guardado} />
      </Dialogo>
    </>
  );
}
