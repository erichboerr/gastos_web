// Rutas /api/estadisticas — resumen anual y reparto por categoría (?anio=2026&tarjetaId= opcional).
//   GET /resumen-anual   por mes y tarjeta: consumo, pago y deuda de crédito, más el contado del mes
//   GET /por-categoria   contado por mes calendario y crédito por cuota, agrupado por categoría
import { Router } from 'express';
import * as ctrl from '../controllers/estadisticasController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { anualSchema } from '../validators/estadisticasValidator.js';

export const estadisticasRouter = Router();

estadisticasRouter.use(protegido);
estadisticasRouter.get('/resumen-anual', validar(anualSchema, 'query'), ctrl.resumenAnual);
estadisticasRouter.get('/por-categoria', validar(anualSchema, 'query'), ctrl.porCategoria);
