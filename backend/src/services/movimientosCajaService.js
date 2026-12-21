// Movimientos de una caja de ahorro: depósitos (ENTRADA) y retiros (SALIDA).
// Reglas:
//   · el monto es siempre positivo; el `sentido` dice si suma o resta al saldo
//   · el SALDO TOTAL de la caja nunca queda negativo: un retiro (o una edición o un borrado que lo provoque)
//     responde 409 SALDO_INSUFICIENTE
//   · una caja dada de baja es de solo lectura (409 CAJA_DE_BAJA al crear, editar o borrar)
//   · toda escritura corre en una transacción con la fila de la caja bloqueada (FOR UPDATE): dos pedidos
//     simultáneos sobre la misma caja se ejecutan de a uno y no pueden saltearse el control de saldo
// Toda consulta se filtra por el usuario de la sesión: una caja o un movimiento ajeno responde 404.
import { QueryTypes, Op } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { MovimientoCaja } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { mesDeFecha, sumarMeses } from '../utils/fechas.js';
import { normalizarNombre } from '../utils/texto.js';
import { buscarPropia, saldoEnCentavos } from './cajasService.js';

// Concepto por defecto cuando el cliente no manda uno
const CONCEPTO_POR_DEFECTO = { ENTRADA: 'DEPÓSITO', SALIDA: 'RETIRO' };

const consultar = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

// Forma pública del movimiento
const vista = (m) => ({
  id: m.id, sentido: m.sentido, fecha: m.fecha, concepto: m.concepto, monto: m.monto, nota: m.nota,
});

// Efecto de un movimiento sobre el saldo, en centavos: las entradas suman y las salidas restan
const efecto = (sentido, monto) => (sentido === 'ENTRADA' ? aCentavos(monto) : -aCentavos(monto));

// Corta con 409 si aplicar `delta` (centavos) dejaría el saldo por debajo de cero.
// Solo se controla cuando el cambio RESTA: así un dato viejo inconsistente nunca impide una corrección.
function exigirSaldoSuficiente(saldoActual, delta) {
  if (delta < 0n && saldoActual + delta < 0n) {
    throw conflicto(
      `Saldo insuficiente: la caja tiene $${deCentavos(saldoActual)} y el cambio descontaría $${deCentavos(-delta)}`,
      'SALDO_INSUFICIENTE');
  }
}

// Abre la transacción, bloquea la caja del usuario y exige que esté habilitada. Después ejecuta `trabajo`
// con (transacción, caja). Todo lo que escribe `trabajo` se confirma o se deshace junto.
async function conCajaBloqueada(cajaId, usuarioId, trabajo) {
  return sequelize.transaction(async (t) => {
    const caja = await buscarPropia(cajaId, usuarioId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!caja.habilitado) {
      throw conflicto('La caja está dada de baja: reactivala para modificar sus movimientos', 'CAJA_DE_BAJA');
    }
    return trabajo(t, caja);
  });
}

// Busca un movimiento de ESA caja y de ese usuario, o responde 404
async function buscarMovimiento(id, cajaId, usuarioId, opciones = {}) {
  const movimiento = await MovimientoCaja.findOne({ where: { id, cajaId, usuarioId }, ...opciones });
  if (!movimiento) throw noEncontrado('Movimiento no encontrado');
  return movimiento;
}

export async function crear(usuarioId, cajaId, { sentido, fecha, concepto, monto, nota }) {
  return conCajaBloqueada(cajaId, usuarioId, async (t) => {
    exigirSaldoSuficiente(await saldoEnCentavos(cajaId, { transaction: t }), efecto(sentido, monto));
    const movimiento = await MovimientoCaja.create({
      usuarioId, cajaId, sentido, fecha, monto,
      concepto: normalizarNombre(concepto ?? CONCEPTO_POR_DEFECTO[sentido]),
      nota: nota || null,
    }, { transaction: t });
    return vista(await movimiento.reload({ transaction: t }));
  });
}

export async function obtener(id, cajaId, usuarioId) {
  return vista(await buscarMovimiento(id, cajaId, usuarioId));
}

