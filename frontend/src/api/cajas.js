// Llamadas a la caja de ahorro: cajas y sus movimientos (depósitos y retiros).
// Todo es del usuario de la sesión: el backend filtra por el token, nunca se manda un usuario.
import { cliente } from './cliente.js';

// ---------------------------------------------------------------- Cajas
// Devuelve { cajas: [{ id, nombre, habilitado, saldo }], total }. Con incluirBajas trae también las de baja.
export const listarCajas = async ({ incluirBajas = false } = {}) =>
  (await cliente.get('/cajas', { params: incluirBajas ? { incluirBajas: true } : {} })).data;
export const crearCaja = async (datos) => (await cliente.post('/cajas', datos)).data.caja;
export const modificarCaja = async (id, cambios) => (await cliente.patch(`/cajas/${id}`, cambios)).data.caja;
// La baja solo se acepta con saldo cero (409 CAJA_CON_SALDO)
export const darDeBajaCaja = async (id) => (await cliente.post(`/cajas/${id}/baja`)).data.caja;
export const reactivarCaja = async (id) => (await cliente.post(`/cajas/${id}/reactivar`)).data.caja;

// ---------------------------------------------------------------- Movimientos
// Movimientos del mes calendario (`mes` = 'AAAA-MM') con el resumen del mes:
// { mes, caja: { id, nombre, habilitado }, saldoAnterior, entradas, salidas, saldoFinal, saldoActual, movimientos }
export const listarMovimientos = async (cajaId, mes) =>
  (await cliente.get(`/cajas/${cajaId}/movimientos`, { params: { mes } })).data;
// Conceptos ya usados, del más frecuente al menos (sugerencias del formulario). `sentido` opcional.
export const conceptosDeCaja = async (sentido) =>
  (await cliente.get('/cajas/conceptos', { params: sentido ? { sentido } : {} })).data.conceptos;
// datos: { sentido: 'ENTRADA' | 'SALIDA', fecha, monto, concepto?, nota? } — el monto viaja como texto
export const crearMovimiento = async (cajaId, datos) =>
  (await cliente.post(`/cajas/${cajaId}/movimientos`, datos)).data.movimiento;
export const modificarMovimiento = async (cajaId, id, cambios) =>
  (await cliente.patch(`/cajas/${cajaId}/movimientos/${id}`, cambios)).data.movimiento;
// Borrar una entrada ya gastada deja el saldo negativo: el backend lo rechaza (409 SALDO_INSUFICIENTE)
export const eliminarMovimiento = async (cajaId, id) => { await cliente.delete(`/cajas/${cajaId}/movimientos/${id}`); };
