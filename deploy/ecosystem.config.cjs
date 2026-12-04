// Configuración de PM2 para el backend de gastos_web (solo producción).
// Es .cjs porque PM2 lee este archivo con CommonJS; el backend sigue siendo ES Modules.
// Uso (desde /opt/gastos_web/deploy): pm2 start ecosystem.config.cjs && pm2 save
module.exports = {
  apps: [
    {
      name: 'gastos-api',
      // Carpeta del backend en el servidor: ahí está el .env que lee dotenv al arrancar
      cwd: '/opt/gastos_web/backend',
      script: 'src/server.js',

      // Una sola instancia: el programador de backups (00:00) y el bloqueo de respaldos viven en memoria
      // del proceso, así que NO se debe correr en modo cluster
      instances: 1,
      exec_mode: 'fork',

      // Si se pasa de memoria (equipo de 4 GB compartido con PostgreSQL y Nginx), PM2 lo reinicia
      max_memory_restart: '300M',
      // Reinicia solo ante fallas, con una pausa para no entrar en un ciclo veloz
      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '20s',
      // Espera el cierre ordenado del servidor (cierra la conexión a la base) antes de forzarlo
      kill_timeout: 8000,

      // Variables fijas; las secretas (JWT_SECRET, DB_PASSWORD...) van en el .env, nunca acá
      env: { NODE_ENV: 'production' },

      // Logs en una carpeta propia; la rotación la hace logrotate (ver deploy/logrotate-gastos)
      out_file: '/var/log/gastos_web/api.log',
      error_file: '/var/log/gastos_web/api-error.log',
      merge_logs: true,
      time: true, // antepone fecha y hora a cada línea (incluye las de AUDITORIA)
    },
  ],
};
