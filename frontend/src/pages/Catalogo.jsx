// Catálogo compartido (solo ADMIN): comercios y categorías.
// Comercio = "qué es el gasto" (COTO, MERCADO LIBRE, ABSA). Categoría = rubro para las estadísticas.
// Cualquier usuario puede crear comercios desde el formulario de egreso; acá el administrador los ordena:
// cambia la categoría, los da de baja o los borra. Un comercio con egresos no se borra: se da de baja.
import { Pencil, Plus, RotateCcw, Trash2, Ban } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/catalogo.js';
import { Confirmar, Dialogo } from '../components/Dialogo.jsx';
import { Aviso, Boton, Campo, Casilla, Encabezado, Marca, Selector } from '../components/ui.jsx';
import { mensajeDeError } from '../utils/errores.js';

// ---- Comercios ----------------------------------------------------------------------------------

// Alta y edición de comercio (`comercio` = null para alta)
function FormularioComercio({ comercio, categorias, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(comercio?.nombre ?? '');
  const [categoriaId, setCategoriaId] = useState(comercio?.categoria?.id ?? '');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      if (comercio) await api.modificarComercio(comercio.id, { nombre: nombre.trim(), categoriaId: Number(categoriaId) });
      else await api.crearComercio(nombre.trim(), Number(categoriaId));
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" required />
      <Selector etiqueta="Categoría" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} required>
        <option value="" disabled>Elegí una categoría</option>
        {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
      </Selector>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando} disabled={!nombre.trim() || !categoriaId}>
          {comercio ? 'Guardar cambios' : 'Crear comercio'}
        </Boton>
      </div>
    </form>
  );
}

