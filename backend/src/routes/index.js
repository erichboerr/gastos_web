// Router raíz de la API: acá se montan los routers de cada módulo, bajo /api.
import { Router } from 'express';
import { healthRouter } from './health.js';
import { crearAuthRouter } from './auth.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', crearAuthRouter());
