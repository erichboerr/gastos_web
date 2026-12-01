// Router raíz de la API: acá se montan los routers de cada módulo, bajo /api.
import { Router } from 'express';
import { healthRouter } from './health.js';
import { crearAuthRouter } from './auth.js';
import { usuariosRouter } from './usuarios.js';
import { categoriasRouter } from './categorias.js';
import { comerciosRouter } from './comercios.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', crearAuthRouter());
apiRouter.use('/usuarios', usuariosRouter);
apiRouter.use('/categorias', categoriasRouter);
apiRouter.use('/comercios', comerciosRouter);
