// Errores de negocio con código HTTP. Los lanza el código y los traduce errorHandler.
export class AppError extends Error {
  constructor(estado, mensaje, detalles) {
    super(mensaje);
    this.estado = estado;
    this.detalles = detalles;
  }
}

export const noEncontrado = (mensaje = 'Recurso no encontrado') => new AppError(404, mensaje);
export const conflicto = (mensaje) => new AppError(409, mensaje);
export const prohibido = (mensaje = 'No tenés permiso para esta acción') => new AppError(403, mensaje);
export const noAutenticado = (mensaje = 'No autenticado') => new AppError(401, mensaje);
