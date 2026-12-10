// Detalle de una tarjeta: las filas de un resumen (compras y cuotas, más pagos) con su consumo, pagos y saldo,
// y el consumo del resumen desglosado por categoría del comercio (`porCategoria`).
// Toda consulta se filtra por el usuario de la sesión: una tarjeta o resumen ajeno responde 404.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { noEncontrado } from '../utils/errores.js';
import { resumenPropio, resumenQueCierraEn } from './periodosService.js';
import { buscarPropia } from './tarjetasService.js';

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

// Nombre que se muestra cuando el comercio no tiene categoría asignada (mismo texto que en Estadísticas)
const SIN_CATEGORIA = 'Sin categoría';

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
      ...base, resumen: null, filas: [], porCategoria: [],
      totales: { consumos: '0.00', pagos: '0.00', saldo: '0.00' },
    };
  }

  const [cuotas, pagos] = await Promise.all([
    // La categoría sale con un LEFT JOIN: un comercio sin categoría igual aparece en el detalle
    consultar(
      `SELECT c.nro_cuota, c.monto, e.id AS egreso_id, e.fecha, e.cuotas, e.nota,
              co.id AS comercio_id, co.nombre AS comercio,
              cat.id AS categoria_id, cat.nombre AS categoria_nombre,
              et.id AS etiqueta_id, et.nombre AS etiqueta_nombre, et.color AS etiqueta_color
         FROM cuota c
         JOIN egreso e ON e.id = c.egreso_id
         JOIN comercio co ON co.id = e.comercio_id
         LEFT JOIN categoria cat ON cat.id = co.categoria_id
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
      // categoria.id es null cuando el comercio no tiene categoría (el frontend filtra por ese id)
      categoria: { id: c.categoria_id, nombre: c.categoria_nombre ?? SIN_CATEGORIA },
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
      categoria: null, // un pago no pertenece a ninguna categoría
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

  // Consumo del resumen por categoría, en centavos (clave = id de la categoría, o 'sin' si no tiene).
  // Solo cuentan las compras y cuotas: los pagos no tienen categoría. Las devoluciones restan.
  const categorias = new Map();
  for (const f of filas.filter((x) => x.tipo !== 'PAGO')) {
    const clave = f.categoria.id ?? 'sin';
    if (!categorias.has(clave)) categorias.set(clave, { categoriaId: f.categoria.id, nombre: f.categoria.nombre, total: 0n });
    categorias.get(clave).total += aCentavos(f.monto);
  }
  // De mayor a menor consumo; a igual importe, por nombre
  const porCategoria = [...categorias.values()]
    .sort((a, b) => (b.total > a.total ? 1 : b.total < a.total ? -1 : a.nombre.localeCompare(b.nombre, 'es')))
    .map((c) => ({
      categoriaId: c.categoriaId,
      nombre: c.nombre,
      total: deCentavos(c.total),
      // Porcentaje sobre el consumo del resumen (no es dinero: alcanza con el decimal de punto flotante)
      porcentaje: consumos === 0n ? '0.00' : ((Number(c.total) * 100) / Number(consumos)).toFixed(2),
    }));

  return {
    ...base,
    resumen,
    filas: filas.map((f) => ({ ...f, monto: deCentavos(aCentavos(f.monto)) })),
    porCategoria,
    totales: { consumos: deCentavos(consumos), pagos: deCentavos(pagado), saldo: deCentavos(consumos - pagado) },
  };
}
