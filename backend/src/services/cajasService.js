// Cajas de ahorro: contenedores propios de cada usuario (por banco, por objetivo...), como las tarjetas.
// Toda consulta se filtra por el usuario de la sesión: una caja ajena responde 404, también para el ADMIN.
// El saldo (entradas − salidas) sale de la vista v_caja_saldo; los movimientos viven en
// movimientosCajaService.js.
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import { sequelize } from '../db/sequelize.js';
import { CajaAhorro } from '../models/index.js';
import { aCentavos, deCentavos } from '../utils/cuotas.js';
import { conflicto, noEncontrado } from '../utils/errores.js';
import { normalizarNombre } from '../utils/texto.js';

// Forma pública de una caja. `saldo` llega como texto con 2 decimales (numeric de Postgres).
const vista = (c, saldo) => ({
  id: c.id, nombre: c.nombre, habilitado: c.habilitado, saldo: deCentavos(aCentavos(saldo)),
});

// Busca una caja del usuario o responde 404. La usa también el servicio de movimientos.
// `opciones` permite pasar la transacción (y el bloqueo de la fila) cuando hace falta.
export async function buscarPropia(id, usuarioId, opciones = {}) {
  const caja = await CajaAhorro.findOne({ where: { id, usuarioId }, ...opciones });
  if (!caja) throw noEncontrado('Caja de ahorro no encontrada');
  return caja;
}

// Saldo actual de una caja en centavos (BigInt). Se suma en la base con la vista y se convierte sin float.
export async function saldoEnCentavos(cajaId, opciones = {}) {
  const [fila] = await sequelize.query(
    'SELECT saldo FROM v_caja_saldo WHERE caja_id = :cajaId',
    { replacements: { cajaId }, type: QueryTypes.SELECT, ...opciones });
  return aCentavos(fila?.saldo ?? 0);
}

// El nombre es único por usuario. Si choca con una dada de baja, se avisa que puede reactivarla.
async function errorDeNombreRepetido(usuarioId, nombre) {
  const existente = await CajaAhorro.findOne({ where: { usuarioId, nombre } });
  if (existente && !existente.habilitado) {
    return conflicto('Ya tenés una caja con ese nombre dada de baja: podés reactivarla', 'CAJA_DE_BAJA');
  }
  return conflicto('Ya tenés una caja con ese nombre', 'CAJA_EXISTENTE');
}

// Cajas del usuario con su saldo, en UNA sola consulta (sin consultar por caja). `total` suma los saldos
// de las cajas listadas, en centavos.
export async function listar(usuarioId, { incluirBajas } = {}) {
  const filas = await sequelize.query(
    `SELECT c.id, c.nombre, c.habilitado, s.saldo
       FROM caja_ahorro c
       JOIN v_caja_saldo s ON s.caja_id = c.id
      WHERE c.usuario_id = :usuarioId ${incluirBajas ? '' : 'AND c.habilitado'}
      ORDER BY lower(c.nombre), c.id`,
    { replacements: { usuarioId }, type: QueryTypes.SELECT });
  const total = filas.reduce((acum, f) => acum + aCentavos(f.saldo), 0n);
  return { cajas: filas.map((f) => vista(f, f.saldo)), total: deCentavos(total) };
}

export async function obtener(id, usuarioId) {
  const caja = await buscarPropia(id, usuarioId);
  return vista(caja, deCentavos(await saldoEnCentavos(caja.id)));
}

export async function crear(usuarioId, { nombre }) {
  const nombreNormal = normalizarNombre(nombre);
  try {
    const caja = await CajaAhorro.create({ usuarioId, nombre: nombreNormal });
    return vista(caja, '0'); // una caja nueva no tiene movimientos
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, nombreNormal);
    throw err;
  }
}

export async function modificar(id, usuarioId, { nombre }) {
  const caja = await buscarPropia(id, usuarioId);
  const nombreNormal = normalizarNombre(nombre);
  try {
    await caja.update({ nombre: nombreNormal });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw await errorDeNombreRepetido(usuarioId, nombreNormal);
    throw err;
  }
  return vista(caja, deCentavos(await saldoEnCentavos(caja.id)));
}

// Baja y reactivación son idempotentes. Solo se da de baja una caja SIN saldo, para que no quede plata
// escondida en una caja que ya no aparece en la lista. Se hace dentro de una transacción con la fila
// bloqueada: si en ese instante entra un depósito, la baja espera y ve el saldo nuevo.
export async function cambiarHabilitada(id, usuarioId, habilitado) {
  return sequelize.transaction(async (t) => {
    const caja = await buscarPropia(id, usuarioId, { transaction: t, lock: t.LOCK.UPDATE });
    const saldo = await saldoEnCentavos(caja.id, { transaction: t });
    if (!habilitado && caja.habilitado && saldo !== 0n) {
      throw conflicto('La caja todavía tiene saldo: retirá el dinero antes de darla de baja', 'CAJA_CON_SALDO');
    }
    await caja.update({ habilitado }, { transaction: t });
    return vista(caja, deCentavos(saldo));
  });
}
