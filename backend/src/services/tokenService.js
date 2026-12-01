// Tokens de sesión.
//   Access token : JWT corto (15 min), viaja en el header Authorization. Lleva solo el id del usuario;
//                  el rol y el estado se leen de la base en cada petición, así una baja o un blanqueo
//                  de contraseña surten efecto de inmediato.
//   Refresh token: texto aleatorio opaco (no JWT). En la base se guarda solo su hash SHA-256, de modo
//                  que una filtración de la tabla no permite iniciar sesión. Rota en cada uso.
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { RefreshToken } from '../models/index.js';
import { noAutenticado } from '../utils/errores.js';

const hashear = (tokenPlano) => createHash('sha256').update(tokenPlano).digest('hex');

// ---------- Access token ----------

export function firmarAccessToken(usuario) {
  return jwt.sign({}, config.auth.jwtSecreto, {
    algorithm: 'HS256',
    subject: String(usuario.id),
    expiresIn: config.auth.accessExpira,
  });
}

// Devuelve el id de usuario. Distingue vencido de inválido para que el frontend sepa cuándo renovar.
export function verificarAccessToken(token) {
  try {
    const payload = jwt.verify(token, config.auth.jwtSecreto, { algorithms: ['HS256'] });
    return Number(payload.sub);
  } catch (err) {
    if (err.name === 'TokenExpiredError') throw noAutenticado('El token venció', 'TOKEN_EXPIRADO');
    throw noAutenticado('Token inválido', 'TOKEN_INVALIDO');
  }
}

// ---------- Refresh token ----------

// Crea un refresh token nuevo y devuelve { plano, fila }. El texto plano solo existe acá y en la cookie.
export async function emitirRefreshToken(usuarioId, transaction) {
  const plano = randomBytes(48).toString('base64url');
  const vence = new Date(Date.now() + config.auth.refreshDias * 24 * 60 * 60 * 1000);
  const fila = await RefreshToken.create(
    { usuarioId, tokenHash: hashear(plano), expiresAt: vence }, { transaction });
  return { plano, fila };
}

export const buscarPorPlano = (plano, opciones = {}) =>
  RefreshToken.findOne({ where: { tokenHash: hashear(plano) }, ...opciones });

// Revoca todos los refresh tokens vigentes de un usuario (cierra todas sus sesiones)
export const revocarTodos = (usuarioId, transaction) =>
  RefreshToken.update({ revokedAt: new Date() },
    { where: { usuarioId, revokedAt: null }, transaction });
