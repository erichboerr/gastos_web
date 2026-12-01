// Lógica de tarjetas de crédito. Cada tarjeta es de un usuario: TODA consulta filtra por el usuario
// de la sesión, y una tarjeta ajena responde 404 (igual que una inexistente, para no revelar que existe).
import { UniqueConstraintError, fn, col } from 'sequelize';
import { Tarjeta } from '../models/index.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { normalizarNombre } from '../utils/texto.js';

const vista = (t) => ({ id: t.id, nombre: t.nombre, marca: t.marca, habilitado: t.habilitado });

// Busca una tarjeta del usuario o responde 404. La usan también otros servicios (resúmenes, egresos...).
export async function buscarPropia(id, usuarioId) {
  const tarjeta = await Tarjeta.findOne({ where: { id, usuarioId } });
  if (!tarjeta) throw noEncontrado('Tarjeta no encontrada');
  return tarjeta;
}

// Nombre y marca quedan en mayúsculas; una marca vacía se guarda como NULL
const limpiarMarca = (marca) => (marca ? normalizarNombre(marca) : null);

// El nombre es único por usuario. Si choca con una dada de baja, se avisa que puede reactivarla.
async function errorDeNombreRepetido(usuarioId, nombre) {
  const existente = await Tarjeta.findOne({ where: { usuarioId, nombre } });
  if (existente && !existente.habilitado) {
    return conflicto('Ya tenés una tarjeta con ese nombre dada de baja: podés reactivarla', 'TARJETA_DE_BAJA');
  }
  return conflicto('Ya tenés una tarjeta con ese nombre', 'TARJETA_EXISTENTE');
}

export async function listar(usuarioId, { incluirBajas } = {}) {
  const where = { usuarioId };
  if (!incluirBajas) where.habilitado = true;
  const tarjetas = await Tarjeta.findAll({ where, order: [[fn('lower', col('nombre')), 'ASC'], ['id', 'ASC']] });
  return tarjetas.map(vista);
}

export async function obtener(id, usuarioId) {
  return vista(await buscarPropia(id, usuarioId));
}

export async function crear(usuarioId, { nombre, marca }) {
  const nombreNormal = normalizarNombre(nombre);
  try {
    const tarjeta = await Tarjeta.create({ usuarioId, nombre: nombreNormal, marca: limpiarMarca(marca) });
    return vista(tarjeta);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, nombreNormal);
    throw err;
  }
}

export async function modificar(id, usuarioId, { nombre, marca }) {
  const tarjeta = await buscarPropia(id, usuarioId);
  const cambios = {};
  if (nombre !== undefined) cambios.nombre = normalizarNombre(nombre);
  if (marca !== undefined) cambios.marca = limpiarMarca(marca);
  try {
    await tarjeta.update(cambios);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, cambios.nombre);
    throw err;
  }
  return vista(tarjeta);
}

// Baja y reactivación son idempotentes. La baja no borra nada: la tarjeta y su historial se conservan.
export async function cambiarHabilitada(id, usuarioId, habilitado) {
  const tarjeta = await buscarPropia(id, usuarioId);
  await tarjeta.update({ habilitado });
  return vista(tarjeta);
}
