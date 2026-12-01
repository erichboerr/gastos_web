// Esquemas Joi compartidos por varios módulos.
import Joi from 'joi';
import { esFechaISO, normalizarMes } from '../utils/fechas.js';

// Parámetro :id de una ruta
export const idSchema = Joi.object({
  id: Joi.number().integer().min(1).required().label('id'),
});

// Fecha 'YYYY-MM-DD' real del calendario. Se mantiene como texto (nunca se convierte a Date).
// Mes 'AAAA-MM' (o fecha completa): se normaliza al día 1 ('2026-11-01')
export const mesISO = Joi.string().custom((valor, helpers) =>
  normalizarMes(valor) ?? helpers.error('mes.invalido'), 'mes')
  .messages({
    'mes.invalido': '{{#label}} debe ser un mes válido con formato AAAA-MM (entre 2000 y 2100)',
    'string.base': '{{#label}} debe ser un mes con formato AAAA-MM',
    'string.empty': '{{#label}} no puede estar vacío',
  });

export const fechaISO = Joi.string().custom((valor, helpers) =>
  (esFechaISO(valor) ? valor : helpers.error('fecha.invalida')), 'fecha')
  .messages({
    'fecha.invalida': '{{#label}} debe ser una fecha válida con formato AAAA-MM-DD (entre 2000 y 2100)',
    'string.base': '{{#label}} debe ser una fecha con formato AAAA-MM-DD',
    'string.empty': '{{#label}} no puede estar vacío',
  });
