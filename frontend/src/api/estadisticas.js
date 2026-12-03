// Estadísticas del año. `filtro` es opcional: '' o undefined = todas las tarjetas y el Débito/Efectivo;
// un id de tarjeta ('5') = solo esa tarjeta; 'contado' = solo Débito/Efectivo (el backend lo recibe como medio=CONTADO).
import { cliente } from './cliente.js';

export const FILTRO_CONTADO = 'contado';

const parametros = (anio, filtro) => {
  if (!filtro) return { anio };
  if (filtro === FILTRO_CONTADO) return { anio, medio: 'CONTADO' };
  return { anio, tarjetaId: filtro };
};

// Por mes (12) y por tarjeta: consumo, pago y deuda de crédito del resumen que CIERRA en ese mes, y lo mismo para el
// Débito/Efectivo del mes calendario (pago = lo ya pagado). Con una tarjeta elegida `contado` viene en null; con
// 'contado' es `credito` el que viene en null.
export const resumenAnual = async (anio, filtro) =>
  (await cliente.get('/estadisticas/resumen-anual', { params: parametros(anio, filtro) })).data;

// Por categoría del comercio: contado por mes calendario y crédito por cuota (en el mes de su resumen).
// Devuelve { total, categorias: [{ nombre, total, credito, contado, porcentaje, meses[12] }], cuotasSinResumen }
export const porCategoria = async (anio, filtro) =>
  (await cliente.get('/estadisticas/por-categoria', { params: parametros(anio, filtro) })).data;
