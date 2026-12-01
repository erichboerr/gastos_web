// Middlewares de acceso.
//   autenticar            : exige un access token válido y carga req.usuario desde la base.
//   exigirPasswordVigente : bloquea (403) mientras el usuario deba cambiar su contraseña.
//   exigirRol(...roles)   : restringe a ciertos roles (ej.: ADMIN).
// Orden típico en una ruta de datos: autenticar → exigirPasswordVigente → (exigirRol) → controlador.
import { Usuario } from '../models/index.js';
import { verificarAccessToken } from '../services/tokenService.js';
import { noAutenticado, prohibido } from '../utils/errores.js';

export async function autenticar(req, res, next) {
  try {
    const cabecera = req.headers.authorization || '';
    const [esquema, token] = cabecera.split(' ');
    if (esquema !== 'Bearer' || !token) throw noAutenticado('Falta el token', 'TOKEN_INVALIDO');

    const usuarioId = verificarAccessToken(token);
    // Se lee de la base en cada petición: una baja o un blanqueo valen al instante
    const usuario = await Usuario.findByPk(usuarioId);
    if (!usuario || !usuario.activo) throw noAutenticado('Usuario no válido', 'TOKEN_INVALIDO');

    req.usuario = usuario;
    next();
  } catch (err) {
    next(err);
  }
}

export function exigirPasswordVigente(req, res, next) {
  if (req.usuario.debeCambiarPassword) {
    return next(prohibido('Tenés que cambiar tu contraseña antes de continuar', 'PASSWORD_CAMBIO_REQUERIDO'));
  }
  return next();
}

export const exigirRol = (...roles) => (req, res, next) => {
  if (!roles.includes(req.usuario.rol)) return next(prohibido());
  return next();
};

// Atajo para el resto de la API: sesión válida y contraseña ya cambiada
export const protegido = [autenticar, exigirPasswordVigente];
