// Router raíz de la API: acá se montan los routers de cada módulo, bajo /api.
import { Router } from 'express';
import { healthRouter } from './health.js';
import { crearAuthRouter } from './auth.js';
import { usuariosRouter } from './usuarios.js';
import { categoriasRouter } from './categorias.js';
import { comerciosRouter } from './comercios.js';
import { tarjetasRouter } from './tarjetas.js';
import { resumenesRouter } from './resumenes.js';
import { egresosRouter } from './egresos.js';
import { pagosRouter } from './pagos.js';
import { ingresosRouter } from './ingresos.js';
import { dashboardRouter } from './dashboard.js';
import { estadisticasRouter } from './estadisticas.js';
import { respaldosRouter } from './respaldos.js';
import { etiquetasRouter } from './etiquetas.js';
import { cajasRouter } from './cajas.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', crearAuthRouter());
apiRouter.use('/usuarios', usuariosRouter);
apiRouter.use('/categorias', categoriasRouter);
apiRouter.use('/comercios', comerciosRouter);
apiRouter.use('/tarjetas', tarjetasRouter);
apiRouter.use('/resumenes', resumenesRouter);
apiRouter.use('/egresos', egresosRouter);
apiRouter.use('/pagos', pagosRouter);
apiRouter.use('/ingresos', ingresosRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/estadisticas', estadisticasRouter);
apiRouter.use('/respaldos', respaldosRouter);
apiRouter.use('/etiquetas', etiquetasRouter);
apiRouter.use('/cajas', cajasRouter);
