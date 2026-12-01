// Manejo central de errores: ruta inexistente y cualquier error no atrapado.
// Regla: al cliente nunca le llega el stack ni el mensaje interno de un error inesperado.
import { logger } from '../config/logger.js';

export function rutaNoEncontrada(req, res) {
  res.status(404).json({ error: 'Ruta no encontrada' });
}

// Express reconoce un manejador de errores por tener 4 parámetros
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Errores de negocio previstos (AppError)
  if (err.estado) {
    return res.status(err.estado).json({ error: err.message, codigo: err.codigo, detalles: err.detalles });
  }
  // JSON mal formado en el cuerpo
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido' });
  }
  // Cualquier otra cosa es un bug: se registra completo y se responde genérico
  logger.error(err);
  return res.status(500).json({ error: 'Error interno del servidor' });
}
