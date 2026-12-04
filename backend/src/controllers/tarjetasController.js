// Controlador de tarjetas: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión (req.usuario.id).
import * as servicio from '../services/tarjetasService.js';

export async function listar(req, res) {
  res.json({ tarjetas: await servicio.listar(req.usuario.id, req.consulta) });
}

export async function obtener(req, res) {
  res.json({ tarjeta: await servicio.obtener(req.params.id, req.usuario.id) });
}

export async function crear(req, res) {
  res.status(201).json({ tarjeta: await servicio.crear(req.usuario.id, req.body) });
}

export async function modificar(req, res) {
  res.json({ tarjeta: await servicio.modificar(req.params.id, req.usuario.id, req.body) });
}

export async function darDeBaja(req, res) {
  res.json({ tarjeta: await servicio.cambiarHabilitada(req.params.id, req.usuario.id, false) });
}

export async function reactivar(req, res) {
  res.json({ tarjeta: await servicio.cambiarHabilitada(req.params.id, req.usuario.id, true) });
}
