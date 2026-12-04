// Lógica de gestión de usuarios (solo ADMIN). Las contraseñas temporales se devuelven una única vez.
import bcrypt from 'bcrypt';
import { UniqueConstraintError, fn, col } from 'sequelize';
import { config } from '../config/env.js';
import { sequelize } from '../db/sequelize.js';
import { Usuario } from '../models/index.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { generarPasswordTemporal } from '../utils/passwords.js';
import { revocarTodos } from './tokenService.js';

// Lo que el ADMIN ve de cada usuario: nada de hash ni de tokens
const vista = (u) => ({
  id: u.id,
  username: u.username,
  nombre: u.nombre,
  rol: u.rol,
  activo: u.activo,
  debeCambiarPassword: u.debeCambiarPassword,
  createdAt: u.createdAt,
});

async function buscarOFallar(id) {
  const usuario = await Usuario.findByPk(id);
  if (!usuario) throw noEncontrado('Usuario no encontrado');
  return usuario;
}

export async function listar() {
  // lower(): el orden no debe depender de la colación de la base (con "C", las mayúsculas irían primero)
  const usuarios = await Usuario.findAll({ order: [[fn('lower', col('nombre')), 'ASC'], ['id', 'ASC']] });
  return usuarios.map(vista);
}

export async function crear({ username, nombre }) {
  const passwordTemporal = generarPasswordTemporal();
  try {
    const usuario = await Usuario.create({
      username,
      nombre,
      rol: 'USUARIO',
      passwordHash: await bcrypt.hash(passwordTemporal, config.auth.rondasBcrypt),
      debeCambiarPassword: true,
    });
    return { usuario: vista(usuario), passwordTemporal };
  } catch (err) {
    // La base es la que garantiza la unicidad (también ante dos altas simultáneas)
    if (err instanceof UniqueConstraintError) {
      throw conflicto('Ya existe un usuario con ese nombre de usuario', 'USERNAME_EXISTENTE');
    }
    throw err;
  }
}

// Desactivar corta además todas sus sesiones. Es idempotente: desactivar uno ya inactivo no falla.
export async function desactivar(id, adminId) {
  if (id === adminId) {
    throw conflicto('No podés desactivarte a vos mismo', 'NO_PUEDE_DESACTIVARSE');
  }
  const usuario = await buscarOFallar(id);
  await sequelize.transaction(async (t) => {
    await usuario.update({ activo: false }, { transaction: t });
    await revocarTodos(usuario.id, t);
  });
  return vista(usuario);
}

export async function reactivar(id) {
  const usuario = await buscarOFallar(id);
  await usuario.update({ activo: true });
  return vista(usuario);
}

// Deja una contraseña temporal nueva, obliga a cambiarla y cierra todas las sesiones del usuario
export async function blanquearPassword(id) {
  const usuario = await buscarOFallar(id);
  const passwordTemporal = generarPasswordTemporal();
  const passwordHash = await bcrypt.hash(passwordTemporal, config.auth.rondasBcrypt);
  await sequelize.transaction(async (t) => {
    await usuario.update({ passwordHash, debeCambiarPassword: true }, { transaction: t });
    await revocarTodos(usuario.id, t);
  });
  return { usuario: vista(usuario), passwordTemporal };
}
