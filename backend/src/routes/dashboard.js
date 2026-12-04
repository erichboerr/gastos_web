// Ruta /api/dashboard — resumen del mes para la pantalla principal.
//   GET /?mes=2026-11   por tarjeta lo que se abona y lo que se consume en el mes, el contado del mes,
//                       el encabezado (ingresos, egresos, balance) y el aviso de compras sin resumen
import { Router } from 'express';
import * as ctrl from '../controllers/dashboardController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { dashboardSchema } from '../validators/dashboardValidator.js';

export const dashboardRouter = Router();

dashboardRouter.use(protegido);
dashboardRouter.get('/', validar(dashboardSchema, 'query'), ctrl.obtener);