export async function modificar(id, cajaId, usuarioId, cambios) {
  return conCajaBloqueada(cajaId, usuarioId, async (t) => {
    const actual = await buscarMovimiento(id, cajaId, usuarioId, { transaction: t });
    // Cambio neto sobre el saldo: lo que el movimiento va a valer menos lo que valía
    const nuevo = efecto(cambios.sentido ?? actual.sentido, cambios.monto ?? actual.monto);
    exigirSaldoSuficiente(await saldoEnCentavos(cajaId, { transaction: t }), nuevo - efecto(actual.sentido, actual.monto));
    await actual.update({
      ...cambios,
      ...(cambios.concepto !== undefined && { concepto: normalizarNombre(cambios.concepto) }),
      ...(cambios.nota !== undefined && { nota: cambios.nota || null }),
    }, { transaction: t });
    return vista(await actual.reload({ transaction: t }));
  });
}

// Borrar una entrada también resta saldo: se controla igual que un retiro
export async function eliminar(id, cajaId, usuarioId) {
  await conCajaBloqueada(cajaId, usuarioId, async (t) => {
    const actual = await buscarMovimiento(id, cajaId, usuarioId, { transaction: t });
    exigirSaldoSuficiente(await saldoEnCentavos(cajaId, { transaction: t }), -efecto(actual.sentido, actual.monto));
    await actual.destroy({ transaction: t });
  });
}

// Movimientos de un mes calendario (por fecha) con el resumen del mes. Una caja de baja también se puede
// consultar. `mes` llega normalizado ('2026-12-01'). Devuelve:
//   saldoAnterior = lo acumulado antes del mes · entradas / salidas = totales del mes
//   saldoFinal    = saldoAnterior + entradas − salidas (saldo al cierre de ese mes)
//   saldoActual   = saldo de hoy, con todos los movimientos (cualquier fecha)
// Todo se suma en la base y se combina en centavos, nunca con float.
export async function listarMes(usuarioId, cajaId, { mes }) {
  const caja = await buscarPropia(cajaId, usuarioId);
  const desde = `${mesDeFecha(mes)}-01`;
  const hasta = `${sumarMeses(mesDeFecha(mes), 1)}-01`; // exclusivo

  const [[totales], movimientos] = await Promise.all([
    consultar(
      `SELECT COALESCE(SUM(CASE WHEN sentido = 'ENTRADA' THEN monto ELSE -monto END)
                       FILTER (WHERE fecha < :desde), 0) AS anterior,
              COALESCE(SUM(monto) FILTER (WHERE sentido = 'ENTRADA' AND fecha >= :desde AND fecha < :hasta), 0) AS entradas,
              COALESCE(SUM(monto) FILTER (WHERE sentido = 'SALIDA'  AND fecha >= :desde AND fecha < :hasta), 0) AS salidas,
              COALESCE(SUM(CASE WHEN sentido = 'ENTRADA' THEN monto ELSE -monto END), 0) AS actual
         FROM movimiento_caja
        WHERE caja_id = :cajaId AND usuario_id = :usuarioId`,
      { cajaId: caja.id, usuarioId, desde, hasta }),
    MovimientoCaja.findAll({
      where: { cajaId: caja.id, usuarioId, fecha: { [Op.gte]: desde, [Op.lt]: hasta } },
      order: [['fecha', 'ASC'], ['id', 'ASC']],
    }),
  ]);

  const anterior = aCentavos(totales.anterior);
  const entradas = aCentavos(totales.entradas);
  const salidas = aCentavos(totales.salidas);
  return {
    mes: desde,
    caja: { id: caja.id, nombre: caja.nombre, habilitado: caja.habilitado },
    saldoAnterior: deCentavos(anterior),
    entradas: deCentavos(entradas),
    salidas: deCentavos(salidas),
    saldoFinal: deCentavos(anterior + entradas - salidas),
    saldoActual: deCentavos(aCentavos(totales.actual)),
    movimientos: movimientos.map(vista),
  };
}

// Conceptos que el usuario ya usó (en todas sus cajas), del más frecuente al menos, para sugerirlos en el
// formulario. `sentido` opcional: sugiere solo los de depósitos o solo los de retiros.
export async function conceptosUsados(usuarioId, { sentido } = {}) {
  const filas = await consultar(
    `SELECT concepto FROM movimiento_caja
      WHERE usuario_id = :usuarioId ${sentido ? 'AND sentido = :sentido' : ''}
      GROUP BY concepto ORDER BY COUNT(*) DESC, concepto ASC`,
    { usuarioId, sentido });
  return filas.map((f) => f.concepto);
}
