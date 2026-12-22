// Formulario de un movimiento de la caja de ahorro: UN solo formulario para depositar y para retirar, dentro
// de un <Dialogo>. Lo que cambia según el `sentido` ('ENTRADA' = depósito, 'SALIDA' = retiro):
//   · Retiro: el campo de la nota se llama «¿En qué se usó?», se muestra el saldo disponible y, al dar de alta,
//     se avisa antes de enviar si el monto lo supera (el backend sigue siendo la barrera real: 409).
//   · Depósito: la nota es una «Nota» opcional.
// El concepto es opcional (si queda vacío el backend usa DEPÓSITO o RETIRO) y se sugieren los ya usados.
// Props: `caja` ({ id, nombre, saldo }), `sentido`, `movimiento` (para editar uno existente), `fechaInicial`.
// El importe se envía siempre como texto, nunca como número.
import { useEffect, useState } from 'react';
import { conceptosDeCaja, crearMovimiento, modificarMovimiento } from '../api/cajas.js';
import { esMayorQue, formatearPesos, parsearMonto } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { hoy } from '../utils/fechas.js';
import { Aviso, Boton, Campo } from './ui.jsx';

// Cuántas sugerencias de concepto se muestran como máximo (las más usadas)
const MAX_SUGERENCIAS = 6;

export default function FormularioMovimientoCaja({
  caja, sentido, movimiento = null, fechaInicial = hoy(), onCerrar, onGuardado,
}) {
  const esRetiro = sentido === 'SALIDA';
  const [fecha, setFecha] = useState(movimiento?.fecha ?? fechaInicial);
  const [monto, setMonto] = useState(movimiento?.monto ?? '');
  const [concepto, setConcepto] = useState(movimiento?.concepto ?? '');
  const [nota, setNota] = useState(movimiento?.nota ?? '');
  const [sugeridos, setSugeridos] = useState([]);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Las sugerencias son una ayuda: si no llegan, el formulario funciona igual
  useEffect(() => {
    let vigente = true;
    conceptosDeCaja(sentido)
      .then((conceptos) => { if (vigente) setSugeridos(conceptos.slice(0, MAX_SUGERENCIAS)); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [sentido]);

  // Al editar un campo se borra su error: si no, un aviso viejo («supera el saldo») seguiría a la vista
  // aunque el importe ya esté corregido
  const sinError = (campo) => setErrores(({ [campo]: _quitado, ...resto }) => resto);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);

    // Validación de campos antes de enviar
    const montoTexto = parsearMonto(monto);
    const e = {};
    if (!montoTexto || montoTexto.startsWith('-') || /^0+(\.0+)?$/.test(montoTexto)) {
      e.monto = 'Ingresá un importe mayor a cero, con hasta 2 decimales';
    } else if (esRetiro && !movimiento && esMayorQue(montoTexto, caja.saldo)) {
      // Solo al dar de alta: al editar, el saldo ya descuenta el retiro original y decide el backend
      e.monto = `El retiro supera el saldo disponible (${formatearPesos(caja.saldo)})`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) e.fecha = 'Indicá la fecha del movimiento';
    setErrores(e);
    if (Object.keys(e).length) return;

    setEnviando(true);
    try {
      // Concepto vacío = no se envía (el backend usa DEPÓSITO o RETIRO). Nota vacía = null (sin nota).
      const datos = { sentido, fecha, monto: montoTexto, nota: nota.trim() || null };
      if (concepto.trim()) datos.concepto = concepto.trim();
      if (movimiento) await modificarMovimiento(caja.id, movimiento.id, datos);
      else await crearMovimiento(caja.id, datos);
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  const textoBoton = movimiento ? 'Guardar cambios' : (esRetiro ? 'Retirar' : 'Depositar');
  const porDefecto = esRetiro ? 'RETIRO' : 'DEPÓSITO';

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}

      {/* Al retirar se ve cuánto hay para sacar */}
      {esRetiro && !movimiento && (
        <p className="text-sm text-tinta-suave">
          Saldo disponible: <strong className="cifras text-tinta">{formatearPesos(caja.saldo)}</strong>
        </p>
      )}

      <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(e) => { setFecha(e.target.value); sinError('fecha'); }} error={errores.fecha} />
      <Campo
        etiqueta="Importe"
        inputMode="decimal"
        value={monto}
        onChange={(e) => { setMonto(e.target.value); sinError('monto'); }}
        error={errores.monto}
        autoComplete="off"
        autoFocus
      />

      <div className="space-y-2">
        <Campo
          etiqueta="Concepto"
          value={concepto}
          onChange={(e) => setConcepto(e.target.value)}
          maxLength={100}
          autoComplete="off"
          ayuda={`Opcional. Si lo dejás vacío se usa ${porDefecto}.`}
        />
        {sugeridos.length > 0 && (
          <div role="group" aria-label="Conceptos usados" className="flex flex-wrap gap-2">
            {sugeridos.map((c) => (
              <Boton
                key={c}
                type="button"
                chico
                variante="secundario"
                aria-pressed={concepto.trim().toUpperCase() === c}
                className={concepto.trim().toUpperCase() === c ? 'border-primario' : ''}
                onClick={() => setConcepto(c)}
              >
                {c}
              </Boton>
            ))}
          </div>
        )}
      </div>

      <Campo
        etiqueta={esRetiro ? '¿En qué se usó?' : 'Nota'}
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        maxLength={255}
        autoComplete="off"
        ayuda={esRetiro ? 'Opcional, pero ayuda a recordar el gasto.' : 'Opcional.'}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{textoBoton}</Boton>
      </div>
    </form>
  );
}
