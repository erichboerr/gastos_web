// Configuración central: lee las variables de entorno una sola vez y las expone validadas.
// El resto del código importa `config` y nunca toca process.env directamente.
import 'dotenv/config';

const esTest = process.env.NODE_ENV === 'test';

// Falla al arrancar si falta una variable obligatoria (mejor que fallar a mitad de una petición)
function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre} (ver .env.example)`);
  return valor;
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
  admin: {
    username: process.env.ADMIN_USERNAME || 'erich',
    nombre: process.env.ADMIN_NOMBRE || 'Erich',
    passwordTemporal: process.env.ADMIN_PASSWORD_TEMPORAL || '',
  },
};
