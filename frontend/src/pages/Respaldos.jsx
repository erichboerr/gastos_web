// Respaldos (solo ADMIN): hacer un backup ahora y restaurar uno de los guardados en la carpeta del servidor.
// El backup automático (a las 00:00 y al arrancar si faltaba el del día) lo hace el servidor solo.
import { DatabaseBackup, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { crearRespaldo, listarRespaldos, restaurarRespaldo } from '../api/respaldos.js';
import { Confirmar } from '../components/Dialogo.jsx';
import { Aviso, Boton, Encabezado, Marca } from '../components/ui.jsx';
import { useAuth } from '../context/useAuth.js';
import { useToast } from '../context/useToast.js';
import { formatearTamano } from '../utils/dinero.js';
import { mensajeDeError } from '../utils/errores.js';
import { formatearFechaHora } from '../utils/fechas.js';

export default function Respaldos() {
  const { cerrarSesion } = useAuth();
  const toast = useToast();
  const navegar = useNavigate();
  const [datos, setDatos] = useState(null); // respuesta de GET /respaldos
  const [error, setError] = useState(null);
  const [haciendo, setHaciendo] = useState(false);
  const [aRestaurar, setARestaurar] = useState(null); // backup elegido para restaurar (abre la confirmación)

  const cargar = useCallback(async () => {
    try {
      setDatos(await listarRespaldos());
      setError(null);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  // «Hacer backup ahora»: se ejecuta solo y avisa con un toast
  const hacerBackup = async () => {
    setHaciendo(true);
    try {
      await crearRespaldo();
      toast.mostrar('Backup realizado');
      await cargar();
    } catch (err) {
      toast.mostrar(mensajeDeError(err), 'error');
    } finally {
      setHaciendo(false);
    }
  };

  // Restaurar reemplaza la base: las sesiones guardadas en el backup no coinciden con las actuales,
  // así que se cierra la sesión y se vuelve al login. Si falla, `Confirmar` muestra el motivo.
  const restaurar = async () => {
    await restaurarRespaldo(aRestaurar.nombre);
    toast.mostrar('Backup restaurado. Volvé a iniciar sesión.');
    try {
      await cerrarSesion();
    } catch {
      // Da igual si el servidor ya no reconoce la sesión: igual se sale
    }
    navegar('/login', { replace: true });
  };

  return (
    <>
      <Encabezado titulo="Respaldos">
        <Boton onClick={hacerBackup} cargando={haciendo} type="button">
          <DatabaseBackup className="size-5" aria-hidden="true" />
          Hacer backup ahora
        </Boton>
      </Encabezado>

      <div className="space-y-4">
        <p className="text-sm text-tinta-suave">
          El servidor hace un backup solo todos los días a las 00:00 (o al encenderse, si estaba apagado a esa hora).
          Hay uno por día: si hacés otro el mismo día, reemplaza al anterior. Se guardan los últimos {datos?.conservarDias ?? 10} días.
        </p>

        {error && <Aviso>{error}</Aviso>}
        {datos?.ultimoErrorAutomatico && (
          <Aviso>
            El último backup automático falló ({formatearFechaHora(datos.ultimoErrorAutomatico.fecha)}): {datos.ultimoErrorAutomatico.mensaje}
          </Aviso>
        )}

        {datos && datos.respaldos.length === 0 && <p className="py-6 text-center text-tinta-suave">Todavía no hay backups.</p>}

        {datos && datos.respaldos.length > 0 && (
          <ul aria-label="Backups guardados" className="divide-y divide-linea rounded-xl border border-linea bg-superficie">
            {datos.respaldos.map((r) => (
              <li key={r.nombre} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                <div className="min-w-0 flex-1">
                  <p className="cifras font-semibold">{formatearFechaHora(r.fecha)}</p>
                  <p className="text-sm text-tinta-suave">{formatearTamano(r.tamanio)}</p>
                </div>
                {r.tipo === 'PREVIO' && <Marca tono="aviso">Antes de restaurar</Marca>}
                <Boton variante="secundario" chico type="button" onClick={() => setARestaurar(r)} aria-label={`Restaurar el backup del ${formatearFechaHora(r.fecha)}`}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Restaurar
                </Boton>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Confirmar
        abierto={aRestaurar !== null}
        titulo="¿Restaurar este backup?"
        texto={aRestaurar && (
          `Se van a reemplazar TODOS los datos actuales por los del backup del ${formatearFechaHora(aRestaurar.fecha)}. `
          + 'Antes se guarda una copia de lo que hay ahora (aparece en la lista como «Antes de restaurar»), '
          + 'y después hay que volver a iniciar sesión.'
        )}
        etiqueta="Restaurar"
        peligro
        alConfirmar={restaurar}
        onCerrar={() => setARestaurar(null)}
        mensajeError={mensajeDeError}
      />
    </>
  );
}
