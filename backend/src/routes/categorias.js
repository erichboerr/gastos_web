// Rutas /api/categorias — catálogo compartido.
//   GET    /      cualquier usuario con sesión
//   POST   /      solo ADMIN: alta
//   PATCH  /:id   solo ADMIN: renombrar
//   DELETE /:id   solo ADMIN: borrar (si no tiene comercios asignados)
import { Router } from 'express';
import * as ctrl from '../controllers/categoriasController.js';
import { exigirRol, protegido } from '../middlewares/autenticar.js';
import { validar } from '../middlewares/validar.js';
import { categoriaSchema } from '../validators/catalogoValidator.js';
import { idSchema } from '../validators/usuariosValidator.js';

export const categoriasRouter = Router();
const soloAdmin = exigirRol('ADMIN');

categoriasRouter.use(protegido);

categoriasRouter.get('/', ctrl.listar);
categoriasRouter.post('/', soloAdmin, validar(categoriaSchema), ctrl.crear);
categoriasRouter.patch('/:id', soloAdmin, validar(idSchema, 'params'), validar(categoriaSchema), ctrl.renombrar);
categoriasRouter.delete('/:id', soloAdmin, validar(idSchema, 'params'), ctrl.eliminar);
