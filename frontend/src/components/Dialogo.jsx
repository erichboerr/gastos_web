// Ventana modal sobre el elemento nativo <dialog>: el navegador se encarga del foco, de Esc y de dejar
// inerte el resto de la página. En el celular sube desde abajo (hoja inferior); en pantallas grandes
// va centrada. El contenido solo existe mientras está abierta, así los formularios arrancan limpios.
import { useEffect, useId, useRef, useState } from 'react';
import { Boton, Aviso } from './ui.jsx';

export function Dialogo({ abierto, onCerrar, titulo, children }) {
  const ref = useRef(null);
  const idTitulo = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto && !dialogo.open) dialogo.showModal();
    if (!abierto && dialogo.open) dialogo.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onClose={onCerrar}
      // Un clic sobre el fondo oscuro (el propio <dialog>, no su contenido) cierra
      onClick={(e) => { if (e.target === ref.current) onCerrar(); }}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl border border-linea bg-superficie p-0 text-tinta
        backdrop:bg-black/50 md:m-auto md:max-w-md md:rounded-2xl"
    >
      {abierto && (
        <div className="space-y-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <h2 id={idTitulo} className="font-display text-2xl font-semibold tracking-tight">{titulo}</h2>
          {children}
        </div>
      )}
    </dialog>
  );
}

// Contenido del diálogo de confirmación. Vive solo mientras el diálogo está abierto, por eso su estado
// ("en proceso", error) siempre arranca limpio.
function ContenidoConfirmar({ texto, etiqueta, peligro, alConfirmar, onCerrar, mensajeError }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  const confirmar = async () => {
    setError(null);
    setEnviando(true);
    try {
      await alConfirmar();
      onCerrar();
    } catch (err) {
      setError(mensajeError(err));
      setEnviando(false);
    }
  };

  return (
    <>
      {error && <Aviso>{error}</Aviso>}
      <p className="text-tinta-suave">{texto}</p>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Boton variante="secundario" onClick={onCerrar} type="button">Cancelar</Boton>
        <Boton variante={peligro ? 'peligro' : 'primario'} onClick={confirmar} cargando={enviando} type="button">
          {etiqueta}
        </Boton>
      </div>
    </>
  );
}

// Pide confirmar una acción. `alConfirmar` devuelve una promesa: si se resuelve el diálogo se cierra;
// si falla, muestra el motivo (con `mensajeError`) y queda abierto para reintentar o cancelar.
export function Confirmar({ abierto, titulo, onCerrar, ...resto }) {
  return (
    <Dialogo abierto={abierto} onCerrar={onCerrar} titulo={titulo}>
      <ContenidoConfirmar onCerrar={onCerrar} {...resto} />
    </Dialogo>
  );
}
