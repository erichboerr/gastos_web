// Construye la aplicación Express (sin abrir el puerto, para poder probarla con supertest-like).
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import { config } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { errorHandler, rutaNoEncontrada } from './middlewares/errorHandler.js';

export function crearApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  if (!config.esTest) app.use(morgan('dev'));

  app.use('/api', apiRouter);

  app.use(rutaNoEncontrada);
  app.use(errorHandler);
  return app;
}
