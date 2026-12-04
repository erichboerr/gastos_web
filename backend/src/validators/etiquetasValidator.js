// Esquemas Joi de etiquetas.
import Joi from 'joi';
import { COLORES_ETIQUETA } from '../models/Etiqueta.js';
import { mesISO } from './comun.js';

const nombre = Joi.string().trim().min(1).max(100).label('nombre');
const color = Joi.string().valid(...COLORES_ETIQUETA).label('color')
  .messages({ 'any.only': `{{#label}} debe ser uno de: ${COLORES_ETIQUETA.join(', ')}` });

export const crearEtiquetaSchema = Joi.object({
  nombre: nombre.required(),
  color, // opcional: por defecto azul
});

export const modificarEtiquetaSchema = Joi.object({ nombre, color }).min(1);

// ?incluirBajas=true para ver también las dadas de baja (y poder reactivarlas)
export const listarEtiquetasSchema = Joi.object({
  incluirBajas: Joi.boolean().label('incluirBajas'),
});

// GET /api/etiquetas/saldos?mes=2026-11
export const saldosSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});
