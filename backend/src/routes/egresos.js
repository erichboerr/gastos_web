// Rutas /api/egresos — compras de crédito del usuario (el contado se suma en el sprint 8).
//   POST   /                  alta: { medio:'CREDITO', tarjetaId, comercioId, fecha, monto, cuotas?, cuotaInicial?, nota? }
//   GET    /sin-resumen       compras con cuotas sin resumen (?tarjetaId= opcional)
//   GET    /:id               egreso con sus cuotas y el resumen de cada una
//   PATCH  /:id               editar (regenera las cuotas)
//   DELETE /:id               borrar (las cuotas se borran en cascada)
import { Router } from 'express';
import * as ctrl from '../controllers/egresosController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  crearEgresoSchema, modificarEgresoSchema, sinResumenSchema,
} from '../validators/egresosValidator.js';

export const egresosRouter = Router();
const conId = validar(idSchema, 'params');

egresosRouter.use(protegido);

egresosRouter.post('/', validar(crearEgresoSchema), ctrl.crear);
// Va antes de /:id para que "sin-resumen" no se tome como un id
egresosRouter.get('/sin-resumen', validar(sinResumenSchema, 'query'), ctrl.sinResumen);
egresosRouter.get('/:id', conId, ctrl.obtener);
egresosRouter.patch('/:id', conId, validar(modificarEgresoSchema), ctrl.modificar);
egresosRouter.delete('/:id', conId, ctrl.eliminar);
