// Cliente HTTP único de la app (Axios).
//   · Agrega el access token a cada petición.
//   · Si el access token venció (401 TOKEN_EXPIRADO), pide uno nuevo con el refresh token y REPITE la
//     petición original: el usuario no ve ningún error.
//   · Si varias peticiones vencen a la vez, se hace UNA sola renovación y todas esperan el resultado.
//     Es obligatorio: el refresh token rota en cada uso y reusar uno viejo cierra todas las sesiones.
import axios from 'axios';
import { emitir, limpiarToken, obtenerToken, ponerToken } from './sesion.js';

// Mismo origen: en desarrollo Vite reenvía /api al backend y en producción lo hace Nginx
const base = { baseURL: '/api', withCredentials: true };

export const cliente = axios.create(base);
// Cliente sin interceptores para renovar la sesión (si usara los de `cliente`, un fallo de renovación se
// intentaría renovar a sí mismo en bucle)
export const clienteSinInterceptores = axios.create(base);

cliente.interceptors.request.use((config) => {
  const token = obtenerToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Renovación en curso (compartida por todos los que la necesiten)
let renovacion = null;

export function renovarSesion() {
  if (!renovacion) {
    renovacion = clienteSinInterceptores.post('/auth/refresh')
      .then(({ data }) => {
        ponerToken(data.accessToken);
        emitir('sesion-renovada', data.usuario);
        return data;
      })
      .catch((err) => {
        // Solo si el servidor RESPONDIÓ que el refresh no sirve se cierra la sesión: un corte de red
        // no debe sacar al usuario de la app
        if (err.response) {
          limpiarToken();
          emitir('sesion-expirada');
        }
        throw err;
      })
      .finally(() => { renovacion = null; });
  }
  return renovacion;
}

// Rutas de autenticación que nunca se reintentan con renovación
const RUTAS_SIN_RENOVAR = /\/auth\/(login|refresh|logout)$/;

cliente.interceptors.response.use(
  (respuesta) => respuesta,
  async (error) => {
    const { config, response } = error;
    if (!response || !config) return Promise.reject(error);

    const codigo = response.data?.codigo;
    if (response.status === 403 && codigo === 'PASSWORD_CAMBIO_REQUERIDO') {
      emitir('cambio-password-requerido');
    }

    const vencido = response.status === 401 && (codigo === 'TOKEN_EXPIRADO' || codigo === 'TOKEN_INVALIDO');
    if (vencido && !config._reintentada && !RUTAS_SIN_RENOVAR.test(config.url ?? '')) {
      config._reintentada = true; // una sola vez por petición
      let accessToken;
      try {
        ({ accessToken } = await renovarSesion());
      } catch {
        return Promise.reject(error); // no se pudo renovar: el llamador recibe el error original
      }
      config.headers.Authorization = `Bearer ${accessToken}`;
      // Si la repetición falla (ej.: 404), ese es el error real y se propaga tal cual
      return cliente(config);
    }
    return Promise.reject(error);
  },
);
