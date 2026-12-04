// Lógica de categorías: catálogo COMPARTIDO por todos los usuarios. Solo el ADMIN las modifica.
import { UniqueConstraintError, fn, col } from 'sequelize';
import { Categoria, Comercio } from '../models/index.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { normalizarNombre } from '../utils/texto.js';

const vista = (c) => ({ id: c.id, nombre: c.nombre });

async function buscarOFallar(id) {
  const categoria = await Categoria.findByPk(id);
  if (!categoria) throw noEncontrado('Categoría no encontrada');
  return categoria;
}

const yaExiste = () => conflicto('Ya existe una categoría con ese nombre', 'CATEGORIA_EXISTENTE');

export async function listar() {
  // lower(): el orden no depende de la colación de la base
  const categorias = await Categoria.findAll({ order: [[fn('lower', col('nombre')), 'ASC']] });
  return categorias.map(vista);
}

export async function crear({ nombre }) {
  try {
    return vista(await Categoria.create({ nombre: normalizarNombre(nombre) }));
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
}

export async function renombrar(id, { nombre }) {
  const categoria = await buscarOFallar(id);
  try {
    await categoria.update({ nombre: normalizarNombre(nombre) });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw yaExiste();
    throw err;
  }
  return vista(categoria);
}

// Una categoría con comercios asignados no se borra: dejaría comercios (y estadística) sin categoría
export async function eliminar(id) {
  const categoria = await buscarOFallar(id);
  const enUso = await Comercio.count({ where: { categoriaId: id } });
  if (enUso > 0) {
    throw conflicto(`La categoría tiene ${enUso} comercio(s) asignado(s): reasignalos antes de borrarla`,
      'CATEGORIA_EN_USO');
  }
  await categoria.destroy();
}
