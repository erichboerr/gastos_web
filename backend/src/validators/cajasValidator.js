// Esquemas Joi de la caja de ahorro: cajas y movimientos (entradas y salidas).
import Joi from 'joi';
import { SENTIDOS_CAJA } from '../models/MovimientoCaja.js';
import { fechaISO, mesISO, montoPositivo } from './comun.js';

// ---------------------------------------------------------------- Cajas
const nombre = Joi.string().trim().min(1).max(100).label('nombre');

export const crearCajaSchema = Joi.object({
  nombre: nombre.required(),
});

export const modificarCajaSchema = Joi.object({ nombre }).min(1);

// ?incluirBajas=true para ver también las cajas dadas de baja (y poder reactivarlas)
export const listarCajasSchema = Joi.object({
  incluirBajas: Joi.boolean().label('incluirBajas'),
});

// ---------------------------------------------------------------- Movimientos
const sentido = Joi.string().valid(...SENTIDOS_CAJA).label('sentido')
  .messages({ 'any.only': `{{#label}} debe ser uno de: ${SENTIDOS_CAJA.join(', ')}` });
// Categoría corta del movimiento. Opcional al crear: si falta, el servicio usa DEPÓSITO o RETIRO según el sentido
const concepto = Joi.string().trim().min(1).max(100).label('concepto');
// Detalle libre; en las salidas, en qué se usó el dinero. Opcional (vacío o null = sin nota)
const nota = Joi.string().trim().max(255).allow('', null).label('nota');

// Parámetros de /:id/movimientos/:movimientoId
export const movimientoParamsSchema = Joi.object({
  id: Joi.number().integer().min(1).required().label('id'),
  movimientoId: Joi.number().integer().min(1).required().label('movimientoId'),
});

export const crearMovimientoSchema = Joi.object({
  sentido: sentido.required(),
  fecha: fechaISO.required().label('fecha'),
  concepto,
  monto: montoPositivo.required().label('monto'),
  nota,
});

export const modificarMovimientoSchema = Joi.object({
  sentido,
  fecha: fechaISO.label('fecha'),
  concepto,
  monto: montoPositivo.label('monto'),
  nota,
}).min(1);

// GET /api/cajas/:id/movimientos?mes=2026-12
export const listarMovimientosSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});

// GET /api/cajas/conceptos?sentido=SALIDA (el sentido es opcional)
export const conceptosSchema = Joi.object({
  sentido,
});
