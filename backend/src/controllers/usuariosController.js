// Controlador de usuarios: traduce HTTP ↔ servicio.
import * as servicio from '../services/usuariosService.js';

// Las respuestas con una contraseña temporal no deben quedar en ninguna caché del navegador ni de un proxy
const sinCache = (res) => res.set('Cache-Control', 'no-store');

export async function listar(req, res) {
  res.json({ usuarios: await servicio.listar() });
}

export async function crear(req, res) {
  const resultado = await servicio.crear(req.body);
  sinCache(res);
  res.status(201).json(resultado);
}

export async function desactivar(req, res) {
  res.json({ usuario: await servicio.desactivar(req.params.id, req.usuario.id) });
}

export async function reactivar(req, res) {
  res.json({ usuario: await servicio.reactivar(req.params.id) });
}

export async function blanquearPassword(req, res) {
  const resultado = await servicio.blanquearPassword(req.params.id);
  sinCache(res);
  res.json(resultado);
}
