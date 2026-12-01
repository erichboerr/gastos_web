// Pagos de resumen: siempre se imputan a un resumen concreto de una tarjeta del usuario.
// La tarjeta del pago es SIEMPRE la de su resumen (la base lo refuerza con una clave foránea compuesta).
import { Pago, Tarjeta } from '../models/index.js';
import { datosInvalidos, noEncontrado } from '../utils/errores.js';
import { resumenPropio } from './periodosService.js';

const vista = (p) => ({
  id: p.id, resumenId: p.resumenId, tarjetaId: p.tarjetaId, fecha: p.fecha, monto: p.monto, nota: p.nota,
});

// Pago del usuario (404 si no existe o su tarjeta es de otro)
async function buscarOFallar(id, usuarioId) {
  const pago = await Pago.findOne({
    where: { id },
    include: [{ model: Tarjeta, as: 'tarjeta', attributes: [], where: { usuarioId } }],
  });
  if (!pago) throw noEncontrado('Pago no encontrado');
  return pago;
}

export async function crear(usuarioId, { resumenId, tarjetaId, fecha, monto, nota }) {
  const resumen = await resumenPropio(resumenId, usuarioId);
  if (!resumen) throw noEncontrado('Resumen no encontrado');
  if (tarjetaId !== undefined && tarjetaId !== resumen.tarjetaId) {
    throw datosInvalidos('El resumen no pertenece a esa tarjeta', ['resumen de otra tarjeta']);
  }
  const pago = await Pago.create({ tarjetaId: resumen.tarjetaId, resumenId, fecha, monto, nota: nota || null });
  return vista(pago);
}

export async function listar(usuarioId, { resumenId }) {
  if (!await resumenPropio(resumenId, usuarioId)) throw noEncontrado('Resumen no encontrado');
  const pagos = await Pago.findAll({ where: { resumenId }, order: [['fecha', 'ASC'], ['id', 'ASC']] });
  return pagos.map(vista);
}

export async function obtener(id, usuarioId) {
  return vista(await buscarOFallar(id, usuarioId));
}

export async function modificar(id, usuarioId, cambios) {
  const pago = await buscarOFallar(id, usuarioId);
  await pago.update({ ...cambios, ...(cambios.nota !== undefined && { nota: cambios.nota || null }) });
  return vista(pago);
}

export async function eliminar(id, usuarioId) {
  const pago = await buscarOFallar(id, usuarioId);
  await pago.destroy();
}
