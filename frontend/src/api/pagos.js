// Pagos de resumen de tarjeta. Cada pago se imputa a un resumen concreto (la tarjeta sale de él).
import { cliente } from './cliente.js';

// datos: { resumenId, fecha, monto, nota? } — el monto viaja como texto
export const crearPago = async (datos) => (await cliente.post('/pagos', datos)).data.pago;
// cambios: { fecha?, monto?, nota? } — el resumen de un pago no se cambia
export const modificarPago = async (id, cambios) => (await cliente.patch(`/pagos/${id}`, cambios)).data.pago;
export const eliminarPago = async (id) => { await cliente.delete(`/pagos/${id}`); };
