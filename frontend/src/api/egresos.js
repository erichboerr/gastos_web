// Llamadas a egresos: crédito (con tarjeta y cuotas) y contado (Débito/Efectivo).
import { cliente } from './cliente.js';

export const crearEgreso = async (datos) => (await cliente.post('/egresos', datos)).data.egreso;
export const modificarEgreso = async (id, cambios) => (await cliente.patch(`/egresos/${id}`, cambios)).data.egreso;
export const eliminarEgreso = async (id) => { await cliente.delete(`/egresos/${id}`); };
// Un egreso completo (con su total y cuotas), para editarlo desde el detalle de una tarjeta
export const obtenerEgreso = async (id) => (await cliente.get(`/egresos/${id}`)).data.egreso;

// Compras de crédito con cuotas todavía sin resumen (todas las tarjetas, o una)
export const comprasSinResumen = async (tarjetaId) =>
  (await cliente.get('/egresos/sin-resumen', { params: tarjetaId ? { tarjetaId } : {} })).data.egresos;

// Gastos de contado del mes calendario → { mes, egresos, totales: { total, pagado, pendiente } }
export const listarContado = async (mes) => (await cliente.get('/egresos', { params: { mes } })).data;
export const pagarEgreso = async (id, fechaPago) =>
  (await cliente.post(`/egresos/${id}/pagar`, fechaPago ? { fechaPago } : {})).data.egreso;
export const deshacerPago = async (id) => (await cliente.delete(`/egresos/${id}/pago`)).data.egreso;
