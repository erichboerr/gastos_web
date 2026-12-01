// Punto de entrada: verifica la base, abre el puerto y cierra limpio al recibir una señal.
import { config } from './config/env.js';
import { logger } from './config/logger.js';
import { sequelize } from './db/sequelize.js';
import { crearApp } from './app.js';

try {
  await sequelize.authenticate();
} catch (err) {
  logger.error(`No se pudo conectar a la base: ${err.message}`);
  process.exit(1);
}

const servidor = crearApp().listen(config.puerto, () => {
  logger.info(`API escuchando en el puerto ${config.puerto} (${config.entorno})`);
});

// Cierre ordenado: deja de aceptar peticiones y libera las conexiones a la base
async function cerrar() {
  servidor.close(async () => {
    await sequelize.close();
    process.exit(0);
  });
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
