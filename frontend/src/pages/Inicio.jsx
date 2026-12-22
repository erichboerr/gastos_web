// Inicio: dashboard del mes. Una sola llamada (`GET /dashboard?mes=`) trae todo lo que se ve acá:
//   · Encabezado: ingresos, egresos y balance del mes (egresos = crédito que se abona + contado del mes).
//   · Una card por tarjeta con DOS miradas del mes:
//       - «A abonar»: el resumen que VENCE en el mes (consumos, pagos y lo que resta) y el botón Pagar.
//       - «Se consume»: el resumen que CIERRA en el mes (lo que se está gastando ahora).
//   · Débito/Efectivo del mes (total, pagado y pendiente).
//   · Caja de ahorro: saldo total de las cajas (a hoy, no del mes). Es una sección aparte: no entra en el balance.
//   · Alerta si hay compras en cuotas sin resumen.
// Los importes llegan como texto con 2 decimales: se muestran con formatearPesos, nunca con Number.
import { ChevronLeft, ChevronRight, CreditCard, PiggyBank, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { obtenerDashboard } from '../api/dashboard.js';
import { Dialogo } from '../components/Dialogo.jsx';
import FormularioPago from '../components/FormularioPago.jsx';
import { Aviso, Boton, Encabezado, Marca } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { esPositivo, formatearPesos } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFecha, mesActual, nombreDeMes, sumarMeses } from '../utils/fechas.js';

// Enlace con aspecto de botón secundario (para ir al detalle)
const claseEnlace = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-linea bg-superficie px-3.5 text-sm font-semibold hover:bg-papel';

// Una cifra con su título (consumos, pagos, resta...)
function Dato({ titulo, valor, clase = '', apilable = false }) {
  return (
    // `apilable` (datos dentro de una card): en card angosta (md+) rótulo e importe van en una misma línea;
    // si entran en columnas, uno sobre otro. El encabezado del mes no es apilable.
    <div className={apilable ? 'md:flex md:items-baseline md:justify-between md:@md:block' : ''}>
      <dt className="text-sm text-tinta-suave">{titulo}</dt>
      <dd className={`cifras text-lg font-semibold ${clase}`}>{formatearPesos(valor)}</dd>
    </div>
  );
}

// Ingresos, egresos y balance del mes
function EncabezadoDelMes({ encabezado }) {
  const { ingresos, egresos, balance, detalleEgresos } = encabezado;
  return (
    <section aria-label="Balance del mes" className="mb-6 rounded-xl border border-linea bg-superficie p-4">
      <dl className="grid grid-cols-3 gap-3">
        <Dato titulo="Ingresos" valor={ingresos} />
        <Dato titulo="Egresos" valor={egresos} />
        <Dato titulo="Balance" valor={balance} clase={esPositivo(balance) || balance === '0.00' ? 'text-ok' : 'text-alerta'} />
      </dl>
      <p className="mt-3 text-sm text-tinta-suave">
        Egresos: crédito a abonar {formatearPesos(detalleEgresos.credito)} + débito/efectivo {formatearPesos(detalleEgresos.contado)}
      </p>
    </section>
  );
}

