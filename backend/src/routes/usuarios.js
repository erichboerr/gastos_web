// Rutas /api/usuarios — todas exigen sesión, contraseña ya cambiada y rol ADMIN.
//   GET  /                          lista de usuarios
//   POST /                          alta (devuelve la contraseña temporal una sola vez)
//   POST /:id/desactivar            baja (corta sus sesiones); no se puede uno mismo
//   POST /:id/reactivar             vuelve a habilitar
//   POST /:id/blanquear-password    contraseña temporal nueva + cambio obligatorio + cierra sesiones
import { Router } from 'express';
import * as ctrl from '../controllers/usuariosController.js';
import { exigirRol, protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { crearUsuarioSchema } from '../validators/usuariosValidator.js';
import { idSchema } from '../validators/comun.js';

export const usuariosRouter = Router();

usuariosRouter.use(protegido, exigirRol('ADMIN'));

usuariosRouter.get('/', ctrl.listar);
usuariosRouter.post('/', validar(crearUsuarioSchema), ctrl.crear);
usuariosRouter.post('/:id/desactivar', validar(idSchema, 'params'), ctrl.desactivar);
usuariosRouter.post('/:id/reactivar', validar(idSchema, 'params'), ctrl.reactivar);
usuariosRouter.post('/:id/blanquear-password', validar(idSchema, 'params'), ctrl.blanquearPassword);
