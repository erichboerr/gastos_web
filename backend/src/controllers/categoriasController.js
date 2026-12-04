// Controlador de categorías: traduce HTTP ↔ servicio.
import * as servicio from '../services/categoriasService.js';

export async function listar(req, res) {
  res.json({ categorias: await servicio.listar() });
}

export async function crear(req, res) {
  res.status(201).json({ categoria: await servicio.crear(req.body) });
}

export async function renombrar(req, res) {
  res.json({ categoria: await servicio.renombrar(req.params.id, req.body) });
}

export async function eliminar(req, res) {
  await servicio.eliminar(req.params.id);
  res.status(204).end();
}
