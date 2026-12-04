// Rutas /api/pagos — pagos de un resumen de tarjeta propia.
//   GET    /?resumenId=1      pagos del resumen
//   POST   /                  alta: { resumenId, fecha, monto, nota?, tarjetaId? }
//   GET    /:id
//   PATCH  /:id               cambiar fecha, monto y/o nota
//   DELETE /:id
import { Router } from 'express';
import * as ctrl from '../controllers/pagosController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import { crearPagoSchema, listarPagosSchema, modificarPagoSchema } from '../validators/pagosValidator.js';

export const pagosRouter = Router();
const conId = validar(idSchema, 'params');

pagosRouter.use(protegido);

pagosRouter.get('/', validar(listarPagosSchema, 'query'), ctrl.listar);
pagosRouter.post('/', validar(crearPagoSchema), ctrl.crear);
pagosRouter.get('/:id', conId, ctrl.obtener);
pagosRouter.patch('/:id', conId, validar(modificarPagoSchema), ctrl.modificar);
pagosRouter.delete('/:id', conId, ctrl.eliminar);
