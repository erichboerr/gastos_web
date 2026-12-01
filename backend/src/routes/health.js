// GET /api/health — para verificar que la API y la base responden (también lo usará PM2/Nginx).
import { Router } from 'express';
import { sequelize } from '../db/sequelize.js';

export const healthRouter = Router();

healthRouter.get('/', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ estado: 'ok', db: 'ok' });
  } catch {
    // La API vive pero no llega a la base: 503 para que el monitoreo lo detecte
    res.status(503).json({ estado: 'degradado', db: 'caida' });
  }
});
