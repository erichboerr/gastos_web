// Rutas /api/resumenes — cierre y vencimiento de cada mes de una tarjeta propia.
//   GET    /?tarjetaId=1&anio=2026    resúmenes de la tarjeta, con su período (fechaDesde)
//   POST   /                          alta: { tarjetaId, fechaCierre, fechaVencimiento, mes? }
//   GET    /:id
//   PATCH  /:id                       cambiar mes, fechaCierre y/o fechaVencimiento
//   DELETE /:id                       solo si no tiene cuotas ni pagos
import { Router } from 'express';
import * as ctrl from '../controllers/resumenesController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  crearResumenSchema, listarResumenesSchema, modificarResumenSchema,
} from '../validators/resumenesValidator.js';

export const resumenesRouter = Router();
const conId = validar(idSchema, 'params');

resumenesRouter.use(protegido);

resumenesRouter.get('/', validar(listarResumenesSchema, 'query'), ctrl.listar);
resumenesRouter.post('/', validar(crearResumenSchema), ctrl.crear);
resumenesRouter.get('/:id', conId, ctrl.obtener);
resumenesRouter.patch('/:id', conId, validar(modificarResumenSchema), ctrl.modificar);
resumenesRouter.delete('/:id', conId, ctrl.eliminar);
