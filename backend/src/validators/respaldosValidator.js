// Esquemas Joi de /api/respaldos.
import Joi from 'joi';
import { NOMBRE_VALIDO } from '../services/respaldosService.js';

// Restaurar: el cliente solo envía el NOMBRE del archivo (nunca una ruta); además de este formato,
// el servicio verifica que figure en la carpeta de respaldos.
export const restaurarSchema = Joi.object({
  nombre: Joi.string().pattern(NOMBRE_VALIDO).required().label('El nombre del backup'),
});
