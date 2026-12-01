// Controlador de comercios: traduce HTTP ↔ servicio.
import * as servicio from '../services/comerciosService.js';

export async function listar(req, res) {
  res.json({ comercios: await servicio.listar(req.consulta, req.usuario.rol === 'ADMIN') });
}

// 201 si se creó uno nuevo; 200 si el nombre ya existía y se devuelve el existente
export async function crear(req, res) {
  const { comercio, creado } = await servicio.crearOReutilizar(req.body);
  res.status(creado ? 201 : 200).json({ comercio, creado });
}

export async function modificar(req, res) {
  res.json({ comercio: await servicio.modificar(req.params.id, req.body) });
}

export async function darDeBaja(req, res) {
  res.json({ comercio: await servicio.cambiarHabilitado(req.params.id, false) });
}

export async function reactivar(req, res) {
  res.json({ comercio: await servicio.cambiarHabilitado(req.params.id, true) });
}

export async function eliminar(req, res) {
  await servicio.eliminar(req.params.id);
  res.status(204).end();
}
