// Contexto de sesión: quién está logueado y las acciones de entrar, salir y cambiar la contraseña.
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '../api/auth.js';
import { suscribir } from '../api/sesion.js';
import { mensajeDeError } from '../utils/errores.js';

export const AuthContext = createContext(null);

const CLAVE_SESION_NAVEGADOR = 'gastos.sesionNavegador';

function tieneMarcaDeSesion() {
  try { return sessionStorage.getItem(CLAVE_SESION_NAVEGADOR) === 'si'; } catch { return false; }
}

function marcarSesion() {
  try { sessionStorage.setItem(CLAVE_SESION_NAVEGADOR, 'si'); } catch { /* el login sigue funcionando sin almacenamiento */ }
}

function borrarMarcaSesion() {
  try { sessionStorage.removeItem(CLAVE_SESION_NAVEGADOR); } catch { /* no impide cerrar sesión */ }
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  // true hasta saber si hay una sesión recuperable (evita mostrar el login un instante al recargar)
  const [cargando, setCargando] = useState(true);
  const [errorRed, setErrorRed] = useState(null);

  useEffect(() => {
    // Eventos de la capa de red: la sesión se renovó, venció o exige cambiar la contraseña
    const baja = suscribir((evento, datos) => {
      if (evento === 'sesion-renovada') setUsuario(datos);
      if (evento === 'sesion-expirada') setUsuario(null);
      if (evento === 'cambio-password-requerido') {
        setUsuario((actual) => (actual ? { ...actual, debeCambiarPassword: true } : actual));
      }
    });

    // Recupera la sesión con la cookie. Si hay dos llamadas seguidas (React StrictMode en desarrollo),
    // comparten la misma petición: renovar dos veces con el mismo refresh token cerraría la sesión.
    // sessionStorage se conserva al recargar, pero normalmente desaparece al cerrar el navegador.
    // Sin la marca no se recupera la cookie: así se pide login sin cerrar otras pestañas.
    const restauracion = tieneMarcaDeSesion() ? api.restaurarSesion() : Promise.resolve();
    restauracion
      .catch((err) => { if (!err.response) setErrorRed(mensajeDeError(err)); })
      .finally(() => setCargando(false));
    return baja;
  }, []);

  const iniciarSesion = useCallback(async (username, password) => {
    const u = await api.iniciarSesion(username, password);
    marcarSesion();
    setErrorRed(null);
    setUsuario(u);
    return u;
  }, []);

  const cerrarSesion = useCallback(async () => {
    try {
      await api.cerrarSesion();
    } finally {
      borrarMarcaSesion();
      setUsuario(null);
    }
  }, []);

  const cambiarPassword = useCallback(async (actual, nueva) => {
    setUsuario(await api.cambiarPassword(actual, nueva));
  }, []);

  const valor = useMemo(
    () => ({ usuario, cargando, errorRed, iniciarSesion, cerrarSesion, cambiarPassword }),
    [usuario, cargando, errorRed, iniciarSesion, cerrarSesion, cambiarPassword],
  );
  return <AuthContext value={valor}>{children}</AuthContext>;
}
