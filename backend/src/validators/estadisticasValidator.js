// Esquemas Joi de detalle de tarjeta y estadísticas.
import Joi from 'joi';
import { mesISO } from './comun.js';

// GET /api/tarjetas/:id/detalle — se pide por mes (el resumen que CIERRA en ese mes) o por un resumen concreto
export const detalleSchema = Joi.object({
  mes: mesISO.label('mes'),
  resumenId: Joi.number().integer().min(1).label('resumen'),
}).xor('mes', 'resumenId').messages({
  'object.missing': 'Hay que indicar el mes o el resumen',
  'object.xor': 'Indicá el mes o el resumen, no los dos',
});

// GET /api/estadisticas/resumen-anual y /por-categoria: ?anio=2026&tarjetaId=1 (opcional) o ?anio=2026&medio=CONTADO
// (solo Débito/Efectivo). `tarjetaId` y `medio` no se combinan: el contado no pertenece a ninguna tarjeta.
export const anualSchema = Joi.object({
  anio: Joi.number().integer().min(2000).max(2100).required().label('año'),
  tarjetaId: Joi.number().integer().min(1).label('tarjeta'),
  medio: Joi.string().valid('CONTADO').label('medio'),
}).oxor('tarjetaId', 'medio').messages({
  'object.oxor': 'Indicá una tarjeta o Débito/Efectivo, no las dos cosas',
});
