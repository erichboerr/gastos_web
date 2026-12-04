// Utilidades compartidas por los tests de la API.
import bcrypt from 'bcrypt';
import { config } from '../src/config/env.js';
import { sequelize } from '../src/db/sequelize.js';
import { Usuario } from '../src/models/index.js';

// Abre la app en un puerto libre y devuelve { servidor, base }
export function levantar(app) {
  const servidor = app.listen(0);
  return { servidor, base: `http://127.0.0.1:${servidor.address().port}` };
}

// Petición HTTP real. `cookie` es el valor de refresh_token; `token` el access token.
export async function pedir(base, metodo, ruta, { cuerpo, token, cookie } = {}) {
  const headers = {};
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = `refresh_token=${cookie}`;
  const res = await fetch(`${base}${ruta}`, {
    method: metodo, headers, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await res.text();
  return { estado: res.status, cuerpo: texto ? JSON.parse(texto) : null, cabeceras: res.headers };
}

// Devuelve { valor, atributos } de la cookie refresh_token que puso la respuesta (o null)
export function cookieDe(res) {
  const linea = res.cabeceras.getSetCookie().find((c) => c.startsWith('refresh_token='));
  if (!linea) return null;
  const [par, ...atributos] = linea.split(';').map((p) => p.trim());
  return { valor: par.slice('refresh_token='.length), atributos };
}

// Crea un usuario con contraseña conocida
export async function crearUsuario({
  username = 'lorena', password = 'Clave1234', rol = 'USUARIO', debeCambiarPassword = false, activo = true,
} = {}) {
  return Usuario.create({
    username, nombre: username, rol, activo, debeCambiarPassword,
    passwordHash: await bcrypt.hash(password, config.auth.rondasBcrypt),
  });
}

// Vacía los datos entre tests (TRUNCATE ... CASCADE también limpia lo que depende de usuario)
export const limpiar = () =>
  sequelize.query('TRUNCATE usuario, categoria, comercio RESTART IDENTITY CASCADE');
