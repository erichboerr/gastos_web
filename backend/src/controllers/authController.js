// Controlador de autenticación: traduce HTTP ↔ servicio y maneja la cookie del refresh token.
// El refresh token viaja en una cookie httpOnly (el JavaScript de la página no puede leerla, lo que
// limita el daño de un XSS). El access token se devuelve en el cuerpo y el frontend lo guarda en memoria.
import { config } from '../config/env.js';
import * as authService from '../services/authService.js';

const COOKIE = 'refresh_token';
// La cookie solo se envía a /api/auth: el resto de la API ni la ve
const RUTA_COOKIE = '/api/auth';

const opcionesCookie = () => ({
  httpOnly: true,
  sameSite: 'strict', // no se envía desde otros sitios: protege contra CSRF
  secure: config.auth.cookieSegura,
  path: RUTA_COOKIE,
});

// Cookie DE SESIÓN: sin `maxAge` ni `expires`, el navegador la borra al cerrarse, así que al volver a abrirlo
// hay que iniciar sesión de nuevo. Mientras el navegador siga abierto, recargar la página o abrir otra
// pestaña recupera la sesión sola. El límite de vida del token (REFRESH_DIAS) lo controla el servidor:
// se guarda en la base (tokenService) y se verifica en cada renovación.
function ponerCookie(res, refreshToken) {
  res.cookie(COOKIE, refreshToken, opcionesCookie());
}

// Lee la cookie sin depender de cookie-parser (es una sola)
function leerCookie(req) {
  const cabecera = req.headers.cookie || '';
  const par = cabecera.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return par ? decodeURIComponent(par.slice(COOKIE.length + 1)) : null;
}

// Responde con la sesión: cookie + { accessToken, usuario }
function responderSesion(res, { usuario, accessToken, refreshToken }) {
  ponerCookie(res, refreshToken);
  res.json({ accessToken, usuario });
}

export async function login(req, res) {
  const { username, password } = req.body;
  responderSesion(res, await authService.login(username, password, { ip: req.ip }));
}

export async function refrescar(req, res) {
  responderSesion(res, await authService.refrescar(leerCookie(req), { ip: req.ip }));
}

export async function logout(req, res) {
  await authService.logout(leerCookie(req));
  res.clearCookie(COOKIE, opcionesCookie());
  res.status(204).end();
}

export async function cambiarPassword(req, res) {
  const { passwordActual, passwordNueva } = req.body;
  responderSesion(res, await authService.cambiarPassword(req.usuario.id, passwordActual, passwordNueva, { ip: req.ip }));
}

// Datos del usuario de la sesión (el frontend lo usa al cargar la app)
export function yo(req, res) {
  res.json({ usuario: authService.usuarioPublico(req.usuario) });
}
