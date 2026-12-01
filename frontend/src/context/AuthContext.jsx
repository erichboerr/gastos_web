// Contexto de sesión: quién está logueado y las acciones de entrar, salir y cambiar la contraseña.
import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '../api/auth.js';
import { suscribir } from '../api/sesion.js';
import { mensajeDeError } from '../utils/errores.js';

export const AuthContext = createContext(null);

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
    api.restaurarSesion()
      .catch((err) => { if (!err.response) setErrorRed(mensajeDeError(err)); })
      .finally(() => setCargando(false));
    return baja;
  }, []);

  const iniciarSesion = useCallback(async (username, password) => {
    const u = await api.iniciarSesion(username, password);
    setErrorRed(null);
    setUsuario(u);
    return u;
  }, []);

  const cerrarSesion = useCallback(async () => {
    try {
      await api.cerrarSesion();
    } finally {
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
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
