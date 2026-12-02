// Llamadas a respaldos (solo ADMIN). El cliente nunca envía rutas: solo el nombre de un backup de la lista.
import { cliente } from './cliente.js';

// { respaldos: [{ nombre, tipo: 'DIARIO' | 'PREVIO', fecha (ISO), tamanio (bytes) }], conservarDias,
//   ocupado, ultimoErrorAutomatico: { fecha, mensaje } | null }
export const listarRespaldos = async () => (await cliente.get('/respaldos')).data;
// Hace el backup de hoy (si ya había uno del día, lo pisa). Devuelve el respaldo creado.
export const crearRespaldo = async () => (await cliente.post('/respaldos')).data.respaldo;
// Restaura el backup elegido. Devuelve { restaurado, copiaPrevia }. Se pierden las sesiones.
export const restaurarRespaldo = async (nombre) => (await cliente.post('/respaldos/restaurar', { nombre })).data;
