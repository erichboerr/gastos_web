// Errores de negocio con código HTTP. Los lanza el código y los traduce errorHandler.
// `codigo` es un texto estable que el frontend puede leer (ej.: TOKEN_EXPIRADO) sin depender del mensaje.
export class AppError extends Error {
  constructor(estado, mensaje, { codigo, detalles } = {}) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export const datosInvalidos = (mensaje, detalles) => new AppError(400, mensaje, { codigo: 'DATOS_INVALIDOS', detalles });
export const noAutenticado = (mensaje = 'No autenticado', codigo = 'NO_AUTENTICADO') => new AppError(401, mensaje, { codigo });
export const prohibido = (mensaje = 'No tenés permiso para esta acción', codigo = 'PROHIBIDO') => new AppError(403, mensaje, { codigo });
export const noEncontrado = (mensaje = 'Recurso no encontrado') => new AppError(404, mensaje, { codigo: 'NO_ENCONTRADO' });
export const conflicto = (mensaje, codigo = 'CONFLICTO') => new AppError(409, mensaje, { codigo });
export const demasiadosIntentos = (mensaje) => new AppError(429, mensaje, { codigo: 'DEMASIADOS_INTENTOS' });
