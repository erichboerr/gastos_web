// Controlador de estadísticas y detalle de tarjeta: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión.
import { detalleDeTarjeta } from '../services/detalleService.js';
import * as servicio from '../services/estadisticasService.js';

export async function detalle(req, res) {
  res.json(await detalleDeTarjeta(req.params.id, req.usuario.id, req.consulta));
}

export async function resumenAnual(req, res) {
  res.json(await servicio.resumenAnual(req.usuario.id, req.consulta));
}

export async function porCategoria(req, res) {
  res.json(await servicio.porCategoria(req.usuario.id, req.consulta));
}
