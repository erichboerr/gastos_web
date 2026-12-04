// Esquema Joi del dashboard: GET /api/dashboard?mes=2026-11
import Joi from 'joi';
import { mesISO } from './comun.js';

export const dashboardSchema = Joi.object({
  mes: mesISO.required().label('mes'),
});