// Card de una tarjeta: lo que se abona este mes y lo que se consume este mes
function CardTarjeta({ tarjeta: t, mes, onPagar }) {
  const { aAbonar, consumoDelMes } = t;
  const mesTexto = nombreDeMes(mes);
  return (
    <article aria-label={t.nombre} className="@container h-full space-y-4 rounded-xl border border-linea bg-superficie p-4">
      <header className="flex flex-wrap items-center gap-2">
        <CreditCard className="size-5 shrink-0 text-primario" aria-hidden="true" />
        <h3 className="font-display text-xl font-semibold">{t.nombre}</h3>
        {t.marca && <span className="text-sm text-tinta-suave">{t.marca}</span>}
        {!t.habilitada && <Marca tono="alerta">De baja</Marca>}
      </header>

      {/* Lo que vence este mes */}
      <section aria-label={`A abonar de ${t.nombre}`} className="space-y-3">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-tinta-suave">A abonar este mes</h4>
        {aAbonar ? (
          <>
            {/* Con dos cards por fila (md+) la card puede ser angosta: apila los datos si no entran en 3 columnas */}
            <dl className="grid grid-cols-3 gap-3 md:grid-cols-1 md:@md:grid-cols-3">
              <Dato apilable titulo="Consumos" valor={aAbonar.consumos} />
              <Dato apilable titulo="Pagos" valor={aAbonar.pagos} clase="text-ok" />
              <Dato apilable titulo="Resta" valor={aAbonar.resta} clase={esPositivo(aAbonar.resta) ? 'text-alerta' : 'text-ok'} />
            </dl>
            <p className="text-sm text-tinta-suave">
              Resumen de <span className="first-letter:uppercase">{nombreDeMes(aAbonar.mes)}</span> · vence el {formatearFecha(aAbonar.fechaVencimiento)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Boton
                chico
                variante={esPositivo(aAbonar.resta) ? 'primario' : 'secundario'}
                onClick={() => onPagar(t)}
                aria-label={`Pagar ${t.nombre}`}
              >
                Pagar
              </Boton>
              <Link to={`/tarjetas/${t.id}/detalle/${aAbonar.resumenId}`} className={claseEnlace} aria-label={`Detalle a abonar de ${t.nombre}`}>
                Ver detalle
              </Link>
            </div>
          </>
        ) : (
          <p className="text-sm text-tinta-suave">Ningún resumen vence en {mesTexto}.</p>
        )}
      </section>

      {/* Lo que se está consumiendo este mes */}
      <section aria-label={`Consumo del mes de ${t.nombre}`} className="space-y-2 border-t border-linea pt-3">
        <h4 className="text-sm font-semibold uppercase tracking-wide text-tinta-suave">Se consume este mes</h4>
        {consumoDelMes ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="cifras text-lg font-semibold">{formatearPesos(consumoDelMes.consumos)}</p>
              <p className="text-sm text-tinta-suave">cierra el {formatearFecha(consumoDelMes.fechaCierre)}</p>
            </div>
            <Link to={`/tarjetas/${t.id}/detalle/${consumoDelMes.resumenId}`} className={claseEnlace} aria-label={`Detalle del consumo de ${t.nombre}`}>
              Ver detalle
            </Link>
          </div>
        ) : (
          <p className="text-sm text-tinta-suave"><Marca tono="aviso">Sin cierre definido</Marca> para {mesTexto}.</p>
        )}
      </section>
    </article>
  );
}

// Débito/Efectivo del mes: cuánto hay, cuánto se pagó y cuánto falta
function CardContado({ contado, mes }) {
  return (
    <article aria-label="Débito/Efectivo" className="@container h-full space-y-4 rounded-xl border border-linea bg-superficie p-4">
      <header className="flex items-center gap-2">
        <Wallet className="size-5 shrink-0 text-primario" aria-hidden="true" />
        <h3 className="font-display text-xl font-semibold">Débito/Efectivo</h3>
      </header>
      {contado.cantidad === 0 ? (
        <p className="text-sm text-tinta-suave">No hay gastos cargados en {nombreDeMes(mes)}.</p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3 md:grid-cols-1 md:@md:grid-cols-3">
            <Dato apilable titulo="Total" valor={contado.total} />
            <Dato apilable titulo="Pagado" valor={contado.pagado} clase="text-ok" />
            <Dato apilable titulo="Pendiente" valor={contado.pendiente} />
          </dl>
          <p className="text-sm text-tinta-suave">
            {contado.pendientes === 0
              ? 'Todo pagado.'
              : `${contado.pendientes} ${contado.pendientes === 1 ? 'gasto sin pagar' : 'gastos sin pagar'}.`}
          </p>
        </>
      )}
      <Link to="/contado" className={claseEnlace}>Ver Débito/Efectivo</Link>
    </article>
  );
}

