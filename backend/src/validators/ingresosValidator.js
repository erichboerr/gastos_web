// Esquemas Joi de ingresos.
import Joi from 'joi';
import { fechaISO, mesISO, montoPositivo } from './comun.js';

const tipo = Joi.string().trim().min(1).max(100).label('tipo');
// Etiqueta opcional (ej.: «LUCÍA» = lo que esa persona te dio); null = sin etiqueta
const etiquetaId = Joi.number().integer().min(1).allow(null).label('etiqueta');

export const crearIngresoSchema = Joi.object({
  fecha: fechaISO.required().label('fecha'),
  tipo: tipo.required(),
  monto: montoPositivo.required().label('monto'),
  etiquetaId,
});

export const modificarIngresoSchema = Joi.object({
  fecha: fechaISO.label('fecha'),
  tipo,
  monto: montoPositivo.label('monto'),
  etiquetaId,
}).min(1);

// GET /api/ingresos?mes=2026-11
export const listarIngresosSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});
