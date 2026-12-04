// Ingresos: propios de cada usuario (sueldos, extras...). Toda consulta se filtra por el usuario de la
// sesión: un ingreso ajeno responde 404, también para el ADMIN.
import { Op } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { Etiqueta, Ingreso } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { noEncontrado } from '../utils/errores.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { normalizarNombre } from '../utils/texto.js';
import { exigirUsable as exigirEtiquetaUsable } from './etiquetasService.js';

// Etiqueta del ingreso (ej.: «LUCÍA»), o null si no tiene
const INCLUIR_ETIQUETA = [{ model: Etiqueta, as: 'etiqueta', attributes: ['id', 'nombre', 'color'] }];

const vista = (i) => ({
  id: i.id, fecha: i.fecha, tipo: i.tipo, monto: i.monto, etiqueta: i.etiqueta,
});

async function buscarOFallar(id, usuarioId) {
  const ingreso = await Ingreso.findOne({ where: { id, usuarioId }, include: INCLUIR_ETIQUETA });
  if (!ingreso) throw noEncontrado('Ingreso no encontrado');
  return ingreso;
}

// El tipo se guarda normalizado (mayúsculas, sin espacios de más), igual que el resto de los textos
export async function crear(usuarioId, { fecha, tipo, monto, etiquetaId }) {
  await exigirEtiquetaUsable(etiquetaId, usuarioId);
  const ingreso = await Ingreso.create({
    usuarioId, fecha, tipo: normalizarNombre(tipo), monto, etiquetaId: etiquetaId ?? null,
  });
  return vista(await buscarOFallar(ingreso.id, usuarioId));
}

export async function obtener(id, usuarioId) {
  return vista(await buscarOFallar(id, usuarioId));
}

export async function modificar(id, usuarioId, cambios) {
  const ingreso = await buscarOFallar(id, usuarioId);
  // Solo se valida la etiqueta si cambia: se puede quitar con null o corregir un ingreso viejo
  if (cambios.etiquetaId !== undefined && cambios.etiquetaId !== ingreso.etiquetaId) {
    await exigirEtiquetaUsable(cambios.etiquetaId, usuarioId);
  }
  await ingreso.update({
    ...cambios,
    ...(cambios.tipo !== undefined && { tipo: normalizarNombre(cambios.tipo) }),
  });
  return vista(await buscarOFallar(id, usuarioId));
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
    include: INCLUIR_ETIQUETA,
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
