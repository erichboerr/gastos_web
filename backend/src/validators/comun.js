// Esquemas Joi compartidos por varios módulos.
import Joi from 'joi';
import { esFechaISO } from '../utils/fechas.js';

// Parámetro :id de una ruta
export const idSchema = Joi.object({
  id: Joi.number().integer().min(1).required().label('id'),
});

// Fecha 'YYYY-MM-DD' real del calendario. Se mantiene como texto (nunca se convierte a Date).
export const fechaISO = Joi.string().custom((valor, helpers) =>
  (esFechaISO(valor) ? valor : helpers.error('fecha.invalida')), 'fecha')
  .messages({
    'fecha.invalida': '{{#label}} debe ser una fecha válida con formato AAAA-MM-DD (entre 2000 y 2100)',
    'string.base': '{{#label}} debe ser una fecha con formato AAAA-MM-DD',
    'string.empty': '{{#label}} no puede estar vacío',
  });
