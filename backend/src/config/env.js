// Configuración central: lee las variables de entorno una sola vez y las expone validadas.
// El resto del código importa `config` y nunca toca process.env directamente.
import 'dotenv/config';
import path from 'node:path';

const esTest = process.env.NODE_ENV === 'test';

// Falla al arrancar si falta una variable obligatoria (mejor que fallar a mitad de una petición)
function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre} (ver .env.example)`);
  return valor;
}

// Valida el secreto JWT: uno corto o de ejemplo debilita todas las sesiones
if (!esTest) {
  const secreto = requerida('JWT_SECRET');
  if (secreto.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
}

export const config = {
  entorno: process.env.NODE_ENV || 'development',
  esTest,
  puerto: Number(process.env.PORT) || 3000,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    puerto: Number(process.env.DB_PORT) || 5432,
    usuario: requerida('DB_USER'),
    password: requerida('DB_PASSWORD'),
    // En tests se usa siempre la base de pruebas, para no tocar la real
    nombre: esTest ? requerida('DB_NAME_TEST') : requerida('DB_NAME'),
  },
  // Reverso de proxy: poner TRUST_PROXY=true en producción (Nginx) para que el rate limit
  // vea la IP real del cliente y no la del proxy
  trustProxy: process.env.TRUST_PROXY === 'true',
  auth: {
    // En tests se usa un secreto fijo si no hay uno configurado; en cualquier otro entorno es obligatorio
    jwtSecreto: esTest
      ? (process.env.JWT_SECRET || 'secreto-solo-para-tests-no-usar-en-produccion')
      : requerida('JWT_SECRET'),
    accessExpira: process.env.JWT_ACCESS_EXPIRA || '15m',
    refreshDias: Number(process.env.REFRESH_DIAS) || 7,
    // true cuando se sirve por HTTPS (la cookie solo viaja cifrada). En LAN con HTTP queda en false
    cookieSegura: process.env.COOKIE_SECURE === 'true',
    // Costo de bcrypt: 12 en uso real; 4 en tests para que no tarden
    rondasBcrypt: esTest ? 4 : (Number(process.env.BCRYPT_RONDAS) || 12),
    // Intentos de login FALLIDOS permitidos por IP en cada ventana de 15 minutos
    loginMaxFallos: Number(process.env.LOGIN_MAX_FALLOS) || (esTest ? 1000 : 10),
  },
  // Respaldos (pg_dump / pg_restore desde la API, solo ADMIN)
  respaldos: {
    // Carpeta donde se guardan los archivos. Relativa al directorio desde donde se arranca el backend;
    // en producción conviene una ruta absoluta fuera de la aplicación (ej.: /var/backups/gastos_web)
    carpeta: path.resolve(process.env.BACKUP_DIR || 'backups'),
    // Cuántos días (archivos diarios) se conservan; los más viejos se borran solos
    dias: Math.max(1, Math.floor(Number(process.env.BACKUP_DIAS)) || 10),
    // Carpeta de pg_dump y pg_restore. Vacía = están en el PATH del sistema
    carpetaPg: process.env.PG_BIN_DIR || '',
    // Backup automático a las 00:00 (y al arrancar si faltaba el del día). Nunca en tests
    automatico: process.env.BACKUP_AUTOMATICO !== 'false' && !esTest,
  },
  admin: {
    username: process.env.ADMIN_USERNAME || 'erich',
    nombre: process.env.ADMIN_NOMBRE || 'Erich',
    passwordTemporal: process.env.ADMIN_PASSWORD_TEMPORAL || '',
  },
};
