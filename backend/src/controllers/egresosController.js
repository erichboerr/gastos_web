// Controlador de egresos: traduce HTTP ↔ servicio. Siempre pasa el usuario de la sesión.
import * as contado from '../services/contadoService.js';
import * as servicio from '../services/egresosService.js';

export async function crear(req, res) {
  res.status(201).json({ egreso: await servicio.crear(req.usuario.id, req.body) });
}

export async function obtener(req, res) {
  res.json({ egreso: await servicio.obtener(req.params.id, req.usuario.id) });
}

export async function modificar(req, res) {
  res.json({ egreso: await servicio.modificar(req.params.id, req.usuario.id, req.body) });
}

export async function eliminar(req, res) {
  await servicio.eliminar(req.params.id, req.usuario.id);
  res.status(204).end();
}

export async function sinResumen(req, res) {
  res.json({ egresos: await servicio.sinResumen(req.usuario.id, req.consulta) });
}

// Gastos de contado del mes calendario (?mes=AAAA-MM), con totales
export async function listarContado(req, res) {
  res.json(await contado.listarMes(req.usuario.id, req.consulta));
}

export async function pagar(req, res) {
  res.json({ egreso: await contado.pagar(req.params.id, req.usuario.id, req.body) });
}

export async function deshacerPago(req, res) {
  res.json({ egreso: await contado.deshacerPago(req.params.id, req.usuario.id) });
}
