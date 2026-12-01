// Esquemas Joi de pagos de resumen de tarjeta.
import Joi from 'joi';
import { fechaISO, montoPositivo } from './comun.js';

const nota = Joi.string().trim().max(255).allow('', null).label('nota');

// `tarjetaId` es opcional: el pago siempre toma la tarjeta de su resumen. Si se envía y no coincide, es error.
export const crearPagoSchema = Joi.object({
  resumenId: Joi.number().integer().min(1).required().label('resumen'),
  tarjetaId: Joi.number().integer().min(1).label('tarjeta'),
  fecha: fechaISO.required().label('fecha'),
  monto: montoPositivo.required().label('monto'),
  nota,
});

// El resumen de un pago no se cambia: si se cargó mal, se borra y se vuelve a cargar
export const modificarPagoSchema = Joi.object({
  fecha: fechaISO.label('fecha'),
  monto: montoPositivo.label('monto'),
  nota,
}).min(1);

// GET /api/pagos?resumenId=1
export const listarPagosSchema = Joi.object({
  resumenId: Joi.number().integer().min(1).required().label('resumen'),
});