// Caja de ahorro: saldo total a hoy. Va aparte del balance del mes (sus movimientos no son ingresos ni egresos).
function CardAhorro({ cajaAhorro }) {
  const { total, cantidad } = cajaAhorro;
  return (
    <article aria-label="Caja de ahorro" className="@container h-full space-y-4 rounded-xl border border-linea bg-superficie p-4">
      <header className="flex items-center gap-2">
        <PiggyBank className="size-5 shrink-0 text-primario" aria-hidden="true" />
        <h3 className="font-display text-xl font-semibold">Caja de ahorro</h3>
      </header>
      {cantidad === 0 ? (
        <p className="text-sm text-tinta-suave">Todavía no tenés cajas de ahorro.</p>
      ) : (
        <>
          <dl>
            <Dato titulo="Total ahorrado" valor={total} />
          </dl>
          <p className="text-sm text-tinta-suave">
            Saldo de hoy en {cantidad} {cantidad === 1 ? 'caja' : 'cajas'}. No cuenta en el balance del mes.
          </p>
        </>
      )}
      <Link to="/ahorro" className={claseEnlace}>{cantidad === 0 ? 'Crear una caja' : 'Ver Caja de ahorro'}</Link>
    </article>
  );
}

export default function Inicio() {
  const { usuario } = useAuth();
  const [mes, setMes] = useState(mesActual);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0); // sube para volver a pedir el dashboard (tras un pago)
  const [pagando, setPagando] = useState(null); // tarjeta del dashboard cuyo resumen se está pagando

  // Pide el dashboard del mes. Si se cambia de mes mientras llega la respuesta, se descarta la vieja.
  useEffect(() => {
    let vigente = true;
    setDatos(null);
    setError(null);
    obtenerDashboard(mes)
      .then((d) => { if (vigente) setDatos(d); })
      .catch((err) => { if (vigente) setError(mensajeDeError(err, 'No se pudo cargar el resumen del mes.')); });
    return () => { vigente = false; };
  }, [mes, version]);

  const pagoGuardado = useCallback(() => {
    setPagando(null);
    setVersion((v) => v + 1);
  }, []);

  return (
    <>
      <Encabezado titulo={`Hola, ${usuario.nombre}`} />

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
      {!datos && !error && <p role="status" className="text-tinta-suave">Cargando el mes…</p>}

      {datos && (
        <>
          {datos.comprasSinResumen > 0 && (
            <div className="mb-4">
              <Aviso tipo="info">
                Tenés {datos.comprasSinResumen} {datos.comprasSinResumen === 1 ? 'compra' : 'compras'} en cuotas sin resumen.{' '}
                <Link to="/tarjetas" className="font-semibold underline">Revisá tus tarjetas</Link> y cargá el resumen que falta.
              </Aviso>
            </div>
          )}

          <EncabezadoDelMes encabezado={datos.encabezado} />

          <div className="grid gap-4 md:grid-cols-2">
            {datos.tarjetas.length === 0 && (
              <p className="text-tinta-suave md:col-span-2">
                Todavía no tenés tarjetas con movimientos para mostrar. Creá una desde <Link to="/tarjetas" className="font-semibold underline">Tarjetas</Link>.
              </p>
            )}
            {datos.tarjetas.map((t) => (
              <CardTarjeta key={t.id} tarjeta={t} mes={mes} onPagar={setPagando} />
            ))}
            <CardContado contado={datos.contado} mes={mes} />
            {/* Defensa: si el backend es más viejo y no manda `cajaAhorro`, la card se omite en vez de romper la pantalla */}
            {datos.cajaAhorro && <CardAhorro cajaAhorro={datos.cajaAhorro} />}
          </div>
        </>
      )}

      <Dialogo abierto={!!pagando} onCerrar={() => setPagando(null)} titulo={`Pagar ${pagando?.nombre ?? ''}`}>
        <FormularioPago
          resumenId={pagando?.aAbonar?.resumenId}
          montoSugerido={esPositivo(pagando?.aAbonar?.resta) ? pagando.aAbonar.resta : ''}
          onCerrar={() => setPagando(null)}
          onGuardado={pagoGuardado}
        />
      </Dialogo>
    </>
  );
}
