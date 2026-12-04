// Rutas /api/ingresos — ingresos del usuario.
//   GET    /?mes=2026-11   ingresos del mes calendario, con total
//   GET    /tipos          tipos ya usados (sugerencias para el formulario)
//   POST   /               alta: { fecha, tipo, monto }
//   GET    /:id
//   PATCH  /:id            cambiar fecha, tipo y/o monto
//   DELETE /:id
import { Router } from 'express';
import * as ctrl from '../controllers/ingresosController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  crearIngresoSchema, listarIngresosSchema, modificarIngresoSchema,
} from '../validators/ingresosValidator.js';

export const ingresosRouter = Router();
const conId = validar(idSchema, 'params');

ingresosRouter.use(protegido);

ingresosRouter.get('/', validar(listarIngresosSchema, 'query'), ctrl.listar);
// Va antes de /:id para que "tipos" no se tome como un id
ingresosRouter.get('/tipos', ctrl.tipos);
ingresosRouter.post('/', validar(crearIngresoSchema), ctrl.crear);
ingresosRouter.get('/:id', conId, ctrl.obtener);
ingresosRouter.patch('/:id', conId, validar(modificarIngresoSchema), ctrl.modificar);
ingresosRouter.delete('/:id', conId, ctrl.eliminar);
