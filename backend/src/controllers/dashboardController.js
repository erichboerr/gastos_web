// Controlador del dashboard: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión.
import * as servicio from '../services/dashboardService.js';

export async function obtener(req, res) {
  res.json(await servicio.dashboardDelMes(req.usuario.id, req.consulta));
}
