// Esquemas Joi de egresos. En este sprint solo existe el medio CREDITO; el contado llega en el sprint 8.
import Joi from 'joi';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { fechaISO } from './comun.js';

// Máximo que entra en NUMERIC(12,2): 9.999.999.999,99 (en centavos)
const MAX_CENTAVOS = 999999999999n;

// Monto como número o texto con hasta 2 decimales. Se normaliza a texto con 2 decimales ('1234.50') para
// no pasar nunca por punto flotante. En crédito puede ser NEGATIVO (devolución o reintegro); cero no.
const monto = Joi.any().custom((valor, helpers) => {
  if (typeof valor !== 'string' && typeof valor !== 'number') return helpers.error('monto.invalido');
  let centavos;
  try {
    centavos = aCentavos(valor);
  } catch {
    return helpers.error('monto.invalido');
  }
  if (centavos === 0n) return helpers.error('monto.cero');
  if (centavos > MAX_CENTAVOS || centavos < -MAX_CENTAVOS) return helpers.error('monto.grande');
  return deCentavos(centavos);
}, 'monto').messages({
  'monto.invalido': '{{#label}} debe ser un número con hasta 2 decimales',
  'monto.cero': '{{#label}} no puede ser cero',
  'monto.grande': '{{#label}} es demasiado grande',
});

const nota = Joi.string().trim().max(255).allow('', null).label('nota');
const id = (etiqueta) => Joi.number().integer().min(1).label(etiqueta);

export const crearEgresoSchema = Joi.object({
  medio: Joi.string().valid('CREDITO').required().label('medio')
    .messages({ 'any.only': '{{#label}} debe ser CREDITO (el contado todavía no está disponible)' }),
  tarjetaId: id('tarjeta').required(),
  comercioId: id('comercio').required(),
  fecha: fechaISO.required().label('fecha'),
  monto: monto.required().label('monto'),
  cuotas: Joi.number().integer().min(1).max(60).default(1).label('cuotas'),
  cuotaInicial: Joi.number().integer().min(1).max(60).default(1).label('cuota inicial'),
  nota,
});

// Cualquier campo se puede cambiar. `medio` no: un crédito no se convierte en contado.
// Las reglas cruzadas (cuotaInicial <= cuotas) se validan en el servicio con los valores finales.
export const modificarEgresoSchema = Joi.object({
  tarjetaId: id('tarjeta'),
  comercioId: id('comercio'),
  fecha: fechaISO.label('fecha'),
  monto: monto.label('monto'),
  cuotas: Joi.number().integer().min(1).max(60).label('cuotas'),
  cuotaInicial: Joi.number().integer().min(1).max(60).label('cuota inicial'),
  nota,
}).min(1);

// GET /api/egresos/sin-resumen?tarjetaId=1 (el filtro es opcional)
export const sinResumenSchema = Joi.object({
  tarjetaId: id('tarjeta'),
});
