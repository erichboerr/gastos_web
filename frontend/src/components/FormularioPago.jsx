// Formulario de pago de un resumen de tarjeta: alta (botón «Pagar» del dashboard y «Registrar pago» del
// detalle) y edición. Se usa dentro de un <Dialogo>.
//   · El pago se imputa SIEMPRE a un resumen (`resumenId`); la fecha es la del pago real, no la del cierre.
//   · `montoSugerido` precarga el saldo que resta abonar, para pagar el resumen completo con un toque.
//   · El importe es siempre positivo; se envía como texto, nunca como número.
// Para editar se pasa `pago` ({ id, fecha, monto, nota }); el resumen de un pago no se cambia.
import { useState } from 'react';
import { crearPago, modificarPago } from '../api/pagos.js';
import { parsearMonto } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { hoy } from '../utils/fechas.js';
import { Aviso, Boton, Campo } from './ui.jsx';

export default function FormularioPago({ resumenId, pago = null, montoSugerido = '', onCerrar, onGuardado }) {
  const [monto, setMonto] = useState(pago?.monto ?? montoSugerido);
  const [fecha, setFecha] = useState(() => pago?.fecha ?? hoy());
  const [nota, setNota] = useState(pago?.nota ?? '');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);

    // Validación de campos antes de enviar
    const montoTexto = parsearMonto(monto);
    const e = {};
    if (!montoTexto || montoTexto.startsWith('-') || /^0+(\.0+)?$/.test(montoTexto)) {
      e.monto = 'Ingresá un importe mayor a cero, con hasta 2 decimales';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) e.fecha = 'Indicá la fecha del pago';
    setErrores(e);
    if (Object.keys(e).length) return;

    setEnviando(true);
    try {
      const datos = { fecha, monto: montoTexto, nota: nota.trim() };
      if (pago) await modificarPago(pago.id, datos);
      else await crearPago({ resumenId, ...datos });
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo
        etiqueta="Importe"
        inputMode="decimal"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        error={errores.monto}
        autoComplete="off"
        autoFocus
      />
      <Campo etiqueta="Fecha del pago" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      <Campo etiqueta="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} autoComplete="off" />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{pago ? 'Guardar cambios' : 'Registrar pago'}</Boton>
      </div>
    </form>
  );
}
