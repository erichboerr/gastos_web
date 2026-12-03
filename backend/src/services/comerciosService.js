// Lógica de comercios: catálogo COMPARTIDO ("qué es el gasto": COTO, MERCADO LIBRE, ABSA...).
//   Cualquier usuario puede crear uno (eligiendo una categoría existente).
//   Solo el ADMIN cambia nombre o categoría, da de baja, reactiva o borra.
import { Op, UniqueConstraintError, ForeignKeyConstraintError, fn, col } from 'sequelize';
import { Categoria, Comercio, Egreso } from '../models/index.js';
import { conflicto, datosInvalidos, noEncontrado } from '../utils/errores.js';
import { escaparLike, normalizarNombre } from '../utils/texto.js';

const INCLUIR_CATEGORIA = [{ model: Categoria, as: 'categoria' }];

// Lo que sale hacia el cliente: la categoría viene embebida para no obligar a un segundo pedido
const vista = (c) => ({
  id: c.id,
  nombre: c.nombre,
  habilitado: c.habilitado,
  categoria: c.categoria ? { id: c.categoria.id, nombre: c.categoria.nombre } : null,
});

const cargar = (id) => Comercio.findByPk(id, { include: INCLUIR_CATEGORIA });

async function buscarOFallar(id) {
  const comercio = await cargar(id);
  if (!comercio) throw noEncontrado('Comercio no encontrado');
  return comercio;
}

// Valida que la categoría exista: es un dato del cuerpo, por eso 400 y no 404
async function exigirCategoria(categoriaId) {
  if (!(await Categoria.findByPk(categoriaId))) {
    throw datosInvalidos('La categoría no existe', ['La categoría no existe']);
  }
}

const nombreRepetido = () =>
  conflicto('Ya existe un comercio con ese nombre', 'COMERCIO_EXISTENTE');

// `q` filtra por texto contenido en el nombre; los dados de baja solo los ve (si los pide) el ADMIN
export async function listar({ q, incluirBajas }, esAdmin) {
  const where = {};
  if (!(esAdmin && incluirBajas)) where.habilitado = true;
  if (q) where.nombre = { [Op.iLike]: `%${escaparLike(q)}%` };
  const comercios = await Comercio.findAll({
    where, include: INCLUIR_CATEGORIA, order: [[fn('lower', col('comercio.nombre')), 'ASC']],
  });
  return comercios.map(vista);
}

// Alta por cualquier usuario. Si el nombre ya existe NO se duplica ni se toca su categoría:
// se devuelve el existente (así, "cargar al vuelo" desde un egreso nunca falla por repetido).
// La categoría es opcional: sin ella el comercio queda «Sin categoría» hasta que el ADMIN se la asigne.
// Devuelve { comercio, creado }.
export async function crearOReutilizar({ nombre, categoriaId = null }) {
  const nombreNormal = normalizarNombre(nombre);

  const existente = await Comercio.findOne({ where: { nombre: nombreNormal }, include: INCLUIR_CATEGORIA });
  if (existente) return reutilizar(existente);

  if (categoriaId !== null) await exigirCategoria(categoriaId); // solo si se eligió una: debe existir
  try {
    const nuevo = await Comercio.create({ nombre: nombreNormal, categoriaId });
    return { comercio: vista(await cargar(nuevo.id)), creado: true };
  } catch (err) {
    // Dos altas simultáneas del mismo nombre: la que pierde recibe el comercio que ganó
    if (err instanceof UniqueConstraintError) {
      return reutilizar(await Comercio.findOne({ where: { nombre: nombreNormal }, include: INCLUIR_CATEGORIA }));
    }
    throw err;
  }
}

// Un comercio dado de baja no se puede usar: hay que pedirle al ADMIN que lo reactive
function reutilizar(comercio) {
  if (!comercio.habilitado) {
    throw conflicto('Ese comercio está dado de baja: pedile al administrador que lo reactive', 'COMERCIO_DE_BAJA');
  }
  return { comercio: vista(comercio), creado: false };
}

// Para quien registra un gasto: el comercio debe existir y no estar de baja
export async function exigirComercioHabilitado(comercioId) {
  const comercio = await Comercio.findByPk(comercioId);
  if (!comercio) throw noEncontrado('Comercio no encontrado');
  if (!comercio.habilitado) {
    throw conflicto('Ese comercio está dado de baja: pedile al administrador que lo reactive', 'COMERCIO_DE_BAJA');
  }
}

export async function modificar(id, { nombre, categoriaId }) {
  const comercio = await buscarOFallar(id);
  if (categoriaId !== undefined) await exigirCategoria(categoriaId);
  try {
    await comercio.update({
      ...(nombre !== undefined && { nombre: normalizarNombre(nombre) }),
      ...(categoriaId !== undefined && { categoriaId }),
    });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw nombreRepetido();
    throw err;
  }
  return vista(await cargar(id));
}

// Baja y reactivación son idempotentes
export async function cambiarHabilitado(id, habilitado) {
  const comercio = await buscarOFallar(id);
  await comercio.update({ habilitado });
  return vista(await cargar(id));
}

// Un comercio con egresos nunca se borra (se perdería de qué era cada gasto): hay que darlo de baja
export async function eliminar(id) {
  const comercio = await buscarOFallar(id);
  const conEgresos = await Egreso.count({ where: { comercioId: id } });
  if (conEgresos > 0) {
    throw conflicto(`El comercio tiene ${conEgresos} egreso(s): no se puede borrar, dalo de baja`,
      'COMERCIO_CON_EGRESOS');
  }
  try {
    await comercio.destroy();
  } catch (err) {
    // Un egreso cargado justo en este instante: la clave foránea de la base lo impide igual
    if (err instanceof ForeignKeyConstraintError) {
      throw conflicto('El comercio tiene egresos: no se puede borrar, dalo de baja', 'COMERCIO_CON_EGRESOS');
    }
    throw err;
  }
}
