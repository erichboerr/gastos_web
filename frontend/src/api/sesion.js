// Estado de la sesión que NO vive en React: el access token y un pequeño bus de eventos.
// El access token se guarda SOLO en memoria (no en localStorage ni en cookies legibles): si se roba el
// contenido del navegador no hay nada persistente que llevarse. Al recargar la página se recupera con
// el refresh token, que viaja en una cookie httpOnly.

let accessToken = null;
const oyentes = new Set();

export const obtenerToken = () => accessToken;
export const ponerToken = (token) => { accessToken = token; };
export const limpiarToken = () => { accessToken = null; };

// Eventos que emite la capa de red y escucha AuthContext:
//   'sesion-renovada'            datos = usuario
//   'sesion-expirada'            el refresh token ya no sirve: hay que volver al login
//   'cambio-password-requerido'  el backend exige cambiar la contraseña temporal
export function suscribir(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

export function emitir(evento, datos) {
  oyentes.forEach((oyente) => oyente(evento, datos));
}
