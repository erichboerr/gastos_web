// Esquemas Joi de egresos. Hay dos medios: CREDITO (tarjeta, cuotas) y CONTADO (Débito/Efectivo).
import Joi from 'joi';
import { fechaISO, mesISO, montoConSigno } from './comun.js';

const nota = Joi.string().trim().max(255).allow('', null).label('nota');
const id = (nombre) => Joi.number().integer().min(1).label(nombre);
// Etiqueta opcional (ej.: «LUCÍA»); null = sin etiqueta. Que sea del usuario y esté habilitada lo valida el servicio.
const etiquetaId = id('etiqueta').allow(null);

const soloCredito = 'no corresponde a un gasto de contado';

// El alta depende del medio: el crédito exige tarjeta y admite cuotas; el contado no admite ninguno de los dos.
// El signo del monto (negativo solo en crédito) se valida en el servicio con el medio ya conocido.
export const crearEgresoSchema = Joi.object({
  medio: Joi.string().valid('CREDITO', 'CONTADO').required().label('medio')
    .messages({ 'any.only': '{{#label}} debe ser CREDITO o CONTADO' }),
  tarjetaId: Joi.when('medio', {
    is: 'CREDITO', then: id('tarjeta').required(), otherwise: Joi.forbidden(),
  }).label('tarjeta').messages({ 'any.unknown': `{{#label}} ${soloCredito}` }),
  comercioId: id('comercio').required(),
  fecha: fechaISO.required().label('fecha'),
  monto: montoConSigno.required().label('monto'),
  cuotas: Joi.when('medio', {
    is: 'CREDITO', then: Joi.number().integer().min(1).max(60).default(1), otherwise: Joi.forbidden(),
  }).label('cuotas').messages({ 'any.unknown': `{{#label}} ${soloCredito}` }),
  cuotaInicial: Joi.when('medio', {
    is: 'CREDITO', then: Joi.number().integer().min(1).max(60).default(1), otherwise: Joi.forbidden(),
  }).label('cuota inicial').messages({ 'any.unknown': `{{#label}} ${soloCredito}` }),
  nota,
  etiquetaId,
});

// Cualquier campo se puede cambiar. `medio` no: un crédito no se convierte en contado.
// Las reglas que dependen del medio (tarjeta/cuotas solo en crédito, cuotaInicial <= cuotas, signo del
// monto) se validan en el servicio con los valores finales.
export const modificarEgresoSchema = Joi.object({
  tarjetaId: id('tarjeta'),
  comercioId: id('comercio'),
  fecha: fechaISO.label('fecha'),
  monto: montoConSigno.label('monto'),
  cuotas: Joi.number().integer().min(1).max(60).label('cuotas'),
  cuotaInicial: Joi.number().integer().min(1).max(60).label('cuota inicial'),
  nota,
  etiquetaId,
}).min(1);

// GET /api/egresos/sin-resumen?tarjetaId=1 (el filtro es opcional)
export const sinResumenSchema = Joi.object({
  tarjetaId: id('tarjeta'),
});

// GET /api/egresos?mes=2026-11 — gastos de contado del mes calendario
export const listarContadoSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});

// POST /api/egresos/:id/pagar — la fecha de pago es opcional (por defecto, hoy)
export const pagarSchema = Joi.object({
  fechaPago: fechaISO.label('fecha de pago'),
});
