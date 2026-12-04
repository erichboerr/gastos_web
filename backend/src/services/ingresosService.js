// Ingresos: propios de cada usuario (sueldos, extras...). Toda consulta se filtra por el usuario de la
// sesión: un ingreso ajeno responde 404, también para el ADMIN.
import { Op } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Ingreso } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { noEncontrado } from '../utils/errores.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { normalizarNombre } from '../utils/texto.js';

const vista = (i) => ({ id: i.id, fecha: i.fecha, tipo: i.tipo, monto: i.monto });

async function buscarOFallar(id, usuarioId) {
  const ingreso = await Ingreso.findOne({ where: { id, usuarioId } });
  if (!ingreso) throw noEncontrado('Ingreso no encontrado');
  return ingreso;
}

// El tipo se guarda normalizado (mayúsculas, sin espacios de más), igual que el resto de los textos
export async function crear(usuarioId, { fecha, tipo, monto }) {
  const ingreso = await Ingreso.create({ usuarioId, fecha, tipo: normalizarNombre(tipo), monto });
  return vista(await ingreso.reload());
}

export async function obtener(id, usuarioId) {
  return vista(await buscarOFallar(id, usuarioId));
}

export async function modificar(id, usuarioId, cambios) {
  const ingreso = await buscarOFallar(id, usuarioId);
  await ingreso.update({
    ...cambios,
    ...(cambios.tipo !== undefined && { tipo: normalizarNombre(cambios.tipo) }),
  });
  return vista(await ingreso.reload());
}

export async function eliminar(id, usuarioId) {
  const ingreso = await buscarOFallar(id, usuarioId);
  await ingreso.destroy();
}

// Ingresos de un mes calendario (por fecha) con su total exacto. `mes` llega normalizado ('2026-11-01').
export async function listarMes(usuarioId, { mes }) {
  const desde = `${mesDeFecha(mes)}-01`;
  const hasta = `${sumarMeses(mesDeFecha(mes), 1)}-01`; // exclusivo
  const ingresos = await Ingreso.findAll({
    where: { usuarioId, fecha: { [Op.gte]: desde, [Op.lt]: hasta } },
    order: [['fecha', 'ASC'], ['id', 'ASC']],
  });
  const total = ingresos.reduce((acum, i) => acum + aCentavos(i.monto), 0n);
  return { mes: desde, ingresos: ingresos.map(vista), total: deCentavos(total) };
}

// Tipos que el usuario ya usó, del más frecuente al menos, para sugerirlos en el formulario
export async function tiposUsados(usuarioId) {
  const [filas] = await sequelize.query(
    `SELECT tipo FROM ingreso WHERE usuario_id = :usuarioId
      GROUP BY tipo ORDER BY COUNT(*) DESC, tipo ASC`,
    { replacements: { usuarioId } });
  return filas.map((f) => f.tipo);
}
