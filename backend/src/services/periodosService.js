// Períodos de las tarjetas: LA ÚNICA fuente de verdad sobre qué fechas cubre cada resumen.
// (En la app Java esta lógica estaba repetida en tres lugares y se desincronizaba.)
//
// Regla: un resumen cubre desde el día siguiente al cierre del resumen anterior de la MISMA tarjeta
// (o desde el día 1 de su mes si es el primero) hasta su fecha de cierre, inclusive.
// El cálculo lo hace la vista v_resumen de la base; acá solo se consulta.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';

// Convierte una fila de v_resumen al formato de la API (fechas como texto 'YYYY-MM-DD')
export const resumenDeFila = (f) => ({
  id: f.id,
  tarjetaId: f.tarjeta_id,
  mes: f.mes,
  fechaDesde: f.fecha_desde,
  fechaCierre: f.fecha_cierre,
  fechaVencimiento: f.fecha_vencimiento,
});

// Resumen (con su período) de una tarjeta del usuario, o null. `usuarioId` asegura que la tarjeta sea suya.
export async function resumenPropio(id, usuarioId) {
  const [fila] = await sequelize.query(
    `SELECT v.* FROM v_resumen v JOIN tarjeta t ON t.id = v.tarjeta_id
      WHERE v.id = :id AND t.usuario_id = :usuarioId`,
    { replacements: { id, usuarioId }, type: QueryTypes.SELECT });
  return fila ? resumenDeFila(fila) : null;
}

// Período de un resumen: { fechaDesde, fechaHasta } (ambos inclusivos), o null si no existe
export async function periodoDeResumen(resumenId) {
  const [fila] = await sequelize.query(
    'SELECT fecha_desde, fecha_cierre FROM v_resumen WHERE id = :resumenId',
    { replacements: { resumenId }, type: QueryTypes.SELECT });
  return fila ? { fechaDesde: fila.fecha_desde, fechaHasta: fila.fecha_cierre } : null;
}

// Resumen de la tarjeta cuyo período contiene la fecha, o null si ninguno (compra "sin resumen").
// Es el que usará la imputación de la cuota 1 de cada compra.
export async function resumenQueContiene(tarjetaId, fecha, { transaction } = {}) {
  const [fila] = await sequelize.query(
    `SELECT * FROM v_resumen
      WHERE tarjeta_id = :tarjetaId AND fecha_desde <= :fecha AND :fecha <= fecha_cierre`,
    { replacements: { tarjetaId, fecha }, type: QueryTypes.SELECT, transaction });
  return fila ? resumenDeFila(fila) : null;
}

// Resúmenes de una tarjeta con su período, del más nuevo al más viejo. `anio` filtra por año del cierre.
export async function resumenesDeTarjeta(tarjetaId, { anio } = {}, { transaction } = {}) {
  const filas = await sequelize.query(
    `SELECT * FROM v_resumen
      WHERE tarjeta_id = :tarjetaId
        AND (CAST(:anio AS INT) IS NULL OR EXTRACT(YEAR FROM fecha_cierre) = :anio)
      ORDER BY fecha_cierre DESC`,
    { replacements: { tarjetaId, anio: anio ?? null }, type: QueryTypes.SELECT, transaction });
  return filas.map(resumenDeFila);
}

// Versión en memoria de resumenQueContiene, para procesar muchas compras con UNA sola consulta de
// resúmenes. Usa la misma regla (período inclusivo en ambos extremos) sobre los períodos que ya calculó
// la vista; los tests verifican que ambas versiones coinciden.
export function resumenQueContieneEn(resumenes, fecha) {
  return resumenes.find((r) => r.fechaDesde <= fecha && fecha <= r.fechaCierre) ?? null;
}

// Resumen de la tarjeta cuyo CIERRE cae en el mes calendario dado ('2026-11-01'), o null. Si hubiera dos
// en el mismo mes, el más reciente. Es el "período que se está consumiendo" en ese mes.
export async function resumenQueCierraEn(tarjetaId, mes) {
  const [fila] = await sequelize.query(
    `SELECT * FROM v_resumen
      WHERE tarjeta_id = :tarjetaId
        AND fecha_cierre >= :mes::date AND fecha_cierre < (:mes::date + INTERVAL '1 month')
      ORDER BY fecha_cierre DESC LIMIT 1`,
    { replacements: { tarjetaId, mes }, type: QueryTypes.SELECT });
  return fila ? resumenDeFila(fila) : null;
}
