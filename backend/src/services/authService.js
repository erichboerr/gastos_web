// Lógica de autenticación: login, renovación con rotación, logout y cambio de contraseña.
// Devuelve datos; las cookies y los códigos HTTP son cosa del controlador.
import bcrypt from 'bcrypt';
import { config } from '../config/env.js';
import { sequelize } from '../db/sequelize.js';
import { Usuario } from '../models/index.js';
import { auditar } from '../utils/auditoria.js';
import { datosInvalidos, noAutenticado } from '../utils/errores.js';
import {
  firmarAccessToken, emitirRefreshToken, buscarPorPlano, revocarTodos,
} from './tokenService.js';

// Hash de relleno: si el usuario no existe igual se hace un bcrypt.compare, para que responder
// "usuario inexistente" no sea más rápido que "contraseña incorrecta" (evita enumerar usuarios por tiempo)
const HASH_RELLENO = await bcrypt.hash('relleno-sin-uso', config.auth.rondasBcrypt);

// Lo único que sale hacia el cliente sobre un usuario
export const usuarioPublico = (u) => ({
  id: u.id,
  username: u.username,
  nombre: u.nombre,
  rol: u.rol,
  debeCambiarPassword: u.debeCambiarPassword,
});

// Arma la respuesta de una sesión recién abierta o renovada
async function abrirSesion(usuario, transaction) {
  const refresh = await emitirRefreshToken(usuario.id, transaction);
  return {
    usuario: usuarioPublico(usuario),
    accessToken: firmarAccessToken(usuario),
    refreshToken: refresh.plano,
    refreshRow: refresh.fila,
  };
}

// `contexto` ({ ip }) es solo para la auditoría
export async function login(username, password, contexto = {}) {
  const usuario = await Usuario.scope('conPassword').findOne({ where: { username } });
  const coincide = await bcrypt.compare(password, usuario?.passwordHash ?? HASH_RELLENO);

  // Mismo error para usuario inexistente, inactivo o contraseña mala: no se revela cuál fue
  // (al cliente; en el log de auditoría sí queda el motivo). Si el usuario no existe NO se registra lo que se
  // escribió: a veces la gente pega la contraseña en el campo de usuario y no debe quedar en ningún archivo.
  if (!usuario || !usuario.activo || !coincide) {
    auditar('LOGIN_FALLIDO', {
      ip: contexto.ip,
      username: usuario?.username ?? 'desconocido',
      motivo: !usuario ? 'usuario_inexistente' : !usuario.activo ? 'usuario_inactivo' : 'clave_incorrecta',
    });
    throw noAutenticado('Usuario o contraseña incorrectos', 'CREDENCIALES_INVALIDAS');
  }
  const { refreshRow, ...sesion } = await abrirSesion(usuario);
  auditar('LOGIN_OK', { ip: contexto.ip, usuarioId: usuario.id, username: usuario.username });
  return sesion;
}

// `contexto` ({ ip }) es solo para la auditoría
export async function refrescar(tokenPlano, contexto = {}) {
  const invalido = () => noAutenticado('Sesión no válida', 'REFRESH_INVALIDO');
  if (!tokenPlano) throw invalido();

  // La transacción devuelve un resultado en vez de lanzar: si lanzara, se desharía también la
  // revocación en cadena que hay que conservar cuando se detecta reutilización
  const resultado = await sequelize.transaction(async (t) => {
    // FOR UPDATE: dos renovaciones simultáneas con el mismo token se serializan
    const fila = await buscarPorPlano(tokenPlano, { transaction: t, lock: t.LOCK.UPDATE });
    if (!fila) return { error: invalido() };

    // Reutilización de un token ya rotado: puede ser un robo. Se cierran todas las sesiones del usuario
    if (fila.revokedAt) {
      await revocarTodos(fila.usuarioId, t);
      return { error: invalido(), reutilizadoPor: fila.usuarioId };
    }
    if (fila.expiresAt <= new Date()) return { error: invalido() };

    const usuario = await Usuario.findByPk(fila.usuarioId, { transaction: t });
    if (!usuario || !usuario.activo) return { error: invalido() };

    // Rotación: el token usado se revoca y apunta a su reemplazo
    const sesion = await abrirSesion(usuario, t);
    await fila.update({ revokedAt: new Date(), replacedBy: sesion.refreshRow.id }, { transaction: t });
    const { refreshRow, ...publica } = sesion;
    return { sesion: publica };
  });

  // Se audita fuera de la transacción: es lo único que tiene que quedar registrado aunque se rechace la renovación
  if (resultado.reutilizadoPor) {
    auditar('SESIONES_CERRADAS_POR_REUTILIZACION', { ip: contexto.ip, usuarioId: resultado.reutilizadoPor });
  }
  if (resultado.error) throw resultado.error;
  return resultado.sesion;
}

// Revoca el refresh token presentado. No falla si no existe: cerrar sesión siempre "funciona".
export async function logout(tokenPlano) {
  if (!tokenPlano) return;
  const fila = await buscarPorPlano(tokenPlano);
  if (fila && !fila.revokedAt) await fila.update({ revokedAt: new Date() });
}

// `contexto` ({ ip }) es solo para la auditoría
export async function cambiarPassword(usuarioId, passwordActual, passwordNueva, contexto = {}) {
  const usuario = await Usuario.scope('conPassword').findByPk(usuarioId);
  if (!(await bcrypt.compare(passwordActual, usuario.passwordHash))) {
    // 400 y no 401: un 401 haría que el frontend intente renovar la sesión en vez de mostrar el error
    throw datosInvalidos('La contraseña actual es incorrecta', ['La contraseña actual es incorrecta']);
  }
  if (passwordActual === passwordNueva) {
    throw datosInvalidos('La contraseña nueva debe ser distinta de la actual',
      ['La contraseña nueva debe ser distinta de la actual']);
  }
  const hash = await bcrypt.hash(passwordNueva, config.auth.rondasBcrypt);

  // Todo junto: nueva contraseña, fin de la obligación de cambiarla, cierre de las demás sesiones
  // (por si alguien más la conocía) y una sesión nueva para que el usuario siga adentro
  const sesion = await sequelize.transaction(async (t) => {
    await usuario.update({ passwordHash: hash, debeCambiarPassword: false }, { transaction: t });
    await revocarTodos(usuario.id, t);
    const { refreshRow, ...nueva } = await abrirSesion(usuario, t);
    return nueva;
  });
  auditar('PASSWORD_CAMBIADA', { ip: contexto.ip, usuarioId: usuario.id, username: usuario.username });
  return sesion;
}
