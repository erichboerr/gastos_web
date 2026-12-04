// Construye la aplicación Express (sin abrir el puerto, para poder probarla con supertest-like).
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { config } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { mantenimiento } from './middlewares/mantenimiento.js';
import { errorHandler, rutaNoEncontrada } from './middlewares/errorHandler.js';

export function crearApp() {
  const app = express();

  if (config.trustProxy) app.set('trust proxy', 1);
  app.use(helmet());
  // credentials: true permite que el navegador envíe la cookie del refresh token
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  if (!config.esTest) app.use(morgan('dev'));

  // 503 mientras se restaura un backup (excepto /api/health)
  app.use('/api', mantenimiento, apiRouter);

  app.use(rutaNoEncontrada);
  app.use(errorHandler);
  return app;
}
