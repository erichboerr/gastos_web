// Rutas /api/comercios — catálogo compartido.
//   GET    /                     cualquier usuario (?q=texto; ?incluirBajas=true solo tiene efecto para ADMIN)
//   POST   /                     cualquier usuario: alta, o devuelve el existente si el nombre ya está
//   PATCH  /:id                  solo ADMIN: cambiar nombre y/o categoría
//   POST   /:id/baja             solo ADMIN
//   POST   /:id/reactivar        solo ADMIN
//   DELETE /:id                  solo ADMIN: solo si no tiene egresos
import { Router } from 'express';
import * as ctrl from '../controllers/comerciosController.js';
import { exigirRol, protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import {
  crearComercioSchema, listarComerciosSchema, modificarComercioSchema,
} from '../validators/catalogoValidator.js';
import { idSchema } from '../validators/usuariosValidator.js';

export const comerciosRouter = Router();
const soloAdmin = exigirRol('ADMIN');
const conId = validar(idSchema, 'params');

comerciosRouter.use(protegido);

comerciosRouter.get('/', validar(listarComerciosSchema, 'query'), ctrl.listar);
comerciosRouter.post('/', validar(crearComercioSchema), ctrl.crear);
comerciosRouter.patch('/:id', soloAdmin, conId, validar(modificarComercioSchema), ctrl.modificar);
comerciosRouter.post('/:id/baja', soloAdmin, conId, ctrl.darDeBaja);
comerciosRouter.post('/:id/reactivar', soloAdmin, conId, ctrl.reactivar);
comerciosRouter.delete('/:id', soloAdmin, conId, ctrl.eliminar);
