// Middleware genérico de validación con Joi: valida req.body (o req.params) y lo reemplaza por el valor limpio.
// Descarta campos desconocidos (stripUnknown) y reporta TODOS los errores juntos, en español.
import { datosInvalidos } from '../utils/errores.js';

const MENSAJES = {
  'any.required': '{{#label}} es obligatorio',
  'string.base': '{{#label}} debe ser texto',
  'string.empty': '{{#label}} no puede estar vacío',
  'string.min': '{{#label}} debe tener al menos {{#limit}} caracteres',
  'string.max': '{{#label}} no puede superar los {{#limit}} caracteres',
  'object.base': 'El cuerpo de la petición debe ser un objeto JSON',
  'number.base': '{{#label}} debe ser un número',
  'number.integer': '{{#label}} debe ser un número entero',
  'number.min': '{{#label}} debe ser mayor o igual a {{#limit}}',
  'object.min': 'Hay que enviar al menos un campo para modificar',
  'boolean.base': '{{#label}} debe ser verdadero o falso',
  'string.pattern.base': '{{#label}} tiene un formato no válido',
};

// `origen` es 'body' (por defecto), 'params' (parámetros de la ruta, ej.: /:id) o 'query' (?q=...).
// En 'query' el valor limpio queda en req.consulta, porque req.query es de solo lectura en Express 5.
export const validar = (esquema, origen = 'body') => (req, res, next) => {
  const { error, value } = esquema.validate(req[origen] ?? {}, {
    abortEarly: false, stripUnknown: true, messages: MENSAJES,
  });
  if (error) {
    return next(datosInvalidos('Datos inválidos', error.details.map((d) => d.message)));
  }
  if (origen === 'query') req.consulta = value;
  else req[origen] = value;
  return next();
};
