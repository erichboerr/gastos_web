// Punto de entrada: verifica la base, abre el puerto y cierra limpio al recibir una señal.
import { advertenciasDeConfiguracion } from './config/advertencias.js';
import { config } from './config/env.js';
import { logger } from './config/logger.js';
import { sequelize } from './db/sequelize.js';
import { crearApp } from './app.js';
import { detenerProgramador, iniciarProgramador } from './services/programadorRespaldos.js';

// En producción, avisa de configuraciones inseguras o descuidadas (solo advierte: no frena el arranque)
for (const aviso of advertenciasDeConfiguracion(config)) logger.warn(`CONFIGURACIÓN: ${aviso}`);

try {
  await sequelize.authenticate();
} catch (err) {
  logger.error(`No se pudo conectar a la base: ${err.message}`);
  process.exit(1);
}

const servidor = crearApp().listen(config.puerto, () => {
  logger.info(`API escuchando en el puerto ${config.puerto} (${config.entorno})`);
});

// Backup automático de las 00:00 (y al arrancar, si faltaba el de hoy); se desactiva con BACKUP_AUTOMATICO=false
if (config.respaldos.automatico) iniciarProgramador();

// Cierre ordenado: deja de aceptar peticiones y libera las conexiones a la base
async function cerrar() {
  detenerProgramador();
  servidor.close(async () => {
    await sequelize.close();
    process.exit(0);
  });
}
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
