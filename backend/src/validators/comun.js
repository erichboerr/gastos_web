// Esquemas Joi compartidos por varios módulos.
import Joi from 'joi';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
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

// Máximo que entra en NUMERIC(12,2): 9.999.999.999,99 (en centavos)
const MAX_CENTAVOS = 999999999999n;

// Crea un validador de monto. Acepta número o texto con hasta 2 decimales y lo normaliza a texto con
// 2 decimales ('1234.50'), sin pasar nunca por punto flotante. Cero nunca es válido.
// `permitirNegativo`: true solo en crédito (devolución o reintegro).
const crearMonto = (permitirNegativo) => Joi.any().custom((valor, helpers) => {
  if (typeof valor !== 'string' && typeof valor !== 'number') return helpers.error('monto.invalido');
  let centavos;
  try {
    centavos = aCentavos(valor);
  } catch {
    return helpers.error('monto.invalido');
  }
  if (centavos === 0n) return helpers.error('monto.cero');
  if (centavos < 0n && !permitirNegativo) return helpers.error('monto.negativo');
  if (centavos > MAX_CENTAVOS || centavos < -MAX_CENTAVOS) return helpers.error('monto.grande');
  return deCentavos(centavos);
}, 'monto').messages({
  'monto.invalido': '{{#label}} debe ser un número con hasta 2 decimales',
  'monto.cero': '{{#label}} no puede ser cero',
  'monto.negativo': '{{#label}} debe ser mayor que cero',
  'monto.grande': '{{#label}} es demasiado grande',
});

export const montoConSigno = crearMonto(true);   // crédito: puede ser negativo
export const montoPositivo = crearMonto(false);  // contado y pagos: siempre mayor que cero
