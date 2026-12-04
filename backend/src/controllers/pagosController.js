// Controlador de pagos de resumen: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión.
import * as servicio from '../services/pagosService.js';

export async function listar(req, res) {
  res.json({ pagos: await servicio.listar(req.usuario.id, req.consulta) });
}

export async function obtener(req, res) {
  res.json({ pago: await servicio.obtener(req.params.id, req.usuario.id) });
}

export async function crear(req, res) {
  res.status(201).json({ pago: await servicio.crear(req.usuario.id, req.body) });
}

export async function modificar(req, res) {
  res.json({ pago: await servicio.modificar(req.params.id, req.usuario.id, req.body) });
}

export async function eliminar(req, res) {
  await servicio.eliminar(req.params.id, req.usuario.id);
  res.status(204).end();
}
