// Esquemas Joi de resúmenes. El "mes" del resumen NO se envía: se deduce del mes de la fecha de cierre.
import Joi from 'joi';
import { fechaISO } from './comun.js';

export const crearResumenSchema = Joi.object({
  tarjetaId: Joi.number().integer().min(1).required().label('tarjeta'),
  fechaCierre: fechaISO.required().label('fecha de cierre'),
  fechaVencimiento: fechaISO.required().label('fecha de vencimiento'),
});

// Se pueden cambiar una o las dos fechas; las reglas cruzadas se validan en el servicio con los valores finales
export const modificarResumenSchema = Joi.object({
  fechaCierre: fechaISO.label('fecha de cierre'),
  fechaVencimiento: fechaISO.label('fecha de vencimiento'),
}).min(1);

// Listado: ?tarjetaId=1&anio=2026
export const listarResumenesSchema = Joi.object({
  tarjetaId: Joi.number().integer().min(1).required().label('tarjeta'),
  anio: Joi.number().integer().min(2000).max(2100).label('año'),
});
