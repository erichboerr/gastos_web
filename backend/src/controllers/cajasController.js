// Controlador de cajas de ahorro y sus movimientos: traduce HTTP ↔ servicio.
// Siempre pasa el usuario de la sesión (req.usuario.id), nunca uno que llegue del cliente.
import * as cajas from '../services/cajasService.js';
import * as movimientos from '../services/movimientosCajaService.js';

// ---------------------------------------------------------------- Cajas
export async function listar(req, res) {
  res.json(await cajas.listar(req.usuario.id, req.consulta));
}

export async function conceptos(req, res) {
  res.json({ conceptos: await movimientos.conceptosUsados(req.usuario.id, req.consulta) });
}

export async function obtener(req, res) {
  res.json({ caja: await cajas.obtener(req.params.id, req.usuario.id) });
}

export async function crear(req, res) {
  res.status(201).json({ caja: await cajas.crear(req.usuario.id, req.body) });
}

export async function modificar(req, res) {
  res.json({ caja: await cajas.modificar(req.params.id, req.usuario.id, req.body) });
}

export async function darDeBaja(req, res) {
  res.json({ caja: await cajas.cambiarHabilitada(req.params.id, req.usuario.id, false) });
}

export async function reactivar(req, res) {
  res.json({ caja: await cajas.cambiarHabilitada(req.params.id, req.usuario.id, true) });
}

// ---------------------------------------------------------------- Movimientos
export async function listarMovimientos(req, res) {
  res.json(await movimientos.listarMes(req.usuario.id, req.params.id, req.consulta));
}

export async function obtenerMovimiento(req, res) {
  const { id, movimientoId } = req.params;
  res.json({ movimiento: await movimientos.obtener(movimientoId, id, req.usuario.id) });
}

export async function crearMovimiento(req, res) {
  res.status(201).json({ movimiento: await movimientos.crear(req.usuario.id, req.params.id, req.body) });
}

export async function modificarMovimiento(req, res) {
  const { id, movimientoId } = req.params;
  res.json({ movimiento: await movimientos.modificar(movimientoId, id, req.usuario.id, req.body) });
}

export async function eliminarMovimiento(req, res) {
  const { id, movimientoId } = req.params;
  await movimientos.eliminar(movimientoId, id, req.usuario.id);
  res.status(204).end();
}
