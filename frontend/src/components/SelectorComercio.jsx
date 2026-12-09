// Selector de comercio con búsqueda y alta "al vuelo", para el formulario de egreso.
//   · Se escribe y aparecen los comercios que coinciden.
//   · Si no existe, la última opción es "Crear «NOMBRE»": pide la categoría (obligatoria, de las
//     existentes) y lo crea. Si mientras tanto alguien ya lo había creado, se usa el que existía.
//   · Cualquier usuario puede crear comercios; cambiarles la categoría después es solo del ADMIN.
// Accesible: patrón "combobox" (flechas, Enter, Esc) con la lista como listbox.
import { Plus, Store } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import * as api from '../api/catalogo.js';
import { mensajeDeError } from '../utils/errores.js';
import { Aviso, Boton, Selector } from './ui.jsx';

// Mismo criterio que el backend para los nombres: mayúsculas y sin espacios de más
const normalizar = (texto) => texto.trim().replace(/\s+/g, ' ').toLocaleUpperCase('es');

export default function SelectorComercio({ valor, onCambio, etiqueta = 'Comercio', error, demora = 250 }) {
  const id = useId();
  const pedido = useRef(0); // para descartar respuestas viejas si se sigue tipeando
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [activo, setActivo] = useState(-1);

  // Paso de alta: nombre a crear + categorías para elegir
  const [creando, setCreando] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [categoriaId, setCategoriaId] = useState('');
  const [errorAlta, setErrorAlta] = useState(null);
  const [guardando, setGuardando] = useState(false);

  // Busca mientras la lista está abierta
  useEffect(() => {
    if (!abierto) return undefined;
    const numero = ++pedido.current;
    const espera = setTimeout(async () => {
      setBuscando(true);
      try {
        const lista = await api.listarComercios({ q: texto.trim() });
        if (numero === pedido.current) { setResultados(lista); setErrorBusqueda(null); }
      } catch (err) {
        if (numero === pedido.current) setErrorBusqueda(mensajeDeError(err));
      } finally {
        if (numero === pedido.current) setBuscando(false);
      }
    }, demora);
    return () => clearTimeout(espera);
  }, [texto, abierto, demora]);

  const nombreNormal = normalizar(texto);
  const puedeCrear = nombreNormal !== '' && !resultados.some((c) => c.nombre === nombreNormal);
  const opciones = [...resultados.map((c) => ({ comercio: c })), ...(puedeCrear ? [{ crear: nombreNormal }] : [])];

  const elegir = (comercio) => {
    onCambio(comercio);
    setTexto('');
    setAbierto(false);
    setCreando(null);
    setActivo(-1);
  };

  const empezarAlta = async (nombre) => {
    setCreando(nombre);
    setAbierto(false);
    setErrorAlta(null);
    setCategoriaId('');
    try {
      setCategorias(await api.listarCategorias());
    } catch (err) {
      setErrorAlta(mensajeDeError(err));
    }
  };

  const activar = (opcion) => (opcion.crear ? empezarAlta(opcion.crear) : elegir(opcion.comercio));

  const teclas = (evento) => {
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      setAbierto(true);
      setActivo((a) => Math.min(a + 1, opciones.length - 1));
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (evento.key === 'Enter' && abierto && opciones[activo]) {
      evento.preventDefault();
      activar(opciones[activo]);
    } else if (evento.key === 'Escape') {
      setAbierto(false);
    }
  };

  const crear = async () => {
    setErrorAlta(null);
    setGuardando(true);
    try {
      // Si el nombre ya existía, el backend devuelve el existente (creado: false): se usa ese
      // Sin categoría elegida ('') se envía null: el comercio queda «Sin categoría» y el ADMIN se la asigna después
      const { comercio } = await api.crearComercio(creando, categoriaId ? Number(categoriaId) : null);
      elegir(comercio);
    } catch (err) {
      setErrorAlta(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  };

  // Ya hay un comercio elegido: se muestra con la opción de cambiarlo
  if (valor) {
    return (
      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-tinta">{etiqueta}</span>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-linea bg-superficie px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="truncate font-semibold">{valor.nombre}</p>
            {valor.categoria !== undefined && (
              <p className="truncate text-sm text-tinta-suave">{valor.categoria?.nombre ?? 'Sin categoría'}</p>
            )}
          </div>
          <Boton type="button" variante="secundario" chico onClick={() => onCambio(null)} aria-label={`Cambiar ${etiqueta.toLowerCase()}`}>
            Cambiar
          </Boton>
        </div>
      </div>
    );
  }

  // Paso de alta
  if (creando) {
    return (
      <div className="space-y-3 rounded-lg border border-linea bg-superficie p-4">
        <p className="font-semibold">Nuevo comercio: {creando}</p>
        {errorAlta && <Aviso>{errorAlta}</Aviso>}
        <Selector etiqueta="Categoría (opcional)" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </Selector>
        <p className="text-sm text-tinta-suave">
          Si no está la categoría que buscás, creá el comercio sin categoría: el administrador se la asigna después.
        </p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Boton type="button" variante="secundario" chico onClick={() => setCreando(null)}>Cancelar</Boton>
          <Boton type="button" chico onClick={crear} cargando={guardando}>Crear comercio</Boton>
        </div>
      </div>
    );
  }

  const idLista = `${id}-lista`;
  return (
    <div className="relative space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-tinta">{etiqueta}</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={activo >= 0 ? `${id}-op-${activo}` : undefined}
        aria-invalid={error ? 'true' : undefined}
        autoComplete="off"
        placeholder="Escribí para buscar o crear"
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); setActivo(-1); }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setTimeout(() => setAbierto(false), 150)}
        onKeyDown={teclas}
        className={`block w-full rounded-lg border bg-superficie px-3.5 py-3 text-base text-tinta ${error ? 'border-alerta' : 'border-linea'}`}
      />
      {error && <p className="text-sm text-alerta">{error}</p>}
      {abierto && (
        <ul
          id={idLista}
          role="listbox"
          aria-label={etiqueta}
          className="absolute inset-x-0 z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-linea bg-superficie shadow-lg"
        >
          {errorBusqueda && <li className="p-3 text-sm text-alerta">{errorBusqueda}</li>}
          {buscando && opciones.length === 0 && <li className="p-3 text-sm text-tinta-suave">Buscando…</li>}
          {!buscando && !errorBusqueda && opciones.length === 0 && (
            <li className="p-3 text-sm text-tinta-suave">Escribí el nombre del comercio.</li>
          )}
          {opciones.map((op, i) => (
            <li
              key={op.crear ?? op.comercio.id}
              id={`${id}-op-${i}`}
              role="option"
              aria-selected={i === activo}
              // mouseDown (y no click) para actuar antes de que el campo pierda el foco
              onMouseDown={(e) => { e.preventDefault(); activar(op); }}
              className={`flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2 ${i === activo ? 'bg-primario/12' : ''}`}
            >
              {op.crear ? (
                <>
                  <Plus className="size-4 shrink-0 text-primario" aria-hidden="true" />
                  <span>Crear «{op.crear}»</span>
                </>
              ) : (
                <>
                  <Store className="size-4 shrink-0 text-tinta-suave" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{op.comercio.nombre}</span>
                    <span className="block truncate text-sm text-tinta-suave">{op.comercio.categoria?.nombre ?? 'Sin categoría'}</span>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
