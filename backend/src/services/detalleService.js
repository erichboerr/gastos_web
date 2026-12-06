// Detalle de una tarjeta: las filas de un resumen (compras y cuotas, más pagos) con su consumo, pagos y saldo.
// Toda consulta se filtra por el usuario de la sesión: una tarjeta o resumen ajeno responde 404.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { noEncontrado } from '../utils/errores.js';
import { resumenPropio, resumenQueCierraEn } from './periodosService.js';
import { buscarPropia } from './tarjetasService.js';

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

// Tipo de fila:
//   PAGO_UNICO — compra de una sola cuota
//   CUOTA      — "n de N" (nroCuota de totalCuotas), con el monto de esa cuota
//   PAGO       — pago del resumen
// Los montos de crédito pueden ser negativos (devoluciones).
export async function detalleDeTarjeta(tarjetaId, usuarioId, { mes, resumenId }) {
  const tarjeta = await buscarPropia(tarjetaId, usuarioId);

  let resumen;
  if (resumenId !== undefined) {
    resumen = await resumenPropio(resumenId, usuarioId);
    if (!resumen || resumen.tarjetaId !== tarjeta.id) throw noEncontrado('Resumen no encontrado');
  } else {
    resumen = await resumenQueCierraEn(tarjeta.id, mes);
  }

  const base = { tarjeta: { id: tarjeta.id, nombre: tarjeta.nombre, marca: tarjeta.marca } };
  // Sin resumen que cierre en ese mes no hay período que mostrar
  if (!resumen) {
    return {
      ...base, resumen: null, filas: [],
      totales: { consumos: '0.00', pagos: '0.00', saldo: '0.00' },
    };
  }

  const [cuotas, pagos] = await Promise.all([
    consultar(
      `SELECT c.nro_cuota, c.monto, e.id AS egreso_id, e.fecha, e.cuotas, e.nota,
              co.id AS comercio_id, co.nombre AS comercio,
              et.id AS etiqueta_id, et.nombre AS etiqueta_nombre, et.color AS etiqueta_color
         FROM cuota c
         JOIN egreso e ON e.id = c.egreso_id
         JOIN comercio co ON co.id = e.comercio_id
         LEFT JOIN etiqueta et ON et.id = e.etiqueta_id
        WHERE c.resumen_id = :resumenId`, { resumenId: resumen.id }),
    consultar(
      'SELECT id, fecha, monto, nota FROM pago WHERE resumen_id = :resumenId', { resumenId: resumen.id }),
  ]);

  const filas = [
    ...cuotas.map((c) => ({
      tipo: c.cuotas === 1 ? 'PAGO_UNICO' : 'CUOTA',
      fecha: c.fecha,
      comercio: { id: c.comercio_id, nombre: c.comercio },
      etiqueta: c.etiqueta_id ? { id: c.etiqueta_id, nombre: c.etiqueta_nombre, color: c.etiqueta_color } : null,
      nota: c.nota,
      monto: c.monto,
      nroCuota: c.nro_cuota,
      totalCuotas: c.cuotas,
      egresoId: c.egreso_id,
      pagoId: null,
      _orden: [c.fecha, 0, c.egreso_id, c.nro_cuota],
    })),
    ...pagos.map((p) => ({
      tipo: 'PAGO',
      fecha: p.fecha,
      comercio: null,
      etiqueta: null,
      nota: p.nota,
      monto: p.monto,
      nroCuota: null,
      totalCuotas: null,
      egresoId: null,
      pagoId: p.id,
      _orden: [p.fecha, 1, p.id, 0],
    })),
  ].sort((a, b) => (a._orden[0] < b._orden[0] ? -1 : a._orden[0] > b._orden[0] ? 1 : 0)
    || a._orden[1] - b._orden[1] || a._orden[2] - b._orden[2] || a._orden[3] - b._orden[3])
    .map(({ _orden, ...fila }) => fila);

  const suma = (lista) => lista.reduce((acum, f) => acum + aCentavos(f.monto), 0n);
  const consumos = suma(filas.filter((f) => f.tipo !== 'PAGO'));
  const pagado = suma(filas.filter((f) => f.tipo === 'PAGO'));
  return {
    ...base,
    resumen,
    filas: filas.map((f) => ({ ...f, monto: deCentavos(aCentavos(f.monto)) })),
    totales: { consumos: deCentavos(consumos), pagos: deCentavos(pagado), saldo: deCentavos(consumos - pagado) },
  };
}
