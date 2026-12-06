// Formulario de egreso: alta y edición, de crédito (tarjeta + cuotas) y de contado (Débito/Efectivo).
//   · Crédito: el monto es el TOTAL de la compra y se reparte en `cuotas`. En una compra en curso se marca
//     "Ya vengo pagando" y se indica desde qué cuota se carga (cuota inicial). Puede ser negativo (devolución).
//   · Contado: sin tarjeta ni cuotas; el monto siempre es positivo.
//   · Si al guardar un crédito alguna cuota queda sin resumen (la tarjeta aún no tiene el resumen de ese
//     mes), se avisa en el momento: la compra queda cargada y se asigna sola cuando se cree el resumen.
// Para editar se pasa `egreso`; el medio no se puede cambiar. Se usa dentro de un <Dialogo>.
import { useEffect, useState } from 'react';
import { crearEgreso, modificarEgreso } from '../api/egresos.js';
import { listarTarjetas } from '../api/tarjetas.js';
import { formatearPesos, parsearMonto, repartirEnCuotas } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { hoy } from '../utils/fechas.js';
import SelectorComercio from './SelectorComercio.jsx';
import SelectorEtiqueta from './SelectorEtiqueta.jsx';
import { Aviso, Boton, Campo, Casilla, Selector } from './ui.jsx';

