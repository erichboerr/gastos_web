// Esquemas Joi de resúmenes.
// `mes` es la etiqueta del resumen (el mes al que pertenece). Es opcional: si no se envía se usa el mes de
// la fecha de cierre. Hay que poder enviarlo porque algunas tarjetas cierran a principio de mes (ej.: el
// 5/12) y su resumen "de noviembre" cierra en diciembre.
import Joi from 'joi';
import { fechaISO, mesISO } from './comun.js';

export const crearResumenSchema = Joi.object({
  tarjetaId: Joi.number().integer().min(1).required().label('tarjeta'),
  mes: mesISO.label('mes'),
  fechaCierre: fechaISO.required().label('fecha de cierre'),
  fechaVencimiento: fechaISO.required().label('fecha de vencimiento'),
});

// Se puede cambiar cualquiera de los tres; las reglas cruzadas se validan en el servicio con los valores finales
export const modificarResumenSchema = Joi.object({
  mes: mesISO.label('mes'),
  fechaCierre: fechaISO.label('fecha de cierre'),
  fechaVencimiento: fechaISO.label('fecha de vencimiento'),
}).min(1);

// Listado: ?tarjetaId=1&anio=2026
export const listarResumenesSchema = Joi.object({
  tarjetaId: Joi.number().integer().min(1).required().label('tarjeta'),
  anio: Joi.number().integer().min(2000).max(2100).label('año'),
});
