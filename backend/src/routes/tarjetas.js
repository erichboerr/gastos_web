// Rutas /api/tarjetas — cada usuario ve y modifica SOLO las suyas.
//   GET   /                  mis tarjetas (?incluirBajas=true)
//   POST  /                  alta
//   GET   /:id               una tarjeta
//   PATCH /:id               cambiar nombre y/o marca
//   POST  /:id/baja          baja soft (conserva el historial)
//   POST  /:id/reactivar
//   GET   /:id/detalle       filas, consumos, pagos y saldo de un resumen (?mes=AAAA-MM o ?resumenId=)
import { Router } from 'express';
import * as ctrl from '../controllers/tarjetasController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import * as estadisticas from '../controllers/estadisticasController.js';
import { idSchema } from '../validators/comun.js';
import { detalleSchema } from '../validators/estadisticasValidator.js';
import {
  crearTarjetaSchema, listarTarjetasSchema, modificarTarjetaSchema,
} from '../validators/tarjetasValidator.js';

export const tarjetasRouter = Router();
const conId = validar(idSchema, 'params');

tarjetasRouter.use(protegido);

tarjetasRouter.get('/', validar(listarTarjetasSchema, 'query'), ctrl.listar);
tarjetasRouter.post('/', validar(crearTarjetaSchema), ctrl.crear);
tarjetasRouter.get('/:id', conId, ctrl.obtener);
tarjetasRouter.patch('/:id', conId, validar(modificarTarjetaSchema), ctrl.modificar);
tarjetasRouter.post('/:id/baja', conId, ctrl.darDeBaja);
tarjetasRouter.post('/:id/reactivar', conId, ctrl.reactivar);
tarjetasRouter.get('/:id/detalle', conId, validar(detalleSchema, 'query'), estadisticas.detalle);
