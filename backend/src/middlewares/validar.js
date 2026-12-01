// Middleware genérico de validación con Joi: valida req.body y lo reemplaza por el valor limpio.
// Descarta campos desconocidos (stripUnknown) y reporta TODOS los errores juntos, en español.
import { datosInvalidos } from '../utils/errores.js';

const MENSAJES = {
  'any.required': '{{#label}} es obligatorio',
  'string.base': '{{#label}} debe ser texto',
  'string.empty': '{{#label}} no puede estar vacío',
  'string.min': '{{#label}} debe tener al menos {{#limit}} caracteres',
  'string.max': '{{#label}} no puede superar los {{#limit}} caracteres',
  'object.base': 'El cuerpo de la petición debe ser un objeto JSON',
};

export const validar = (esquema) => (req, res, next) => {
  const { error, value } = esquema.validate(req.body ?? {}, {
    abortEarly: false, stripUnknown: true, messages: MENSAJES,
  });
  if (error) {
    return next(datosInvalidos('Datos inválidos', error.details.map((d) => d.message)));
  }
  req.body = value;
  return next();
};
