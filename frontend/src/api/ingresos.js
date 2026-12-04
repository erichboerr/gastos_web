// Llamadas a ingresos (sueldos, extras...). Todo es del usuario de la sesión: el backend filtra por el token.
import { cliente } from './cliente.js';

// Ingresos del mes calendario (`mes` = 'AAAA-MM'): { mes, ingresos: [{ id, fecha, tipo, monto }], total }
export const listarIngresos = async (mes) => (await cliente.get('/ingresos', { params: { mes } })).data;
// Tipos ya usados, del más frecuente al menos (para sugerirlos en el formulario)
export const tiposDeIngreso = async () => (await cliente.get('/ingresos/tipos')).data.tipos;
// datos: { fecha, tipo, monto } — el monto viaja como texto
export const crearIngreso = async (datos) => (await cliente.post('/ingresos', datos)).data.ingreso;
export const modificarIngreso = async (id, cambios) => (await cliente.patch(`/ingresos/${id}`, cambios)).data.ingreso;
export const eliminarIngreso = async (id) => { await cliente.delete(`/ingresos/${id}`); };
