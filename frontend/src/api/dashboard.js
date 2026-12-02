// Llamada al dashboard mensual. El backend resuelve todo en pocas consultas y devuelve:
//   { mes, encabezado, tarjetas, contado, comprasSinResumen }
import { cliente } from './cliente.js';

// `mes` es 'AAAA-MM'
export const obtenerDashboard = async (mes) => (await cliente.get('/dashboard', { params: { mes } })).data;
