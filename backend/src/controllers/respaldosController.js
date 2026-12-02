// Controlador de respaldos: traduce HTTP ↔ servicio.
import { config } from '../config/env.js';
import * as servicio from '../services/respaldosService.js';

// Lista de backups de la carpeta (del más nuevo al más viejo) y estado actual
export async function listar(req, res) {
  res.json({
    respaldos: await servicio.listar(),
    conservarDias: config.respaldos.dias,
    ...servicio.estado(),
  });
}

// Backup manual: pisa el del día
export async function crear(req, res) {
  res.status(201).json({ respaldo: await servicio.crear() });
}

// Restaura el backup elegido. Se pierden las sesiones (vienen del backup): el frontend debe volver al login.
export async function restaurar(req, res) {
  res.json(await servicio.restaurar(req.body.nombre));
}
