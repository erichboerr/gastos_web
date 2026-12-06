// Formulario de ingreso: alta y edición dentro de un <Dialogo>.
//   · Tipo libre, con los ya usados como sugerencias (botones, cómodos en el celular). Se pueden editar:
//     al escribir uno nuevo, queda disponible la próxima vez. El backend lo normaliza a mayúsculas.
//   · El importe es siempre positivo y se envía como texto, nunca como número.
// Etiqueta opcional (para llevar la cuenta de lo que alguien debe). Para editar se pasa `ingreso` ({ id, fecha, tipo, monto, etiqueta }); `fechaInicial` es la fecha que propone el alta.
import { useEffect, useState } from 'react';
import { crearIngreso, modificarIngreso, tiposDeIngreso } from '../api/ingresos.js';
import { parsearMonto } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { hoy } from '../utils/fechas.js';
import SelectorEtiqueta from './SelectorEtiqueta.jsx';
import { Aviso, Boton, Campo } from './ui.jsx';

// Cuántas sugerencias se muestran como máximo (las más usadas)
const MAX_SUGERENCIAS = 6;

export default function FormularioIngreso({ ingreso = null, fechaInicial = hoy(), onCerrar, onGuardado }) {
  const [tipo, setTipo] = useState(ingreso?.tipo ?? '');
  const [monto, setMonto] = useState(ingreso?.monto ?? '');
  const [fecha, setFecha] = useState(ingreso?.fecha ?? fechaInicial);
  const [etiquetaId, setEtiquetaId] = useState(ingreso?.etiqueta?.id ? String(ingreso.etiqueta.id) : '');
  const [sugeridos, setSugeridos] = useState([]);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Las sugerencias son una ayuda: si no llegan, el formulario funciona igual
  useEffect(() => {
    let vigente = true;
    tiposDeIngreso()
      .then((tipos) => { if (vigente) setSugeridos(tipos.slice(0, MAX_SUGERENCIAS)); })
      .catch(() => {});
    return () => { vigente = false; };
  }, []);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);

    // Validación de campos antes de enviar
    const montoTexto = parsearMonto(monto);
    const e = {};
    if (!tipo.trim()) e.tipo = 'Indicá el tipo de ingreso (sueldo, extra...)';
    if (!montoTexto || montoTexto.startsWith('-') || /^0+(\.0+)?$/.test(montoTexto)) {
      e.monto = 'Ingresá un importe mayor a cero, con hasta 2 decimales';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) e.fecha = 'Indicá la fecha del ingreso';
    setErrores(e);
    if (Object.keys(e).length) return;

    setEnviando(true);
    try {
      // etiquetaId null = sin etiqueta (al editar, quita la que tenía)
      const datos = { fecha, tipo: tipo.trim(), monto: montoTexto, etiquetaId: etiquetaId ? Number(etiquetaId) : null };
      if (ingreso) await modificarIngreso(ingreso.id, datos);
      else await crearIngreso(datos);
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}

      <div className="space-y-2">
        <Campo
          etiqueta="Tipo"
          value={tipo}
          onChange={(e) => setTipo(e.target.value)}
          error={errores.tipo}
          maxLength={100}
          autoComplete="off"
          autoFocus
        />
        {sugeridos.length > 0 && (
          <div role="group" aria-label="Tipos usados" className="flex flex-wrap gap-2">
            {sugeridos.map((t) => (
              <Boton
                key={t}
                type="button"
                chico
                variante="secundario"
                aria-pressed={tipo.trim().toUpperCase() === t}
                className={tipo.trim().toUpperCase() === t ? 'border-primario' : ''}
                onClick={() => setTipo(t)}
              >
                {t}
              </Boton>
            ))}
          </div>
        )}
      </div>

      <Campo
        etiqueta="Importe"
        inputMode="decimal"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        error={errores.monto}
        autoComplete="off"
      />
      <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />

      <SelectorEtiqueta valor={etiquetaId} onCambio={setEtiquetaId} actual={ingreso?.etiqueta ?? null} />

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando}>{ingreso ? 'Guardar cambios' : 'Guardar ingreso'}</Boton>
      </div>
    </form>
  );
}