function Comercios({ categorias }) {
  const [comercios, setComercios] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [conBajas, setConBajas] = useState(false);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = alta, objeto = edición
  const [borrando, setBorrando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setComercios(await api.listarComercios({ q: busqueda.trim(), incluirBajas: conBajas }));
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, [busqueda, conBajas]);

  // Espera un instante después de tipear para no pedir en cada letra
  useEffect(() => {
    const espera = setTimeout(cargar, 250);
    return () => clearTimeout(espera);
  }, [cargar]);

  const cambiarBaja = async (c) => {
    try {
      await (c.habilitado ? api.darDeBajaComercio(c.id) : api.reactivarComercio(c.id));
      await cargar();
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  const guardado = () => { setEditando(undefined); cargar(); };

  return (
    <section aria-label="Comercios" className="space-y-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="min-w-48 flex-1">
          <Campo etiqueta="Buscar comercio" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} autoComplete="off" />
        </div>
        <Boton chico onClick={() => setEditando(null)} className="mb-0.5"><Plus className="size-4" aria-hidden="true" />Nuevo comercio</Boton>
      </div>
      <Casilla etiqueta="Mostrar dados de baja" checked={conBajas} onChange={(e) => setConBajas(e.target.checked)} />

      {error && <Aviso>{error}</Aviso>}
      {!comercios && !error && <p role="status" className="text-tinta-suave">Cargando comercios…</p>}
      {comercios?.length === 0 && (
        <p className="text-tinta-suave">
          {busqueda ? 'Ningún comercio coincide con la búsqueda.' : 'Todavía no hay comercios. Se crean al cargar un gasto o con el botón Nuevo comercio.'}
        </p>
      )}

      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
        {comercios?.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2">
                <span className={`font-semibold ${c.habilitado ? '' : 'text-tinta-suave line-through'}`}>{c.nombre}</span>
                {!c.habilitado && <Marca tono="alerta">De baja</Marca>}
              </p>
              <p className="text-sm text-tinta-suave">{c.categoria?.nombre ?? 'Sin categoría'}</p>
            </div>
            <div className="flex gap-2">
              <Boton variante="secundario" chico onClick={() => setEditando(c)} aria-label={`Editar ${c.nombre}`}>
                <Pencil className="size-4" aria-hidden="true" />Editar
              </Boton>
              <Boton variante="secundario" chico onClick={() => cambiarBaja(c)} aria-label={`${c.habilitado ? 'Dar de baja' : 'Reactivar'} ${c.nombre}`}>
                {c.habilitado ? <Ban className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
                {c.habilitado ? 'Dar de baja' : 'Reactivar'}
              </Boton>
              <Boton variante="secundario" chico onClick={() => setBorrando(c)} aria-label={`Borrar ${c.nombre}`}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Boton>
            </div>
          </li>
        ))}
      </ul>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Editar comercio' : 'Nuevo comercio'}>
        <FormularioComercio comercio={editando} categorias={categorias} onCerrar={() => setEditando(undefined)} onGuardado={guardado} />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar comercio"
        texto={`Se borra ${borrando?.nombre} del catálogo. Si ya tiene gastos cargados no se puede borrar: en ese caso usá Dar de baja.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarComercio(borrando.id); await cargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </section>
  );
}

// ---- Categorías ---------------------------------------------------------------------------------

// Alta y renombrado de categoría (`categoria` = null para alta)
function FormularioCategoria({ categoria, onCerrar, onGuardado }) {
  const [nombre, setNombre] = useState(categoria?.nombre ?? '');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      if (categoria) await api.renombrarCategoria(categoria.id, nombre.trim());
      else await api.crearCategoria(nombre.trim());
      onGuardado();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" noValidate>
      {error && <Aviso>{error}</Aviso>}
      <Campo etiqueta="Nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="off" required />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" type="button" onClick={onCerrar}>Cancelar</Boton>
        <Boton type="submit" cargando={enviando} disabled={!nombre.trim()}>
          {categoria ? 'Guardar cambios' : 'Crear categoría'}
        </Boton>
      </div>
    </form>
  );
}

function Categorias({ categorias, error, recargar }) {
  const [editando, setEditando] = useState(undefined);
  const [borrando, setBorrando] = useState(null);

  const guardada = () => { setEditando(undefined); recargar(); };

  return (
    <section aria-label="Categorías" className="space-y-4">
      <div className="flex justify-end">
        <Boton chico onClick={() => setEditando(null)}><Plus className="size-4" aria-hidden="true" />Nueva categoría</Boton>
      </div>
      {error && <Aviso>{error}</Aviso>}
      {categorias.length === 0 && !error && (
        <p className="text-tinta-suave">Todavía no hay categorías. Creá la primera: los comercios se agrupan por categoría en las estadísticas.</p>
      )}
      <ul className="divide-y divide-linea rounded-xl border border-linea bg-superficie empty:hidden">
        {categorias.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 p-4">
            <span className="font-semibold">{c.nombre}</span>
            <div className="flex gap-2">
              <Boton variante="secundario" chico onClick={() => setEditando(c)} aria-label={`Renombrar ${c.nombre}`}>
                <Pencil className="size-4" aria-hidden="true" />Renombrar
              </Boton>
              <Boton variante="secundario" chico onClick={() => setBorrando(c)} aria-label={`Borrar ${c.nombre}`}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Boton>
            </div>
          </li>
        ))}
      </ul>

      <Dialogo abierto={editando !== undefined} onCerrar={() => setEditando(undefined)} titulo={editando ? 'Renombrar categoría' : 'Nueva categoría'}>
        <FormularioCategoria categoria={editando} onCerrar={() => setEditando(undefined)} onGuardado={guardada} />
      </Dialogo>
      <Confirmar
        abierto={!!borrando}
        titulo="Borrar categoría"
        texto={`Se borra la categoría ${borrando?.nombre}. Si tiene comercios asignados no se puede borrar: primero pasalos a otra categoría.`}
        etiqueta="Borrar"
        peligro
        alConfirmar={async () => { await api.eliminarCategoria(borrando.id); await recargar(); }}
        onCerrar={() => setBorrando(null)}
        mensajeError={mensajeDeError}
      />
    </section>
  );
}

// ---- Pantalla -----------------------------------------------------------------------------------

export default function Catalogo() {
  const [pestana, setPestana] = useState('comercios');
  const [categorias, setCategorias] = useState([]);
  const [errorCategorias, setErrorCategorias] = useState(null);

  const cargarCategorias = useCallback(async () => {
    try {
      setCategorias(await api.listarCategorias());
      setErrorCategorias(null);
    } catch (err) {
      setErrorCategorias(mensajeDeError(err));
    }
  }, []);
  useEffect(() => { cargarCategorias(); }, [cargarCategorias]);

  const pestanas = [['comercios', 'Comercios'], ['categorias', 'Categorías']];

  return (
    <>
      <Encabezado titulo="Catálogo" />
      <div role="tablist" aria-label="Catálogo" className="mb-6 inline-flex rounded-lg border border-linea bg-superficie p-1">
        {pestanas.map(([clave, texto]) => (
          <button
            key={clave}
            role="tab"
            type="button"
            aria-selected={pestana === clave}
            onClick={() => setPestana(clave)}
            className={`min-h-10 rounded-md px-4 text-sm font-semibold ${pestana === clave ? 'bg-primario text-sobre-primario' : 'text-tinta-suave'}`}
          >
            {texto}
          </button>
        ))}
      </div>
      {pestana === 'comercios'
        ? <Comercios categorias={categorias} />
        : <Categorias categorias={categorias} error={errorCategorias} recargar={cargarCategorias} />}
    </>
  );
}
