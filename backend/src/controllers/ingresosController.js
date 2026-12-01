// Controlador de ingresos: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión.
import * as servicio from '../services/ingresosService.js';

export async function listar(req, res) {
  res.json(await servicio.listarMes(req.usuario.id, req.consulta));
}

export async function tipos(req, res) {
  res.json({ tipos: await servicio.tiposUsados(req.usuario.id) });
}

export async function obtener(req, res) {
  res.json({ ingreso: await servicio.obtener(req.params.id, req.usuario.id) });
}

export async function crear(req, res) {
  res.status(201).json({ ingreso: await servicio.crear(req.usuario.id, req.body) });
}

export async function modificar(req, res) {
  res.json({ ingreso: await servicio.modificar(req.params.id, req.usuario.id, req.body) });
}

export async function eliminar(req, res) {
  await servicio.eliminar(req.params.id, req.usuario.id);
  res.status(204).end();
}
