// Rutas /api/cajas — cajas de ahorro del usuario y sus movimientos. Cada usuario ve SOLO las suyas.
//   GET    /                              mis cajas con saldo (?incluirBajas=true) y total
//   GET    /conceptos?sentido=            conceptos ya usados (sugerencias para el formulario)
//   POST   /                              alta: { nombre }
//   GET    /:id
//   PATCH  /:id                           cambiar el nombre
//   POST   /:id/baja                      baja soft (solo con saldo cero)
//   POST   /:id/reactivar
//   GET    /:id/movimientos?mes=2026-12   movimientos del mes con saldo anterior, entradas, salidas y saldo final
//   POST   /:id/movimientos               alta: { sentido, fecha, monto, concepto?, nota? }
//   GET    /:id/movimientos/:movimientoId
//   PATCH  /:id/movimientos/:movimientoId
//   DELETE /:id/movimientos/:movimientoId
import { Router } from 'express';
import * as ctrl from '../controllers/cajasController.js';
import { protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { idSchema } from '../validators/comun.js';
import {
  conceptosSchema, crearCajaSchema, crearMovimientoSchema, listarCajasSchema, listarMovimientosSchema,
  modificarCajaSchema, modificarMovimientoSchema, movimientoParamsSchema,
} from '../validators/cajasValidator.js';

export const cajasRouter = Router();
const conId = validar(idSchema, 'params');
const conMovimientoId = validar(movimientoParamsSchema, 'params');

cajasRouter.use(protegido);

cajasRouter.get('/', validar(listarCajasSchema, 'query'), ctrl.listar);
// Va antes de /:id para que "conceptos" no se tome como un id
cajasRouter.get('/conceptos', validar(conceptosSchema, 'query'), ctrl.conceptos);
cajasRouter.post('/', validar(crearCajaSchema), ctrl.crear);
cajasRouter.get('/:id', conId, ctrl.obtener);
cajasRouter.patch('/:id', conId, validar(modificarCajaSchema), ctrl.modificar);
cajasRouter.post('/:id/baja', conId, ctrl.darDeBaja);
cajasRouter.post('/:id/reactivar', conId, ctrl.reactivar);

cajasRouter.get('/:id/movimientos', conId, validar(listarMovimientosSchema, 'query'), ctrl.listarMovimientos);
cajasRouter.post('/:id/movimientos', conId, validar(crearMovimientoSchema), ctrl.crearMovimiento);
cajasRouter.get('/:id/movimientos/:movimientoId', conMovimientoId, ctrl.obtenerMovimiento);
cajasRouter.patch('/:id/movimientos/:movimientoId', conMovimientoId, validar(modificarMovimientoSchema), ctrl.modificarMovimiento);
cajasRouter.delete('/:id/movimientos/:movimientoId', conMovimientoId, ctrl.eliminarMovimiento);
