// Detalle de una caja de ahorro: movimientos de un MES CALENDARIO (por fecha) con el resumen del mes
// (saldo anterior, depósitos, retiros y saldo final). Desde acá se deposita, se retira y se edita o borra
// un movimiento. La nota de cada movimiento se ve debajo del concepto (en los retiros, en qué se usó).
//   · Los depósitos llevan «+» y los retiros «−» además del color: el color no es la única pista.
//   · Una caja de baja es de solo lectura (sin botones de carga, edición ni borrado).
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { ChevronLeft, ChevronRight, Minus, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../api/cajas.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import FormularioMovimientoCaja from '../components/FormularioMovimientoCaja.jsx';
import { Aviso, Boton, Encabezado, Marca } from '../components/ui.jsx';
import { tituloDeMovimiento } from '../utils/cajas.js';
import { esPositivo, formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, hoy, mesActual, nombreDeMes, sumarMeses } from '../utils/fechas.js';

// Un dato del resumen del mes (rótulo + importe)
function Dato({ rotulo, valor, tono = '' }) {
  return (
    <div>
      <dt className="text-sm text-tinta-suave">{rotulo}</dt>
      <dd className={`cifras text-lg font-semibold ${tono}`}>{valor}</dd>
    </div>
  );
}

export default function CajaDetalle() {
  const { id } = useParams();
  const [mes, setMes] = useState(mesActual);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [formulario, setFormulario] = useState(null); // { sentido, movimiento } mientras el formulario está abierto
  const [borrando, setBorrando] = useState(null);

  // Pide los movimientos del mes. Si se cambia de mes (o de caja) mientras llega la respuesta, se descarta la vieja.
  const cargar = useCallback(async (vigente = () => true) => {
    try {
      const d = await api.listarMovimientos(id, mes);
      if (vigente()) { setDatos(d); setError(null); }
    } catch (err) {
      if (vigente()) setError(mensajeDeError(err, 'No se pudieron cargar los movimientos.'));
    }
  }, [id, mes]);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    cargar(() => vigente);
    return () => { vigente = false; };
  }, [cargar]);

  const guardado = () => { setFormulario(null); cargar(); };

  const caja = datos?.caja;
  const habilitada = caja?.habilitado;
  // El formulario necesita el saldo ACTUAL de la caja (para avisar si un retiro lo supera)
  const cajaDelFormulario = caja && { id: caja.id, nombre: caja.nombre, saldo: datos.saldoActual };
  // En el mes actual el alta propone hoy; en otro mes, el día 1 de ese mes (para que quede en la lista que se ve)
  const fechaInicial = mes === mesActual() ? hoy() : `${mes}-01`;

  return (
    <>
      <Link to="/ahorro" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primario-fuerte">
        <ChevronLeft className="size-4" aria-hidden="true" />Caja de ahorro
      </Link>
      <Encabezado titulo={caja?.nombre ?? 'Caja de ahorro'}>
        {habilitada && (
          <div className="flex gap-2">
            <Boton chico onClick={() => setFormulario({ sentido: 'ENTRADA', movimiento: null })}>
              <Plus className="size-4" aria-hidden="true" />Depositar
            </Boton>
            <Boton
              variante="secundario"
              chico
              disabled={!esPositivo(datos.saldoActual)}
              title={esPositivo(datos.saldoActual) ? undefined : 'No hay saldo para retirar'}
              onClick={() => setFormulario({ sentido: 'SALIDA', movimiento: null })}
            >
              <Minus className="size-4" aria-hidden="true" />Retirar
            </Boton>
          </div>
        )}
      </Encabezado>

      {error && <div className="mb-4"><Aviso>{error}</Aviso></div>}
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando movimientos…</p>}

      {datos && (
        <>
          {!habilitada && (
            <p className="mb-4 flex items-center gap-2 text-sm text-tinta-suave">
              <Marca tono="alerta">De baja</Marca>Esta caja está dada de baja: solo se puede consultar.
            </p>
          )}

          <div className="mb-4 flex items-center justify-between gap-2">
            <Boton variante="secundario" chico aria-label="Mes anterior" onClick={() => setMes(sumarMeses(mes, -1))}>
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Boton>
            <h2 className="font-display text-xl font-semibold first-letter:uppercase">{nombreDeMes(mes)}</h2>
            <Boton variante="secundario" chico aria-label="Mes siguiente" onClick={() => setMes(sumarMeses(mes, 1))}>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Boton>
          </div>

          <section aria-label="Resumen del mes" className="mb-6 rounded-xl border border-linea bg-superficie p-4">
            <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Dato rotulo="Saldo anterior" valor={formatearPesos(datos.saldoAnterior)} />
              <Dato rotulo="Depósitos" valor={`+ ${formatearPesos(datos.entradas)}`} tono="text-ok" />
              <Dato rotulo="Retiros" valor={`− ${formatearPesos(datos.salidas)}`} />
              <Dato rotulo="Saldo final" valor={formatearPesos(datos.saldoFinal)} />
            </dl>
            <p className="mt-3 flex items-center gap-2 border-t border-linea pt-3 text-sm text-tinta-suave">
              <PiggyBank className="size-4 text-primario" aria-hidden="true" />
              Saldo actual de la caja: <strong className="cifras text-tinta">{formatearPesos(datos.saldoActual)}</strong>
            </p>
          </section>

          {datos.movimientos.length === 0 && (
            <p className="text-tinta-suave">
              No hay movimientos en {nombreDeMes(mes)}.{habilitada ? ' Cargá uno con «Depositar» o «Retirar».' : ''}
            </p>
          )}
          <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
            {datos.movimientos.map((m) => {
              const esEntrada = m.sentido === 'ENTRADA';
              const cuando = formatearFecha(m.fecha);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{m.concepto}</p>
                    {/* La nota: en los retiros, en qué se usó el dinero */}
                    {m.nota && <p className="text-sm text-tinta-suave">{m.nota}</p>}
                    <p className="text-sm text-tinta-suave">{cuando}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`cifras mr-1 text-lg font-semibold ${esEntrada ? 'text-ok' : ''}`}>
                      {`${esEntrada ? '+' : '−'} ${formatearPesos(m.monto)}`}
                    </span>
                    {habilitada && (
                      <>
                        <Boton
                          variante="secundario"
                          chico
                          onClick={() => setFormulario({ sentido: m.sentido, movimiento: m })}
                          aria-label={`Editar ${m.concepto} del ${cuando}`}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Boton>
                        <Boton variante="secundario" chico onClick={() => setBorrando(m)} aria-label={`Borrar ${m.concepto} del ${cuando}`}>
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Boton>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <Dialogo
        abierto={!!formulario}
        onCerrar={() => setFormulario(null)}
        titulo={formulario && cajaDelFormulario ? tituloDeMovimiento(cajaDelFormulario, formulario.sentido, formulario.movimiento) : ''}
      >
        {formulario && cajaDelFormulario && (
          <FormularioMovimientoCaja
            caja={cajaDelFormulario}
            sentido={formulario.sentido}
            movimiento={formulario.movimiento}
            fechaInicial={fechaInicial}
            onCerrar={() => setFormulario(null)}
            onGuardado={guardado}
          />
        )}
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar movimiento"
        texto={`Se borra «${borrando?.concepto}» de ${formatearPesos(borrando?.monto)} del ${formatearFecha(borrando?.fecha)}.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarMovimiento(id, borrando.id); await cargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
