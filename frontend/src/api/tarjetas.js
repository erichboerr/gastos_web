// Llamadas a tarjetas y resúmenes. Todo es del usuario de la sesión (el backend filtra por el token).
import { cliente } from './cliente.js';

export const listarTarjetas = async ({ incluirBajas = false } = {}) =>
  (await cliente.get('/tarjetas', { params: incluirBajas ? { incluirBajas: true } : {} })).data.tarjetas;
export const crearTarjeta = async (datos) => (await cliente.post('/tarjetas', datos)).data.tarjeta;
export const modificarTarjeta = async (id, cambios) => (await cliente.patch(`/tarjetas/${id}`, cambios)).data.tarjeta;
export const darDeBajaTarjeta = async (id) => (await cliente.post(`/tarjetas/${id}/baja`)).data.tarjeta;
export const reactivarTarjeta = async (id) => (await cliente.post(`/tarjetas/${id}/reactivar`)).data.tarjeta;

// Resúmenes de una tarjeta, del más nuevo al más viejo; cada uno trae su período (fechaDesde → fechaCierre)
export const listarResumenes = async (tarjetaId, anio) =>
  (await cliente.get('/resumenes', { params: { tarjetaId, ...(anio ? { anio } : {}) } })).data.resumenes;
export const crearResumen = async (datos) => (await cliente.post('/resumenes', datos)).data.resumen;
export const modificarResumen = async (id, cambios) => (await cliente.patch(`/resumenes/${id}`, cambios)).data.resumen;
export const eliminarResumen = async (id) => { await cliente.delete(`/resumenes/${id}`); };
export const obtenerTarjeta = async (id) => (await cliente.get(`/tarjetas/${id}`)).data.tarjeta;

// Detalle de un resumen: { tarjeta, resumen, filas, totales }. Cada fila trae `tipo`:
// PAGO_UNICO, CUOTA (nroCuota de totalCuotas) o PAGO.
export const detalleDeResumen = async (tarjetaId, resumenId) =>
  (await cliente.get(`/tarjetas/${tarjetaId}/detalle`, { params: { resumenId } })).data;
