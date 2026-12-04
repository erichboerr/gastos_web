// Mientras se restaura un backup la base está siendo reemplazada: toda petición (menos /health) responde 503
// con `Retry-After`, para no leer ni escribir datos a medias. La petición que restaura ya está en curso y no pasa por acá.
import { AppError } from '../utils/errores.js';
import { enMantenimiento } from '../services/respaldosService.js';

export function mantenimiento(req, res, next) {
  if (enMantenimiento() && !req.path.startsWith('/health')) {
    res.set('Retry-After', '30');
    return next(new AppError(503, 'Se está restaurando un backup. Probá de nuevo en unos segundos', { codigo: 'EN_MANTENIMIENTO' }));
  }
  return next();
}
