// Rutas /api/respaldos — solo ADMIN.
//   GET  /            backups de la carpeta + estado (ocupado, último error del automático)
//   POST /            hace el backup de hoy (pisa el del día si ya existía)
//   POST /restaurar   { nombre } restaura ese backup (antes guarda una copia de lo actual)
import { Router } from 'express';
import * as ctrl from '../controllers/respaldosController.js';
import { exigirRol, protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { restaurarSchema } from '../validators/respaldosValidator.js';

export const respaldosRouter = Router();

respaldosRouter.use(protegido, exigirRol('ADMIN'));

respaldosRouter.get('/', ctrl.listar);
respaldosRouter.post('/', ctrl.crear);
respaldosRouter.post('/restaurar', validar(restaurarSchema), ctrl.restaurar);