// Botones tipo pestaña para elegir el medio
function Medio({ valor, onCambio, bloqueado }) {
  const opciones = [['CREDITO', 'Tarjeta de crédito'], ['CONTADO', 'Débito / Efectivo']];
  return (
    <div role="radiogroup" aria-label="Medio de pago" className="inline-flex w-full rounded-lg border border-linea bg-superficie p-1">
      {opciones.map(([clave, texto]) => (
        <button
          key={clave}
          type="button"
          role="radio"
          aria-checked={valor === clave}
          disabled={bloqueado && valor !== clave}
          onClick={() => onCambio(clave)}
          className={`min-h-10 flex-1 rounded-md px-3 text-sm font-semibold disabled:opacity-40 ${valor === clave ? 'bg-primario text-sobre-primario' : 'text-tinta-suave'}`}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

export default function FormularioEgreso({ egreso = null, medioInicial = 'CREDITO', tarjetaInicial = '', onCerrar, onGuardado }) {
  const editando = !!egreso;
  const [medio, setMedio] = useState(egreso?.medio ?? medioInicial);
  const [tarjetas, setTarjetas] = useState([]);
  const [tarjetaId, setTarjetaId] = useState(egreso?.tarjeta?.id ? String(egreso.tarjeta.id) : String(tarjetaInicial));
  const [comercio, setComercio] = useState(egreso?.comercio ?? null);
  const [fecha, setFecha] = useState(() => egreso?.fecha ?? hoy());
  const [monto, setMonto] = useState(egreso?.monto ?? '');
  const [cuotas, setCuotas] = useState(String(egreso?.cuotas ?? 1));
  const [enCurso, setEnCurso] = useState((egreso?.cuotaInicial ?? 1) > 1);
  const [cuotaInicial, setCuotaInicial] = useState(String(egreso?.cuotaInicial ?? 1));
  const [nota, setNota] = useState(egreso?.nota ?? '');
  const [etiquetaId, setEtiquetaId] = useState(egreso?.etiqueta?.id ? String(egreso.etiqueta.id) : '');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // egreso guardado con cuotas sin resumen

  const esCredito = medio === 'CREDITO';

  // Tarjetas habilitadas para elegir. Al editar, también la actual aunque esté de baja.
  useEffect(() => {
    let vigente = true;
    listarTarjetas()
      .then((lista) => { if (vigente) setTarjetas(lista); })
      .catch((err) => { if (vigente) setError(mensajeDeError(err)); });
    return () => { vigente = false; };
  }, []);

  const montoTexto = parsearMonto(monto);
  const nCuotas = Number(cuotas);
  const reparto = esCredito && montoTexto && Number.isInteger(nCuotas) && nCuotas > 1
    ? repartirEnCuotas(montoTexto, nCuotas) : null;

  // Validación de campos antes de enviar: devuelve { campo: mensaje }
  const validar = () => {
    const e = {};
    if (esCredito && !tarjetaId) e.tarjeta = 'Elegí la tarjeta';
    if (!comercio) e.comercio = 'Elegí o creá el comercio';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) e.fecha = 'Indicá la fecha';
    if (!montoTexto) e.monto = 'Ingresá un importe con hasta 2 decimales';
    else if (/^-?0+(\.0+)?$/.test(montoTexto)) e.monto = 'El importe no puede ser cero';
    else if (!esCredito && montoTexto.startsWith('-')) e.monto = 'En Débito/Efectivo el importe es positivo';
    if (esCredito) {
      if (!Number.isInteger(nCuotas) || nCuotas < 1 || nCuotas > 60) e.cuotas = 'Entre 1 y 60 cuotas';
      const inicial = enCurso ? Number(cuotaInicial) : 1;
      if (!Number.isInteger(inicial) || inicial < 1 || inicial > nCuotas) e.cuotaInicial = 'Tiene que estar entre 1 y la cantidad de cuotas';
    }
    return e;
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) return;

    // etiquetaId null = sin etiqueta (al editar, quita la que tenía)
    const datos = {
      comercioId: comercio.id, fecha, monto: montoTexto, nota: nota.trim() || null,
      etiquetaId: etiquetaId ? Number(etiquetaId) : null,
    };
    if (esCredito) {
      datos.tarjetaId = Number(tarjetaId);
      datos.cuotas = nCuotas;
      datos.cuotaInicial = enCurso ? Number(cuotaInicial) : 1;
    }
    setEnviando(true);
    try {
      const guardado = editando
        ? await modificarEgreso(egreso.id, datos)
        : await crearEgreso({ medio, ...datos });
      if (guardado.sinResumen) setResultado(guardado);
      else onGuardado(guardado);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  // Compra guardada, pero con cuotas que todavía no caen en ningún resumen
  if (resultado) {
    const pendientes = resultado.cuotasDetalle.filter((c) => c.resumen === null).map((c) => c.nroCuota);
    return (
      <div className="space-y-4">
        <p className="font-semibold">Compra guardada</p>
        <Aviso tipo="info">
          {pendientes.length === 1
            ? `La cuota ${pendientes[0]} no tiene resumen todavía`
            : `Las cuotas ${pendientes.join(', ')} no tienen resumen todavía`}
          : {resultado.tarjeta?.nombre ?? 'la tarjeta'} no tiene cargado el resumen de ese mes.
          Cuando lo cargues, se asignan solas.
        </Aviso>
        <div className="flex justify-end"><Boton onClick={() => onGuardado(resultado)}>Listo</Boton></div>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Medio valor={medio} onCambio={setMedio} bloqueado={editando} />

      {esCredito && (
        <Selector etiqueta="Tarjeta" value={tarjetaId} onChange={(e) => setTarjetaId(e.target.value)} error={errores.tarjeta}>
          <option value="" disabled>Elegí una tarjeta</option>
          {tarjetas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
          {/* Tarjeta de baja de una compra que se está editando: no figura en la lista */}
          {egreso?.tarjeta && !tarjetas.some((t) => t.id === egreso.tarjeta.id) && (
            <option value={egreso.tarjeta.id}>{egreso.tarjeta.nombre}</option>
          )}
        </Selector>
      )}

      <SelectorComercio valor={comercio} onCambio={setComercio} error={errores.comercio} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
        <Campo
          etiqueta={esCredito ? 'Importe total' : 'Importe'}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          error={errores.monto}
          ayuda={esCredito ? 'Una devolución se carga en negativo (-2000).' : undefined}
        />
      </div>

      {esCredito && (
        <>
          <Campo
            etiqueta="Cantidad de cuotas"
            type="number"
            inputMode="numeric"
            min="1"
            max="60"
            value={cuotas}
            onChange={(e) => setCuotas(e.target.value)}
            error={errores.cuotas}
          />
          {reparto && (
            <p className="text-sm text-tinta-suave" data-testid="reparto">
              {reparto.primera === reparto.demas
                ? `${nCuotas} cuotas de ${formatearPesos(reparto.demas)}`
                : `Cuota 1 de ${formatearPesos(reparto.primera)} y ${nCuotas - 1} de ${formatearPesos(reparto.demas)}`}
            </p>
          )}
          {nCuotas > 1 && (
            <>
              <Casilla etiqueta="Compra en curso: ya pagué algunas cuotas" checked={enCurso} onChange={(e) => setEnCurso(e.target.checked)} />
              {enCurso && (
                <Campo
                  etiqueta="Cargar desde la cuota"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={cuotas || 60}
                  value={cuotaInicial}
                  onChange={(e) => setCuotaInicial(e.target.value)}
                  error={errores.cuotaInicial}
                  ayuda="La primera cuota cargada va al resumen de la fecha de compra; las anteriores no se registran."
                />
              )}
            </>
          )}
        </>
      )}

      <SelectorEtiqueta valor={etiquetaId} onCambio={setEtiquetaId} actual={egreso?.etiqueta ?? null} />

      <Campo etiqueta="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={255} autoComplete="off" />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{editando ? 'Guardar cambios' : 'Guardar gasto'}</Boton>
      </div>
    </form>
  );
}
