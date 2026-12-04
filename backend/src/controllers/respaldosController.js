// Controlador de respaldos: traduce HTTP ↔ servicio.
import { config } from '../config/env.js';
import * as servicio from '../services/respaldosService.js';
import { auditar } from '../utils/auditoria.js';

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
  const respaldo = await servicio.crear();
  auditar('RESPALDO_MANUAL', { actorId: req.usuario.id, ip: req.ip, archivo: respaldo.nombre });
  res.status(201).json({ respaldo });
}

// Restaura el backup elegido. Se pierden las sesiones (vienen del backup): el frontend debe volver al login.
export async function restaurar(req, res) {
  const resultado = await servicio.restaurar(req.body.nombre);
  // Es la acción más delicada: queda quién la hizo, desde dónde, qué backup y dónde quedó la copia de lo anterior
  auditar('RESPALDO_RESTAURADO', {
    actorId: req.usuario.id, ip: req.ip, archivo: resultado.restaurado, copiaPrevia: resultado.copiaPrevia,
  });
  res.json(resultado);
}
