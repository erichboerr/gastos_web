// Crea el primer usuario ADMIN (Erich). Es idempotente: si el username ya existe, no hace nada.
//   npm run seed:admin
// La contraseña sale de ADMIN_PASSWORD_TEMPORAL; si está vacía se genera una y se muestra una sola vez.
// El usuario queda con debe_cambiar_password = true: tiene que cambiarla al primer ingreso.
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { config } from '../config/env.js';
import { sequelize } from '../db/sequelize.js';
import { Usuario } from '../models/index.js';

const RONDAS_BCRYPT = 12;

// Devuelve { creado, passwordGenerada }. `datos` permite inyectar valores en los tests.
export async function crearAdminInicial(datos = config.admin) {
  const existente = await Usuario.findOne({ where: { username: datos.username } });
  if (existente) return { creado: false, usuario: existente };

  // Sin contraseña configurada se genera una aleatoria (hex de 16 bytes)
  const passwordGenerada = datos.passwordTemporal ? null : randomBytes(16).toString('hex');
  const password = datos.passwordTemporal || passwordGenerada;

  const usuario = await Usuario.create({
    username: datos.username,
    nombre: datos.nombre,
    passwordHash: await bcrypt.hash(password, RONDAS_BCRYPT),
    rol: 'ADMIN',
    debeCambiarPassword: true,
  });
  return { creado: true, usuario, passwordGenerada };
}

// --- Ejecución por línea de comandos ---
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { creado, usuario, passwordGenerada } = await crearAdminInicial();
    if (!creado) {
      console.log(`El usuario "${usuario.username}" ya existe: no se hizo nada.`);
    } else {
      console.log(`ADMIN "${usuario.username}" creado.`);
      if (passwordGenerada) console.log(`Contraseña temporal (guardala ahora, no se vuelve a mostrar): ${passwordGenerada}`);
      console.log('Deberá cambiarla en su primer ingreso.');
    }
  } catch (err) {
    console.error('No se pudo crear el ADMIN:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}
