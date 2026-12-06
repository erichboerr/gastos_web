// Llamadas a etiquetas: las propias de cada usuario, su gestión y la cuenta corriente (saldos).
import { cliente } from './cliente.js';

// Mis etiquetas habilitadas (o también las de baja con { incluirBajas: true })
export const listarEtiquetas = async ({ incluirBajas = false } = {}) =>
  (await cliente.get('/etiquetas', { params: incluirBajas ? { incluirBajas: true } : {} })).data.etiquetas;

// Alta: { nombre, color? } (el color por defecto es azul)
export const crearEtiqueta = async (datos) => (await cliente.post('/etiquetas', datos)).data.etiqueta;
// Cambia nombre y/o color: { nombre?, color? }
export const modificarEtiqueta = async (id, cambios) =>
  (await cliente.patch(`/etiquetas/${id}`, cambios)).data.etiqueta;
export const darDeBajaEtiqueta = async (id) => (await cliente.post(`/etiquetas/${id}/baja`)).data.etiqueta;
export const reactivarEtiqueta = async (id) => (await cliente.post(`/etiquetas/${id}/reactivar`)).data.etiqueta;

// Cuenta corriente por etiqueta del mes AAAA-MM → { mes, etiquetas: [{ id, nombre, color, habilitado,
//   mes: {credito, contado, gastos, ingresos, saldo}, acumulado: {...}, cuotasSinResumen }] }
export const saldosDeEtiquetas = async (mes) => (await cliente.get('/etiquetas/saldos', { params: { mes } })).data;
