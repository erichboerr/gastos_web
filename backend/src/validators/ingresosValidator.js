// Esquemas Joi de ingresos.
import Joi from 'joi';
import { fechaISO, mesISO, montoPositivo } from './comun.js';

const tipo = Joi.string().trim().min(1).max(100).label('tipo');

export const crearIngresoSchema = Joi.object({
  fecha: fechaISO.required().label('fecha'),
  tipo: tipo.required(),
  monto: montoPositivo.required().label('monto'),
});

export const modificarIngresoSchema = Joi.object({
  fecha: fechaISO.label('fecha'),
  tipo,
  monto: montoPositivo.label('monto'),
}).min(1);

// GET /api/ingresos?mes=2026-11
export const listarIngresosSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});
