// Estadísticas del año. `tarjetaId` es opcional: sin él se toman todas las tarjetas.
import { cliente } from './cliente.js';

const parametros = (anio, tarjetaId) => ({ anio, ...(tarjetaId ? { tarjetaId } : {}) });

// Por mes (12) y por tarjeta: consumo, pago y deuda de crédito del resumen que CIERRA en ese mes, más el contado
// del mes calendario. Con `tarjetaId` el contado viene en null (no pertenece a ninguna tarjeta).
export const resumenAnual = async (anio, tarjetaId) =>
  (await cliente.get('/estadisticas/resumen-anual', { params: parametros(anio, tarjetaId) })).data;

// Por categoría del comercio: contado por mes calendario y crédito por cuota (en el mes de su resumen).
// Devuelve { total, categorias: [{ nombre, total, credito, contado, porcentaje, meses[12] }], cuotasSinResumen }
export const porCategoria = async (anio, tarjetaId) =>
  (await cliente.get('/estadisticas/por-categoria', { params: parametros(anio, tarjetaId) })).data;
