// Rutas /api/egresos — compras de crédito y gastos de contado (Débito/Efectivo) del usuario.
//   POST   /                  alta: { medio:'CREDITO'|'CONTADO', comercioId, fecha, monto, nota?, ... }
//                               crédito: tarjetaId, cuotas?, cuotaInicial?   contado: sin tarjeta ni cuotas
//   GET    /?mes=2026-11      gastos de contado del mes calendario, con totales
//   GET    /sin-resumen       compras de crédito con cuotas sin resumen (?tarjetaId= opcional)
//   GET    /:id               egreso (crédito con sus cuotas y el resumen de cada una)
//   PATCH  /:id               editar (en crédito regenera las cuotas)
//   DELETE /:id               borrar (las cuotas se borran en cascada)
//   POST   /:id/pagar         contado: guarda fecha_pago ({ fechaPago? }, por defecto hoy); idempotente
//   DELETE /:id/pago          contado: deshace el pago; idempotente
import { Router } from 'express';
import * as ctrl from '../controllers/egresosController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  crearEgresoSchema, listarContadoSchema, modificarEgresoSchema, pagarSchema, sinResumenSchema,
} from '../validators/egresosValidator.js';

export const egresosRouter = Router();
const conId = validar(idSchema, 'params');

egresosRouter.use(protegido);

egresosRouter.post('/', validar(crearEgresoSchema), ctrl.crear);
egresosRouter.get('/', validar(listarContadoSchema, 'query'), ctrl.listarContado);
// Va antes de /:id para que "sin-resumen" no se tome como un id
egresosRouter.get('/sin-resumen', validar(sinResumenSchema, 'query'), ctrl.sinResumen);
egresosRouter.get('/:id', conId, ctrl.obtener);
egresosRouter.patch('/:id', conId, validar(modificarEgresoSchema), ctrl.modificar);
egresosRouter.delete('/:id', conId, ctrl.eliminar);
egresosRouter.post('/:id/pagar', conId, validar(pagarSchema), ctrl.pagar);
egresosRouter.delete('/:id/pago', conId, ctrl.deshacerPago);
