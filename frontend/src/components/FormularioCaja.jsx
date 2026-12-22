// Formulario de caja de ahorro: alta y edición del nombre, dentro de un <Dialogo>.
//   · Alta: además del nombre, el «Saldo inicial» es opcional. Si se completa, después de crear la caja se
//     carga una entrada con concepto «SALDO INICIAL» (dos llamadas: crear la caja y cargar el movimiento).
//     Si la segunda falla, la caja ya quedó creada: se avisa a la pantalla con `onGuardado(aviso)` para que
//     lo muestre, y la persona carga el saldo con «Depositar».
//   · Edición (se pasa `caja`): solo cambia el nombre; el saldo se mueve con depósitos y retiros.
// El importe se envía siempre como texto, nunca como número.
import { useState } from 'react';
import { crearCaja, crearMovimiento, modificarCaja } from '../api/cajas.js';
import { CONCEPTO_SALDO_INICIAL } from '../utils/cajas.js';
import { parsearMonto } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { hoy } from '../utils/fechas.js';
import { Aviso, Boton, Campo } from './ui.jsx';

// ¿El texto escrito es un importe mayor a cero (hasta 2 decimales)? Devuelve el texto para la API o null.
const montoPositivoONull = (texto) => {
  const monto = parsearMonto(texto);
  return monto && !monto.startsWith('-') && !/^0+(\.0+)?$/.test(monto) ? monto : null;
};

export default function FormularioCaja({ caja = null, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(caja?.nombre ?? '');
  const [saldoInicial, setSaldoInicial] = useState('');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Al editar un campo se borra su error (si no, el aviso viejo seguiría a la vista con el dato ya corregido)
  const sinError = (campo) => setErrores(({ [campo]: _quitado, ...resto }) => resto);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);

    // Validación antes de enviar: el saldo inicial es opcional, pero si se escribe tiene que ser válido
    const e = {};
    if (!nombre.trim()) e.nombre = 'Indicá el nombre de la caja';
    const saldoTexto = saldoInicial.trim();
    const saldo = saldoTexto ? montoPositivoONull(saldoTexto) : null;
    if (!caja && saldoTexto && !saldo) e.saldoInicial = 'Ingresá un importe mayor a cero, con hasta 2 decimales';
    setErrores(e);
    if (Object.keys(e).length) return;

    setEnviando(true);
    try {
      if (caja) {
        await modificarCaja(caja.id, { nombre: nombre.trim() });
        onGuardado();
        return;
      }
      const nueva = await crearCaja({ nombre: nombre.trim() });
      if (!saldo) { onGuardado(); return; }
      try {
        await crearMovimiento(nueva.id, {
          sentido: 'ENTRADA', fecha: hoy(), monto: saldo, concepto: CONCEPTO_SALDO_INICIAL,
        });
        onGuardado();
      } catch {
        // La caja existe pero sin saldo: no se la deja "a medias" en silencio
        onGuardado(`La caja «${nueva.nombre}» se creó, pero no se pudo cargar el saldo inicial. Cargalo con «Depositar».`);
      }
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo
        etiqueta="Nombre"
        value={nombre}
        onChange={(e) => { setNombre(e.target.value); sinError('nombre'); }}
        error={errores.nombre}
        maxLength={100}
        autoComplete="off"
        autoFocus
        ayuda="Por ejemplo: Banco Nación, Viaje, Fondo de emergencia."
      />
      {!caja && (
        <Campo
          etiqueta="Saldo inicial (opcional)"
          inputMode="decimal"
          value={saldoInicial}
          onChange={(e) => { setSaldoInicial(e.target.value); sinError('saldoInicial'); }}
          error={errores.saldoInicial}
          autoComplete="off"
          ayuda="Si ya tenés plata en esta caja, se carga como un depósito de hoy."
        />
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{caja ? 'Guardar cambios' : 'Crear caja'}</Boton>
      </div>
    </form>
  );
}
