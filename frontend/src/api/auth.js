// Llamadas al backend de autenticación. Devuelven datos; el estado de React lo maneja AuthContext.
import { cliente, renovarSesion } from './cliente.js';
import { limpiarToken, ponerToken } from './sesion.js';

// Abre sesión: el backend devuelve { accessToken, usuario } y deja el refresh token en una cookie
export async function iniciarSesion(username, password) {
  const { data } = await cliente.post('/auth/login', { username, password });
  ponerToken(data.accessToken);
  return data.usuario;
}

// Recupera la sesión al cargar la página (con la cookie del refresh token). Devuelve el usuario.
export async function restaurarSesion() {
  const { usuario } = await renovarSesion();
  return usuario;
}

// Cerrar sesión siempre "funciona": aunque falle la red, el token en memoria se descarta
export async function cerrarSesion() {
  try {
    await cliente.post('/auth/logout');
  } finally {
    limpiarToken();
  }
}

// El backend revoca las sesiones viejas y devuelve una nueva
export async function cambiarPassword(passwordActual, passwordNueva) {
  const { data } = await cliente.post('/auth/cambiar-password', { passwordActual, passwordNueva });
  ponerToken(data.accessToken);
  return data.usuario;
}
