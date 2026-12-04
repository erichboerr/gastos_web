// Rutas /api/etiquetas — cada usuario ve y modifica SOLO las suyas.
//   GET   /                  mis etiquetas (?incluirBajas=true)
//   GET   /saldos?mes=       cuenta corriente por etiqueta: gastos, ingresos y saldo del mes y acumulado
//   POST  /                  alta: { nombre, color? }
//   GET   /:id
//   PATCH /:id               cambiar nombre y/o color
//   POST  /:id/baja          baja soft (conserva el historial)
//   POST  /:id/reactivar
import { Router } from 'express';
import * as ctrl from '../controllers/etiquetasController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  crearEtiquetaSchema, listarEtiquetasSchema, modificarEtiquetaSchema, saldosSchema,
} from '../validators/etiquetasValidator.js';

export const etiquetasRouter = Router();
const conId = validar(idSchema, 'params');

etiquetasRouter.use(protegido);

etiquetasRouter.get('/', validar(listarEtiquetasSchema, 'query'), ctrl.listar);
// Va antes de /:id para que "saldos" no se tome como un id
etiquetasRouter.get('/saldos', validar(saldosSchema, 'query'), ctrl.saldos);
etiquetasRouter.post('/', validar(crearEtiquetaSchema), ctrl.crear);
etiquetasRouter.get('/:id', conId, ctrl.obtener);
etiquetasRouter.patch('/:id', conId, validar(modificarEtiquetaSchema), ctrl.modificar);
etiquetasRouter.post('/:id/baja', conId, ctrl.darDeBaja);
etiquetasRouter.post('/:id/reactivar', conId, ctrl.reactivar);
